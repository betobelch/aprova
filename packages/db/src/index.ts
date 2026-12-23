export { createPrisma, getDb, type Db } from './client';
export { forStudio, scopeArgs, TENANT_MODELS, type ScopedDb } from './scoped';
export { Prisma, PrismaClient } from './generated/prisma/client';
export type * from './generated/prisma/client';
