import { dateTime } from '@aprova/core';
import { listWebhooks } from '@aprova/server';
import { criarWebhook, excluirWebhook } from '@/app/acoes/estudio';
import { Confirmar } from '@/components/dialogo';
import { Campo, Escolha, Formulario } from '@/components/formulario';
import { db, requireContext } from '@/lib/auth';

export const metadata = { title: 'Integrações' };
const TIPO = { GENERIC: 'n8n ou outro (JSON assinado)', SLACK: 'Slack', DISCORD: 'Discord' };
export default async function Integracoes() {
  const { ctx } = await requireContext();
  if (ctx.role !== 'OWNER') return <p>Só o dono do estúdio configura integrações.</p>;
  const hooks = await listWebhooks(db, ctx);
  return (
    <>
      <p className="estreito suave">Avisamos quando chegam comentários (agrupados), quando uma versão é enviada, aprovada ou recebe pedido de ajustes.</p>
      {hooks.length > 0 && <div className="rolar" style={{ marginTop: 'var(--e-4)' }}><table><thead><tr><th>Destino</th><th>Última entrega</th><th><span className="so-leitor">Ações</span></th></tr></thead><tbody>
        {hooks.map((h) => <tr key={h.id}><td><strong>{TIPO[h.kind]}</strong><br /><span className="suave">{new URL(h.url).host}</span>{h.secret && <details><summary>Segredo da assinatura</summary><code className="mono" style={{ overflowWrap: 'anywhere' }}>{h.secret}</code></details>}</td><td className="mono">{h.lastAt ? `${h.lastStatus}, ${dateTime(h.lastAt)}` : 'Nenhuma ainda'}</td><td className="num"><Confirmar botao="Remover" classe="botao nu" titulo="Remover o webhook?" texto="O destino para de receber avisos." confirmar="Remover" action={excluirWebhook.bind(null, h.id)} /></td></tr>)}
      </tbody></table></div>}
      <section className="secao estreito"><h2>Adicionar webhook</h2><Formulario action={criarWebhook} enviar="Adicionar"><Escolha nome="kind" rotulo="Serviço" opcoes={[['SLACK', TIPO.SLACK], ['DISCORD', TIPO.DISCORD], ['GENERIC', TIPO.GENERIC]]} /><Campo nome="url" rotulo="Endereço" type="url" placeholder="https://" dica="Copie do Slack, do Discord ou do seu fluxo no n8n." /></Formulario>
        <p className="suave" style={{ marginTop: 'var(--e-4)' }}>No formato JSON, confira o cabeçalho <code className="mono">X-Aprova-Signature</code>: <code className="mono">v1</code> é o HMAC-SHA256 de <code className="mono">t.corpo</code> com o segredo.</p></section>
    </>
  );
}
