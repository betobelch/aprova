import { MAX_ATTACHMENT_BYTES } from '@aprova/core';
import { addReply } from '@aprova/server';
import { fileFrom, readForm, route, str } from '@/lib/api';
import { db } from '@/lib/auth';

export const POST = route<{ id: string }>(async ({ req, params, actor }) => {
  const form = await readForm(req, MAX_ATTACHMENT_BYTES);
  return addReply(db, actor, params.id, { body: str(form, 'texto'), attachment: await fileFrom(form, 'anexo') });
});
