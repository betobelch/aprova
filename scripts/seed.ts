// Gera os dados de demonstração. Uso: npm run db:seed (com a infraestrutura no ar)
// Envia os layouts fictícios ao armazenamento e, fora de produção, cria um estúdio fixo com o mesmo conteúdo.
import path from 'node:path';
import { config } from 'dotenv';
import { getDb } from '@aprova/db';
import { createDemo, ensureBucket, env } from '@aprova/server';
import { prepareDemo } from '@aprova/server/worker';

config({ path: path.resolve(import.meta.dirname, '../.env'), quiet: true });
const db = getDb();
const conta = { email: 'dona@exemplo.test', password: 'demonstracao-1' };
await ensureBucket();
await prepareDemo(path.resolve(import.meta.dirname, '../apps/web/public/amostras'));
console.log(`Layouts prontos. Demonstração em ${env.appUrl}/experimentar`);
if (process.env.NODE_ENV !== 'production') {
  if (await db.user.findUnique({ where: { email: conta.email } })) console.log('Estúdio de desenvolvimento já existe.');
  else console.log(`Link do cliente: ${env.appUrl}/r/${(await createDemo(db, { ip: '127.0.0.1' }, conta)).links[0]!.token}`);
  console.log(`Entre com ${conta.email} / ${conta.password}`);
}
process.exit(0);
