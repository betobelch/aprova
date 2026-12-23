// Dados fictícios para desenvolvimento. Uso: npm run db:seed (com a infraestrutura no ar)
import fs from 'node:fs';
import path from 'node:path';
import { config } from 'dotenv';
import { getDb } from '@aprova/db';
import * as s from '@aprova/server';
import { processVersion } from '@aprova/server/worker';

config({ path: path.resolve(import.meta.dirname, '../.env'), quiet: true });
if (process.env.NODE_ENV === 'production') throw new Error('O seed é só para desenvolvimento.');
const db = getDb();
const email = 'demo@aprova.local';
const senha = 'demonstracao-1';
if (await db.user.findUnique({ where: { email } })) {
  console.log(`Já existe. Entre com ${email} / ${senha}`);
  process.exit(0);
}
await s.ensureBucket();
const passwordHash = await s.hashPassword(senha);
const pessoa = (mail: string, name: string) => db.user.create({ data: { email: mail, name, passwordHash, emailVerifiedAt: new Date() } });
const [lia, davi] = [await pessoa(email, 'Lia Prado'), await pessoa('davi@aprova.local', 'Davi Reis')];
const studio = await db.studio.create({ data: { name: 'Estúdio Prado (exemplo)', brandColor: '#1F4E79', trialEndsAt: new Date(Date.now() + 14 * 864e5), memberships: { create: [{ userId: lia.id, role: 'OWNER' }, { userId: davi.id, role: 'DESIGNER' }] } } });
const ctx = (await s.resolveContext(db, lia.id, studio.id))!;
const eu = { kind: 'member' as const, ...ctx };
const img = (n: string) => fs.readFileSync(path.resolve(import.meta.dirname, `../apps/web/public/amostras/${n}.webp`));
const projeto = await s.createProject(db, ctx, { name: 'Site e redes', clientName: 'Padaria Aurora' });
const link = await s.createLink(db, ctx, projeto.id);
const meta = { ip: '203.0.113.10', userAgent: 'seed' };
const { session } = await s.enterLink(db, link.url.split('/r/')[1]!, { name: 'Ana', email: 'ana@exemplo.com' }, meta);
const ana = (await s.resolveReviewer(db, link.url.split('/r/')[1]!, session, meta))!.actor!;
async function versao(pieceId: string, arquivo: string, note?: string) {
  const v = await s.createVersion(db, ctx, pieceId, { file: img(arquivo), fileName: `${arquivo}.webp`, note, carryOpen: true });
  await processVersion(db, v.id);
  await s.publishVersion(db, ctx, v.id);
  return v;
}
const home = await s.createPiece(db, ctx, projeto.id, { name: 'Home do site' });
const v1 = await versao(home.id, 'home-v1');
const c1 = await s.addComment(db, ana, v1.id, { body: 'Texto apagado, difícil de ler no celular.', anchor: { x: 0.05, y: 0.262, w: 0.33, h: 0.03 }, page: 0 });
const c2 = await s.addComment(db, ana, v1.id, { body: 'O botão pode dizer "Encomendar pão"?', anchor: { x: 0.056, y: 0.317 }, page: 0 });
await s.addReply(db, eu, c2.id, { body: '@Davi Reis, troca junto com os outros ajustes?' });
await s.updateComment(db, eu, c2.id, { assigneeId: davi.id });
await s.updateComment(db, eu, c1.id, { status: 'RESOLVED' });
await s.decide(db, ana, v1.id, { type: 'CHANGES_REQUESTED', note: 'Falta pouco.' });
await versao(home.id, 'home-v2', 'Título maior, botão mais visível e textos finais.');
const post = await s.createPiece(db, ctx, projeto.id, { name: 'Post de lançamento' });
const p1 = await versao(post.id, 'post-v1');
await s.decide(db, ana, p1.id, { type: 'APPROVED' });
console.log(`Pronto. Entre com ${email} / ${senha}\nLink do cliente: ${link.url}`);
process.exit(0);
