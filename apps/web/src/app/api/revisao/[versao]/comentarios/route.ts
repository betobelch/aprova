import { MAX_ATTACHMENT_BYTES } from '@aprova/core';
import { addComment } from '@aprova/server';
import { fileFrom, json, readForm, route, str } from '@/lib/api';
import { db } from '@/lib/auth';

export const POST = route<{ versao: string }>(async ({ req, params, actor }) => {
  const form = await readForm(req, MAX_ATTACHMENT_BYTES);
  return addComment(db, actor, params.versao, { body: str(form, 'texto'), anchor: json(str(form, 'posicao')), page: Number(str(form, 'pagina')), attachment: await fileFrom(form, 'anexo') });
});
