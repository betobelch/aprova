import { createHmac } from 'node:crypto';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Db } from '@aprova/db';
import * as s from '@aprova/server';
import { webhookBody } from '../packages/server/src/services/webhooks';
import { jobs, makeMember, makeReview, openDb, png } from './helpers';

vi.mock('../packages/server/src/storage', () => import('./storage-mock'));
let db: Db;
beforeAll(async () => void (db = await openDb()));
const meta = { ip: '198.51.100.7' };
const who = { name: 'Beto', email: 'beto@cliente.dev' };

describe('link do cliente', () => {
  it('senha: erra, é limitado, e o acerto depois do limite também espera', async () => {
    const ctx = await makeMember(db);
    const r = await makeReview(db, ctx, 'segredo1');
    for (let i = 0; i < 6; i++) await expect(s.enterLink(db, r.token, { ...who, password: 'errada' }, meta)).rejects.toMatchObject({ fieldErrors: { password: 'Senha incorreta.' } });
    await expect(s.enterLink(db, r.token, { ...who, password: 'segredo1' }, meta)).rejects.toThrow('Muitas tentativas');
    expect((await s.listLinks(db, ctx, r.project.id))[0]!.accesses.filter((a) => a.event === 'SENHA_INCORRETA')).toHaveLength(6);
  });
  it('revogado ou vencido deixa de existir, inclusive para quem já entrou', async () => {
    const ctx = await makeMember(db);
    const r = await makeReview(db, ctx);
    expect((await s.resolveReviewer(db, r.token, r.session, meta))!.actor).not.toBeNull();
    await s.revokeLink(db, ctx, r.link.id);
    expect(await s.resolveReviewer(db, r.token, r.session, meta)).toBeNull();
    const l2 = await s.createLink(db, ctx, r.project.id, { expiresOn: '2099-01-01' });
    await db.shareLink.update({ where: { id: l2.id }, data: { expiresAt: new Date(Date.now() - 1) } });
    expect(await s.findLink(db, l2.url.split('/r/')[1]!)).toBeNull();
    await expect(s.createLink(db, ctx, r.project.id, { expiresOn: '2020-01-01' })).rejects.toThrow('Confira');
  });
  it('o token não fica legível no banco', async () => {
    const ctx = await makeMember(db);
    const r = await makeReview(db, ctx);
    expect(r.token).toHaveLength(43);
    expect(JSON.stringify(await db.shareLink.findMany())).not.toContain(r.token);
  });
});

