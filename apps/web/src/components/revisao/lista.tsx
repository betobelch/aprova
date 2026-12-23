'use client';
import { PaperclipIcon } from '@phosphor-icons/react';
import { useId, useRef, useState } from 'react';
import { COMMENT_STATUS_LABELS, dateTime, splitMentions } from '@aprova/core';
import type { Review } from '@aprova/server';
import { Dialogo } from '../dialogo';
import css from './revisao.module.css';

export type Comentario = Review['comments'][number];
type Pessoa = { id: string; name: string };
type Anexo = Comentario['attachments'][number];

/** Texto puro: React escapa tudo; só separamos os nomes citados para dar destaque. */
export const Texto = ({ children, equipe }: { children: string; equipe: Pessoa[] }) => (
  <p className={css.texto}>{splitMentions(children, equipe).map((s, i) => (s.mention ? <strong key={i}>{s.text}</strong> : s.text))}</p>
);

const Anexos = ({ lista }: { lista: Anexo[] }) => lista.length > 0 && (
  <ul className={css.anexos}>{lista.map((a) => <li key={a.id}><a href={a.url}><PaperclipIcon size={14} aria-hidden /> {a.name}</a></li>)}</ul>
);

/** Caixa de texto com anexo e sugestão de nomes ao digitar "@". */
export function Escrever({ rotulo, enviar, aoEnviar, cancelar, equipe, foco }: {
  rotulo: string; enviar: string; aoEnviar: (texto: string, anexo: File | null) => Promise<void>; cancelar?: () => void; equipe: Pessoa[]; foco?: boolean;
}) {
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const [texto, setTexto] = useState('');
  const [anexo, setAnexo] = useState<File | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [busca, setBusca] = useState<string | null>(null);
  const [ativo, setAtivo] = useState(0);
  const nomes = busca === null ? [] : equipe.filter((p) => p.name.toLowerCase().includes(busca.toLowerCase())).slice(0, 5);

  function digitar(v: string, pos: number) {
    setTexto(v);
    setAtivo(0);
    setBusca(equipe.length ? (v.slice(0, pos).match(/(?:^|[\s(])@([\p{L}\p{N} ]{0,30})$/u)?.[1] ?? null) : null);
  }
  function citar(p: Pessoa) {
    const el = area.current!;
    const pos = el.selectionStart;
    const antes = texto.slice(0, pos).replace(/@[^@]*$/, `@${p.name} `);
    setTexto(antes + texto.slice(pos));
    setBusca(null);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(antes.length, antes.length); });
  }
  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!texto.trim()) return setErro('Escreva o comentário.');
    setOcupado(true);
    setErro(null);
    try {
      await aoEnviar(texto, anexo);
      setTexto('');
      setAnexo(null);
    } catch (x) {
      setErro((x as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <form className={css.escrever} onSubmit={submit}>
      <label htmlFor={id} className="so-leitor">{rotulo}</label>
      <textarea id={id} ref={area} className="entrada" placeholder={rotulo} value={texto} maxLength={4000} autoFocus={foco} aria-describedby={erro ? `${id}-e` : undefined}
        onChange={(e) => digitar(e.target.value, e.target.selectionStart)}
        onKeyDown={(e) => {
          if (nomes.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setAtivo((a) => (a + (e.key === 'ArrowDown' ? 1 : nomes.length - 1)) % nomes.length); }
          else if (nomes.length && (e.key === 'Enter' || e.key === 'Tab')) { e.preventDefault(); citar(nomes[ativo]!); }
          else if (e.key === 'Escape') { e.stopPropagation(); if (busca !== null) setBusca(null); else cancelar?.(); }
          else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit();
        }} />
      {nomes.length > 0 && (
        <ul className={css.nomes} aria-label="Pessoas da equipe">
          {nomes.map((p, i) => <li key={p.id}><button type="button" data-on={i === ativo} onPointerDown={(e) => { e.preventDefault(); citar(p); }} onClick={() => citar(p)}>{p.name}</button></li>)}
        </ul>
      )}
      {erro && <p className="erro" id={`${id}-e`} role="alert">{erro}</p>}
      <div className={css.linha}>
        <label className={`botao nu ${css.clipe}`}>
          <PaperclipIcon size={16} aria-hidden /> <span>{anexo ? anexo.name : 'Anexar'}</span>
          <input type="file" className="so-leitor" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(e) => setAnexo(e.target.files?.[0] ?? null)} />
        </label>
        {cancelar && <button type="button" className="botao nu" onClick={cancelar}>Cancelar</button>}
        <button className="botao cheio" disabled={ocupado}>{ocupado ? 'Enviando…' : enviar}</button>
      </div>
    </form>
  );
}

