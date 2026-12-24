import { forStudio, type Db } from '@aprova/db';
import { assertCan, can, ForbiddenError, MAX_ATTACHMENT_BYTES, MIME, mentionedIds, sniff } from '@aprova/core';
import { z } from 'zod';
import { generateToken } from '../crypto';
import { env } from '../env';
import { link, sendMail } from '../emails';
import { NotFoundError, UserError } from '../errors';
import { cleanSmallImage } from '../images';
import { enqueue, notifyPiece } from '../queue';
import { RULES, enforce } from '../rate-limit';
import { putObject, signedUrl } from '../storage';
import { anchorSchema, parse, text } from '../validation';
import { assertUploadsAllowed } from './demo';
import type { Actor } from './links';
import { pieceDir, reserveStorage } from './versions';

export type Upload = { file: Buffer; fileName: string };

/** Versão que este ator pode ver. Cliente: só do projeto do link e só o que já foi enviado. */
async function visibleVersion(db: Db, actor: Actor, id: string) {
  const v = await forStudio(db, actor.studioId).version.findFirst({
    where: { id, ...(actor.kind === 'reviewer' ? { publishedAt: { not: null }, piece: { projectId: actor.projectId } } : {}) },
    include: { piece: true },
  });
  if (!v) throw new NotFoundError('Versão');
  return v;
}

/** Só a versão mais recente recebe comentários e decisões. */
async function isCurrent(db: Pick<Db, 'version'>, actor: Actor, v: { pieceId: string; number: number }) {
  return (await db.version.count({ where: { pieceId: v.pieceId, number: { gt: v.number }, ...(actor.kind === 'reviewer' ? { publishedAt: { not: null } } : {}) } })) === 0;
}

const LOCKED = 'Esta versão foi aprovada e está travada. Para continuar, envie uma nova versão.';

/** O gatilho do banco é a última barreira; aqui o erro dele vira uma mensagem clara. */
async function guarded<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof Error && !(e instanceof UserError) && /VERSION_LOCKED/.test(`${e.message} ${JSON.stringify(e)}`)) throw new UserError(LOCKED);
    throw e;
  }
}

const team = (db: Db, studioId: string) =>
  db.membership.findMany({ where: { studioId }, select: { user: { select: { id: true, name: true, email: true } } } }).then((l) => l.map((m) => m.user));

const attach = (a: { id: string; fileName: string; mime: string; key: string; sizeBytes: number }) =>
  signedUrl(a.key, a.fileName).then((url) => ({ id: a.id, name: a.fileName, image: a.mime.startsWith('image/'), url }));

/** Tudo o que a tela de revisão precisa, já filtrado para quem está vendo. */
export async function getReview(db: Db, actor: Actor, versionId: string) {
  const v = await visibleVersion(db, actor, versionId);
  const scoped = forStudio(db, actor.studioId);
  const member = actor.kind === 'member';
  const [pages, comments, decisions, versions, current, people] = await Promise.all([
    scoped.page.findMany({ where: { versionId: v.id }, orderBy: { index: 'asc' } }),
    scoped.comment.findMany({
      where: { versionId: v.id }, orderBy: { number: 'asc' },
      include: { replies: { orderBy: { createdAt: 'asc' }, include: { attachments: true } }, attachments: { where: { replyId: null } }, assignee: { select: { id: true, name: true } } },
    }),
    scoped.decision.findMany({ where: { versionId: v.id }, orderBy: { createdAt: 'desc' } }),
    scoped.version.findMany({ where: { pieceId: v.pieceId, ...(member ? {} : { publishedAt: { not: null } }) }, orderBy: { number: 'desc' }, select: { id: true, number: true, state: true, publishedAt: true, lockedAt: true, createdAt: true } }),
    isCurrent(db, actor, v),
    member ? team(db, actor.studioId) : [],
  ]);
  const origins = await scoped.comment.findMany({ where: { id: { in: comments.flatMap((c) => c.carriedFromId ?? []) } }, select: { id: true, number: true, version: { select: { number: true } } } });
  const mine = (x: { authorUserId: string | null; reviewerId: string | null }) => (member ? x.authorUserId === actor.userId : x.reviewerId === actor.reviewerId);
  return {
    viewer: { kind: actor.kind, name: actor.name, canWrite: member ? can(actor.role, 'work:write') : true },
    piece: { id: v.pieceId, name: v.piece.name, status: v.piece.status },
    version: { id: v.id, number: v.number, note: v.note, state: v.state, error: v.error, publishedAt: v.publishedAt, lockedAt: v.lockedAt, createdAt: v.createdAt, fileName: v.fileName, current },
    versions,
    pages: await Promise.all(pages.map(async (p) => ({ index: p.index, width: p.width, height: p.height, url: await signedUrl(p.imageKey), thumb: await signedUrl(p.thumbKey) }))),
    comments: await Promise.all(comments.map(async (c) => {
      const origin = origins.find((o) => o.id === c.carriedFromId);
      return {
        id: c.id, number: c.number, page: c.pageIndex, x: c.x, y: c.y, w: c.w, h: c.h, body: c.body, status: c.status, discardReason: c.discardReason,
        carried: Boolean(c.carriedAt), origin: origin ? { version: origin.version.number, number: origin.number } : null,
        author: c.authorName, fromTeam: !c.reviewerId, mine: mine(c), createdAt: c.createdAt, assignee: member ? c.assignee : null,
        attachments: await Promise.all(c.attachments.map(attach)),
        replies: await Promise.all(c.replies.map(async (r) => ({ id: r.id, body: r.body, author: r.authorName, fromTeam: !r.reviewerId, mine: mine(r), createdAt: r.createdAt, attachments: await Promise.all(r.attachments.map(attach)) }))),
      };
    })),
    decisions: decisions.map((d) => ({ id: d.id, type: d.type, name: d.name, note: d.note, createdAt: d.createdAt, code: d.code, receipt: Boolean(d.receiptKey) })),
    team: people.map(({ id, name }) => ({ id, name })),
  };
}
export type Review = Awaited<ReturnType<typeof getReview>>;

