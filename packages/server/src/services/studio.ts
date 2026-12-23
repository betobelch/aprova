import { forStudio, type Db } from '@aprova/db';
import { assertCan, ForbiddenError, MAX_LOGO_BYTES, resolveAccess, ROLE_LABELS, sniff } from '@aprova/core';
import { z } from 'zod';
import { assertWritable, type Ctx } from '../context';
import { generateToken, seal, sha256, unseal } from '../crypto';
import { link, sendMail } from '../emails';
import { NotFoundError, UserError } from '../errors';
import { cleanSmallImage } from '../images';
import { assertWebhookUrl } from '../net-guard';
import { hashPassword, verifyPassword } from '../password';
import { enqueue } from '../queue';
import { RULES, enforce } from '../rate-limit';
import { putObject } from '../storage';
import { inviteSchema, nameField, newMemberSchema, parse } from '../validation';
import { cancelSubscription } from './billing';

// ---- Equipe ----
export const listMembers = (db: Db, ctx: Ctx) =>
  forStudio(db, ctx.studioId).membership.findMany({ orderBy: { createdAt: 'asc' }, include: { user: { select: { id: true, name: true, email: true } } } });

const pending = () => ({ acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } });
export const listInvitations = (db: Db, ctx: Ctx) => forStudio(db, ctx.studioId).invitation.findMany({ where: pending(), orderBy: { createdAt: 'desc' } });

export async function inviteMember(db: Db, ctx: Ctx, input: unknown): Promise<void> {
  assertCan(ctx.role, 'members:manage');
  const { email, role } = parse(inviteSchema, input);
  await enforce(db, `invite:${ctx.studioId}`, RULES.invitesByStudio);
  const token = generateToken();
  const studio = await db.$transaction(async (tx) => {
    // A trava no estúdio evita que dois convites simultâneos passem do limite.
    await tx.$queryRaw`SELECT id FROM studios WHERE id = ${ctx.studioId} FOR UPDATE`;
    const access = await assertWritable(tx, ctx.studioId);
    if (await tx.membership.findFirst({ where: { studioId: ctx.studioId, user: { email } } }))
      throw new UserError('Confira os campos destacados.', { email: 'Esta pessoa já faz parte da equipe.' });
    await tx.invitation.updateMany({ where: { studioId: ctx.studioId, email, ...pending() }, data: { revokedAt: new Date() } });
    const used = (await tx.membership.count({ where: { studioId: ctx.studioId } })) + (await tx.invitation.count({ where: { studioId: ctx.studioId, ...pending() } }));
    if (used >= access.plan.members) throw new UserError(`O plano ${access.plan.name} permite ${access.plan.members} ${access.plan.members === 1 ? 'pessoa' : 'pessoas'} na equipe, contando convites pendentes.`);
    await tx.invitation.create({ data: { studioId: ctx.studioId, email, role, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 7 * 864e5) } });
    return tx.studio.findUniqueOrThrow({ where: { id: ctx.studioId } });
  });
  await sendMail(email, {
    subject: `Convite para a equipe ${studio.name}`, title: `${ctx.name} convidou você para ${studio.name}`,
    lines: [`Seu perfil será ${ROLE_LABELS[role]}.`], action: { label: 'Aceitar convite', url: link(`/convite/${token}`) }, foot: 'O convite vale por 7 dias.',
  });
}

export async function revokeInvitation(db: Db, ctx: Ctx, id: string) {
  assertCan(ctx.role, 'members:manage');
  const { count } = await forStudio(db, ctx.studioId).invitation.updateMany({ where: { id, ...pending() }, data: { revokedAt: new Date() } });
  if (!count) throw new NotFoundError('Convite');
}

async function editableMember(db: Db, ctx: Ctx, id: string) {
  assertCan(ctx.role, 'members:manage');
  const m = await forStudio(db, ctx.studioId).membership.findUnique({ where: { id } });
  if (!m) throw new NotFoundError('Membro');
  if (m.role === 'OWNER') throw new ForbiddenError('O dono do estúdio não pode ser alterado aqui.');
  return m;
}

export async function changeRole(db: Db, ctx: Ctx, id: string, roleInput: unknown) {
  await editableMember(db, ctx, id);
  const role = parse(z.enum(['DESIGNER', 'VIEWER'], { error: 'Escolha um perfil.' }), roleInput);
  await forStudio(db, ctx.studioId).membership.update({ where: { id }, data: { role } });
}

export async function removeMember(db: Db, ctx: Ctx, id: string) {
  const m = await editableMember(db, ctx, id);
  const scoped = forStudio(db, ctx.studioId);
  await scoped.membership.delete({ where: { id } });
  await scoped.comment.updateMany({ where: { assigneeId: m.userId }, data: { assigneeId: null } });
  await db.session.updateMany({ where: { userId: m.userId, studioId: ctx.studioId }, data: { studioId: null } });
}

export async function findInvitation(db: Db, token: string) {
  const inv = await db.invitation.findUnique({ where: { tokenHash: sha256(token) }, include: { studio: { select: { name: true } } } });
  if (!inv || inv.acceptedAt || inv.revokedAt || inv.expiresAt < new Date()) return null;
  const hasAccount = (await db.user.count({ where: { email: inv.email } })) > 0;
  return { ...inv, hasAccount };
}

