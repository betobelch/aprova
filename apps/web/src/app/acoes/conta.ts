'use server';
import { redirect } from 'next/navigation';
import { acceptInvitation, deleteAccount, login, requestPasswordReset, resetPassword, signup, verifyEmail } from '@aprova/server';
import { db, endSession, getSession, requestMeta, startSession } from '@/lib/auth';
import { attempt, type FormState } from '@/lib/form';

const s = (f: FormData, k: string) => String(f.get(k) ?? '');

export async function cadastrar(_: FormState, form: FormData): Promise<FormState> {
  let email = '';
  const r = await attempt(form, async () => {
    ({ email } = await signup(db, { studioName: s(form, 'studioName'), name: s(form, 'name'), email: s(form, 'email'), password: s(form, 'password'), acceptTerms: form.get('aceite') === 'on' }, await requestMeta()));
  });
  if (r.ok) redirect(`/cadastro/confirme?email=${encodeURIComponent(email)}`);
  return r;
}

export async function entrar(_: FormState, form: FormData): Promise<FormState> {
  const r = await attempt(form, async () => {
    const { userId } = await login(db, { email: s(form, 'email'), password: s(form, 'password') }, await requestMeta());
    await startSession(userId);
  });
  // Só o token de convite volta daqui: aceitar uma URL qualquer permitiria redirecionar para fora.
  const convite = s(form, 'convite');
  if (r.ok) redirect(/^[\w-]{20,60}$/.test(convite) ? `/convite/${convite}` : '/painel');
  return r;
}

export async function sair() {
  await endSession();
  redirect('/entrar');
}

export async function confirmarEmail(_: FormState, form: FormData): Promise<FormState> {
  const r = await attempt(form, async () => startSession((await verifyEmail(db, s(form, 'token'))).userId));
  if (r.ok) redirect('/painel');
  return r;
}

export async function esqueciSenha(_: FormState, form: FormData): Promise<FormState> {
  return attempt(form, async () => {
    await requestPasswordReset(db, s(form, 'email'));
    return 'Se houver uma conta com este e-mail, o link chega em instantes.';
  });
}

export async function novaSenha(_: FormState, form: FormData): Promise<FormState> {
  const r = await attempt(form, async () => startSession((await resetPassword(db, s(form, 'token'), s(form, 'password'))).userId));
  if (r.ok) redirect('/painel');
  return r;
}

export async function aceitarConvite(_: FormState, form: FormData): Promise<FormState> {
  const r = await attempt(form, async () => {
    const session = await getSession();
    const novo = form.has('name');
    if (!novo && !session) redirect('/entrar');
    const out = await acceptInvitation(db, s(form, 'token'), novo ? { signup: { name: s(form, 'name'), password: s(form, 'password'), acceptTerms: form.get('aceite') === 'on' } } : { userId: session!.user.id });
    await startSession(out.userId, out.studioId);
  });
  if (r.ok) redirect('/painel');
  return r;
}

export async function excluirConta(_: FormState, form: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session) redirect('/entrar');
  const r = await attempt(form, async () => {
    await deleteAccount(db, session.user.id, s(form, 'password'));
    await endSession();
  });
  if (r.ok) redirect('/');
  return r;
}