describe('contas', () => {
  const form = { studioName: 'Estúdio Novo', name: 'Rita', email: 'rita@novo.dev', password: 'uma-senha-longa', acceptTerms: true };
  const tokenFrom = (to: string) => jobs.filter((j) => j.name === 'email' && j.data.to === to).at(-1)!.data.text.match(/token=([\w-]+)/)![1] as string;
  it('cadastro → confirmação → entrada, com 14 dias de teste', async () => {
    await s.signup(db, form, meta);
    await expect(s.login(db, form, meta)).rejects.toThrow('Confirme seu e-mail');
    const token = tokenFrom(form.email);
    const { userId } = await s.verifyEmail(db, token);
    await expect(s.verifyEmail(db, token)).rejects.toThrow('inválido');
    expect(await s.login(db, form, meta)).toEqual({ userId });
    const ctx = (await s.resolveContext(db, userId))!;
    const studio = await db.studio.findUniqueOrThrow({ where: { id: ctx.studioId } });
    expect(Math.round((studio.trialEndsAt!.getTime() - Date.now()) / 864e5)).toBe(14);
    expect(ctx.role).toBe('OWNER');
  });
  it('e-mail repetido não revela que a conta existe', async () => {
    expect(await s.signup(db, { ...form, studioName: 'Outro' }, meta)).toEqual({ email: form.email });
    expect(await db.user.count({ where: { email: form.email } })).toBe(1);
  });
  it('nova senha derruba as sessões', async () => {
    const user = await db.user.findUniqueOrThrow({ where: { email: form.email } });
    const { token } = await s.createSession(db, user.id, null);
    await s.requestPasswordReset(db, form.email);
    await s.resetPassword(db, tokenFrom(form.email), 'outra-senha-longa');
    expect(await s.validateSession(db, token)).toBeNull();
    await expect(s.login(db, form, meta)).rejects.toThrow('incorretos');
  });
  it('convite: cria conta, entra no estúdio certo e respeita o limite do plano', async () => {
    const ctx = await makeMember(db);
    await s.inviteMember(db, ctx, { email: 'nova@equipe.dev', role: 'VIEWER' });
    const token = jobs.at(-1)!.data.text.match(/convite\/([\w-]+)/)[1];
    const out = await s.acceptInvitation(db, token, { signup: { name: 'Nova', password: 'uma-senha-longa', acceptTerms: true } });
    expect(await s.resolveContext(db, out.userId)).toMatchObject({ studioId: ctx.studioId, role: 'VIEWER' });
    await db.studio.update({ where: { id: ctx.studioId }, data: { status: 'ACTIVE', plan: 'SOLO' } });
    await expect(s.inviteMember(db, ctx, { email: 'mais@equipe.dev', role: 'DESIGNER' })).rejects.toThrow('permite 1 pessoa');
  });
  it('excluir a conta do dono apaga o estúdio, mesmo com versão aprovada, e agenda a limpeza dos arquivos', async () => {
    const ctx = await makeMember(db);
    await db.user.update({ where: { id: ctx.userId }, data: { passwordHash: await s.hashPassword('minha-senha-1') } });
    const r = await makeReview(db, ctx);
    await s.decide(db, r.client, r.v1.id, { type: 'APPROVED' });
    await expect(s.deleteAccount(db, ctx.userId, 'errada')).rejects.toThrow('Confira');
    await s.deleteAccount(db, ctx.userId, 'minha-senha-1');
    expect(await db.studio.count({ where: { id: ctx.studioId } })).toBe(0);
    expect(await db.reviewer.count({ where: { studioId: ctx.studioId } })).toBe(0);
    expect(jobs.at(-1)).toMatchObject({ name: 'purge', data: { prefix: `studios/${ctx.studioId}/` } });
  });
});

describe('limites no backend', () => {
  it('projetos ativos, armazenamento, marca e somente leitura', async () => {
    const ctx = await makeMember(db);
    const r = await makeReview(db, ctx);
    const set = (data: object) => db.studio.update({ where: { id: ctx.studioId }, data });
    await set({ status: 'ACTIVE', plan: 'SOLO' });
    for (let i = 0; i < 4; i++) await s.createProject(db, ctx, { name: `Projeto ${i}`, clientName: 'Cliente' });
    await expect(s.createProject(db, ctx, { name: 'Sexto', clientName: 'Cliente' })).rejects.toThrow('5 projetos ativos');
    await s.setArchived(db, ctx, r.project.id, true);
    await s.createProject(db, ctx, { name: 'Sexto', clientName: 'Cliente' });
    await expect(s.setArchived(db, ctx, r.project.id, false)).rejects.toThrow('5 projetos ativos');
    await expect(s.updateStudio(db, ctx, { name: 'Estúdio', brandColor: '#112233' })).rejects.toThrow('marca própria');

    await set({ plan: 'AGENCY' });
    await s.setArchived(db, ctx, r.project.id, false);
    const upload = async () => s.createVersion(db, ctx, r.piece.id, { file: await png(), fileName: 'a.png', carryOpen: false });
    await set({ storageBytes: 250n * 1024n ** 3n });
    await expect(upload()).rejects.toThrow('armazenamento');
    await set({ storageBytes: 0n, status: 'TRIALING', trialEndsAt: new Date(Date.now() - 1) });
    await expect(upload()).rejects.toThrow('teste terminou');
    // O cliente continua podendo responder o que já recebeu.
    await s.decide(db, r.client, r.v1.id, { type: 'APPROVED' });
  });
});

