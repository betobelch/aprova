import Link from 'next/link';
import { resolveAccess, shortDate } from '@aprova/core';
import { accessReason } from '@aprova/server';
import { sair } from '@/app/acoes/conta';
import { Logo } from '@/components/marca';
import { Navegacao } from '@/components/navegacao';
import { requireContext } from '@/lib/auth';

export default async function LayoutEstudio({ children }: { children: React.ReactNode }) {
  const { user, studio } = await requireContext();
  const acesso = resolveAccess(studio);
  const motivo = accessReason(acesso);
  return (
    <>
      <a className="pular" href="#conteudo">Pular para o conteúdo</a>
      <header className="topo">
        <Logo href="/painel" />
        <Navegacao rotulo="Principal" itens={[['/painel', 'Painel'], ['/projetos', 'Projetos'], ['/configuracoes', 'Configurações'], ...(user.isSuperAdmin ? [['/admin', 'Admin'] as [string, string]] : [])]} />
        <span className="suave so-largo">{studio.name}</span>
        {!studio.demoExpiresAt && studio.status === 'TRIALING' && acesso.writable && <Link className="mono so-largo" href="/configuracoes/plano">Teste até {shortDate(studio.trialEndsAt!)}</Link>}
        <form action={sair}><button className="botao nu">Sair</button></form>
      </header>
      <main id="conteudo" className="miolo">
        {motivo && <p className="aviso ruim" style={{ marginBottom: 'var(--e-5)' }}>{motivo} <Link href="/configuracoes/plano">Ver planos</Link></p>}
        {studio.status === 'PAST_DUE' && acesso.writable && <p className="aviso ruim" style={{ marginBottom: 'var(--e-5)' }}>O último pagamento falhou. Regularize até {shortDate(studio.graceUntil!)}. <Link href="/configuracoes/plano">Atualizar pagamento</Link></p>}
        {children}
      </main>
    </>
  );
}
