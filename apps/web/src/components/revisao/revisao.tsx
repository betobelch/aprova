'use client';
import { CaretLeftIcon, SidebarSimpleIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { dateTime, shortDate, type Anchor } from '@aprova/core';
import type { Review } from '@aprova/server';
import { Dialogo } from '../dialogo';
import { Escrever, Item } from './lista';
import { Mesa, type MesaRef } from './mesa';
import css from './revisao.module.css';

type Props = {
  inicial: Review;
  /** Token do link, na área do cliente. */
  link?: string;
  voltar: { href: string; texto: string };
  /** Endereço da peça; ?v= escolhe a versão. */
  base: string;
  marca?: { nome: string; logo: string | null; cor: string | null };
  acoes?: React.ReactNode;
  /** Na demonstração, responde no próprio navegador, sem servidor. */
  local?: (path: string, init?: RequestInit) => Promise<unknown>;
};

const ESTREITA = '(max-width: 820px)';
const ouvirLargura = (fn: () => void) => {
  const m = matchMedia(ESTREITA);
  m.addEventListener('change', fn);
  return () => m.removeEventListener('change', fn);
};

/** useLayoutEffect sem aviso no servidor. */
const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function Revisao({ inicial, link, voltar, base, marca, acoes, local }: Props) {
  const router = useRouter();
  const [r, setR] = useState(inicial);
  const [recebido, setRecebido] = useState(inicial);
  if (recebido !== inicial) { setRecebido(inicial); setR(inicial); }
  const [pagina, setPagina] = useState(0);
  const [sel, setSel] = useState<string | null>(null);
  const [rascunho, setRascunho] = useState<Anchor | null>(null);
  const [escolhaPainel, setPainel] = useState<boolean | null>(null);
  // No celular a lista começa recolhida, para a imagem ocupar a tela.
  const estreita = useSyncExternalStore(ouvirLargura, () => matchMedia(ESTREITA).matches, () => false);
  const painel = escolhaPainel ?? !estreita;
  const [filtro, setFiltro] = useState<'abertos' | 'todos'>('todos');
  const [dialogo, setDialogo] = useState<'aprovar' | 'ajustes' | null>(null);
  const [fora, setFora] = useState<string | null>(null);
  const mesa = useRef<MesaRef>(null);
  const raiz = useRef<HTMLDivElement>(null);

  const cliente = r.viewer.kind === 'reviewer';
  const v = r.version;
  const url = useCallback((path: string) => `/api/${path}${link ? `?link=${encodeURIComponent(link)}` : ''}`, [link]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pedir = useCallback(async (path: string, init?: RequestInit): Promise<any> => {
    if (local) return local(path, init);
    const res = await fetch(url(path), init);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error ?? 'Algo falhou. Tente de novo.'), { status: res.status });
    return data;
  }, [url, local]);

  // Buscas podem se cruzar: só a última pedida atualiza a tela.
  const vez = useRef(0);
  const atualizar = useCallback(async () => {
    const n = ++vez.current;
    try {
      const novo: Review = await pedir(`revisao/${v.id}`);
      if (n === vez.current) setR(novo);
    } catch (e) {
      if ([401, 404].includes((e as { status?: number }).status ?? 0)) setFora('Este conteúdo não está mais disponível. O link pode ter sido encerrado pelo estúdio.');
    }
  }, [pedir, v.id]);

  useEffect(() => {
    if (local) return;
    const es = new EventSource(url(`revisao/${v.id}/eventos`));
    es.onmessage = () => void atualizar();
    return () => es.close();
  }, [url, v.id, atualizar, local]);

  // Os botões do topo vêm do servidor: quando a situação da versão muda, eles são pedidos de novo.
  const situacao = [v.state, v.current, Boolean(v.lockedAt)].join();
  const situacaoInicial = [inicial.version.state, inicial.version.current, Boolean(inicial.version.lockedAt)].join();
  useEffect(() => { if (!local && situacao !== situacaoInicial) router.refresh(); }, [local, situacao, situacaoInicial, router]);

  const travada = Boolean(v.lockedAt);
  const pronta = v.state === 'READY';
  const podeMarcar = pronta && !travada && v.current && r.viewer.canWrite;
  const p = r.pages[Math.min(pagina, Math.max(0, r.pages.length - 1))];
  const lista = r.comments.filter((c) => filtro === 'todos' || c.status === 'OPEN');
  const abertos = r.comments.filter((c) => c.status === 'OPEN' && !c.carried).length;
  const maisNova = r.versions[0] && r.versions[0].id !== v.id ? r.versions[0] : null;
  const aprovacao = r.decisions.find((d) => d.type === 'APPROVED');
  const ajustes = !aprovacao && v.current ? r.decisions.find((d) => d.type === 'CHANGES_REQUESTED') : undefined;

  function selecionar(id: string, doMarcador = false) {
    const c = r.comments.find((x) => x.id === id)!;
    if (sel === id && !doMarcador) return setSel(null);
    setSel(id);
    setRascunho(null);
    setPagina(c.page);
    if (doMarcador) {
      setPainel(true);
      if (c.status !== 'OPEN') setFiltro('todos');
      requestAnimationFrame(() => document.querySelector(`[data-item="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
    } else requestAnimationFrame(() => mesa.current?.irPara(c));
  }

  const formulario = (texto: string, anexo: File | null, extra: Record<string, string> = {}) => {
    const f = new FormData();
    f.set('texto', texto);
    for (const [k, x] of Object.entries(extra)) f.set(k, x);
    if (anexo) f.set('anexo', anexo);
    return f;
  };
  async function comentar(texto: string, anexo: File | null) {
    const novo = await pedir(`revisao/${v.id}/comentarios`, { method: 'POST', body: formulario(texto, anexo, { posicao: JSON.stringify(rascunho), pagina: String(p!.index) }) });
    await atualizar();
    setRascunho(null);
    setSel(novo.id);
    setPainel(true);
  }

  const abrirLocal = async (id: string) => setR(await pedir(`revisao/${id}`));
  const escolher = (id: string) => { setSel(null); setRascunho(null); setPagina(0); if (local) return void abrirLocal(id); router.push(`${base}?v=${id}`); };

  return (
    <div className={css.raiz} ref={raiz} data-painel={painel} data-cliente={cliente} style={marca?.cor ? ({ '--marca': marca.cor } as React.CSSProperties) : undefined}>
      <header className={css.barra}>
        <Link className="botao nu icone" href={voltar.href} aria-label={voltar.texto} title={voltar.texto}><CaretLeftIcon size={18} aria-hidden /></Link>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {marca?.logo && <img className={css.logo} src={marca.logo} alt={marca.nome} />}
        <h1>{r.piece.name}</h1>
        <label className={css.versao}>
          <span className="so-leitor">Versão</span>
          <select className="carimbo" value={v.id} onChange={(e) => escolher(e.target.value)}>
            {r.versions.map((x) => <option key={x.id} value={x.id}>{`v${x.number} · ${shortDate(x.createdAt)}${x.lockedAt ? ' · aprovada' : ''}`}</option>)}
          </select>
        </label>
        <span className={css.espaco} />
        {r.versions.filter((x) => x.state === 'READY').length > 1 && <Link className={`botao nu ${css.soLargo}`} href={`${base}/comparar`}>Comparar</Link>}
        {acoes}
        <button type="button" className={`botao nu ${css.alternar}`} aria-expanded={painel} aria-controls="comentarios" onClick={() => setPainel(!painel)}><SidebarSimpleIcon size={18} mirrored aria-hidden /><span>Comentários ({abertos})</span></button>
      </header>

      <main className={css.centro}>
        <h2 className="so-leitor">Imagem</h2>
        {maisNova && !maisNova.lockedAt && <p className={css.faixa}>Você está vendo uma versão anterior. <button type="button" className="link" onClick={() => escolher(maisNova.id)}>Ver a v{maisNova.number}</button></p>}
        {p && pronta ? (
          <Mesa key={`${v.id}-${p.index}`} ref={mesa} pagina={p} alt={`${r.piece.name}, versão ${v.number}${r.pages.length > 1 ? `, página ${p.index + 1} de ${r.pages.length}` : ''}`}
            marcas={lista.filter((c) => c.page === p.index)} selecionada={sel} selecionar={(id) => selecionar(id, true)} rascunho={rascunho} marcar={(a) => { setSel(null); setRascunho(a); }} podeMarcar={podeMarcar}>
            <Escrever rotulo="Escreva o que ajustar aqui" enviar="Comentar" aoEnviar={comentar} cancelar={() => setRascunho(null)} equipe={r.team} foco />
          </Mesa>
        ) : (
          <div className={css.espera} role="status">
            {v.state === 'FAILED' ? <><strong>Não deu para preparar o arquivo</strong><p>{v.error}</p></> : <><strong>Preparando a versão {v.number}</strong><p>Isso leva alguns segundos. A tela atualiza sozinha.</p><progress aria-label="Preparando" /></>}
          </div>
        )}
        {r.pages.length > 1 && p && (
          <nav className={css.paginas} aria-label="Páginas">
            {r.pages.map((x) => {
              const n = r.comments.filter((c) => c.page === x.index && c.status === 'OPEN' && !c.carried).length;
              return (
                <button type="button" key={x.index} aria-current={x.index === p.index ? 'page' : undefined} aria-label={`Página ${x.index + 1}${n ? `, ${n} comentários abertos` : ''}`} onClick={() => { setPagina(x.index); setRascunho(null); setSel(null); }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={x.thumb} alt="" loading="lazy" /><span className="mono">{x.index + 1}</span>{n > 0 && <i>{n}</i>}
                </button>
              );
            })}
          </nav>
        )}
        {cliente && podeMarcar && r.comments.length === 0 && !rascunho && (
          <p className={css.dica} role="note"><span className={css.comMouse}>Clique na imagem para comentar. Arraste para marcar uma área.</span><span className={css.comDedo}>Toque e segure na imagem para comentar.</span></p>
        )}
      </main>

      <aside className={css.painel} id="comentarios" aria-label="Comentários" hidden={!painel}>
        <div className={css.topoPainel}>
          <h2>Comentários</h2>
          <div role="group" aria-label="Mostrar" className={css.filtro}>
            {(['todos', 'abertos'] as const).map((f) => <button key={f} type="button" aria-pressed={filtro === f} onClick={() => setFiltro(f)}>{f === 'todos' ? `Todos ${r.comments.length}` : `Abertos ${abertos}`}</button>)}
          </div>
        </div>
        <div className={css.rolagem}>
          {v.note && <p className={css.nota}><span className="mono suave">Nota da versão {v.number}</span>{v.note}</p>}
          {lista.length === 0 ? <p className={css.semItens}>{podeMarcar ? (r.comments.length ? 'Nenhum comentário aberto.' : 'Nenhum comentário ainda. Clique num ponto da imagem para começar.') : 'Nenhum comentário nesta versão.'}</p> : (
            <ol>{lista.map((c) => (
              <Item key={c.id} c={c} on={c.id === sel} selecionar={() => selecionar(c.id)} equipe={r.team} membro={!cliente} editavel={r.viewer.canWrite && !travada}
                responder={async (t, a) => { await pedir(`comentarios/${c.id}/respostas`, { method: 'POST', body: formulario(t, a) }); await atualizar(); }}
                mudar={async (d) => { await pedir(`comentarios/${c.id}`, { method: 'PATCH', body: JSON.stringify(d) }); await atualizar(); }} />
            ))}</ol>
          )}
        </div>
      </aside>

      {(aprovacao || ajustes || (cliente && podeMarcar)) && (
        <footer className={css.decisao} aria-live="polite">
          {aprovacao ? (
            <div className={css.aprovada}>
              <strong>Versão {v.number} aprovada por {aprovacao.name} em {dateTime(aprovacao.createdAt)}.</strong>
              <span className="mono">{aprovacao.code}</span>
              {aprovacao.receipt ? <a className="botao" href={url(`comprovantes/${aprovacao.id}`)}>Baixar comprovante</a> : <span className="suave">{local ? 'No produto, o comprovante em PDF aparece aqui.' : 'Gerando o comprovante…'}</span>}
            </div>
          ) : (
            <>
              {ajustes && <p className={css.pedidos}><strong>{ajustes.name} pediu ajustes em {dateTime(ajustes.createdAt)}.</strong>{ajustes.note && <span>{ajustes.note}</span>}</p>}
              {cliente && podeMarcar && (
                <div className={css.botoes}>
                  <button type="button" className="botao grande" onClick={() => setDialogo('ajustes')}>Pedir ajustes</button>
                  <button type="button" className="botao aprovar grande" onClick={() => setDialogo('aprovar')}>Aprovar esta versão</button>
                </div>
              )}
            </>
          )}
        </footer>
      )}

      <Ligacao raiz={raiz} sel={painel ? sel : null} />
      <Decidir tipo={dialogo} fechar={() => setDialogo(null)} r={r} abertos={abertos} enviar={async (type, note) => { await pedir(`revisao/${v.id}/decisao`, { method: 'POST', body: JSON.stringify({ type, note }) }); setRascunho(null); await atualizar(); }} />
      <Dialogo aberto={Boolean(fora)} fechar={() => router.refresh()} titulo="Conteúdo indisponível"><p>{fora}</p></Dialogo>
    </div>
  );
}

function Decidir({ tipo, fechar, r, abertos, enviar }: { tipo: 'aprovar' | 'ajustes' | null; fechar: () => void; r: Review; abertos: number; enviar: (t: string, nota: string) => Promise<void> }) {
  const [nota, setNota] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const aprovar = tipo === 'aprovar';
  return (
    <Dialogo aberto={tipo !== null} fechar={fechar} titulo={aprovar ? `Aprovar a versão ${r.version.number} de ${r.piece.name}?` : `Pedir ajustes na versão ${r.version.number}`}>
      <form className="formulario" onSubmit={async (e) => {
        e.preventDefault();
        setOcupado(true);
        setErro(null);
        try { await enviar(aprovar ? 'APPROVED' : 'CHANGES_REQUESTED', nota); setNota(''); fechar(); } catch (x) { setErro((x as Error).message); } finally { setOcupado(false); }
      }}>
        {aprovar ? (
          <>
            <p>Esta versão fica travada e vira a final. Registramos seu nome ({r.viewer.name}), e-mail, data, hora e endereço IP, e você recebe um comprovante em PDF.</p>
            {abertos > 0 && <p className="aviso ruim">{abertos === 1 ? 'Ainda há 1 comentário aberto.' : `Ainda há ${abertos} comentários abertos.`} Se eles precisam ser atendidos, peça ajustes em vez de aprovar.</p>}
          </>
        ) : <p>{abertos > 0 ? `O estúdio recebe seu pedido com ${abertos === 1 ? 'o comentário marcado' : `os ${abertos} comentários marcados`} na imagem.` : 'Você ainda não marcou nada na imagem. Conte abaixo o que precisa mudar.'}</p>}
        <div className="campo"><label htmlFor="nota-decisao">{aprovar ? 'Observação (opcional)' : 'Resumo do que mudar (opcional)'}</label><textarea id="nota-decisao" className="entrada" maxLength={1000} value={nota} onChange={(e) => setNota(e.target.value)} /></div>
        {erro && <p className="aviso ruim" role="alert">{erro}</p>}
        <div className="acoes">
          <button type="button" className="botao" onClick={fechar}>Voltar</button>
          <button className={`botao ${aprovar ? 'aprovar' : 'cheio'}`} disabled={ocupado}>{ocupado ? 'Registrando…' : aprovar ? 'Aprovar esta versão' : 'Pedir ajustes'}</button>
        </div>
      </form>
    </Dialogo>
  );
}

/** Linha fina entre o marcador selecionado e o item da lista. Lê as posições reais a cada quadro em que algo mexe. */
function Ligacao({ raiz, sel }: { raiz: React.RefObject<HTMLDivElement | null>; sel: string | null }) {
  const path = useRef<SVGPathElement>(null);
  useLayout(() => {
    if (!sel || !path.current) return;
    let frame = 0;
    let last = '';
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const root = raiz.current;
      const m = root?.querySelector(`[data-marcador="${sel}"]`)?.getBoundingClientRect();
      const item = root?.querySelector(`[data-item="${sel}"]`);
      const lista = item?.closest('aside')?.getBoundingClientRect();
      const i = item?.getBoundingClientRect();
      const box = root?.getBoundingClientRect();
      let d = '';
      if (m && i && lista && box && lista.left > m.right && m.top > box.top + 48) {
        const y = Math.min(Math.max(i.top + 26, lista.top + 60), lista.bottom - 8) - box.top;
        const x1 = m.right - box.left;
        const y1 = m.top + m.height / 2 - box.top;
        const x2 = lista.left - box.left;
        d = `M${x1} ${y1}L${x2 - 18} ${y}H${x2 + 14}`;
      }
      if (d !== last) path.current?.setAttribute('d', (last = d));
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [sel, raiz]);
  return sel ? <svg className={css.ligacao} aria-hidden="true"><path ref={path} /></svg> : null;
}
