import { forStudio, type Db } from '@aprova/db';
import { assertCan, PIECE_STATUSES } from '@aprova/core';
import { z } from 'zod';
import { assertWritable, type Ctx } from '../context';
import { NotFoundError, UserError } from '../errors';
import { enqueue } from '../queue';
import { signedUrl } from '../storage';
import { nameField, parse } from '../validation';

/** Comentário que ainda pede ação: aberto, não levado para outra versão e fora de versão aprovada. */
export const OPEN_COMMENT = { status: 'OPEN' as const, carriedAt: null, version: { lockedAt: null } };

const pieceInclude = {
  versions: {
    orderBy: { number: 'desc' as const }, take: 1,
    include: { pages: { where: { index: 0 }, select: { thumbKey: true } }, _count: { select: { comments: { where: { status: 'OPEN' as const, carriedAt: null } } } } },
  },
};

type PieceRow = { id: string; name: string; status: (typeof PIECE_STATUSES)[number]; updatedAt: Date; versions: Array<{ id: string; number: number; state: string; publishedAt: Date | null; lockedAt: Date | null; createdAt: Date; pages: { thumbKey: string }[]; _count: { comments: number } }> };
async function toCard(p: PieceRow) {
  const v = p.versions[0];
  return {
    id: p.id, name: p.name, status: p.status, updatedAt: p.updatedAt,
    version: v ? { number: v.number, state: v.state, published: Boolean(v.publishedAt), createdAt: v.createdAt } : null,
    open: v && !v.lockedAt ? v._count.comments : 0,
    thumb: v?.pages[0] ? await signedUrl(v.pages[0].thumbKey) : null,
  };
}
export type PieceCard = Awaited<ReturnType<typeof toCard>>;

export const listClients = (db: Db, ctx: Ctx) =>
  forStudio(db, ctx.studioId).client.findMany({ orderBy: { name: 'asc' }, include: { projects: { orderBy: { createdAt: 'desc' }, include: { _count: { select: { pieces: true } } } } } });

const projectSchema = z.object({
  name: nameField('Informe o nome do projeto.'),
  clientId: z.string().max(40).optional().transform((v) => v || null),
  clientName: z.string().max(200).optional(),
});

export async function createProject(db: Db, ctx: Ctx, input: unknown) {
  assertCan(ctx.role, 'work:write');
  const data = parse(projectSchema, input);
  const newClient = data.clientId ? null : parse(z.object({ clientName: nameField('Informe o nome do cliente.') }), data).clientName;
  return db.$transaction(async (tx) => {
    await assertProjectSlot(tx, ctx);
    const client = data.clientId
      ? await tx.client.findFirst({ where: { id: data.clientId, studioId: ctx.studioId } })
      : await tx.client.create({ data: { studioId: ctx.studioId, name: newClient! } });
    if (!client) throw new UserError('Confira os campos destacados.', { clientId: 'Cliente não encontrado.' });
    return tx.project.create({ data: { studioId: ctx.studioId, clientId: client.id, name: data.name } });
  });
}

/** Conta com a linha do estúdio travada, para dois pedidos simultâneos não passarem do limite. */
async function assertProjectSlot(tx: Pick<Db, '$queryRaw' | 'studio' | 'project'>, ctx: Ctx) {
  await tx.$queryRaw`SELECT id FROM studios WHERE id = ${ctx.studioId} FOR UPDATE`;
  const { plan } = await assertWritable(tx, ctx.studioId);
  const active = await tx.project.count({ where: { studioId: ctx.studioId, archivedAt: null } });
  if (active >= plan.activeProjects) throw new UserError(`O plano ${plan.name} permite ${plan.activeProjects} projetos ativos. Arquive um projeto ou mude de plano.`);
}

export async function getProject(db: Db, ctx: Ctx, id: string) {
  const p = await forStudio(db, ctx.studioId).project.findUnique({ where: { id }, include: { client: true, pieces: { orderBy: { createdAt: 'asc' }, include: pieceInclude } } });
  if (!p) throw new NotFoundError('Projeto');
  return { ...p, pieces: await Promise.all(p.pieces.map(toCard)) };
}

export async function setArchived(db: Db, ctx: Ctx, id: string, archived: boolean) {
  assertCan(ctx.role, 'work:write');
  await db.$transaction(async (tx) => {
    const p = await tx.project.findFirst({ where: { id, studioId: ctx.studioId } });
    if (!p) throw new NotFoundError('Projeto');
    if (Boolean(p.archivedAt) === archived) return;
    if (!archived) await assertProjectSlot(tx, ctx);
    await tx.project.update({ where: { id }, data: { archivedAt: archived ? new Date() : null } });
  });
}

