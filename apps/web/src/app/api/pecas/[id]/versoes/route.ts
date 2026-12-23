import { ForbiddenError, MAX_ARTWORK_BYTES } from '@aprova/core';
import { createVersion, UserError } from '@aprova/server';
import { fileFrom, readForm, route, str } from '@/lib/api';
import { db } from '@/lib/auth';

export const POST = route<{ id: string }>(async ({ req, params, actor }) => {
  if (actor.kind !== 'member') throw new ForbiddenError();
  const form = await readForm(req, MAX_ARTWORK_BYTES);
  const upload = await fileFrom(form, 'arquivo');
  if (!upload) throw new UserError('Escolha um arquivo.');
  await createVersion(db, actor, params.id, { ...upload, note: str(form, 'nota'), carryOpen: str(form, 'levar') === 'on' });
  return { url: `/pecas/${params.id}` };
});
