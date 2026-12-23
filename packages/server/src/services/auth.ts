import type { Db } from '@aprova/db';
import { TRIAL_DAYS } from '@aprova/core';
import { generateToken, sha256 } from '../crypto';
import { link, sendMail } from '../emails';
import { UserError } from '../errors';
import { burnPasswordCheck, hashPassword, verifyPassword } from '../password';
import { RULES, enforce, reset } from '../rate-limit';
import { invalidateUserSessions } from '../session';
import { emailSchema, loginSchema, parse, passwordSchema, signupSchema } from '../validation';

const HOUR = 3600_000;

async function issueToken(db: Db, userId: string, purpose: 'VERIFY_EMAIL' | 'RESET_PASSWORD', ttlMs: number) {
  const token = generateToken();
  await db.emailToken.create({ data: { id: sha256(token), userId, purpose, expiresAt: new Date(Date.now() + ttlMs) } });
  return token;
}

/** Usa o token uma única vez, mesmo com dois cliques simultâneos. */
async function consumeToken(db: Db, token: string, purpose: 'VERIFY_EMAIL' | 'RESET_PASSWORD'): Promise<string> {
  const id = sha256(token);
  const { count } = await db.emailToken.updateMany({ where: { id, purpose, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
  if (count === 0) throw new UserError('Este link é inválido ou expirou. Peça um novo.');
  return (await db.emailToken.findUniqueOrThrow({ where: { id } })).userId;
}

async function sendVerification(db: Db, user: { id: string; email: string; name: string }) {
  const token = await issueToken(db, user.id, 'VERIFY_EMAIL', 24 * HOUR);
  await sendMail(user.email, {
    subject: 'Confirme seu e-mail no Aprova', title: 'Confirme seu e-mail',
    lines: [`Olá, ${user.name}. Falta só confirmar este endereço para começar a enviar layouts.`],
    action: { label: 'Confirmar e-mail', url: link(`/verificar-email?token=${token}`) }, foot: 'O link vale por 24 horas. Se não foi você, ignore esta mensagem.',
  });
}

/** Se o e-mail já existe, a resposta na tela é a mesma e o dono do endereço recebe um aviso. */
export async function signup(db: Db, input: unknown, meta: { ip: string }): Promise<{ email: string }> {
  await enforce(db, `signup:ip:${meta.ip}`, RULES.signupByIp);
  const data = parse(signupSchema, input);
  const passwordHash = await hashPassword(data.password);
  if (await db.user.findUnique({ where: { email: data.email } })) {
    await enforce(db, `email:${data.email}`, RULES.emailByAddress);
    await sendMail(data.email, {
      subject: 'Você já tem conta no Aprova', title: 'Este e-mail já tem conta',
      lines: ['Alguém tentou criar uma conta com este endereço. Se foi você, entre com sua senha ou crie uma nova.'],
      action: { label: 'Entrar', url: link('/entrar') },
    });
    return { email: data.email };
  }
  const user = await db.user.create({
    data: {
      email: data.email, name: data.name, passwordHash,
      memberships: { create: { role: 'OWNER', studio: { create: { name: data.studioName, trialEndsAt: new Date(Date.now() + TRIAL_DAYS * 24 * HOUR) } } } },
    },
  });
  await sendVerification(db, user);
  return { email: user.email };
}

export async function verifyEmail(db: Db, token: string): Promise<{ userId: string }> {
  const userId = await consumeToken(db, token, 'VERIFY_EMAIL');
  await db.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
  return { userId };
}

export async function login(db: Db, input: unknown, meta: { ip: string }): Promise<{ userId: string }> {
  const data = parse(loginSchema, input);
  await enforce(db, `login:ip:${meta.ip}`, RULES.loginByIp);
  await enforce(db, `login:email:${data.email}`, RULES.loginByEmail);
  const user = await db.user.findUnique({ where: { email: data.email } });
  if (!user) await burnPasswordCheck(data.password);
  if (!user || !(await verifyPassword(user.passwordHash, data.password))) throw new UserError('E-mail ou senha incorretos.');
  if (!user.emailVerifiedAt) {
    await enforce(db, `email:${user.email}`, RULES.emailByAddress);
    await sendVerification(db, user);
    throw new UserError('Confirme seu e-mail antes de entrar. Enviamos um novo link agora.');
  }
  await reset(db, `login:email:${data.email}`);
  return { userId: user.id };
}

export async function requestPasswordReset(db: Db, emailInput: unknown): Promise<void> {
  const email = parse(emailSchema, emailInput);
  await enforce(db, `email:${email}`, RULES.emailByAddress);
  const user = await db.user.findUnique({ where: { email } });
  if (!user) return; // mesma resposta para e-mails sem conta
  const token = await issueToken(db, user.id, 'RESET_PASSWORD', HOUR);
  await sendMail(email, {
    subject: 'Nova senha no Aprova', title: 'Crie uma nova senha', lines: ['Recebemos um pedido para trocar sua senha.'],
    action: { label: 'Criar nova senha', url: link(`/nova-senha?token=${token}`) }, foot: 'O link vale por 1 hora. Se não foi você, ignore esta mensagem.',
  });
}

export async function resetPassword(db: Db, token: string, passwordInput: unknown): Promise<{ userId: string }> {
  const password = parse(passwordSchema, passwordInput);
  const passwordHash = await hashPassword(password);
  const userId = await consumeToken(db, token, 'RESET_PASSWORD');
  // Quem recebeu o link provou ter acesso ao e-mail: vale como confirmação.
  await db.user.update({ where: { id: userId }, data: { passwordHash, emailVerifiedAt: new Date() } });
  await invalidateUserSessions(db, userId);
  return { userId };
}
