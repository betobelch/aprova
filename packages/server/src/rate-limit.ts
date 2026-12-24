import type { Db } from '@aprova/db';
import { RateLimitError } from './errors';

export type RateLimitRule = { limit: number; windowSeconds: number };

export const RULES = {
  loginByIp: { limit: 30, windowSeconds: 15 * 60 },
  loginByEmail: { limit: 8, windowSeconds: 15 * 60 },
  signupByIp: { limit: 5, windowSeconds: 60 * 60 },
  emailByAddress: { limit: 3, windowSeconds: 60 * 60 },
  invitesByStudio: { limit: 30, windowSeconds: 24 * 60 * 60 },
  linkPassword: { limit: 6, windowSeconds: 15 * 60 },
  linkPasswordTotal: { limit: 60, windowSeconds: 60 * 60 },
  linkEnterByIp: { limit: 20, windowSeconds: 60 * 60 },
  commentsByReviewer: { limit: 60, windowSeconds: 10 * 60 },
  demoByIp: { limit: 10, windowSeconds: 60 * 60 },
  demoTotal: { limit: 300, windowSeconds: 60 * 60 },
  uploadsByStudio: { limit: 120, windowSeconds: 60 * 60 },
} satisfies Record<string, RateLimitRule>;

/**
 * Janela fixa guardada no Postgres. Um único UPSERT incrementa e devolve o contador,
 * então duas requisições simultâneas nunca leem o mesmo valor.
 */
export async function hit(db: Db, key: string, rule: RateLimitRule): Promise<{ ok: boolean; retryAfter: number; count: number }> {
  const rows = await db.$queryRaw<Array<{ count: number; reset_at: Date }>>`
    INSERT INTO rate_limit_buckets (key, count, reset_at)
    VALUES (${key}, 1, now() + make_interval(secs => ${rule.windowSeconds}))
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limit_buckets.reset_at <= now() THEN 1 ELSE rate_limit_buckets.count + 1 END,
      reset_at = CASE WHEN rate_limit_buckets.reset_at <= now()
        THEN now() + make_interval(secs => ${rule.windowSeconds}) ELSE rate_limit_buckets.reset_at END
    RETURNING count, reset_at`;
  const row = rows[0]!;
  const retryAfter = Math.max(0, Math.ceil((row.reset_at.getTime() - Date.now()) / 1000));
  return { ok: row.count <= rule.limit, retryAfter, count: row.count };
}

export async function enforce(db: Db, key: string, rule: RateLimitRule): Promise<void> {
  const result = await hit(db, key, rule);
  if (!result.ok) throw new RateLimitError(result.retryAfter);
}

export async function reset(db: Db, key: string): Promise<void> {
  await db.rateLimitBucket.deleteMany({ where: { key } });
}