async function releaseStorage(tx: Pick<Db, '$executeRaw'>, studioId: string, bytes: number) {
  await tx.$executeRaw`UPDATE studios SET storage_bytes = GREATEST(0, storage_bytes - ${bytes}) WHERE id = ${studioId}`;
}
async function usedBy(tx: Pick<Db, 'version' | 'attachment'>, pieceIds: string[]) {
  const v = await tx.version.aggregate({ where: { pieceId: { in: pieceIds } }, _sum: { storedBytes: true } });
  const a = await tx.attachment.aggregate({ where: { comment: { version: { pieceId: { in: pieceIds } } } }, _sum: { sizeBytes: true } });
  return (v._sum.storedBytes ?? 0) + (a._sum.sizeBytes ?? 0);
}

/** Excluir projeto apaga também aprovações e comprovantes: só o dono pode. */
export async function deleteProject(db: Db, ctx: Ctx, id: string) {
  assertCan(ctx.role, 'studio:manage');
  const pieces = await db.$transaction(async (tx) => {
    const p = await tx.project.findFirst({ where: { id, studioId: ctx.studioId }, include: { pieces: { select: { id: true } } } });
    if (!p) throw new NotFoundError('Projeto');
    const ids = p.pieces.map((x) => x.id);
    await releaseStorage(tx, ctx.studioId, await usedBy(tx, ids));
    await tx.project.delete({ where: { id } });
    return ids;
  });
  for (const pid of pieces) await enqueue('purge', { prefix: `studios/${ctx.studioId}/pecas/${pid}/` });
}

export async function createPiece(db: Db, ctx: Ctx, projectId: string, input: unknown) {
  assertCan(ctx.role, 'work:write');
  await assertWritable(db, ctx.studioId);
  const { name } = parse(z.object({ name: nameField('Informe o nome da peça.') }), input);
  const scoped = forStudio(db, ctx.studioId);
  const project = await scoped.project.findUnique({ where: { id: projectId } });
  if (!project) throw new NotFoundError('Projeto');
  if (project.archivedAt) throw new UserError('Este projeto está arquivado. Reative para adicionar peças.');
  return scoped.piece.create({ data: { studioId: ctx.studioId, projectId, name } });
}

export async function getPiece(db: Db, ctx: Ctx, id: string) {
  const p = await forStudio(db, ctx.studioId).piece.findUnique({ where: { id }, include: { project: { include: { client: true } }, versions: { orderBy: { number: 'desc' } } } });
  if (!p) throw new NotFoundError('Peça');
  return p;
}

export async function dashboard(db: Db, ctx: Ctx) {
  const scoped = forStudio(db, ctx.studioId);
  const [pieces, grouped, members, latest] = await Promise.all([
    scoped.piece.findMany({ where: { project: { archivedAt: null } }, orderBy: { updatedAt: 'desc' }, take: 200, include: { ...pieceInclude, project: { include: { client: true } } } }),
    scoped.comment.groupBy({ by: ['assigneeId'], where: { ...OPEN_COMMENT, version: { lockedAt: null, piece: { project: { archivedAt: null } } } }, _count: { _all: true } }),
    scoped.membership.findMany({ include: { user: { select: { id: true, name: true } } } }),
    scoped.comment.findMany({
      where: { ...OPEN_COMMENT, version: { lockedAt: null, piece: { project: { archivedAt: null } } } }, orderBy: { createdAt: 'desc' }, take: 100,
      select: { id: true, number: true, body: true, assigneeId: true, authorName: true, createdAt: true, version: { select: { number: true, piece: { select: { id: true, name: true } } } } },
    }),
  ]);
  const cards = await Promise.all(pieces.map(async (p) => ({ ...(await toCard(p)), project: { id: p.projectId, name: p.project.name }, client: p.project.client.name })));
  const total = (id: string | null) => grouped.find((g) => g.assigneeId === id)?._count._all ?? 0;
  const people = [{ id: null as string | null, name: 'Sem responsável' }, ...members.map((m) => ({ id: m.user.id as string | null, name: m.user.name }))]
    .map((p) => ({ ...p, open: total(p.id), comments: latest.filter((c) => c.assigneeId === p.id).slice(0, 5) }))
    .filter((p) => p.open > 0);
  return { columns: PIECE_STATUSES.map((status) => ({ status, pieces: cards.filter((c) => c.status === status) })), people, empty: cards.length === 0 };
}

export async function usage(db: Db, studioId: string) {
  const [studio, projects, members] = await Promise.all([
    db.studio.findUniqueOrThrow({ where: { id: studioId } }),
    db.project.count({ where: { studioId, archivedAt: null } }),
    db.membership.count({ where: { studioId } }),
  ]);
  return { projects, members, storageBytes: Number(studio.storageBytes) };
}
