import { randomUUID } from 'node:crypto';
import type { Db } from '@aprova/db';
import { generateToken, seal, sha256 } from '../crypto';
import { UserError } from '../errors';
import { hashPassword } from '../password';
import { enqueue } from '../queue';
import { RULES, enforce } from '../rate-limit';
import { getObject } from '../storage';
import { newCode } from './decisions';
import { DEMO_PROJECTS, DEMO_STUDIO, DEMO_TEAM } from './demo-content';
import type { Meta } from './links';

export const DEMO_HOURS = 2;
/** Domínio reservado (RFC 2606): nunca existe, e a fila não envia nada para ele. */
export const DEMO_DOMAIN = 'demonstracao.invalid';
export const DEMO_PREFIX = 'demonstracao/';
export type DemoImages = Record<string, { width: number; height: number; size: number; sha256: string }>;

/** Na demonstração qualquer pessoa entra: nada de arquivos novos. */
export async function assertUploadsAllowed(db: Pick<Db, 'studio'>, studioId: string) {
  const s = await db.studio.findUnique({ where: { id: studioId }, select: { demoExpiresAt: true } });
  if (s?.demoExpiresAt) throw new UserError('Na demonstração o envio de arquivos fica desligado. Crie uma conta para testar com os seus layouts.');
}

/**
 * Cada visitante recebe a própria cópia do estúdio fictício, então ninguém lê o que um desconhecido escreveu.
 * As imagens são compartilhadas; só as linhas do banco são novas, e a fila apaga tudo depois de DEMO_HOURS.
 * `permanent` serve ao desenvolvimento: um estúdio com o mesmo conteúdo, que não expira e tem senha.
 */
