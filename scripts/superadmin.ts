// Dá acesso a /admin. Uso: npm run superadmin -- pessoa@dominio.com
import path from 'node:path';
import { config } from 'dotenv';
import { getDb } from '@aprova/db';

config({ path: path.resolve(import.meta.dirname, '../.env'), quiet: true });
const { count } = await getDb().user.updateMany({ where: { email: process.argv[2]?.toLowerCase() ?? '' }, data: { isSuperAdmin: true } });
console.log(count ? 'Acesso liberado.' : 'Nenhum usuário com este e-mail.');
process.exit(count ? 0 : 1);
