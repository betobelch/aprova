import type { Db } from '@aprova/db';
import { generateToken, sha256 } from './crypto';

export const SESSION_COOKIE = 'aprova_sessao';
const DAY = 24 * 60 * 60 * 1000;
export const SESSION_TTL_MS = 30 * DAY;
const RENEW_BEFORE_MS = 15 * DAY;

export type SessionMeta = { ip?: string | null; userAgent?: string | null };

export async function createSession(db: Db, userId: string, studioId: string | null, meta: SessionMeta = {}) {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.session.create({
    data: {
      id: sha256(token),
      userId,
      studioId,
      expiresAt,
      ip: meta.ip ?? null,
      userAgent: meta.userAgent?.slice(0, 300) ?? null,
    },
  });
  return { token, expiresAt };
}

/** Confere o token, renova sessões que estão na segunda metade da validade e devolve o usuário. */
export async function validateSession(db: Db, token: string | undefined | null) {
  if (!token || token.length > 100) return null;
  const id = sha256(token);
  const session = await db.session.findUnique({
    where: { id },
    include: { user: { select: { id: true, email: true, name: true, emailVerifiedAt: true, isSuperAdmin: true } } },
  });
  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now()) {
    await db.session.delete({ where: { id } }).catch(() => {});
    return null;
  }
  let renewed = false;
  if (session.expiresAt.getTime() - Date.now() < RENEW_BEFORE_MS) {
    session.expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    await db.session.update({ where: { id }, data: { expiresAt: session.expiresAt } });
    renewed = true;
  }
  return { session, user: session.user, renewed };
}

export async function invalidateSession(db: Db, token: string): Promise<void> {
  await db.session.deleteMany({ where: { id: sha256(token) } });
}

export async function invalidateUserSessions(db: Db, userId: string, exceptSessionId?: string): Promise<void> {
  await db.session.deleteMany({ where: { userId, ...(exceptSessionId ? { NOT: { id: exceptSessionId } } : {}) } });
}

export async function setSessionStudio(db: Db, sessionId: string, studioId: string): Promise<void> {
  await db.session.update({ where: { id: sessionId }, data: { studioId } });
}