/** Aceita com a conta já aberta (mesmo e-mail) ou criando a conta: ter recebido o link confirma o e-mail. */
export async function acceptInvitation(db: Db, token: string, as: { userId: string } | { signup: unknown }) {
  const inv = await findInvitation(db, token);
  if (!inv) throw new UserError('Este convite é inválido, expirou ou foi cancelado.');
  let created: { name: string; passwordHash: string } | null = null;
  if ('signup' in as) {
    if (inv.hasAccount) throw new UserError('Já existe uma conta com este e-mail. Entre para aceitar o convite.');
    const data = parse(newMemberSchema, as.signup);
    created = { name: data.name, passwordHash: await hashPassword(data.password) };
  } else if ((await db.user.findUniqueOrThrow({ where: { id: as.userId } })).email !== inv.email) {
    throw new UserError(`Este convite foi enviado para ${inv.email}. Entre com essa conta para aceitar.`);
  }
  return db.$transaction(async (tx) => {
    const { count } = await tx.invitation.updateMany({ where: { id: inv.id, acceptedAt: null, revokedAt: null }, data: { acceptedAt: new Date() } });
    if (!count) throw new UserError('Este convite já foi usado.');
    const userId = 'userId' in as ? as.userId : (await tx.user.create({ data: { ...created!, email: inv.email, emailVerifiedAt: new Date() } })).id;
    await tx.membership.upsert({ where: { studioId_userId: { studioId: inv.studioId, userId } }, create: { studioId: inv.studioId, userId, role: inv.role }, update: {} });
    return { userId, studioId: inv.studioId };
  });
}

// ---- Marca ----
export async function updateStudio(db: Db, ctx: Ctx, input: { name: unknown; brandColor: unknown; logo?: Buffer | null; removeLogo?: boolean }) {
  assertCan(ctx.role, 'studio:manage');
  const name = parse(z.object({ name: nameField('Informe o nome do estúdio.') }), input).name;
  const access = resolveAccess(await db.studio.findUniqueOrThrow({ where: { id: ctx.studioId } }));
  const color = parse(z.object({ brandColor: z.string().trim().transform((v) => v.toUpperCase()).pipe(z.string().regex(/^(#[0-9A-F]{6})?$/, 'Use o formato #RRGGBB.')) }), input).brandColor;
  if (!access.plan.branding && (color || input.logo)) throw new UserError(`O plano ${access.plan.name} não inclui marca própria.`);
  let logoKey: string | undefined;
  if (input.logo) {
    if (input.logo.length > MAX_LOGO_BYTES) throw new UserError('Confira os campos destacados.', { logo: 'O logo pode ter até 2 MB.' });
    const kind = sniff(input.logo);
    if (!kind || kind === 'pdf') throw new UserError('Confira os campos destacados.', { logo: 'Envie PNG, JPG ou WebP.' });
    logoKey = `studios/${ctx.studioId}/marca/${generateToken(8)}.webp`;
    await putObject(logoKey, await cleanSmallImage(input.logo, 480), 'image/webp');
  }
  await db.studio.update({ where: { id: ctx.studioId }, data: { name, brandColor: color || null, ...(logoKey ? { logoKey } : input.removeLogo ? { logoKey: null } : {}) } });
}

// ---- Webhooks de saída ----
export const listWebhooks = (db: Db, ctx: Ctx) => {
  assertCan(ctx.role, 'studio:manage');
  return forStudio(db, ctx.studioId).webhookEndpoint.findMany({ orderBy: { createdAt: 'asc' } }).then((list) =>
    list.map(({ secretCipher, ...w }) => ({ ...w, secret: w.kind === 'GENERIC' ? unseal(secretCipher) : null })));
};

export async function addWebhook(db: Db, ctx: Ctx, input: unknown) {
  assertCan(ctx.role, 'studio:manage');
  const data = parse(z.object({ url: z.string().trim().max(2000), kind: z.enum(['GENERIC', 'SLACK', 'DISCORD']) }), input);
  const url = assertWebhookUrl(data.url).href;
  const scoped = forStudio(db, ctx.studioId);
  if ((await scoped.webhookEndpoint.count()) >= 10) throw new UserError('O limite é de 10 webhooks por estúdio.');
  return scoped.webhookEndpoint.create({ data: { studioId: ctx.studioId, kind: data.kind, url, secretCipher: seal(generateToken()) } });
}

export async function removeWebhook(db: Db, ctx: Ctx, id: string) {
  assertCan(ctx.role, 'studio:manage');
  const { count } = await forStudio(db, ctx.studioId).webhookEndpoint.deleteMany({ where: { id } });
  if (!count) throw new NotFoundError('Webhook');
}

// ---- Exclusão de conta (LGPD) ----
/** Apaga a pessoa. Se ela é dona de um estúdio, apaga o estúdio inteiro, os arquivos e a assinatura. */
export async function deleteAccount(db: Db, userId: string, password: string): Promise<void> {
  await enforce(db, `delete:${userId}`, RULES.loginByEmail);
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, include: { memberships: { where: { role: 'OWNER' }, include: { studio: true } } } });
  if (!(await verifyPassword(user.passwordHash, password))) throw new UserError('Confira os campos destacados.', { password: 'Senha incorreta.' });
  // A cobrança para primeiro: se o provedor falhar, nada é apagado e a pessoa pode tentar de novo.
  for (const { studio } of user.memberships) if (studio.stripeSubscriptionId && studio.status !== 'CANCELED') await cancelSubscription(studio.stripeSubscriptionId);
  await db.$transaction([db.studio.deleteMany({ where: { id: { in: user.memberships.map((m) => m.studioId) } } }), db.user.delete({ where: { id: userId } })]);
  for (const m of user.memberships) await enqueue('purge', { prefix: `studios/${m.studioId}/` });
}