async function prepareAttachment(db: Db, studioId: string, upload: Upload | null | undefined) {
  if (!upload) return null;
  await assertUploadsAllowed(db, studioId);
  if (upload.file.length > MAX_ATTACHMENT_BYTES) throw new UserError('O anexo pode ter até 5 MB.');
  const kind = sniff(upload.file);
  if (!kind) throw new UserError('Anexo não aceito. Envie PNG, JPG, WebP ou PDF.');
  const name = upload.fileName.replace(/[\u0000-\u001f\\/]/g, '').slice(-120) || 'anexo';
  if (kind === 'pdf') return { body: upload.file, mime: MIME.pdf, ext: 'pdf', name: name.replace(/(\.pdf)?$/i, '.pdf') };
  return { body: await cleanSmallImage(upload.file, 2400), mime: MIME.webp, ext: 'webp', name: name.replace(/(\.\w+)?$/, '.webp') };
}
type Prepared = NonNullable<Awaited<ReturnType<typeof prepareAttachment>>>;

async function storeAttachment(tx: Pick<Db, '$executeRaw' | 'studio' | 'attachment'>, a: Prepared, to: { studioId: string; pieceId: string; commentId: string; replyId?: string }) {
  const key = `${pieceDir(to.studioId, to.pieceId)}/anexos/${generateToken(12)}.${a.ext}`;
  await reserveStorage(tx, to.studioId, a.body.length);
  await tx.attachment.create({ data: { studioId: to.studioId, commentId: to.commentId, replyId: to.replyId ?? null, fileName: a.name, mime: a.mime, sizeBytes: a.body.length, key } });
  await putObject(key, a.body, a.mime);
}

const author = (actor: Actor) =>
  actor.kind === 'member'
    ? { authorUserId: actor.userId, reviewerId: null, authorName: actor.name, notifiedAt: new Date() }
    : { authorUserId: null, reviewerId: actor.reviewerId, authorName: actor.name, notifiedAt: null };

async function beforeWriting(db: Db, actor: Actor) {
  if (actor.kind === 'member') assertCan(actor.role, 'work:write');
  else await enforce(db, `comentar:${actor.linkId}:${actor.ip}`, RULES.commentsByReviewer);
}

const commentBody = text(4000, 'Escreva o comentário.');

export async function addComment(db: Db, actor: Actor, versionId: string, input: { body: unknown; anchor: unknown; page: unknown; attachment?: Upload | null }) {
  await beforeWriting(db, actor);
  const body = parse(commentBody, input.body);
  const anchor = parse(anchorSchema, input.anchor);
  const page = parse(z.number().int().min(0), input.page);
  const v = await visibleVersion(db, actor, versionId);
  const file = await prepareAttachment(db, actor.studioId, input.attachment);
  const comment = await guarded(db.$transaction(async (tx) => {
    // Trava a versão: numeração sem repetição e nenhum comentário durante uma aprovação.
    const [row] = await tx.$queryRaw<{ locked_at: Date | null; state: string }[]>`SELECT locked_at, state FROM versions WHERE id = ${v.id} FOR UPDATE`;
    if (row?.locked_at) throw new UserError(LOCKED);
    if (row?.state !== 'READY') throw new UserError('A versão ainda está sendo preparada.');
    if (!(await isCurrent(tx, actor, v))) throw new UserError('Já existe uma versão mais nova. Comente nela.');
    if (!(await tx.page.count({ where: { versionId: v.id, index: page } }))) throw new NotFoundError('Página');
    const last = await tx.comment.aggregate({ where: { versionId: v.id }, _max: { number: true } });
    const c = await tx.comment.create({
      data: { studioId: v.studioId, versionId: v.id, pageIndex: page, number: (last._max.number ?? 0) + 1, x: anchor.x, y: anchor.y, w: anchor.w ?? null, h: anchor.h ?? null, body, ...author(actor) },
    });
    if (file) await storeAttachment(tx, file, { studioId: v.studioId, pieceId: v.pieceId, commentId: c.id });
    return c;
  }));
  await afterWriting(db, actor, v, comment.number, body);
  return { id: comment.id, number: comment.number };
}

