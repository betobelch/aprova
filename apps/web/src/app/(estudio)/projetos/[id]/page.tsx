import Link from 'next/link';
import { can, dateTime, longDate, PIECE_STATUS_LABELS, plural, shortDate } from '@aprova/core';
import { getProject, listLinks } from '@aprova/server';
import { arquivar, criarLink, criarPeca, excluirProjeto, revogarLink } from '@/app/acoes/estudio';
import { Confirmar, Copiar } from '@/components/dialogo';
import { Campo, Formulario } from '@/components/formulario';
import { db, or404, requireContext } from '@/lib/auth';

export const metadata = { title: 'Projeto' };
const EVENTO: Record<string, string> = { ENTRADA: 'Entrou', VISITA: 'Voltou', SENHA_INCORRETA: 'Senha incorreta' };
const ESTADO = { active: 'Ativo', revoked: 'Revogado', expired: 'Vencido' };

export default async function Projeto({ params }: { params: Promise<{ id: string }> }) {
  const { ctx } = await requireContext();
  const p = await or404(getProject(db, ctx, (await params).id));
  const escreve = can(ctx.role, 'work:write');
  const links = escreve ? await listLinks(db, ctx, p.id) : [];
  return (
    <>
      <div className="migalha"><Link href="/projetos">Projetos</Link> / {p.client.name}</div>
      <div className="cabeca"><h1>{p.name}</h1>
        {escreve && <div className="acoes">
          {p.archivedAt ? <Formulario className="" action={arquivar.bind(null, p.id, false)} enviar="Reativar projeto" variante="" /> : <Confirmar botao="Arquivar" titulo="Arquivar o projeto?" texto="Ele sai do painel e deixa de contar no limite do plano. Os links do cliente continuam funcionando." confirmar="Arquivar" action={arquivar.bind(null, p.id, true)} />}
          {can(ctx.role, 'studio:manage') && <Confirmar botao="Excluir" classe="botao perigo" titulo="Excluir o projeto?" texto="Peças, versões, comentários, aprovações e comprovantes são apagados. Isso não pode ser desfeito." confirmar="Excluir projeto" action={excluirProjeto.bind(null, p.id)} />}
        </div>}
      </div>
      {p.pieces.length === 0 ? <p className="vazio">Nenhuma peça ainda. Adicione a primeira abaixo.</p> : (
        <div className="pecas">{p.pieces.map((x) => (
          <Link className="peca" key={x.id} href={x.version ? `/pecas/${x.id}` : `/pecas/${x.id}/nova`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <span className="mini">{x.thumb ? <img src={x.thumb} alt="" /> : <span className="mono">{x.version ? 'Preparando' : 'Sem versão'}</span>}</span>
            <strong>{x.name}</strong>
            <span className="pe"><span className="situacao" data-s={x.status}>{PIECE_STATUS_LABELS[x.status]}</span>{x.version && <span className={`carimbo${x.status === 'APPROVED' ? ' verde' : ''}`}>v{x.version.number} · {shortDate(x.version.createdAt)}</span>}</span>
            {x.open > 0 && <span className="suave">{plural(x.open, 'comentário aberto', 'comentários abertos')}</span>}
          </Link>
        ))}</div>
      )}
      {escreve && !p.archivedAt && <section className="secao estreito"><h2>Nova peça</h2><Formulario action={criarPeca.bind(null, p.id)} enviar="Adicionar e enviar arquivo"><Campo nome="name" rotulo="Nome da peça" placeholder="Post de lançamento" /></Formulario></section>}
      {escreve && (
        <section className="secao"><h2>Links do cliente</h2>
          {links.length === 0 && <p className="suave" style={{ marginBottom: 'var(--e-4)' }}>Nenhum link. O cliente entra por ele sem criar conta.</p>}
          {links.map((l) => (
            <div key={l.id} style={{ padding: 'var(--e-3) 0', borderBottom: '1px solid var(--linha)', display: 'grid', gap: 'var(--e-2)' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--e-3)', alignItems: 'center' }}>
                <strong>{ESTADO[l.state]}</strong><span className="suave">criado em {longDate(l.createdAt)}{l.hasPassword && ', com senha'}{l.expiresAt && `, vale até ${longDate(l.expiresAt)}`}, {plural(l.reviewers, 'pessoa entrou', 'pessoas entraram')}</span>
                {l.url && <><Copiar texto={l.url} /><Confirmar botao="Revogar" classe="botao nu" titulo="Revogar o link?" texto="Quem tem este link perde o acesso na hora. O que já foi registrado continua aqui." confirmar="Revogar link" action={revogarLink.bind(null, l.id)} /></>}
              </div>
              {l.accesses.length > 0 && <details><summary>Acessos recentes</summary><div className="rolar"><table><tbody>{l.accesses.map((a) => <tr key={a.id}><td className="mono">{dateTime(a.createdAt)}</td><td>{EVENTO[a.event] ?? a.event}</td><td>{a.who}</td><td className="mono">{a.ip}</td></tr>)}</tbody></table></div></details>}
            </div>
          ))}
          <div className="estreito" style={{ marginTop: 'var(--e-5)' }}><Formulario action={criarLink.bind(null, p.id)} enviar="Criar link" variante=""><div className="linha-form"><Campo nome="password" rotulo="Senha (opcional)" autoComplete="off" /><Campo nome="expiresOn" rotulo="Vale até (opcional)" type="date" /></div></Formulario></div>
        </section>
      )}
    </>
  );
}
