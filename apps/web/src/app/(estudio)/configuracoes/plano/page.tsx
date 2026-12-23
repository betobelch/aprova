import { bytes, longDate, money, PLAN_IDS, PLANS, resolveAccess } from '@aprova/core';
import { billingEnabled, usage } from '@aprova/server';
import { assinar, gerenciarAssinatura } from '@/app/acoes/estudio';
import { Formulario } from '@/components/formulario';
import { db, requireContext } from '@/lib/auth';

export const metadata = { title: 'Plano' };
export default async function Plano({ searchParams }: { searchParams: Promise<{ retorno?: string }> }) {
  const { ctx, studio } = await requireContext();
  if (ctx.role !== 'OWNER') return <p>Só o dono do estúdio vê o plano.</p>;
  const [{ retorno }, uso] = [await searchParams, await usage(db, ctx.studioId)];
  const a = resolveAccess(studio);
  const ativo = Boolean(studio.stripeSubscriptionId) && studio.status !== 'CANCELED';
  const linhas: Array<[string, string, number]> = [
    ['Projetos ativos', `${uso.projects} de ${a.plan.activeProjects}`, uso.projects / a.plan.activeProjects],
    ['Pessoas na equipe', `${uso.members} de ${a.plan.members}`, uso.members / a.plan.members],
    ['Armazenamento', `${bytes(uso.storageBytes)} de ${bytes(a.plan.storageBytes)}`, uso.storageBytes / a.plan.storageBytes],
  ];
  return (
    <>
      {retorno === 'ok' && !ativo && <p className="aviso">Pagamento recebido pelo Stripe. A confirmação chega em alguns segundos; recarregue a página.</p>}
      <div className="estreito">
        <p>{studio.status === 'TRIALING' ? <>Você está no teste, com os limites do plano {a.plan.name}, até <strong>{longDate(studio.trialEndsAt!)}</strong>.</> : <>Plano <strong>{a.plan.name}</strong>{studio.currentPeriodEnd && `, período até ${longDate(studio.currentPeriodEnd)}`}.</>}</p>
        <dl style={{ margin: 'var(--e-4) 0' }}>{linhas.map(([t, v, n]) => <div key={t} style={{ padding: 'var(--e-2) 0', display: 'grid', gridTemplateColumns: '1fr auto' }}><dt>{t}</dt><dd className="mono">{v}</dd><dd style={{ gridColumn: '1 / -1' }}><progress value={Math.min(1, n)} aria-label={`${t}: ${v}`} /></dd></div>)}</dl>
        {ativo && <Formulario action={gerenciarAssinatura} enviar="Trocar de plano, pagamento ou cancelar" variante="" />}
      </div>
      {!ativo && <section className="secao"><h2>Escolher um plano</h2>
        {!billingEnabled() && <p className="aviso" style={{ marginBottom: 'var(--e-4)' }}>A cobrança ainda não está configurada nesta instalação. Os botões ficam sem efeito até as chaves do Stripe serem informadas.</p>}
        <div className="rolar"><table><thead><tr><th>Plano</th><th>Projetos ativos</th><th>Pessoas</th><th>Arquivos</th><th>Marca própria</th><th>Por mês</th><th><span className="so-leitor">Assinar</span></th></tr></thead><tbody>
          {PLAN_IDS.map((id) => { const p = PLANS[id]; return <tr key={id}><td><strong>{p.name}</strong></td><td>{p.activeProjects}</td><td>{p.members}</td><td>{bytes(p.storageBytes)}</td><td>{p.branding ? 'Sim' : 'Não'}</td><td>{money(p.priceCents)}</td><td><Formulario className="" action={assinar.bind(null, id)} enviar="Assinar" variante="" /></td></tr>; })}
        </tbody></table></div></section>}
    </>
  );
}
