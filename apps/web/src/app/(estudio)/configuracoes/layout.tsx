import { can } from '@aprova/core';
import { Navegacao } from '@/components/navegacao';
import { requireContext } from '@/lib/auth';

export default async function LayoutConfiguracoes({ children }: { children: React.ReactNode }) {
  const { ctx } = await requireContext();
  const dono = can(ctx.role, 'studio:manage');
  return (
    <>
      <div className="cabeca" style={{ marginBottom: 'var(--e-4)' }}><h1>Configurações</h1></div>
      <Navegacao className="abas" rotulo="Configurações" itens={[['/configuracoes', 'Estúdio'], ['/configuracoes/equipe', 'Equipe'], ...(dono ? ([['/configuracoes/integracoes', 'Integrações'], ['/configuracoes/plano', 'Plano']] as [string, string][]) : []), ['/configuracoes/conta', 'Sua conta']]} />
      {children}
    </>
  );
}
