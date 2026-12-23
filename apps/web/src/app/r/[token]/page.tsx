import Link from 'next/link';
import { shortDate } from '@aprova/core';
import { reviewerPieces } from '@aprova/server';
import { avisos } from '@/app/acoes/cliente';
import { Formulario } from '@/components/formulario';
import { db } from '@/lib/auth';
import { portaria } from '@/lib/cliente';

export const metadata = { title: 'Revisão', referrer: 'no-referrer' as const, robots: { index: false } };
const SITUACAO = { APPROVED: ['APPROVED', 'Aprovada'], CHANGES_REQUESTED: ['CHANGES_REQUESTED', 'Você pediu ajustes'], NONE: ['WAITING_CLIENT', 'Esperando você'] } as const;

export default async function Cliente({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const p = await portaria(token);
  if (p.tela) return p.tela;
  const [pecas, eu] = await Promise.all([reviewerPieces(db, p.actor), db.reviewer.findUniqueOrThrow({ where: { id: p.actor.reviewerId } })]);
  return (
    <main className="miolo" style={{ borderTop: `3px solid ${p.marca.cor ?? 'var(--tinta)'}`, minHeight: '100dvh' }}>
      <div className="cabeca"><div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.marca.logo ? <img src={p.marca.logo} alt={p.marca.nome} style={{ maxHeight: 36, marginBottom: 'var(--e-4)' }} /> : <p className="suave">{p.marca.nome}</p>}
        <h1>{p.projeto.name}</h1><p className="suave">Olá, {p.actor.name}. Escolha uma peça para comentar ou aprovar.</p></div></div>
      {pecas.length === 0 ? <p className="vazio">Ainda não há nada para revisar. Avisamos por e-mail quando a primeira versão chegar.</p> : (
        <div className="pecas">{pecas.map((x) => { const [s, t] = SITUACAO[x.decision ?? 'NONE']; return (
          <Link className="peca" key={x.id} href={`/r/${token}/${x.id}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <span className="mini">{x.thumb && <img src={x.thumb} alt="" />}</span><strong>{x.name}</strong>
            <span className="pe"><span className="situacao" data-s={s}>{t}</span><span className="carimbo">v{x.number} · {shortDate(x.sentAt)}</span></span>
          </Link>); })}</div>
      )}
      <div style={{ marginTop: 'var(--e-8)' }}><Formulario key={String(eu.notify)} className="formulario estreito" action={avisos.bind(null, token, !eu.notify)} enviar={eu.notify ? 'Parar avisos por e-mail' : 'Receber avisos por e-mail'} variante="nu" /></div>
    </main>
  );
}
