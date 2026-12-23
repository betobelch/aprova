import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client';

export function createPrisma(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('DATABASE_URL não definida.');
  return new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 10 }) });
}

export type Db = ReturnType<typeof createPrisma>;

const globalForPrisma = globalThis as unknown as { __aprovaPrisma?: Db };

/** Instância única por processo (o hot reload do Next recria módulos, não conexões). */
export function getDb(): Db {
  globalForPrisma.__aprovaPrisma ??= createPrisma();
  return globalForPrisma.__aprovaPrisma;
}
