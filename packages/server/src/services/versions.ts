import { forStudio, type Db } from '@aprova/db';
import { assertCan, MAX_ARTWORK_BYTES, sniff } from '@aprova/core';
import { assertWritable, type Ctx } from '../context';
import { sha256 } from '../crypto';
import { link, sendMail } from '../emails';
import { NotFoundError, UserError } from '../errors';
import { enqueue, notifyPiece } from '../queue';
import { RULES, enforce } from '../rate-limit';
import { deleteKeys, putObject } from '../storage';
import { optionalText, parse } from '../validation';
import { assertUploadsAllowed } from './demo';
import { linkUrl } from './links';
import { emitWebhook } from './webhooks';

export const pieceDir = (studioId: string, pieceId: string) => `studios/${studioId}/pecas/${pieceId}`;
export const rawKey = (v: { studioId: string; pieceId: string; id: string }) => `${pieceDir(v.studioId, v.pieceId)}/bruto/${v.id}`;

/** Soma à cota só se couber: uma única instrução, sem janela para dois envios passarem juntos. */
export async function reserveStorage(tx: Pick<Db, '$executeRaw' | 'studio'>, studioId: string, size: number): Promise<void> {
  const { plan } = await assertWritable(tx, studioId);
  const ok = await tx.$executeRaw`UPDATE studios SET storage_bytes = storage_bytes + ${size}::bigint WHERE id = ${studioId} AND storage_bytes + ${size}::bigint <= ${BigInt(plan.storageBytes)}`;
  if (!ok) throw new UserError(`O armazenamento do plano ${plan.name} acabou. Exclua projetos antigos ou mude de plano.`);
}

export async function createVersion(db: Db, ctx: Ctx, pieceId: string, input: { file: Buffer; fileName: string; note?: string; carryOpen: boolean }) {
  assertCan(ctx.role, 'work:write');
  await assertUploadsAllowed(db, ctx.studioId);
  const note = parse(optionalText(500), input.note);
  if (input.file.length > MAX_ARTWORK_BYTES) throw new UserError('O arquivo passa de 50 MB.');
  if (!sniff(input.file)) throw new UserError('Formato não aceito. Envie PNG, JPG, WebP ou PDF.');
  await enforce(db, `upload:${ctx.studioId}`, RULES.uploadsByStudio);
  const size = input.file.length;
  const version = await db.$transaction(async (tx) => {
    const [piece] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM pieces WHERE id = ${pieceId} AND studio_id = ${ctx.studioId} FOR UPDATE`;
    if (!piece) throw new NotFoundError('Peça');
    const { project } = await tx.piece.findUniqueOrThrow({ where: { id: pieceId }, include: { project: true } });
    if (project.archivedAt) throw new UserError('Este projeto está arquivado. Reative para enviar versões.');
    await reserveStorage(tx, ctx.studioId, size);
    const last = await tx.version.findFirst({ where: { pieceId }, orderBy: { number: 'desc' } });
    if (last?.state === 'PROCESSING') throw new UserError('A versão anterior ainda está sendo preparada. Aguarde alguns segundos.');
    const v = await tx.version.create({
      data: {
        studioId: ctx.studioId, pieceId, number: (last?.number ?? 0) + 1, note, carryOpen: input.carryOpen,
        fileName: input.fileName.replace(/[\u0000-\u001f\\/]/g, '').slice(-120) || 'arquivo', sha256: sha256(input.file), sizeBytes: size, storedBytes: size, uploadedById: ctx.userId,
      },
    });
    await tx.piece.update({ where: { id: pieceId }, data: { status: 'IN_PROGRESS' } });
    return v;
  });
  try {
    await putObject(rawKey(version), input.file, 'application/octet-stream');
    await enqueue('process-version', { versionId: version.id }, { id: `versao-${version.id}` });
  } catch (e) {
    await failVersion(db, version.id, 'O envio não foi concluído. Tente de novo.');
    throw e;
  }
  await notifyPiece(pieceId, ctx.studioId);
  return version;
}

export async function failVersion(db: Db, id: string, error: string) {
  const failed = await db.$transaction(async (tx) => {
    const v = await tx.version.findUnique({ where: { id } });
    if (!v || v.state !== 'PROCESSING') return null;
    await tx.page.deleteMany({ where: { versionId: id } });
    await tx.version.update({ where: { id }, data: { state: 'FAILED', error, storedBytes: 0 } });
    await tx.$executeRaw`UPDATE studios SET storage_bytes = GREATEST(0, storage_bytes - ${v.storedBytes}) WHERE id = ${v.studioId}`;
    return v;
  });
  if (failed) {
    await deleteKeys([rawKey(failed)]).catch(() => {});
    await notifyPiece(failed.pieceId, failed.studioId);
  }
}

/** Mostra a versão ao cliente e avisa por e-mail quem já entrou pelo link. */
export async function publishVersion(db: Db, ctx: Ctx, versionId: string): Promise<{ notified: number }> {
  assertCan(ctx.role, 'work:write');
  await assertWritable(db, ctx.studioId);
  const scoped = forStudio(db, ctx.studioId);
  const v = await scoped.version.findUnique({ where: { id: versionId }, include: { piece: { include: { project: { include: { links: true } } } } } });
  if (!v) throw new NotFoundError('Versão');
  if (v.state !== 'READY') throw new UserError('A versão ainda não está pronta.');
  const { count } = await db.version.updateMany({ where: { id: v.id, studioId: ctx.studioId, publishedAt: null }, data: { publishedAt: new Date() } });
  if (!count) return { notified: 0 };
  await scoped.piece.update({ where: { id: v.pieceId }, data: { status: 'WAITING_CLIENT' } });

  const studio = await db.studio.findUniqueOrThrow({ where: { id: ctx.studioId } });
  const active = v.piece.project.links.filter((l) => !l.revokedAt && (!l.expiresAt || l.expiresAt > new Date()));
  const reviewers = await scoped.reviewer.findMany({ where: { linkId: { in: active.map((l) => l.id) }, notify: true }, orderBy: { createdAt: 'desc' }, distinct: ['email'] });
  for (const r of reviewers) {
    const l = active.find((x) => x.id === r.linkId)!;
    await sendMail(r.email, {
      subject: `${v.piece.name}: versão ${v.number} para revisar`, title: `A versão ${v.number} de ${v.piece.name} está pronta para revisar`,
      lines: [`Olá, ${r.name}. ${studio.name} enviou uma nova versão.`, ...(v.note ? [v.note] : []), 'Abra para comentar na imagem, pedir ajustes ou aprovar.'],
      action: { label: 'Ver a versão', url: `${linkUrl(l)}/${v.pieceId}` }, foot: `Você recebe este aviso porque participa da revisão deste projeto. Para parar, abra o link e use "Parar avisos por e-mail".`,
    }, { id: `nova-${v.id}-${r.id}` });
  }
  await emitWebhook(db, ctx.studioId, 'version.published', { text: `Versão ${v.number} de ${v.piece.name} enviada ao cliente.`, url: link(`/pecas/${v.pieceId}`), data: { pieceId: v.pieceId, piece: v.piece.name, version: v.number } });
  await notifyPiece(v.pieceId, ctx.studioId);
  return { notified: reviewers.length };
}
