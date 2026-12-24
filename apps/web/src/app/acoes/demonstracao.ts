'use server';
import { redirect } from 'next/navigation';
import { createDemo } from '@aprova/server';
import { db, requestMeta, startReviewer, startSession } from '@/lib/auth';
import { attempt, type FormState } from '@/lib/form';

/** Cria a cópia do visitante e já entra dos dois lados: como a equipe e como cada cliente. */
export async function comecarDemonstracao(_: FormState, form: FormData): Promise<FormState> {
  const r = await attempt(form, async () => {
    const d = await createDemo(db, await requestMeta());
    await startSession(d.userId, d.studioId);
    for (const l of d.links) await startReviewer(l.id, l.session);
  });
  if (r.ok) redirect('/experimentar');
  return r;
}
