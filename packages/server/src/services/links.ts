import { forStudio, type Db } from '@aprova/db';
import { assertCan } from '@aprova/core';
import { z } from 'zod';
import type { Ctx } from '../context';
import { generateToken, seal, sha256, unseal } from '../crypto';
import { link } from '../emails';
import { NotFoundError, UserError } from '../errors';
import { burnPasswordCheck, hashPassword, verifyPassword } from '../password';
import { notifyPiece } from '../queue';
import { RULES, enforce } from '../rate-limit';
import { emailSchema, nameField, parse } from '../validation';

export type Meta = { ip: string; userAgent?: string | null };
export type ReviewerActor = { kind: 'reviewer'; studioId: string; projectId: string; linkId: string; reviewerId: string; name: string; email: string } & Meta;
export type MemberActor = { kind: 'member' } & Ctx;
export type Actor = ReviewerActor | MemberActor;

export const linkUrl = (l: { tokenCipher: string }) => link(`/r/${unseal(l.tokenCipher)}`);
export const linkState = (l: { revokedAt: Date | null; expiresAt: Date | null }): 'active' | 'revoked' | 'expired' =>
  l.revokedAt ? 'revoked' : l.expiresAt && l.expiresAt <= new Date() ? 'expired' : 'active';

const linkSchema = z.object({
  password: z.string().max(128).optional().transform((v) => v || null).pipe(z.string().min(6, 'A senha do link precisa ter pelo menos 6 caracteres.').nullable()),
  /** AAAA-MM-DD: vale até o fim desse dia no horário de Brasília. */
  expiresOn: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Data inválida.').optional()
    .transform((v) => (v ? new Date(`${v}T23:59:59-03:00`) : null))
    .refine((d) => !d || d.getTime() > Date.now(), 'Escolha uma data a partir de hoje.'),
});

export async function createLink(db: Db, ctx: Ctx, projectId: string, input: unknown = {}) {
  assertCan(ctx.role, 'work:write');
  const data = parse(linkSchema, input);
  const scoped = forStudio(db, ctx.studioId);
  if (!(await scoped.project.findUnique({ where: { id: projectId } }))) throw new NotFoundError('Projeto');
  const token = generateToken();
  const row = await scoped.shareLink.create({
    data: { studioId: ctx.studioId, projectId, tokenHash: sha256(token), tokenCipher: seal(token), passwordHash: data.password ? await hashPassword(data.password) : null, expiresAt: data.expiresOn },
  });
  return { ...row, url: linkUrl(row) };
}

export async function listLinks(db: Db, ctx: Ctx, projectId: string) {
  assertCan(ctx.role, 'work:write');
  const rows = await forStudio(db, ctx.studioId).shareLink.findMany({
    where: { projectId }, orderBy: { createdAt: 'desc' }, include: { accesses: { orderBy: { createdAt: 'desc' }, take: 20 }, _count: { select: { reviewers: true } } },
  });
  return rows.map((l) => ({ id: l.id, state: linkState(l), url: linkState(l) === 'active' ? linkUrl(l) : null, hasPassword: Boolean(l.passwordHash), expiresAt: l.expiresAt, createdAt: l.createdAt, reviewers: l._count.reviewers, accesses: l.accesses }));
}

export async function revokeLink(db: Db, ctx: Ctx, id: string) {
  assertCan(ctx.role, 'work:write');
  const scoped = forStudio(db, ctx.studioId);
  const { count } = await scoped.shareLink.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date() } });
  if (!count) throw new NotFoundError('Link');
  // Telas abertas do cliente recarregam e param de mostrar o conteúdo.
  const row = await scoped.shareLink.findUniqueOrThrow({ where: { id }, include: { project: { include: { pieces: { select: { id: true } } } } } });
  for (const p of row.project.pieces) await notifyPiece(p.id, ctx.studioId);
}

/** Link válido ou null. Inexistente, revogado e vencido são indistinguíveis para quem está de fora. */
export async function findLink(db: Db, token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const l = await db.shareLink.findUnique({ where: { tokenHash: sha256(token) }, include: { project: { include: { client: true } } } });
  return l && linkState(l) === 'active' ? l : null;
}

const log = (db: Db, l: { id: string; studioId: string }, event: string, meta: Meta, who?: string) =>
  db.linkAccess.create({ data: { studioId: l.studioId, linkId: l.id, event, who: who ?? null, ip: meta.ip, userAgent: meta.userAgent?.slice(0, 300) ?? null } });

const enterSchema = z.object({ name: nameField('Informe seu nome.'), email: emailSchema });

/** Primeira visita: nome, e-mail e, se houver, a senha do link. Devolve o token da sessão do cliente. */
export async function enterLink(db: Db, token: string, input: { name: unknown; email: unknown; password?: string }, meta: Meta) {
  const l = await findLink(db, token);
  if (!l) throw new NotFoundError('Link');
  const data = parse(enterSchema, input);
  await enforce(db, `link:ip:${meta.ip}`, RULES.linkEnterByIp);
  if (l.passwordHash) {
    await enforce(db, `link:senha:${l.id}:${meta.ip}`, RULES.linkPassword);
    await enforce(db, `link:senha:${l.id}`, RULES.linkPasswordTotal);
    if (!input.password) await burnPasswordCheck('');
    if (!input.password || !(await verifyPassword(l.passwordHash, input.password))) {
      await log(db, l, 'SENHA_INCORRETA', meta, data.email);
      throw new UserError('Confira os campos destacados.', { password: 'Senha incorreta.' });
    }
  }
  // Na demonstração, um endereço de verdade não é guardado nem recebe e-mail.
  const demo = await db.studio.count({ where: { id: l.studioId, demoExpiresAt: { not: null } } });
  if (demo) data.email = 'visitante@demonstracao.invalid';
  const session = generateToken();
  const r = await db.reviewer.create({ data: { studioId: l.studioId, linkId: l.id, name: data.name, email: data.email, sessionHash: sha256(session), lastSeenAt: new Date() } });
  await log(db, l, 'ENTRADA', meta, data.email);
  return { session, linkId: l.id, reviewerId: r.id };
}

const VISIT_GAP = 30 * 60 * 1000;

export async function resolveReviewer(db: Db, token: string, session: string | undefined, meta: Meta): Promise<{ link: NonNullable<Awaited<ReturnType<typeof findLink>>>; actor: ReviewerActor | null } | null> {
  const l = await findLink(db, token);
  if (!l) return null;
  const r = session && session.length < 100 ? await db.reviewer.findUnique({ where: { sessionHash: sha256(session) } }) : null;
  if (!r || r.linkId !== l.id) return { link: l, actor: null };
  if (!r.lastSeenAt || Date.now() - r.lastSeenAt.getTime() > VISIT_GAP) {
    await log(db, l, 'VISITA', meta, r.email);
    await db.reviewer.update({ where: { id: r.id }, data: { lastSeenAt: new Date() } });
  }
  return { link: l, actor: { kind: 'reviewer', studioId: l.studioId, projectId: l.projectId, linkId: l.id, reviewerId: r.id, name: r.name, email: r.email, ...meta } };
}

export async function toggleNotify(db: Db, actor: ReviewerActor, notify: boolean) {
  await db.reviewer.updateMany({ where: { studioId: actor.studioId, linkId: actor.linkId, email: actor.email }, data: { notify } });
}