export function Item({ c, on, selecionar, equipe, editavel, membro, responder, mudar }: {
  c: Comentario; on: boolean; selecionar: () => void; equipe: Pessoa[]; editavel: boolean; membro: boolean;
  responder: (texto: string, anexo: File | null) => Promise<void>; mudar: (dados: object) => Promise<void>;
}) {
  const [descartar, setDescartar] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const fazer = (dados: object) => mudar(dados).then(() => { setErro(null); setDescartar(false); }, (e: Error) => setErro(e.message));
  return (
    <li className={css.item} data-on={on} data-item={c.id} data-s={c.status}>
      <button type="button" className={css.abrir} aria-expanded={on} onClick={selecionar}>
        <span className="marcador" data-s={c.status} aria-hidden="true">{c.number}</span>
        <span className={css.quem}>
          <span className="so-leitor">Comentário {c.number}, de </span><strong>{c.author}</strong>
          <span className="mono suave">{dateTime(c.createdAt)}</span>
        </span>
        {c.status !== 'OPEN' && <span className={css.etiqueta}>{COMMENT_STATUS_LABELS[c.status]}</span>}
      </button>
      <div className={css.corpo}>
        <Texto equipe={equipe}>{c.body}</Texto>
        {c.discardReason && <p className="suave">Motivo do descarte: {c.discardReason}</p>}
        {c.origin && <p className="mono suave">Trazido da v{c.origin.version}, nº {c.origin.number}</p>}
        {c.carried && <p className="mono suave">Levado para uma versão mais nova</p>}
        <Anexos lista={c.attachments} />
        {!on && c.replies.length > 0 && <button type="button" className="link suave" onClick={selecionar}>{c.replies.length === 1 ? '1 resposta' : `${c.replies.length} respostas`}</button>}
        {on && c.replies.length > 0 && (
          <ul className={css.respostas}>
            {c.replies.map((r) => (
              <li key={r.id}><div className={css.quem}><strong>{r.author}</strong><span className="mono suave">{dateTime(r.createdAt)}</span></div><Texto equipe={equipe}>{r.body}</Texto><Anexos lista={r.attachments} /></li>
            ))}
          </ul>
        )}
        {on && editavel && !c.carried && (
          <>
            {membro && (
              <div className={css.controles}>
                {c.status === 'OPEN' ? (
                  <><button type="button" className="botao" onClick={() => fazer({ status: 'RESOLVED' })}>Resolver</button><button type="button" className="botao nu" onClick={() => setDescartar(true)}>Descartar</button></>
                ) : <button type="button" className="botao" onClick={() => fazer({ status: 'OPEN' })}>Reabrir</button>}
                <label className={css.responsavel}><span className="suave">Responsável</span>
                  <select className="entrada" value={c.assignee?.id ?? ''} onChange={(e) => fazer({ assigneeId: e.target.value || null })}>
                    <option value="">Ninguém</option>
                    {equipe.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </label>
              </div>
            )}
            {erro && !descartar && <p className="erro" role="alert">{erro}</p>}
            <Escrever rotulo="Responder" enviar="Responder" aoEnviar={responder} equipe={equipe} />
          </>
        )}
      </div>
      <Dialogo aberto={descartar} fechar={() => setDescartar(false)} titulo={`Descartar o comentário ${c.number}`}>
        <form className="formulario" onSubmit={(e) => { e.preventDefault(); void fazer({ status: 'DISCARDED', reason: motivo }); }}>
          <div className="campo"><label htmlFor={`motivo-${c.id}`}>Motivo</label><textarea id={`motivo-${c.id}`} className="entrada" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} /><span className="dica">O cliente vê este texto.</span></div>
          {erro && <p className="erro" role="alert">{erro}</p>}
          <div className="acoes"><button type="button" className="botao" onClick={() => setDescartar(false)}>Cancelar</button><button className="botao cheio">Descartar comentário</button></div>
        </form>
      </Dialogo>
    </li>
  );
}
