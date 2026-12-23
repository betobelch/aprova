import type { Db } from '@aprova/db';
import { resolveAccess, type Access, type Role } from '@aprova/core';
import { UserError } from './errors';

/** Quem está agindo e em nome de qual estúdio. Toda função de serviço recebe isto. */
export type Ctx = { userId: string; studioId: string; role: Role; name: string };

export async function resolveContext(db: Db, userId: string, preferred?: string | null): Promise<Ctx | null> {
  const include = { user: { select: { name: true } } };
  const m =
    (preferred && (await db.membership.findUnique({ where: { studioId_userId: { studioId: preferred, userId } }, include }))) ||
    (await db.membership.findFirst({ where: { userId }, orderBy: { createdAt: 'asc' }, include }));
  return m ? { userId, studioId: m.studioId, role: m.role, name: m.user.name } : null;
}

export async function studioAccess(db: Pick<Db, 'studio'>, studioId: string): Promise<Access> {
  return resolveAccess(await db.studio.findUniqueOrThrow({ where: { id: studioId } }));
}

const REASONS = {
  'trial-ended': 'O período de teste terminou. Escolha um plano para continuar criando e enviando.',
  payment: 'O pagamento está pendente há mais de 7 dias. Regularize para continuar criando e enviando.',
  canceled: 'A assinatura foi encerrada. Escolha um plano para continuar criando e enviando.',
} as const;

export async function assertWritable(db: Pick<Db, 'studio'>, studioId: string): Promise<Access> {
  const access = await studioAccess(db, studioId);
  if (!access.writable) throw new UserError(REASONS[access.reason!]);
  return access;
}
export const accessReason = (a: Access): string | null => (a.reason ? REASONS[a.reason] : null);
