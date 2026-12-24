import Link from 'next/link';
import { redirect } from 'next/navigation';
import { can, PIECE_STATUS_LABELS, plural } from '@aprova/core';
import { dashboard } from '@aprova/server';
import { AoVivo } from '@/components/ao-vivo';
import { db, requireContext } from '@/lib/auth';

export const metadata = { title: 'Painel' };
const VAZIO = { WAITING_CLIENT: 'Nada esperando resposta.', CHANGES_REQUESTED: 'Nenhum ajuste pendente.', IN_PROGRESS: 'Nada em produção.', APPROVED: 'Nenhuma aprovação ainda.' };

export default async function Painel() {
  const { ctx } = await requireContext();
  const d = await dashboard(db, ctx);
  const escreve = can(ctx.role, 'work:write');
  if (d.empty && escreve && (await db.project.count({ where: { studioId: ctx.studioId } })) === 0) redirect('/comecar');
  return (
    <>
      <AoVivo />
      <div className="cabeca"><h1>Painel</h1>{escreve && <div className="acoes"><Link className="botao cheio" href="/projetos#novo">Novo projeto</Link></div>}</div>
      <div className="quadro">
        {d.columns.map((c) => (
          <section key={c.status} aria-label={PIECE_STATUS_LABELS[c.status]}>
            <h2><span className="situacao" data-s={c.status}>{PIECE_STATUS_LABELS[c.status]}</span><span className="mono suave">{c.pieces.length}</span></h2>
            {c.pieces.length === 0 ? <p className="suave">{VAZIO[c.status]}</p> : (
              <ul>{c.pieces.slice(0, 12).map((p) => (
                <li key={p.id}><Link href={`/pecas/${p.id}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.thumb ? <img className="mini" src={p.thumb} alt="" /> : <span className="mini" />}
                  <span><strong>{p.name}</strong><span className="suave">{p.client}</span>
                    <span className="meta">{p.version && <span className="carimbo">v{p.version.number}</span>}{p.open > 0 && <span className="abertos" title={plural(p.open, 'comentário aberto', 'comentários abertos')}>{p.open}<span className="so-leitor"> {p.open === 1 ? 'comentário aberto' : 'comentários abertos'}</span></span>}</span>
                  </span>
                </Link></li>
              ))}</ul>
            )}
          </section>
        ))}
      </div>
      <section className="secao">
        <h2>Comentários abertos por responsável</h2>
        {d.people.length === 0 ? <p className="suave">Nenhum comentário aberto.</p> : (
          <div className="responsaveis">{d.people.map((p) => (
            <div key={p.id ?? 'ninguem'}>
              <h3><span>{p.name}</span><span className="mono suave">{p.open}</span></h3>
              <ul>{p.comments.map((c) => (
                <li key={c.id}><Link href={`/pecas/${c.version.piece.id}`}><span className="marcador" aria-hidden="true">{c.number}</span><span><span className="trecho">{c.body}</span><span className="suave">{c.version.piece.name}, v{c.version.number}, por {c.authorName}</span></span></Link></li>
              ))}</ul>
            </div>
          ))}</div>
        )}
      </section>
    </>
  );
}
