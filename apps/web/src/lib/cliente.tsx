import { resolveAccess } from '@aprova/core';
import { signedUrl } from '@aprova/server';
import { EntradaCliente, LinkEncerrado } from '@/components/entrada-cliente';
import { db, getReviewer } from './auth';

/** Portaria da área do cliente: devolve a tela a mostrar (link encerrado ou entrada) ou o cliente identificado e a marca. */
export async function portaria(token: string, destino = '') {
  const acesso = await getReviewer(token);
  if (!acesso) return { tela: <LinkEncerrado /> } as const;
  const studio = await db.studio.findUniqueOrThrow({ where: { id: acesso.link.studioId } });
  const propria = resolveAccess(studio).plan.branding;
  const marca = { nome: studio.name, logo: propria && studio.logoKey ? await signedUrl(studio.logoKey) : null, cor: propria ? studio.brandColor : null };
  if (!acesso.actor) return { tela: <EntradaCliente token={token} destino={destino} estudio={studio.name} logo={marca.logo} senha={Boolean(acesso.link.passwordHash)} /> } as const;
  return { tela: null, actor: acesso.actor, projeto: acesso.link.project, marca } as const;
}
