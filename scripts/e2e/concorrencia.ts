// Pedidos simultâneos no PostgreSQL real, que o banco embutido dos testes (uma conexão só) não reproduz.
// Precisa da infraestrutura e das migrações. Cria um estúdio próprio e o apaga no fim.
import fs from 'node:fs';
import path from 'node:path';
import { config } from 'dotenv';
import { getDb } from '@aprova/db';
import * as s from '@aprova/server';
import { processVersion } from '@aprova/server/worker';

config({ path: path.resolve(import.meta.dirname, '../../.env'), quiet: true });
if (process.env.NODE_ENV === 'production') throw new Error('Só para desenvolvimento.');
const db = getDb();
const SENHA = 'senha-de-teste-1';
let falhas = 0;
const ok = (nome: string, cond: boolean, extra: unknown = '') => { if (!cond) falhas++; console.log(`${cond ? '✓' : '✗'} ${nome}${cond ? '' : ` (${JSON.stringify(extra)})`}`); };
const juntos = async <T>(n: number, fn: (i: number) => Promise<T>) => {
  const r = await Promise.allSettled(Array.from({ length: n }, (_, i) => fn(i)));
  return { certos: r.flatMap((x) => (x.status === 'fulfilled' ? [x.value] : [])), erros: r.flatMap((x) => (x.status === 'rejected' ? [String((x.reason as Error).message).slice(0, 160)] : [])) };
};

await s.ensureBucket();
const user = await db.user.create({ data: { email: `conc-${Date.now()}@teste.dev`, name: 'Teste', passwordHash: await s.hashPassword(SENHA), emailVerifiedAt: new Date() } });
const studio = await db.studio.create({ data: { name: 'Concorrência', trialEndsAt: new Date(Date.now() + 864e5), memberships: { create: { userId: user.id, role: 'OWNER' } } } });
try {
  const ctx = (await s.resolveContext(db, user.id, studio.id))!;
  const projeto = await s.createProject(db, ctx, { name: 'Projeto', clientName: 'Cliente' });
  const peca = await s.createPiece(db, ctx, projeto.id, { name: 'Peça' });
  const file = fs.readFileSync(path.resolve(import.meta.dirname, '../../apps/web/public/amostras/post-v1.webp'));

  const envios = await juntos(4, () => s.createVersion(db, ctx, peca.id, { file, fileName: 'a.webp', carryOpen: true }));
  const numeros = (await db.version.findMany({ where: { pieceId: peca.id }, orderBy: { number: 'asc' } })).map((v) => v.number);
  ok('envios simultâneos não repetem nem pulam número', numeros.length === envios.certos.length && numeros.every((n, i) => n === i + 1), { numeros, erros: envios.erros });

  const atual = (await db.version.findFirst({ where: { pieceId: peca.id }, orderBy: { number: 'desc' } }))!;
  await processVersion(db, atual.id);
  await s.publishVersion(db, ctx, atual.id);
  const token = (await s.createLink(db, ctx, projeto.id)).url.split('/r/')[1]!;
  const meta = { ip: '203.0.113.10', userAgent: 'teste' };
  const { session } = await s.enterLink(db, token, { name: 'Ana', email: 'ana@exemplo.com' }, meta);
  const ana = (await s.resolveReviewer(db, token, session, meta))!.actor!;

  const coment = await juntos(8, (i) => s.addComment(db, ana, atual.id, { body: `c${i}`, anchor: { x: 0.1, y: 0.1 }, page: 0 }));
  const marcas = (await db.comment.findMany({ where: { versionId: atual.id } })).map((c) => c.number).sort((a, b) => a - b);
  ok('comentários simultâneos têm números únicos', coment.erros.length === 0 && marcas.length === 8 && new Set(marcas).size === 8, { marcas, erros: coment.erros });

  const aprov = await juntos(5, () => s.decide(db, ana, atual.id, { type: 'APPROVED' }));
  const total = await db.decision.count({ where: { versionId: atual.id, type: 'APPROVED' } });
  ok('cinco cliques em aprovar geram uma aprovação só', total === 1, { total, erros: aprov.erros });
  const depois = await juntos(3, () => s.addComment(db, ana, atual.id, { body: 'tarde', anchor: { x: 0.1, y: 0.1 }, page: 0 }));
  ok('versão aprovada recusa comentário', depois.certos.length === 0);

  await db.studio.update({ where: { id: studio.id }, data: { plan: 'SOLO', status: 'ACTIVE' } });
  const solo = (await s.resolveContext(db, user.id, studio.id))!;
  const projetos = await juntos(10, (i) => s.createProject(db, solo, { name: `Projeto ${i}`, clientName: 'Cliente' }));
  const ativos = await db.project.count({ where: { studioId: studio.id } });
  ok('limite de 5 projetos vale com pedidos simultâneos', ativos === 5, { ativos, erros: projetos.erros });
} catch (e) {
  ok(`roteiro interrompido: ${(e as Error).message}`, false);
} finally {
  // A exclusão LGPD precisa funcionar mesmo com uma versão aprovada e travada.
  const erro = await s.deleteAccount(db, user.id, SENHA).then(() => null, (e: Error) => e.message);
  ok('excluir a conta apaga o estúdio e as versões aprovadas', !erro && !(await db.studio.findUnique({ where: { id: studio.id } })), erro);
}
console.log(falhas ? `${falhas} falha(s)` : 'Tudo certo');
process.exit(falhas ? 1 : 0);
