'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { shortDate } from '@aprova/core';
import css from './revisao.module.css';

type Lado = { id: string; number: number; createdAt: Date; pages: Array<{ url: string; width: number; height: number }> };
type Opcao = { id: string; number: number; createdAt: Date };

/** Duas versões sobrepostas com controle deslizante, ou lado a lado com a rolagem sincronizada. */
export function Comparar({ peca, base, versoes, a, b }: { peca: string; base: string; versoes: Opcao[]; a: Lado; b: Lado }) {
  const router = useRouter();
  const [modo, setModo] = useState<'deslizar' | 'lado'>('deslizar');
  const [corte, setCorte] = useState(50);
  const [pagina, setPagina] = useState(0);
  const total = Math.max(a.pages.length, b.pages.length);
  const painel = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
  const pa = a.pages[pagina];
  const pb = b.pages[pagina];
  const maior = pa && pb ? (pa.height / pa.width > pb.height / pb.width ? pa : pb) : (pa ?? pb)!;

  const trocar = (na: string, nb: string) => router.replace(`${base}/comparar?a=${na}&b=${nb}`);
  const seletor = (nome: string, valor: string, mudar: (id: string) => void) => (versoes.length < 3 ? <span className="carimbo">v{valor === a.id ? a.number : b.number}</span> :
    <label><span className="so-leitor">{nome}</span><select className="carimbo" value={valor} onChange={(e) => mudar(e.target.value)}>{versoes.map((v) => <option key={v.id} value={v.id}>{`v${v.number} · ${shortDate(v.createdAt)}`}</option>)}</select></label>
  );
  /* eslint-disable @next/next/no-img-element -- URLs assinadas e temporárias */
  const imagem = (l: Lado, pg: Lado['pages'][number] | undefined) => (pg ? <img src={pg.url} width={pg.width} height={pg.height} alt={`${peca}, versão ${l.number}`} draggable={false} /> : <p className={css.semPagina}>A v{l.number} não tem esta página.</p>);
  return (
    <div className={css.comparar}>
      <header className={css.barra}>
        <Link className="botao nu" href={base}>Voltar</Link>
        <h1>{peca}</h1>
        {seletor('Versão à esquerda', a.id, (id) => trocar(id, b.id))}<span className="suave">e</span>{seletor('Versão à direita', b.id, (id) => trocar(a.id, id))}
        <span className={css.espaco} />
        <div role="group" aria-label="Modo de comparação" className={css.filtro}>
          <button type="button" aria-pressed={modo === 'deslizar'} onClick={() => setModo('deslizar')}>Sobrepostas</button>
          <button type="button" aria-pressed={modo === 'lado'} onClick={() => setModo('lado')}>Lado a lado</button>
        </div>
        {total > 1 && <label className={css.versao}><span className="so-leitor">Página</span><select className="carimbo" value={pagina} onChange={(e) => setPagina(Number(e.target.value))}>{Array.from({ length: total }, (_, i) => <option key={i} value={i}>{`p. ${i + 1} de ${total}`}</option>)}</select></label>}
      </header>
      {modo === 'deslizar' ? (
        <main className={css.sobrepor}>
          <div className={css.pilha} style={{ aspectRatio: `${maior.width} / ${maior.height}`, '--corte': `${corte}%` } as React.CSSProperties}>
            <div>{imagem(b, pb)}</div>
            <div className={css.deCima}>{imagem(a, pa)}</div>
            <span className={css.fio} aria-hidden="true"><i className="carimbo">v{a.number}</i><i className="carimbo">v{b.number}</i></span>
            <input type="range" min={0} max={100} step={0.5} value={corte} onChange={(e) => setCorte(Number(e.target.value))} aria-label={`Divisão entre a versão ${a.number} e a versão ${b.number}`} aria-valuetext={`${Math.round(corte)}% da versão ${a.number}`} />
          </div>
        </main>
      ) : (
        <main className={css.lado}>
          {([[a, pa], [b, pb]] as const).map(([l, pg], i) => (
            <section key={i} aria-label={`Versão ${l.number}`} tabIndex={0} ref={painel[i]} onScroll={(e) => {
              const outro = painel[1 - i]!.current;
              const el = e.currentTarget;
              if (!outro || !el.matches(':hover, :focus-within')) return;
              outro.scrollTop = el.scrollTop;
            }}><span className="carimbo">v{l.number} · {shortDate(l.createdAt)}</span>{imagem(l, pg)}</section>
          ))}
        </main>
      )}
    </div>
  );
}
