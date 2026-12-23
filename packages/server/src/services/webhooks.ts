import type { Db } from '@aprova/db';
import { plural } from '@aprova/core';
import { hmac, unseal } from '../crypto';
import { link, sendMail } from '../emails';
import { guardedPost } from '../net-guard';
import { enqueue, type WebhookPayload } from '../queue';
import { teamEmails } from './decisions';

export type WebhookEvent = 'comments.created' | 'version.published' | 'version.approved' | 'version.changes_requested';

export async function emitWebhook(db: Db, studioId: string, event: WebhookEvent, payload: WebhookPayload): Promise<void> {
  for (const e of await db.webhookEndpoint.findMany({ where: { studioId }, select: { id: true } })) await enqueue('webhook', { endpointId: e.id, event, payload });
}

/** Corpo no formato de cada serviço. Nomes digitados por clientes não podem virar menções nem links. */
export function webhookBody(kind: 'GENERIC' | 'SLACK' | 'DISCORD', event: string, p: WebhookPayload, now = new Date()): string {
  if (kind === 'SLACK') return JSON.stringify({ text: `${p.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')} <${p.url}|Abrir>` });
  if (kind === 'DISCORD') return JSON.stringify({ content: `${p.text.replace(/([\\*_`~|>[\]()])/g, '\\$1').slice(0, 1700)} ${p.url}`, allowed_mentions: { parse: [] } });
  return JSON.stringify({ event, sentAt: now.toISOString(), message: p.text, url: p.url, data: p.data });
}

export async function deliverWebhook(db: Db, endpointId: string, event: string, payload: WebhookPayload): Promise<void> {
  const e = await db.webhookEndpoint.findUnique({ where: { id: endpointId } });
  if (!e) return;
  const body = webhookBody(e.kind, event, payload);
  const ts = Math.floor(Date.now() / 1000).toString();
  const headers: Record<string, string> = e.kind === 'GENERIC' ? { 'X-Aprova-Event': event, 'X-Aprova-Signature': `t=${ts},v1=${hmac(unseal(e.secretCipher), `${ts}.${body}`)}` } : {};
  let status: string;
  try {
    status = String(await guardedPost(e.url, body, headers));
  } catch (err) {
    status = err instanceof Error ? err.message.slice(0, 120) : 'falha';
  }
  await db.webhookEndpoint.updateMany({ where: { id: e.id }, data: { lastStatus: status, lastAt: new Date() } });
  if (!/^2\d\d$/.test(status)) throw new Error(`Webhook ${e.id}: ${status}`);
}

/** Resumo de comentários de clientes ainda não avisados. */
export async function sendDigest(db: Db, pieceId: string): Promise<number> {
  const piece = await db.piece.findUnique({ where: { id: pieceId } });
  if (!piece) return 0;
  const now = new Date();
  // Marca e lê na mesma instrução: dois trabalhos simultâneos não avisam a mesma coisa.
  const comments = await db.comment.updateManyAndReturn({ where: { version: { pieceId }, notifiedAt: null }, data: { notifiedAt: now } });
  const replies = await db.reply.updateManyAndReturn({ where: { comment: { version: { pieceId } }, notifiedAt: null }, data: { notifiedAt: now } });
  const total = comments.length + replies.length;
  if (!total) return 0;
  const all = [
    ...comments.map((c) => ({ at: c.createdAt, who: `${c.authorName}, comentário ${c.number}`, text: c.body })),
    ...replies.map((r) => ({ at: r.createdAt, who: `${r.authorName}, resposta`, text: r.body })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
  const what = plural(total, 'novo comentário', 'novos comentários');
  const url = link(`/pecas/${pieceId}`);
  for (const email of await teamEmails(db, piece.studioId))
    await sendMail(email, { subject: `${piece.name}: ${what}`, title: `${what} em ${piece.name}`, lines: [], quote: all.slice(0, 12).map(({ who, text }) => ({ who, text: text.length > 400 ? `${text.slice(0, 400)}…` : text })), action: { label: 'Ver na imagem', url }, ...(all.length > 12 ? { foot: `E mais ${all.length - 12}.` } : {}) });
  await emitWebhook(db, piece.studioId, 'comments.created', { text: `${what} em ${piece.name}.`, url, data: { pieceId, piece: piece.name, count: total } });
  return total;
}
