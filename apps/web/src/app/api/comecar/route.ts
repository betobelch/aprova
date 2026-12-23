import { ForbiddenError, MAX_ARTWORK_BYTES, sniff } from '@aprova/core';
import { createPiece, createProject, createVersion, UserError } from '@aprova/server';
import { fileFrom, readForm, route, str } from '@/lib/api';
import { db } from '@/lib/auth';

/** Primeiro acesso: projeto, peça e primeira versão de uma vez. */
export const POST = route<object>(async ({ req, actor }) => {
  if (actor.kind !== 'member') throw new ForbiddenError();
  const form = await readForm(req, MAX_ARTWORK_BYTES);
  const upload = await fileFrom(form, 'arquivo');
  // Antes de criar qualquer coisa, para um arquivo errado não deixar um projeto vazio para trás.
  if (!upload || !sniff(upload.file)) throw new UserError('Escolha um arquivo PNG, JPG, WebP ou PDF.');
  const project = await createProject(db, actor, { name: str(form, 'projeto'), clientName: str(form, 'cliente') });
  const piece = await createPiece(db, actor, project.id, { name: str(form, 'peca') });
  await createVersion(db, actor, piece.id, { ...upload, carryOpen: false });
  return { url: `/pecas/${piece.id}` };
});
