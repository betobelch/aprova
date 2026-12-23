/**
 * Prova de isolamento: o estúdio B, sabendo os ids exatos do A, tenta ler, alterar e apagar por todos os
 * serviços. Depois, o cliente de um link tenta sair do próprio projeto.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { forStudio, Prisma, type Db } from '@aprova/db';
import * as s from '@aprova/server';
import * as fila from '@aprova/server/worker';
import { TENANT_MODELS } from '../packages/db/src/scoped';
import { makeMember, makeReview, openDb, png } from './helpers';

vi.mock('../packages/server/src/storage', () => import('./storage-mock'));

let db: Db;
let a: s.Ctx;
let b: s.Ctx;
let ra: Awaited<ReturnType<typeof makeReview>>;
let rb: Awaited<ReturnType<typeof makeReview>>;
let commentA: { id: string };
const anchor = { x: 0.5, y: 0.5 };

beforeAll(async () => {
  db = await openDb();
  a = await makeMember(db);
  b = await makeMember(db);
  ra = await makeReview(db, a);
  rb = await makeReview(db, b);
  commentA = await s.addComment(db, ra.client, ra.v1.id, { body: 'segredo do A', anchor, page: 0 });
});

describe('equipe do estúdio B contra o estúdio A', () => {
  const attempts: Array<[string, () => Promise<unknown>]> = [
    ['abrir projeto', () => s.getProject(db, b, ra.project.id)],
    ['abrir peça', () => s.getPiece(db, b, ra.piece.id)],
    ['ver revisão', () => s.getReview(db, rb.member, ra.v1.id)],
    ['comentar', () => s.addComment(db, rb.member, ra.v1.id, { body: 'x', anchor, page: 0 })],
    ['responder', () => s.addReply(db, rb.member, commentA.id, { body: 'x' })],
    ['resolver', () => s.updateComment(db, rb.member, commentA.id, { status: 'RESOLVED' })],
    ['enviar versão', async () => s.createVersion(db, b, ra.piece.id, { file: await png(), fileName: 'x.png', carryOpen: false })],
    ['publicar versão', () => s.publishVersion(db, b, ra.v1.id)],
    ['criar peça', () => s.createPiece(db, b, ra.project.id, { name: 'Intrusa' })],
    ['criar link', () => s.createLink(db, b, ra.project.id)],
    ['revogar link', () => s.revokeLink(db, b, ra.link.id)],
    ['arquivar', () => s.setArchived(db, b, ra.project.id, true)],
    ['excluir projeto', () => s.deleteProject(db, b, ra.project.id)],
  ];
  it.each(attempts)('%s: não encontrado', async (_, attempt) => {
    await expect(attempt()).rejects.toThrow(/não encontrad/);
  });

  it('listas não misturam', async () => {
    expect((await s.listClients(db, b)).flatMap((c) => c.projects.map((p) => p.id))).toEqual([rb.project.id]);
    expect(await s.listLinks(db, b, ra.project.id)).toEqual([]);
    expect(JSON.stringify(await s.dashboard(db, b))).not.toContain('segredo do A');
  });

  it('não usa cliente nem responsável do outro estúdio', async () => {
    const clientA = (await s.listClients(db, a))[0]!;
    await expect(s.createProject(db, b, { name: 'Projeto', clientId: clientA.id })).rejects.toThrow('Confira');
    const c = await s.addComment(db, rb.member, rb.v1.id, { body: 'meu', anchor, page: 0 });
    await expect(s.updateComment(db, rb.member, c.id, { assigneeId: a.userId })).rejects.toThrow('Membro não encontrado');
  });
});

describe('cliente do link', () => {
  it('não vê outro projeto do mesmo estúdio, nem outro estúdio', async () => {
    const other = await makeReview(db, a);
    for (const target of [other, rb]) {
      await expect(s.getReview(db, ra.client, target.v1.id)).rejects.toThrow('não encontrad');
      await expect(s.decide(db, ra.client, target.v1.id, { type: 'APPROVED' })).rejects.toThrow('não encontrad');
      await expect(s.addComment(db, ra.client, target.v1.id, { body: 'x', anchor, page: 0 })).rejects.toThrow('não encontrad');
    }
    const c = await s.addComment(db, other.client, other.v1.id, { body: 'outro projeto', anchor, page: 0 });
    await expect(s.addReply(db, ra.client, c.id, { body: 'x' })).rejects.toThrow('não encontrad');
  });
  it('não vê versão que ainda não foi enviada a ele', async () => {
    const r = await makeReview(db, a);
    const v2 = await s.createVersion(db, a, r.piece.id, { file: await png(), fileName: 'v2.png', carryOpen: false });
    await fila.processVersion(db, v2.id);
    await expect(s.getReview(db, r.client, v2.id)).rejects.toThrow('não encontrad');
    expect((await s.getReview(db, r.client, r.v1.id)).versions).toHaveLength(1);
  });
  it('não recebe a lista da equipe nem o responsável', async () => {
    await s.updateComment(db, ra.member, commentA.id, { assigneeId: a.userId });
    const review = await s.getReview(db, ra.client, ra.v1.id);
    expect(review.team).toEqual([]);
    expect(review.comments[0]!.assignee).toBeNull();
  });
  it('sessão de um link não vale em outro', async () => {
    expect((await s.resolveReviewer(db, rb.token, ra.session, { ip: '1.1.1.1' }))!.actor).toBeNull();
  });
});

describe('camadas abaixo dos serviços', () => {
  it('todo modelo com studioId está na lista do cliente com escopo', () => {
    const withStudio = Prisma.ModelName;
    const fields = Object.keys(withStudio).filter((m) => 'studioId' in ((Prisma as unknown as Record<string, object>)[`${m}ScalarFieldEnum`] ?? {}));
    expect(fields.filter((m) => m !== 'Session').sort()).toEqual([...TENANT_MODELS].sort());
  });
  it('cliente com escopo ignora studioId forjado e não apaga fora do estúdio', async () => {
    const forged = await forStudio(db, b.studioId).client.create({ data: { studioId: a.studioId, name: 'Forjado' } });
    expect(forged.studioId).toBe(b.studioId);
    expect((await forStudio(db, b.studioId).client.deleteMany({ where: { studioId: a.studioId } })).count).toBe(0);
  });
  it('o banco recusa registro que aponta para outro estúdio', async () => {
    await expect(db.piece.create({ data: { studioId: b.studioId, projectId: ra.project.id, name: 'x' } })).rejects.toThrow();
    await expect(db.comment.create({ data: { studioId: b.studioId, versionId: ra.v1.id, pageIndex: 0, number: 99, x: 0, y: 0, body: 'x', authorName: 'x' } })).rejects.toThrow();
  });
});
