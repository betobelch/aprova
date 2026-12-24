import { Queue, type ConnectionOptions } from 'bullmq';
import { Redis } from 'ioredis';
import { env } from './env';

export type Jobs = {
  'process-version': { versionId: string };
  receipt: { decisionId: string };
  digest: { pieceId: string };
  email: { to: string; subject: string; text: string; html: string; attachment?: { key: string; fileName: string } };
  webhook: { endpointId: string; event: string; payload: WebhookPayload };
  purge: { prefix: string };
  'purge-demos': object;
};
export type WebhookPayload = { text: string; url: string; data: Record<string, unknown> };
export type JobName = keyof Jobs;
export type EnqueueOptions = { delay?: number; id?: string };

export const QUEUE = 'aprova';

export function redisConnection(): ConnectionOptions {
  const u = new URL(env.redisUrl);
  return {
    host: u.hostname, port: Number(u.port || 6379),
    ...(u.username ? { username: decodeURIComponent(u.username) } : {}),
    ...(u.password ? { password: decodeURIComponent(u.password) } : {}),
    ...(u.protocol === 'rediss:' ? { tls: {} } : {}),
    maxRetriesPerRequest: null,
  };
}

const g = globalThis as unknown as { __aprovaQueue?: Queue; __aprovaPub?: Redis };

type Sink = (name: JobName, data: unknown, options: EnqueueOptions) => void;
let sink: Sink | null = null;
/** Nos testes, os trabalhos vão para uma lista em vez do Redis. */
export const captureJobs = (fn: Sink | null) => void (sink = fn);

export async function enqueue<N extends JobName>(name: N, data: Jobs[N], options: EnqueueOptions = {}): Promise<void> {
  if (sink) return sink(name, data, options);
  g.__aprovaQueue ??= new Queue(QUEUE, { connection: redisConnection() });
  await g.__aprovaQueue.add(name, data, {
    ...(options.id ? { jobId: options.id } : {}),
    ...(options.delay ? { delay: options.delay } : {}),
    attempts: 5,
    backoff: { type: 'exponential', delay: 3000 },
    removeOnComplete: { age: 3600 },
    removeOnFail: { age: 7 * 24 * 3600 },
  });
}

// ---- Tempo real ----
export const pieceChannel = (id: string) => `peca:${id}`;
export const studioChannel = (id: string) => `estudio:${id}`;

/** Avisa quem está com a peça ou com o painel do estúdio aberto. Só vai o sinal: cada tela busca os dados de novo, com a própria permissão. */
export async function notifyPiece(pieceId: string, studioId: string): Promise<void> {
  if (sink) return;
  g.__aprovaPub ??= new Redis(env.redisUrl, { maxRetriesPerRequest: 2 });
  await Promise.all([pieceChannel(pieceId), studioChannel(studioId)].map((ch) => g.__aprovaPub!.publish(ch, '1'))).catch((e) => console.error('[tempo real]', e));
}
