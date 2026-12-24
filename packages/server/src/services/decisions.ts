import { forStudio, type Db } from '@aprova/db';
import { dateTime } from '@aprova/core';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { link, sendMail } from '../emails';
import { NotFoundError, UserError } from '../errors';
import { enqueue, notifyPiece } from '../queue';
import { signedUrl } from '../storage';
import { optionalText, parse } from '../validation';
import type { Actor, ReviewerActor } from './links';
import { emitWebhook } from './webhooks';

const ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
export const newCode = () => 'AP-' + Array.from({ length: 12 }, (_, i) => (i && i % 4 === 0 ? '-' : '') + ALPHABET[randomInt(ALPHABET.length)]).join('');

/** O cliente aprova ou pede ajustes. Aprovar trava a versão na mesma transação que grava o registro. */
export async function decide(db: Db, actor: ReviewerActor, versionId: string, input: unknown) {
  const data = parse(z.object({ type: z.enum(['APPROVED', 'CHANGES_REQUESTED']), note: optionalText(1000) }), input);
  const v = await forStudio(db, actor.studioId).version.findFirst({ where: { id: versionId, publishedAt: { not: null }, piece: { projectId: actor.projectId } }, include: { piece: true } });
  if (!v) throw new NotFoundError('Versão');
  const decision = await db.$transaction(async (tx) => {
    // Mesma ordem de travas do envio de versão (peça, depois versão).
    await tx.$queryRaw`SELECT id FROM pieces WHERE id = ${v.pieceId} FOR UPDATE`;
    const [row] = await tx.$queryRaw<{ locked_at: Date | null }[]>`SELECT locked_at FROM versions WHERE id = ${v.id} FOR UPDATE`;
    if (row?.locked_at) throw new UserError('Esta versão já foi aprovada.');
    if (await tx.version.count({ where: { pieceId: v.pieceId, number: { gt: v.number }, publishedAt: { not: null } } })) throw new UserError('Já existe uma versão mais nova. Revise a mais recente.');
    const d = await tx.decision.create({
      data: { studioId: v.studioId, versionId: v.id, type: data.type, name: actor.name, email: actor.email, ip: actor.ip, userAgent: actor.userAgent?.slice(0, 300) ?? null, note: data.note, fileSha256: v.sha256, code: newCode() },
    });
    if (data.type === 'APPROVED') await tx.version.update({ where: { id: v.id }, data: { lockedAt: d.createdAt } });
    // Se a equipe já começou a próxima versão, a peça continua "em andamento".
    const newer = await tx.version.count({ where: { pieceId: v.pieceId, number: { gt: v.number }, state: { not: 'FAILED' } } });
    if (!newer) await tx.piece.update({ where: { id: v.pieceId }, data: { status: data.type } });
    return d;
  });
  await notifyPiece(v.pieceId, v.studioId);
  const text = data.type === 'APPROVED' ? `Versão ${v.number} de ${v.piece.name} aprovada por ${actor.name} em ${dateTime(decision.createdAt)}.` : `${actor.name} pediu ajustes na versão ${v.number} de ${v.piece.name}.`;
  await emitWebhook(db, v.studioId, data.type === 'APPROVED' ? 'version.approved' : 'version.changes_requested', { text, url: link(`/pecas/${v.pieceId}`), data: { pieceId: v.pieceId, piece: v.piece.name, version: v.number, by: actor.name, note: data.note, code: decision.code } });
  if (data.type === 'APPROVED') await enqueue('receipt', { decisionId: decision.id }, { id: `comprovante-${decision.id}` });
  else
    for (const email of await teamEmails(db, v.studioId))
      await sendMail(email, { subject: `${v.piece.name}: ajustes pedidos na versão ${v.number}`, title: text, lines: [], ...(data.note ? { quote: [{ who: actor.name, text: data.note }] } : {}), action: { label: 'Ver comentários', url: link(`/pecas/${v.pieceId}`) } });
  return { id: decision.id, code: decision.code, createdAt: decision.createdAt };
}

export const teamEmails = (db: Db, studioId: string) =>
  db.membership.findMany({ where: { studioId, role: { not: 'VIEWER' } }, select: { user: { select: { email: true } } } }).then((l) => l.map((m) => m.user.email));

export const receiptName = (piece: string, n: number) => `Aprovação ${piece.replace(/[\\/:*?"<>|]/g, ' ')} v${n}.pdf`;

export async function receiptUrl(db: Db, actor: Actor, decisionId: string): Promise<string> {
  const d = await forStudio(db, actor.studioId).decision.findFirst({
    where: { id: decisionId, ...(actor.kind === 'reviewer' ? { version: { piece: { projectId: actor.projectId } } } : {}) }, include: { version: { include: { piece: true } } },
  });
  if (!d?.receiptKey) throw new NotFoundError('Comprovante');
  return signedUrl(d.receiptKey, receiptName(d.version.piece.name, d.version.number));
}

/** O que o cliente vê ao abrir o link: peças com a versão enviada mais recente. */
export async function reviewerPieces(db: Db, actor: ReviewerActor) {
  const pieces = await forStudio(db, actor.studioId).piece.findMany({
    where: { projectId: actor.projectId, versions: { some: { publishedAt: { not: null } } } }, orderBy: { createdAt: 'asc' },
    include: { versions: { where: { publishedAt: { not: null } }, orderBy: { number: 'desc' }, take: 1, include: { pages: { where: { index: 0 } }, decisions: { orderBy: { createdAt: 'desc' }, take: 1 } } } },
  });
  return Promise.all(pieces.map(async (p) => {
    const v = p.versions[0]!;
    return { id: p.id, name: p.name, versionId: v.id, number: v.number, sentAt: v.publishedAt!, decision: v.decisions[0]?.type ?? null, thumb: v.pages[0] ? await signedUrl(v.pages[0].thumbKey) : null };
  }));
}
