import path from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Db } from '@aprova/db';
import { addComment, adminOverview, createDemo, createVersion, dashboard, DEMO_HOURS, enterLink, getReview, purgeDemos, resolveContext, resolveReviewer } from '@aprova/server';
import { makeReceipt, prepareDemo } from '@aprova/server/worker';
import { jobs, makeMember, makeReview, openDb, png } from './helpers';

vi.mock('../packages/server/src/storage', async () => import('./storage-mock'));
const meta = { ip: '203.0.113.50', userAgent: 'teste' };
let db: Db;
beforeAll(async () => {
  db = await openDb();
  await prepareDemo(path.resolve(import.meta.dirname, '../apps/web/public/amostras'));
});

describe('demonstração', () => {
  it('cria dois clientes, três versões por peça e uma aprovação registrada', async () => {
    const d = await createDemo(db, meta);
    const where = { studioId: d.studioId };
    expect(await db.client.count({ where })).toBe(2);
    for (const p of await db.piece.findMany({ where, include: { _count: { select: { versions: true } } } })) expect(p._count.versions).toBe(3);
    const aprovadas = await db.decision.findMany({ where: { ...where, type: 'APPROVED' }, include: { version: true } });
    expect(aprovadas).toHaveLength(1);
    expect(aprovadas[0]!.version.lockedAt).not.toBeNull();
    const painel = await dashboard(db, (await resolveContext(db, d.userId))!);
    expect(painel.columns.map((c) => [c.status, c.pieces.length])).toEqual(expect.arrayContaining([['WAITING_CLIENT', 1], ['CHANGES_REQUESTED', 1], ['APPROVED', 1]]));
  });

  it('cada visitante tem a própria cópia', async () => {
    const [a, b] = [await createDemo(db, meta), await createDemo(db, meta)];
    const [ca, cb] = await Promise.all([a, b].map(async (d) => (await resolveReviewer(db, d.links[0]!.token, d.links[0]!.session, meta))!.actor!));
    const v = await db.version.findFirstOrThrow({ where: { pieceId: a.links[0]!.pieceId }, orderBy: { number: 'desc' } });
    await addComment(db, ca!, v.id, { body: 'Só meu', anchor: { x: 0.2, y: 0.2 }, page: 0 });
    await expect(getReview(db, cb!, v.id)).rejects.toThrow();
    expect(await db.comment.count({ where: { studioId: b.studioId, body: 'Só meu' } })).toBe(0);
  });

  it('não aceita arquivos, não guarda e-mail de visitante e não envia mensagem', async () => {
    const d = await createDemo(db, meta);
    const ctx = (await resolveContext(db, d.userId))!;
    expect(ctx.role).toBe('DESIGNER');
    await expect(createVersion(db, ctx, d.links[0]!.pieceId, { file: await png(), fileName: 'a.png', carryOpen: false })).rejects.toThrow(/demonstração/);
    const { reviewerId } = await enterLink(db, d.links[0]!.token, { name: 'Visitante', email: 'pessoa@empresa.com' }, meta);
    expect((await db.reviewer.findUniqueOrThrow({ where: { id: reviewerId } })).email).toMatch(/\.invalid$/);
    jobs.length = 0;
    await makeReceipt(db, (await db.decision.findFirstOrThrow({ where: { studioId: d.studioId, type: 'APPROVED' } })).id);
    expect(jobs.filter((j) => j.name === 'email')).toEqual([]);
  });

  it('apaga só as cópias vencidas, e elas não entram nos números do SaaS', async () => {
    const real = await makeMember(db);
    await makeReview(db, real);
    const d = await createDemo(db, meta);
    expect((await adminOverview(db)).rows.map((r) => r.id)).toEqual([real.studioId]);
    expect(await purgeDemos(db)).toBe(0);
    jobs.length = 0;
    expect(await purgeDemos(db, new Date(Date.now() + DEMO_HOURS * 36e5 + 1000))).toBeGreaterThan(0);
    expect(await db.studio.findMany({ select: { id: true } })).toEqual([{ id: real.studioId }]);
    expect(await db.user.count({ where: { id: d.userId } })).toBe(0);
    expect(jobs.every((j) => j.name === 'purge' && /^studios\/[^/]+\/$/.test(j.data.prefix))).toBe(true);
  });
});
