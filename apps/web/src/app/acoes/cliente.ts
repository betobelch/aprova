'use server';
import { redirect } from 'next/navigation';
import { enterLink, NotFoundError, toggleNotify } from '@aprova/server';
import { db, getReviewer, requestMeta, startReviewer } from '@/lib/auth';
import { attempt, type FormState } from '@/lib/form';

export async function entrarNoLink(token: string, destino: string, _: FormState, form: FormData): Promise<FormState> {
  const s = (k: string) => String(form.get(k) ?? '');
  const r = await attempt(form, async () => {
    try {
      const { session, linkId } = await enterLink(db, token, { name: s('name'), email: s('email'), password: s('password') }, await requestMeta());
      await startReviewer(linkId, session);
    } catch (e) {
      if (e instanceof NotFoundError) redirect(`/r/${encodeURIComponent(token)}`);
      throw e;
    }
  });
  if (r.ok) redirect(`/r/${encodeURIComponent(token)}${/^\/[a-z0-9]+$/.test(destino) ? destino : ''}`);
  return r;
}

export async function avisos(token: string, ligar: boolean, _: FormState, form: FormData): Promise<FormState> {
  return attempt(form, async () => {
    const actor = (await getReviewer(token))?.actor;
    if (actor) await toggleNotify(db, actor, ligar);
    return ligar ? 'Você volta a receber avisos por e-mail.' : 'Você não recebe mais avisos deste projeto.';
  });
}
