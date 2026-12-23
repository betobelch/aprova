import { bytes, longDate, money, PLANS } from '@aprova/core';
import { adminOverview } from '@aprova/server';
import { Logo } from '@/components/marca';
import { db, requireSuperAdmin } from '@/lib/auth';

export const metadata = { title: 'Administração' };
const STATUS = { TRIALING: 'Teste', ACTIVE: 'Ativo', PAST_DUE: 'Pagamento pendente', CANCELED: 'Cancelado' };
export default async function Admin() {
  await requireSuperAdmin();
  const d = await adminOverview(db);
  return (
    <>
      <header className="topo"><Logo href="/painel" /><strong>Administração</strong></header>
      <main className="miolo">
        <div className="cabeca"><h1>Estúdios</h1></div>
        <table className="estreito"><tbody>
          {[['Receita mensal recorrente', money(d.mrrCents)], ['Estúdios pagantes', d.paying], ['Testes ativos', d.trials], ['Cancelamentos em 30 dias', d.canceled30d], ['Armazenamento usado', bytes(d.storageBytes)]].map(([t, v]) => <tr key={t}><th scope="row">{t}</th><td className="num">{v}</td></tr>)}
        </tbody></table>
        <section className="secao"><h2>Todos os estúdios</h2><div className="rolar"><table><thead><tr><th>Estúdio</th><th>Situação</th><th>Plano</th><th>Desde</th><th className="num">Equipe</th><th className="num">Arquivos</th></tr></thead><tbody>
          {d.rows.map((r) => <tr key={r.id}><td><strong>{r.name}</strong><br /><span className="suave">{r.owner}</span></td><td>{STATUS[r.status]}{r.status === 'TRIALING' && (r.access.writable ? ` até ${longDate(r.trialEndsAt!)}` : ' encerrado')}</td><td>{r.status === 'TRIALING' ? '' : PLANS[r.plan].name}</td><td className="mono">{longDate(r.createdAt)}</td><td className="num">{r.members}</td><td className="num">{bytes(r.storageBytes)}</td></tr>)}
        </tbody></table></div></section>
      </main>
    </>
  );
}
