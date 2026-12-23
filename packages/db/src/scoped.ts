import type { Db } from './client';

/**
 * Modelos que pertencem a um estúdio. Qualquer consulta a eles feita pelo cliente
 * com escopo recebe `studioId` no filtro, e toda criação recebe `studioId` nos dados,
 * mesmo que quem chamou tenha esquecido ou tentado passar outro valor.
 */
export const TENANT_MODELS = new Set([
  'Membership', 'Invitation', 'Client', 'Project', 'Piece', 'Version', 'Page', 'Comment', 'Reply',
  'Attachment', 'ShareLink', 'Reviewer', 'LinkAccess', 'Decision', 'WebhookEndpoint',
]);

const UNIQUE_OPS = new Set(['findUnique', 'findUniqueOrThrow', 'update', 'delete']);
const FILTER_OPS = new Set([
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
  'updateMany',
  'updateManyAndReturn',
  'deleteMany',
]);

type AnyArgs = Record<string, unknown> & { where?: Record<string, unknown>; data?: unknown };

export function scopeArgs(operation: string, args: AnyArgs | undefined, studioId: string): AnyArgs {
  const a: AnyArgs = { ...(args ?? {}) };
  if (UNIQUE_OPS.has(operation)) {
    a.where = { ...(a.where ?? {}), studioId };
  } else if (FILTER_OPS.has(operation)) {
    a.where = a.where ? { AND: [a.where, { studioId }] } : { studioId };
  } else if (operation === 'create') {
    a.data = { ...(a.data as object), studioId };
  } else if (operation === 'createMany' || operation === 'createManyAndReturn') {
    const rows = Array.isArray(a.data) ? a.data : [a.data];
    a.data = rows.map((row) => ({ ...(row as object), studioId }));
  } else if (operation === 'upsert') {
    a.where = { ...(a.where ?? {}), studioId };
    a.create = { ...(a.create as object), studioId };
  } else {
    throw new Error(`Operação ${operation} não suportada no cliente com escopo.`);
  }
  return a;
}

export function forStudio(db: Db, studioId: string) {
  if (!studioId) throw new Error('forStudio: studioId obrigatório.');
  return db.$extends({
    name: 'tenant-scope',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!TENANT_MODELS.has(model)) return query(args);
          return query(scopeArgs(operation, args as AnyArgs, studioId) as typeof args);
        },
      },
    },
  });
}

export type ScopedDb = ReturnType<typeof forStudio>;
