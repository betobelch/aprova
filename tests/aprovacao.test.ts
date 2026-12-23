import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Db } from '@aprova/db';
import * as s from '@aprova/server';
import * as fila from '@aprova/server/worker';
import { jobs, makeMember, makeReview, openDb, png } from './helpers';
import { files } from './storage-mock';

vi.mock('../packages/server/src/storage', () => import('./storage-mock'));
let db: Db;
let ctx: s.Ctx;
const anchor = { x: 0.1, y: 0.2, w: 0.3, h: 0.4 };
beforeAll(async () => {
  db = await openDb();
  ctx = await makeMember(db);
});

describe('aprovação', () => {
  it('registra quem, quando, de onde e qual arquivo; trava a versão; gera comprovante em PDF', async () => {
    const r = await makeReview(db, ctx);
    const c = await s.addComment(db, r.client, r.v1.id, { body: 'Só um detalhe', anchor, page: 0 });
    const d = await s.decide(db, r.client, r.v1.id, { type: 'APPROVED', note: 'Ficou ótimo' });
    const row = await db.decision.findUniqueOrThrow({ where: { id: d.id } });
    expect(row).toMatchObject({ name: 'Ana Cliente', email: r.client.email, ip: '203.0.113.9', fileSha256: r.v1.sha256, versionId: r.v1.id });
    expect((await db.piece.findUniqueOrThrow({ where: { id: r.piece.id } })).status).toBe('APPROVED');

    for (const attempt of [
      () => s.addComment(db, r.client, r.v1.id, { body: 'x', anchor, page: 0 }),
      () => s.addComment(db, r.member, r.v1.id, { body: 'x', anchor, page: 0 }),
      () => s.addReply(db, r.member, c.id, { body: 'x' }),
      () => s.updateComment(db, r.member, c.id, { status: 'RESOLVED' }),
    ]) await expect(attempt()).rejects.toThrow('travada');
    await expect(s.decide(db, r.client, r.v1.id, { type: 'CHANGES_REQUESTED' })).rejects.toThrow('já foi aprovada');

    jobs.length = 0;
    await fila.makeReceipt(db, d.id);
    const { receiptKey } = await db.decision.findUniqueOrThrow({ where: { id: d.id } });
    expect(files.get(receiptKey!)!.subarray(0, 5).toString()).toBe('%PDF-');
    const mails = jobs.filter((j) => j.name === 'email');
    expect(mails.map((m) => m.data.to).sort()).toEqual([r.client.email, (await db.user.findUniqueOrThrow({ where: { id: ctx.userId } })).email].sort());
    expect(mails.every((m) => m.id && m.data.attachment.key === receiptKey)).toBe(true);
  });

  it('o banco recusa mudanças diretas em versão aprovada e no registro', async () => {
    const r = await makeReview(db, ctx);
    const c = await s.addComment(db, r.client, r.v1.id, { body: 'a', anchor, page: 0 });
    const d = await s.decide(db, r.client, r.v1.id, { type: 'APPROVED' });
    for (const p of [
      () => db.version.update({ where: { id: r.v1.id }, data: { lockedAt: null } }),
      () => db.version.delete({ where: { id: r.v1.id } }),
      () => db.page.updateMany({ where: { versionId: r.v1.id }, data: { imageKey: 'outra' } }),
      () => db.page.deleteMany({ where: { versionId: r.v1.id } }),
      () => db.comment.update({ where: { id: c.id }, data: { body: 'mudado' } }),
      () => db.comment.delete({ where: { id: c.id } }),
      () => db.reply.create({ data: { studioId: ctx.studioId, commentId: c.id, body: 'x', authorName: 'x' } }),
      () => db.decision.update({ where: { id: d.id }, data: { name: 'Outra pessoa' } }),
      () => db.decision.delete({ where: { id: d.id } }),
    ]) await expect(p()).rejects.toThrow();
    expect((await db.comment.findUniqueOrThrow({ where: { id: c.id } })).body).toBe('a');
  });

  it('excluir o projeto inteiro continua possível, só para o dono, e devolve a cota', async () => {
    const owner = await makeMember(db);
    const r = await makeReview(db, owner);
    await s.addComment(db, r.client, r.v1.id, { body: 'com anexo', anchor, page: 0, attachment: { file: await png(), fileName: 'ref.png' } });
    await s.decide(db, r.client, r.v1.id, { type: 'APPROVED' });
    expect((await s.usage(db, owner.studioId)).storageBytes).toBeGreaterThan(0);
    await expect(s.deleteProject(db, { ...owner, role: 'DESIGNER' }, r.project.id)).rejects.toThrow('perfil');
    await s.deleteProject(db, owner, r.project.id);
    expect((await s.usage(db, owner.studioId)).storageBytes).toBe(0);
    expect(await db.decision.count({ where: { studioId: owner.studioId } })).toBe(0);
  });

  it('pedir ajustes não trava e muda a situação', async () => {
    const r = await makeReview(db, ctx);
    await s.decide(db, r.client, r.v1.id, { type: 'CHANGES_REQUESTED', note: 'Trocar o título' });
    expect((await db.piece.findUniqueOrThrow({ where: { id: r.piece.id } })).status).toBe('CHANGES_REQUESTED');
    await s.addComment(db, r.client, r.v1.id, { body: 'mais um', anchor, page: 0 });
  });
});

