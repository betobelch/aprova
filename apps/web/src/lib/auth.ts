import { cookies, headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { getDb } from '@aprova/db';
import { createSession, env, invalidateSession, NotFoundError, resolveContext, resolveReviewer, SESSION_COOKIE, SESSION_TTL_MS, validateSession, type Actor, type Meta } from '@aprova/server';

export const db = getDb();

/**
 * IP de quem acessa. Cada proxy confiável acrescenta um endereço ao fim de X-Forwarded-For, então
 * contamos a partir do fim: o começo da lista pode ter sido inventado por quem fez o pedido.
 */
export async function requestMeta(): Promise<Meta> {
  const h = await headers();
  const chain = (h.get('x-forwarded-for') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const ip = chain[Math.max(0, chain.length - env.proxyHops)] ?? '0.0.0.0';
  return { ip: ip.replace(/^::ffff:/, '').slice(0, 64), userAgent: h.get('user-agent') };
}

const cookieOptions = (maxAge: number) => ({ httpOnly: true, sameSite: 'lax' as const, secure: env.secureCookies, path: '/', maxAge });

export const getSession = cache(async () => validateSession(db, (await cookies()).get(SESSION_COOKIE)?.value));

export async function startSession(userId: string, studioId: string | null = null) {
  const { token } = await createSession(db, userId, studioId, await requestMeta());
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions(SESSION_TTL_MS / 1000));
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await invalidateSession(db, token);
  jar.delete(SESSION_COOKIE);
}

export const getContext = cache(async () => {
  const s = await getSession();
  return s ? resolveContext(db, s.user.id, s.session.studioId) : null;
});

export const requireContext = cache(async () => {
  const s = await getSession();
  if (!s) redirect('/entrar');
  const ctx = await getContext();
  if (!ctx) redirect('/sem-estudio');
  const studio = await db.studio.findUniqueOrThrow({ where: { id: ctx.studioId } });
  return { ctx, user: s.user, studio };
});

export async function requireSuperAdmin() {
  const s = await getSession();
  // 404, e não "sem permissão": a existência do painel não é da conta de ninguém.
  if (!s?.user.isSuperAdmin) notFound();
}

const reviewerCookie = (linkId: string) => `aprova_cliente_${linkId}`;

export async function startReviewer(linkId: string, session: string) {
  (await cookies()).set(reviewerCookie(linkId), session, cookieOptions(180 * 24 * 3600));
}

/** Link + cliente já identificado (ou null, se ainda precisa informar nome e e-mail). */
export const getReviewer = cache(async (token: string) => {
  const jar = await cookies();
  const meta = await requestMeta();
  const first = await resolveReviewer(db, token, undefined, meta);
  if (!first) return null;
  const session = jar.get(reviewerCookie(first.link.id))?.value;
  return session ? resolveReviewer(db, token, session, meta) : first;
});

/** Quem está chamando a API: cliente (quando vem ?link=) ou membro do estúdio. */
export async function getActor(linkToken: string | null): Promise<Actor | null> {
  if (linkToken) return (await getReviewer(linkToken))?.actor ?? null;
  const ctx = await getContext();
  return ctx ? { kind: 'member', ...ctx } : null;
}

/** "Não encontrado" (inclusive de outro estúdio) vira página 404. */
export async function or404<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
}