export async function createDemo(db: Db, meta: Meta, permanent?: { email: string; password: string }) {
  if (!permanent) {
    await enforce(db, `demo:ip:${meta.ip}`, RULES.demoByIp);
    await enforce(db, 'demo:total', RULES.demoTotal);
  }
  const images = JSON.parse((await getObject(`${DEMO_PREFIX}imagens.json`).catch(() => { throw new UserError('A demonstração ainda está sendo preparada. Tente de novo em um minuto.'); })).toString()) as DemoImages;
  const now = Date.now();
  const ago = (hours: number) => new Date(now - hours * 36e5);
  const tag = randomUUID().slice(0, 8);
  const mail = (name: string) => `${name.split(' ')[0]!.toLowerCase()}-${tag}@${DEMO_DOMAIN}`;
  const passwordHash = await hashPassword(permanent?.password ?? generateToken());
  const expiresAt = permanent ? null : new Date(now + DEMO_HOURS * 36e5);
  const approvals: string[] = [];

  const out = await db.$transaction(async (tx) => {
    const person = (name: string, email = mail(name)) => tx.user.create({ data: { name, email, passwordHash, emailVerifiedAt: new Date() } });
    const users = { lia: await person(DEMO_TEAM.lia, permanent?.email), davi: await person(DEMO_TEAM.davi) };
    const studio = await tx.studio.create({
      data: {
        name: DEMO_STUDIO.name, brandColor: DEMO_STUDIO.color, demoExpiresAt: expiresAt, trialEndsAt: new Date(now + 14 * 864e5), createdAt: ago(200),
        // O visitante entra como designer: não convida pessoas, não cria webhooks e não mexe no plano.
        memberships: { create: [{ userId: users.lia.id, role: permanent ? 'OWNER' : 'DESIGNER' }, { userId: users.davi.id, role: 'DESIGNER' }] },
      },
    });
    const studioId = studio.id;
    const links: Array<{ id: string; token: string; session: string; pieceId: string }> = [];
    for (const p of DEMO_PROJECTS) {
      const client = await tx.client.create({ data: { studioId, name: p.client, createdAt: ago(190) } });
      const project = await tx.project.create({ data: { studioId, clientId: client.id, name: p.name, createdAt: ago(190) } });
      const token = generateToken();
      const session = generateToken();
      const link = await tx.shareLink.create({ data: { studioId, projectId: project.id, tokenHash: sha256(token), tokenCipher: seal(token), createdAt: ago(180) } });
      const reviewer = await tx.reviewer.create({ data: { studioId, linkId: link.id, name: p.reviewer, email: mail(p.reviewer), sessionHash: sha256(session), lastSeenAt: new Date(), createdAt: ago(180) } });
      const by = (x: { who: string; team?: boolean; at: number }) => ({
        authorName: x.who, authorUserId: x.team ? (x.who === DEMO_TEAM.lia ? users.lia.id : users.davi.id) : null, reviewerId: x.team ? null : reviewer.id, notifiedAt: ago(x.at), createdAt: ago(x.at),
      });
      let first = '';
      for (const [order, piece] of p.pieces.entries()) {
        const { id: pieceId } = await tx.piece.create({ data: { studioId, projectId: project.id, name: piece.name, status: piece.status, createdAt: ago(185 - order) } });
        first ||= pieceId;
        let previous: string[] = [];
        for (const [i, v] of piece.versions.entries()) {
          const img = images[v.image]!;
          const version = await tx.version.create({
            data: { studioId, pieceId, number: i + 1, note: v.note ?? null, fileName: `${v.image}.webp`, sha256: img.sha256, sizeBytes: img.size, state: 'READY', publishedAt: ago(v.at), createdAt: ago(v.at), uploadedById: users.lia.id },
          });
          await tx.page.create({ data: { studioId, versionId: version.id, index: 0, width: img.width, height: img.height, imageKey: `${DEMO_PREFIX}${v.image}.webp`, thumbKey: `${DEMO_PREFIX}${v.image}-mini.webp` } });
          const ids: string[] = [];
          for (const [n, c] of v.comments.entries()) {
            const from = c.from ? previous[c.from - 1]! : null;
            const row = await tx.comment.create({
              data: {
                studioId, versionId: version.id, pageIndex: 0, number: n + 1, x: c.x, y: c.y, w: c.w ?? null, h: c.h ?? null, body: c.body, status: c.status ?? 'OPEN', discardReason: c.reason ?? null,
                assigneeId: c.assignee ? users[c.assignee].id : null, carriedFromId: from, ...by(c),
              },
            });
            if (from) await tx.comment.update({ where: { id: from }, data: { carriedAt: ago(v.at) } });
            if (c.replies) await tx.reply.createMany({ data: c.replies.map((r) => ({ studioId, commentId: row.id, body: r.body, ...by(r) })) });
            ids.push(row.id);
          }
          previous = ids;
          if (v.decision) {
            const d = await tx.decision.create({ data: { studioId, versionId: version.id, type: v.decision.type, name: p.reviewer, email: mail(p.reviewer), ip: '203.0.113.10', note: v.decision.note ?? null, fileSha256: img.sha256, code: newCode(), createdAt: ago(v.decision.at) } });
            if (d.type === 'APPROVED') {
              approvals.push(d.id);
              await tx.version.update({ where: { id: version.id }, data: { lockedAt: d.createdAt } });
            }
          }
        }
      }
      links.push({ id: link.id, token, session, pieceId: first });
    }
    return { userId: users.lia.id, studioId, links, expiresAt };
  }, { timeout: 20_000 });
  for (const decisionId of approvals) await enqueue('receipt', { decisionId }, { id: `comprovante-${decisionId}` });
  return out;
}

/** Apaga os estúdios de demonstração vencidos. Só o prefixo do próprio estúdio: as imagens compartilhadas ficam. */
export async function purgeDemos(db: Db, now = new Date()): Promise<number> {
  const old = await db.studio.findMany({ where: { demoExpiresAt: { lte: now } }, select: { id: true, memberships: { select: { userId: true } } }, take: 200 });
  for (const s of old) {
    await db.$transaction([
      db.studio.deleteMany({ where: { id: s.id, demoExpiresAt: { not: null } } }),
      db.user.deleteMany({ where: { id: { in: s.memberships.map((m) => m.userId) }, email: { endsWith: `@${DEMO_DOMAIN}` } } }),
    ]);
    await enqueue('purge', { prefix: `studios/${s.id}/` });
  }
  return old.length;
}
