'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  addWebhook, changeRole, createLink, createPiece, createProject, deleteProject, inviteMember, listLinks, openPortal, publishVersion, removeMember, removeWebhook, revokeInvitation, revokeLink, setArchived, startCheckout, updateStudio, type Ctx,
} from '@aprova/server';
import { db, requireContext } from '@/lib/auth';
import { attempt, type FormState } from '@/lib/form';

const s = (f: FormData, k: string) => String(f.get(k) ?? '');

/** Ação autenticada: contexto do estúdio, erros por campo e página atualizada no fim. */
async function run(form: FormData, fn: (ctx: Ctx) => Promise<string | void>): Promise<FormState> {
  const { ctx } = await requireContext();
  const r = await attempt(form, () => fn(ctx));
  if (r.ok) revalidatePath('/', 'layout');
  return r;
}

export async function criarProjeto(_: FormState, form: FormData): Promise<FormState> {
  let id = '';
  const r = await run(form, async (ctx) => {
    ({ id } = await createProject(db, ctx, { name: s(form, 'name'), clientId: s(form, 'clientId'), clientName: s(form, 'clientName') }));
  });
  if (r.ok) redirect(`/projetos/${id}`);
  return r;
}
export async function criarPeca(projectId: string, _: FormState, form: FormData): Promise<FormState> {
  let id = '';
  const r = await run(form, async (ctx) => { ({ id } = await createPiece(db, ctx, projectId, { name: s(form, 'name') })); });
  if (r.ok) redirect(`/pecas/${id}/nova`);
  return r;
}
export async function arquivar(id: string, arquivado: boolean, _: FormState, form: FormData) {
  return run(form, (ctx) => setArchived(db, ctx, id, arquivado));
}
export async function excluirProjeto(id: string, _: FormState, form: FormData): Promise<FormState> {
  const r = await run(form, (ctx) => deleteProject(db, ctx, id));
  if (r.ok) redirect('/projetos');
  return r;
}

export async function criarLink(projectId: string, _: FormState, form: FormData) {
  return run(form, async (ctx) => {
    await createLink(db, ctx, projectId, { password: s(form, 'password'), expiresOn: s(form, 'expiresOn') });
    return 'Link criado.';
  });
}
export async function revogarLink(id: string, _: FormState, form: FormData) {
  return run(form, (ctx) => revokeLink(db, ctx, id));
}
/** Envia a versão ao cliente e devolve um link ativo do projeto (cria um, se ainda não houver). */
export async function enviarAoCliente(projectId: string, versionId: string | null): Promise<{ url?: string; avisados?: number; erro?: string }> {
  const { ctx } = await requireContext();
  let out: { url?: string; avisados?: number } = {};
  const r = await attempt(new FormData(), async () => {
    const avisados = versionId ? (await publishVersion(db, ctx, versionId)).notified : 0;
    const ativo = (await listLinks(db, ctx, projectId)).find((l) => l.url);
    out = { avisados, url: ativo?.url ?? (await createLink(db, ctx, projectId)).url };
  });
  revalidatePath('/', 'layout');
  return r.ok ? out : { erro: r.message };
}

export async function convidar(_: FormState, form: FormData) {
  return run(form, async (ctx) => {
    await inviteMember(db, ctx, { email: s(form, 'email'), role: s(form, 'role') });
    return 'Convite enviado.';
  });
}
export async function cancelarConvite(id: string, _: FormState, form: FormData) {
  return run(form, (ctx) => revokeInvitation(db, ctx, id));
}
export async function mudarPerfil(id: string, _: FormState, form: FormData) {
  return run(form, async (ctx) => { await changeRole(db, ctx, id, s(form, 'role')); return 'Perfil atualizado.'; });
}
export async function removerMembro(id: string, _: FormState, form: FormData) {
  return run(form, (ctx) => removeMember(db, ctx, id));
}

export async function salvarEstudio(_: FormState, form: FormData) {
  return run(form, async (ctx) => {
    const f = form.get('logo');
    await updateStudio(db, ctx, { name: s(form, 'name'), brandColor: s(form, 'brandColor'), logo: f instanceof File && f.size ? Buffer.from(await f.arrayBuffer()) : null, removeLogo: form.get('removerLogo') === 'on' });
    return 'Alterações salvas.';
  });
}
export async function criarWebhook(_: FormState, form: FormData) {
  return run(form, async (ctx) => { await addWebhook(db, ctx, { url: s(form, 'url'), kind: s(form, 'kind') }); return 'Webhook adicionado.'; });
}
export async function excluirWebhook(id: string, _: FormState, form: FormData) {
  return run(form, (ctx) => removeWebhook(db, ctx, id));
}

export async function assinar(plano: string, _: FormState, form: FormData): Promise<FormState> {
  let url = '';
  const r = await run(form, async (ctx) => { url = await startCheckout(db, ctx, plano); });
  if (r.ok) redirect(url);
  return r;
}
export async function gerenciarAssinatura(_: FormState, form: FormData): Promise<FormState> {
  let url = '';
  const r = await run(form, async (ctx) => { url = await openPortal(db, ctx); });
  if (r.ok) redirect(url);
  return r;
}