describe('cobrança', () => {
  it('aplica planos, tolerância de 7 dias e cancelamento; assinatura antiga não derruba a nova', async () => {
    const ctx = await makeMember(db);
    await db.studio.update({ where: { id: ctx.studioId }, data: { stripeCustomerId: 'cus_1' } });
    const get = () => db.studio.findUniqueOrThrow({ where: { id: ctx.studioId } });
    const sub = { id: 'sub_1', customer: 'cus_1', status: 'active', priceId: 'price_agency', periodEnd: new Date(Date.now() + 30 * 864e5), endedAt: null };
    await s.applySubscription(db, sub);
    expect(await get()).toMatchObject({ plan: 'AGENCY', status: 'ACTIVE' });
    await s.applySubscription(db, { ...sub, status: 'past_due' });
    const first = (await get()).graceUntil!;
    expect(Math.round((first.getTime() - Date.now()) / 864e5)).toBe(7);
    await s.applySubscription(db, { ...sub, status: 'past_due' }, new Date(Date.now() + 3 * 864e5));
    expect((await get()).graceUntil).toEqual(first);
    expect((await s.adminOverview(db)).mrrCents).toBeGreaterThanOrEqual(24900);
    await s.applySubscription(db, { ...sub, id: 'sub_velha', status: 'canceled' });
    expect((await get()).status).toBe('PAST_DUE');
    await s.applySubscription(db, { ...sub, status: 'canceled', endedAt: new Date() });
    expect(await get()).toMatchObject({ status: 'CANCELED', canceledAt: expect.any(Date) });
  });
  it('webhook: recusa assinatura errada, aceita a certa e ignora repetição', async () => {
    const body = JSON.stringify({ id: 'evt_1', object: 'event', type: 'invoice.paid', data: { object: {} } });
    const t = Math.floor(Date.now() / 1000);
    const sign = (secret: string) => `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
    await expect(s.handleStripeWebhook(db, body, sign('outro'))).rejects.toThrow('Assinatura inválida');
    await expect(s.handleStripeWebhook(db, body, null)).rejects.toThrow('ausente');
    expect(await s.handleStripeWebhook(db, body, sign('whsec_teste'))).toBe('ok');
    expect(await s.handleStripeWebhook(db, body, sign('whsec_teste'))).toBe('repeated');
  });
});

describe('webhooks de saída', () => {
  it('recusa destinos internos', () => {
    for (const ip of ['127.0.0.1', '10.1.1.1', '169.254.169.254', '192.168.0.1', '172.20.0.1', '100.64.1.1', '::1', '::ffff:127.0.0.1', 'fd00::1', 'fe80::1', '2002:7f00:1::', '64:ff9b::a00:1']) expect(s.isPublicAddress(ip), ip).toBe(false);
    for (const ip of ['8.8.8.8', '2606:4700::1111']) expect(s.isPublicAddress(ip), ip).toBe(true);
    for (const url of ['http://exemplo.com', 'https://localhost/x', 'https://127.0.0.1', 'https://[::1]/', 'https://2130706433/', 'https://a:b@exemplo.com', 'ftp://x', 'x']) expect(() => s.assertWebhookUrl(url), url).toThrow();
  });
  it('nome digitado pelo cliente não vira menção nem link', () => {
    const p = { text: 'Aprovada por <!channel> @everyone [x](http://mal)', url: 'https://app/x', data: {} };
    expect(JSON.parse(webhookBody('SLACK', 'e', p)).text).toContain('&lt;!channel&gt;');
    const d = JSON.parse(webhookBody('DISCORD', 'e', p));
    expect(d.allowed_mentions).toEqual({ parse: [] });
    expect(d.content).toContain('\\[x\\]\\(');
  });
});