export async function addReply(db: Db, actor: Actor, commentId: string, input: { body: unknown; attachment?: Upload | null }) {
  await beforeWriting(db, actor);
  const body = parse(commentBody, input.body);
  const { comment, version } = await visibleComment(db, actor, commentId);
  if (version.lockedAt) throw new UserError(LOCKED);
  if (comment.carriedAt) throw new UserError('Este comentário foi levado para uma versão mais nova. Responda lá.');
  const file = await prepareAttachment(db, actor.studioId, input.attachment);
  await guarded(db.$transaction(async (tx) => {
    const r = await tx.reply.create({ data: { studioId: version.studioId, commentId, body, ...author(actor) } });
    if (file) await storeAttachment(tx, file, { studioId: version.studioId, pieceId: version.pieceId, commentId, replyId: r.id });
  }));
  await afterWriting(db, actor, version, comment.number, body);
}

async function visibleComment(db: Db, actor: Actor, id: string) {
  const comment = await forStudio(db, actor.studioId).comment.findUnique({ where: { id } });
  if (!comment) throw new NotFoundError('Comentário');
  return { comment, version: await visibleVersion(db, actor, comment.versionId).catch(() => { throw new NotFoundError('Comentário'); }) };
}

const updateSchema = z.object({
  status: z.enum(['OPEN', 'RESOLVED', 'DISCARDED']).optional(),
  reason: z.string().optional(),
  assigneeId: z.string().max(40).nullable().optional(),
});

/** Resolver, descartar, reabrir e atribuir: só a equipe. */
export async function updateComment(db: Db, actor: Actor, commentId: string, input: unknown) {
  if (actor.kind !== 'member') throw new ForbiddenError('Só a equipe do estúdio muda a situação dos comentários.');
  assertCan(actor.role, 'work:write');
  const data = parse(updateSchema, input);
  const { comment, version } = await visibleComment(db, actor, commentId);
  if (version.lockedAt) throw new UserError(LOCKED);
  if (comment.carriedAt) throw new UserError('Este comentário foi levado para uma versão mais nova.');
  const reason = data.status === 'DISCARDED' ? parse(z.object({ reason: text(500, 'Explique por que o comentário foi descartado.') }), { reason: data.reason ?? '' }).reason : null;
  if (data.assigneeId && !(await forStudio(db, actor.studioId).membership.count({ where: { userId: data.assigneeId } }))) throw new NotFoundError('Membro');
  await guarded(forStudio(db, actor.studioId).comment.update({
    where: { id: commentId },
    data: { ...(data.status ? { status: data.status, discardReason: reason } : {}), ...(data.assigneeId !== undefined ? { assigneeId: data.assigneeId } : {}) },
  }));
  await notifyPiece(version.pieceId, version.studioId);
}

async function afterWriting(db: Db, actor: Actor, v: { studioId: string; pieceId: string; number: number; piece: { name: string } }, number: number, body: string) {
  await notifyPiece(v.pieceId, v.studioId);
  if (actor.kind === 'member') {
    const people = await team(db, v.studioId);
    for (const id of mentionedIds(body, people)) {
      const p = people.find((x) => x.id === id)!;
      if (id !== actor.userId)
        await sendMail(p.email, { subject: `${actor.name} mencionou você em ${v.piece.name}`, title: `${actor.name} mencionou você`, lines: [`${v.piece.name}, versão ${v.number}, comentário ${number}.`], quote: [{ who: actor.name, text: body }], action: { label: 'Abrir a peça', url: link(`/pecas/${v.pieceId}`) } });
    }
    return;
  }
  // Um aviso por peça e por janela de tempo: todos os comentários da janela vão no mesmo e-mail.
  const w = env.digestWindowMs;
  const slot = Math.floor(Date.now() / w);
  await enqueue('digest', { pieceId: v.pieceId }, { id: `resumo-${v.pieceId}-${slot}`, delay: (slot + 1) * w - Date.now() + 500 });
}
