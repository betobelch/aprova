import { Redis } from 'ioredis';
import { env } from './env';

type Listener = () => void;
type Hub = { redis: Redis; listeners: Map<string, Set<Listener>> };
const g = globalThis as unknown as { __aprovaHub?: Hub };

/** Uma conexão Redis por processo, dividida por todas as telas abertas. */
function hub(): Hub {
  if (!g.__aprovaHub) {
    const listeners = new Map<string, Set<Listener>>();
    const redis = new Redis(env.redisUrl, { maxRetriesPerRequest: null });
    redis.on('message', (ch: string) => listeners.get(ch)?.forEach((fn) => fn()));
    redis.on('error', (e) => console.error('[tempo real]', e.message));
    g.__aprovaHub = { redis, listeners };
  }
  return g.__aprovaHub;
}

/** Canal: ver pieceChannel e studioChannel em queue.ts. */
export async function subscribe(ch: string, fn: Listener): Promise<() => void> {
  const { redis, listeners } = hub();
  let set = listeners.get(ch);
  if (!set) listeners.set(ch, (set = new Set()));
  set.add(fn);
  await redis.subscribe(ch);
  return () => {
    set.delete(fn);
    if (set.size === 0 && listeners.get(ch) === set) {
      listeners.delete(ch);
      redis.unsubscribe(ch).catch(() => {});
    }
  };
}
