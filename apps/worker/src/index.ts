import path from 'node:path';
import { config } from 'dotenv';
import { Queue, Worker, type Job } from 'bullmq';
import nodemailer from 'nodemailer';
import { getDb } from '@aprova/db';
import {
  deleteKeys, deliverWebhook, ensureBucket, env, failVersion, getObject, listKeys, purgeDemos, QUEUE, redisConnection, sendDigest, type Jobs, type JobName,
} from '@aprova/server';
import { makeReceipt, prepareDemo, processVersion } from '@aprova/server/worker';

config({ path: path.resolve(import.meta.dirname, '../../../.env'), quiet: true });
const db = getDb();
const mailer = nodemailer.createTransport(env.smtpUrl);

const handlers: { [N in JobName]: (data: Jobs[N]) => Promise<unknown> } = {
  'process-version': (d) => processVersion(db, d.versionId),
  receipt: (d) => makeReceipt(db, d.decisionId),
  digest: (d) => sendDigest(db, d.pieceId),
  webhook: (d) => deliverWebhook(db, d.endpointId, d.event, d.payload),
  purge: async (d) => {
    if (!/^studios\/[^/]+\//.test(d.prefix)) throw new Error('Prefixo de exclusão inválido.');
    await deleteKeys(await listKeys(d.prefix));
  },
  'purge-demos': () => purgeDemos(db),
  email: async ({ attachment, ...mail }) =>
    mailer.sendMail({ from: env.mailFrom, ...mail, ...(attachment ? { attachments: [{ filename: attachment.fileName, content: await getObject(attachment.key), contentType: 'application/pdf' }] } : {}) }),
};

await ensureBucket();
await prepareDemo(path.resolve(import.meta.dirname, '../../web/public/amostras'));
// Repetir o registro no início de cada processo só atualiza o mesmo agendamento.
const agenda = new Queue(QUEUE, { connection: redisConnection() });
await agenda.upsertJobScheduler('apagar-demonstracoes', { every: 10 * 60 * 1000 }, { name: 'purge-demos', data: {}, opts: { removeOnComplete: true, removeOnFail: 20 } });
await agenda.close();
const worker = new Worker(QUEUE, (job: Job) => (handlers[job.name as JobName] as (d: unknown) => Promise<unknown>)(job.data), { connection: redisConnection(), concurrency: 4 });
worker.on('ready', () => console.log('Fila pronta.'));
worker.on('failed', async (job, error) => {
  console.error(`[${job?.name}] tentativa ${job?.attemptsMade}: ${error.message}`);
  // Acabaram as tentativas: a tela para de esperar e mostra o motivo.
  if (job?.name === 'process-version' && job.attemptsMade >= (job.opts.attempts ?? 1)) await failVersion(db, job.data.versionId, 'Não foi possível preparar o arquivo. Tente enviar de novo.');
});
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void worker.close().then(() => process.exit(0)));