describe('versões e comentários', () => {
  it('numera, leva os abertos com conversa e anexo, e não leva resolvidos', async () => {
    const r = await makeReview(db, ctx);
    const one = await s.addComment(db, r.client, r.v1.id, { body: 'primeiro', anchor, page: 0, attachment: { file: await png(), fileName: 'ref.png' } });
    const two = await s.addComment(db, r.client, r.v1.id, { body: 'segundo', anchor, page: 0 });
    expect([one.number, two.number]).toEqual([1, 2]);
    await s.addReply(db, r.member, one.id, { body: 'vou ver' });
    await s.updateComment(db, r.member, two.id, { status: 'RESOLVED' });
    const v2 = await s.createVersion(db, ctx, r.piece.id, { file: await png(80, 80), fileName: 'v2.png', carryOpen: true });
    await fila.processVersion(db, v2.id);
    await fila.processVersion(db, v2.id); // repetição da fila não duplica
    const review = await s.getReview(db, r.member, v2.id);
    expect(review.version.number).toBe(2);
    expect(review.comments).toHaveLength(1);
    expect(review.comments[0]).toMatchObject({ body: 'primeiro', number: 1, x: 0.1, w: 0.3, origin: { version: 1, number: 1 } });
    expect(review.comments[0]!.replies[0]!.body).toBe('vou ver');
    expect(review.comments[0]!.attachments).toHaveLength(1);
    await expect(s.addReply(db, r.member, one.id, { body: 'x' })).rejects.toThrow('versão mais nova');
    await s.publishVersion(db, ctx, v2.id);
    await expect(s.addComment(db, r.client, r.v1.id, { body: 'x', anchor, page: 0 })).rejects.toThrow('versão mais nova');
    await expect(s.decide(db, r.client, r.v1.id, { type: 'APPROVED' })).rejects.toThrow('versão mais nova');
  });

  it('avisa quem já entrou pelo link, uma vez por versão', async () => {
    const r = await makeReview(db, ctx);
    const v2 = await s.createVersion(db, ctx, r.piece.id, { file: await png(), fileName: 'v2.png', carryOpen: false });
    await fila.processVersion(db, v2.id);
    jobs.length = 0;
    expect(await s.publishVersion(db, ctx, v2.id)).toEqual({ notified: 1 });
    expect(await s.publishVersion(db, ctx, v2.id)).toEqual({ notified: 0 });
    const mails = jobs.filter((j) => j.name === 'email');
    expect(mails).toHaveLength(1);
    expect(mails[0]!.data.text).toContain(`/r/${r.token}/${r.piece.id}`);
  });

  it('descartar exige motivo; visualizador e cliente não mudam situação', async () => {
    const r = await makeReview(db, ctx);
    const c = await s.addComment(db, r.client, r.v1.id, { body: 'x', anchor, page: 0 });
    await expect(s.updateComment(db, r.member, c.id, { status: 'DISCARDED' })).rejects.toMatchObject({ fieldErrors: { reason: expect.any(String) } });
    await s.updateComment(db, r.member, c.id, { status: 'DISCARDED', reason: 'Fora do escopo' });
    await expect(s.updateComment(db, r.client, c.id, { status: 'OPEN' })).rejects.toThrow('Só a equipe');
    const viewer = await makeMember(db, 'VIEWER', ctx.studioId);
    await expect(s.addComment(db, { kind: 'member', ...viewer }, r.v1.id, { body: 'x', anchor, page: 0 })).rejects.toThrow('perfil');
  });

  it('agrupa comentários num único e-mail e guarda HTML como texto', async () => {
    const r = await makeReview(db, ctx);
    jobs.length = 0;
    await s.addComment(db, r.client, r.v1.id, { body: '<img src=x onerror=alert(1)>', anchor, page: 0 });
    await s.addComment(db, r.client, r.v1.id, { body: 'segundo', anchor, page: 0 });
    const digests = jobs.filter((j) => j.name === 'digest');
    expect(new Set(digests.map((d) => d.id)).size).toBe(1);
    const emailsBefore = jobs.filter((j) => j.name === 'email').length;
    expect(emailsBefore).toBe(0);
    expect(await s.sendDigest(db, r.piece.id)).toBe(2);
    expect(await s.sendDigest(db, r.piece.id)).toBe(0);
    const mail = jobs.find((j) => j.name === 'email')!;
    expect(mail.data.subject).toBe('Home do site: 2 novos comentários');
    expect(mail.data.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(mail.data.html).not.toContain('<img');
  });

  it('menção avisa a pessoa citada', async () => {
    const r = await makeReview(db, ctx);
    const d = await makeMember(db, 'DESIGNER', ctx.studioId);
    jobs.length = 0;
    await s.addComment(db, r.member, r.v1.id, { body: `@${d.name} pode ver?`, anchor, page: 0 });
    expect(jobs.filter((j) => j.name === 'email').map((j) => j.data.to)).toEqual([d.email]);
  });
});
