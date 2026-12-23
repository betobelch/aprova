'use client';
import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { areaFrom, clamp, DRAG_THRESHOLD, fitView, fitWidth, keepInside, toRelative, toScreen, zoomAt, type Anchor, type Size, type View } from '@aprova/core';
import css from './revisao.module.css';

export type Marca = { id: string; number: number; status: string; author: string; body: string } & Anchor;
export type MesaRef = { irPara: (a: Anchor) => void };
type P = { x: number; y: number };

const LONG_PRESS = 450;
const minScale = (page: Size, box: Size) => Math.min(fitView(page, box).scale * 0.5, 0.5);

/**
 * Área de visualização. A imagem é transformada (escala e posição); os marcadores ficam numa camada por cima,
 * recalculados a partir da posição relativa, então acompanham o zoom sem mudar de tamanho.
 */
export function Mesa({ pagina, alt, marcas, selecionada, selecionar, rascunho, marcar, podeMarcar, children, ref }: {
  pagina: { url: string } & Size; alt: string; marcas: Marca[]; selecionada: string | null; selecionar: (id: string) => void;
  rascunho: Anchor | null; marcar: (a: Anchor) => void; podeMarcar: boolean; children?: React.ReactNode; ref?: React.Ref<MesaRef>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [traco, setTraco] = useState<{ from: P; to: P } | null>(null);
  const [mao, setMao] = useState(false);
  const [carregada, setCarregada] = useState(false);
  const gesto = useRef<{ mode: 'draw' | 'pan' | 'wait' | 'pinch' | 'none'; start: P; timer?: ReturnType<typeof setTimeout> }>({ mode: 'none', start: { x: 0, y: 0 } });
  const dedos = useRef(new Map<number, P>());
  const espaco = useRef(false);
  const moveu = useRef(false);
  const page: Size = { width: pagina.width, height: pagina.height };
  const { width: pw, height: ph } = page;

  const mudar = useCallback((fn: (v: View) => View) => {
    setView((v) => (v && size ? keepInside(fn(v), { width: pw, height: ph }, size) : v));
  }, [size, pw, ph]);
  const encaixar = useCallback((s: Size) => (ph / pw > 1.8 ? fitWidth : fitView)({ width: pw, height: ph }, s, s.width < 600 ? 14 : 32), [pw, ph]);

  useEffect(() => {
    const el = box.current!;
    let last: Size | null = null;
    const ro = new ResizeObserver(() => {
      const s = { width: el.clientWidth, height: el.clientHeight };
      if (!s.width || !s.height) return;
      const prev = last;
      last = s;
      setSize(s);
      // Ao abrir ou fechar o painel, mantém no centro o que estava no centro.
      setView((v) => (v && prev ? keepInside({ ...v, tx: v.tx + (s.width - prev.width) / 2, ty: v.ty + (s.height - prev.height) / 2 }, { width: pw, height: ph }, s) : encaixar(s)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [encaixar, pw, ph]);

  // Roda do mouse e pinça do touchpad: precisa de ouvinte não passivo para impedir o zoom da página.
  useEffect(() => {
    const el = box.current!;
    const onWheel = (e: WheelEvent) => {
      if ((e.target as Element).closest('[data-solto]')) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const at = { x: e.clientX - r.left, y: e.clientY - r.top };
      const unit = e.deltaMode === 1 ? 16 : 1;
      if (e.ctrlKey || e.metaKey) mudar((v) => zoomAt(v, Math.exp(clamp(-e.deltaY * unit, -120, 120) * 0.006), at, minScale({ width: pw, height: ph }, { width: r.width, height: r.height })));
      else mudar((v) => ({ ...v, tx: v.tx - (e.shiftKey ? e.deltaY : e.deltaX) * unit, ty: v.ty - (e.shiftKey ? 0 : e.deltaY) * unit }));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [mudar, pw, ph]);

  const zoom = (f: number) => size && mudar((v) => zoomAt(v, f, { x: size.width / 2, y: size.height / 2 }, minScale(page, size)));

  useImperativeHandle(ref, () => ({
    irPara(a) {
      if (!size) return;
      setView((v) => {
        if (!v) return v;
        const c = toScreen({ x: a.x + (a.w ?? 0) / 2, y: a.y + (a.h ?? 0) / 2 }, v, page);
        const m = 60;
        if (c.x > m && c.x < size.width - m && c.y > m && c.y < size.height - m) return v;
        return keepInside({ ...v, tx: v.tx + size.width / 2 - c.x, ty: v.ty + size.height / 2 - c.y }, page, size);
      });
    },
  }));

  const local = (e: React.PointerEvent): P => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const naFolha = (p: P) => {
    if (!view) return false;
    const o = toScreen({ x: 0, y: 0 }, view, page);
    return p.x >= o.x && p.y >= o.y && p.x <= o.x + page.width * view.scale && p.y <= o.y + page.height * view.scale;
  };
  const ponto = (p: P) => view && naFolha(p) && marcar(toRelative(p, view, page));

  function down(e: React.PointerEvent) {
    const alvo = e.target as Element;
    const noMarcador = Boolean(alvo.closest('button'));
    if (!view || alvo.closest('[data-solto]') || (noMarcador && e.pointerType !== 'touch')) return;
    const p = local(e);
    if (!dedos.current.size) moveu.current = false;
    // Um dedo sobre um marcador também arrasta e faz pinça; sem captura, o toque simples ainda abre o comentário.
    if (!noMarcador) box.current!.setPointerCapture(e.pointerId);
    dedos.current.set(e.pointerId, p);
    const g = gesto.current;
    clearTimeout(g.timer);
    if (e.pointerType === 'touch') {
      if (dedos.current.size === 2) { g.mode = 'pinch'; moveu.current = true; return; }
      g.mode = 'wait';
      g.start = p;
      if (podeMarcar && !noMarcador) g.timer = setTimeout(() => {
        if (g.mode !== 'wait') return;
        g.mode = 'none';
        navigator.vibrate?.(12);
        ponto(p);
      }, LONG_PRESS);
      return;
    }
    if (e.button === 1 || espaco.current || !podeMarcar || !naFolha(p)) { g.mode = 'pan'; setMao(true); } else if (e.button === 0) { g.mode = 'draw'; } else return;
    g.start = p;
  }
  function move(e: React.PointerEvent) {
    const prev = dedos.current.get(e.pointerId);
    if (!prev || !view || !size) return;
    const p = local(e);
    const g = gesto.current;
    const far = Math.hypot(p.x - g.start.x, p.y - g.start.y) > DRAG_THRESHOLD;
    if (g.mode === 'pinch') {
      const other = [...dedos.current].find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        const before = Math.hypot(prev.x - other.x, prev.y - other.y) || 1;
        const after = Math.hypot(p.x - other.x, p.y - other.y);
        const mid = { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 };
        mudar((v) => { const z = zoomAt(v, after / before, mid, minScale(page, size)); return { ...z, tx: z.tx + (p.x - prev.x) / 2, ty: z.ty + (p.y - prev.y) / 2 }; });
      }
    } else if (g.mode === 'wait' && far) { clearTimeout(g.timer); g.mode = 'pan'; moveu.current = true; }
    if (g.mode === 'pan') mudar((v) => ({ ...v, tx: v.tx + p.x - prev.x, ty: v.ty + p.y - prev.y }));
    if (g.mode === 'draw' && (far || traco)) setTraco({ from: g.start, to: p });
    dedos.current.set(e.pointerId, p);
  }
  function up(e: React.PointerEvent) {
    if (!dedos.current.delete(e.pointerId)) return;
    const g = gesto.current;
    clearTimeout(g.timer);
    if (g.mode === 'draw' && view && e.type === 'pointerup') {
      const a = traco && areaFrom(toRelative(traco.from, view, page), toRelative(traco.to, view, page));
      if (a?.w && a.h) marcar(a);
      else ponto(g.start);
    }
    setTraco(null);
    setMao(false);
    // Tirou um dedo da pinça: o outro continua arrastando.
    g.mode = g.mode === 'pinch' && dedos.current.size ? 'pan' : 'none';
  }
  function key(e: React.KeyboardEvent) {
    if (e.target !== box.current || !size || !view) return;
    const step = 60;
    const acts: Record<string, () => void> = {
      '+': () => zoom(1.25), '=': () => zoom(1.25), '-': () => zoom(0.8), '0': () => setView(encaixar(size)),
      ArrowLeft: () => mudar((v) => ({ ...v, tx: v.tx + step })), ArrowRight: () => mudar((v) => ({ ...v, tx: v.tx - step })),
      ArrowUp: () => mudar((v) => ({ ...v, ty: v.ty + step })), ArrowDown: () => mudar((v) => ({ ...v, ty: v.ty - step })),
      Enter: () => podeMarcar && marcar(toRelative({ x: size.width / 2, y: size.height / 2 }, view, page)),
      ' ': () => { espaco.current = true; setMao(true); },
    };
    if (acts[e.key]) { e.preventDefault(); acts[e.key]!(); }
  }

  const o = view && toScreen({ x: 0, y: 0 }, view, page);
  const w = view ? page.width * view.scale : 0;
  const h = view ? page.height * view.scale : 0;
  const rect = (a: Anchor) => {
    const p = toScreen(a, view!, page);
    return { left: p.x, top: p.y, width: (a.w ?? 0) * w, height: (a.h ?? 0) * h };
  };
  const tracoA = traco && view ? areaFrom(toRelative(traco.from, view, page), toRelative(traco.to, view, page)) : null;
  const area = tracoA ?? (rascunho?.w ? rascunho : null);

  return (
    <div className={css.mesaCaixa}>
      <div ref={box} className={css.mesa} tabIndex={0} role="group" data-mao={mao} data-marca={podeMarcar}
        aria-label={`${alt}. Setas movem, mais e menos mudam o zoom, zero encaixa na tela${podeMarcar ? ', Enter comenta no centro' : ''}.`}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}
        onKeyUp={(e) => { if (e.key === ' ') { espaco.current = false; setMao(false); } }} onBlur={() => { espaco.current = false; }} onContextMenu={(e) => gesto.current.mode !== 'none' && e.preventDefault()}>
        {/* eslint-disable-next-line @next/next/no-img-element -- URL assinada e temporária, transformada diretamente */}
        <img key={pagina.url.split('?')[0]} ref={(el) => { if (el?.complete && el.naturalWidth) setCarregada(true); }} src={pagina.url} alt={alt} draggable={false} className={css.folha} data-pronta={carregada && Boolean(view)} onLoad={() => setCarregada(true)}
          style={{ width: pw, height: ph, transform: view ? `translate(${view.tx}px, ${view.ty}px) scale(${view.scale})` : undefined }} />
        {view && o && (
          <>
            <svg className={css.corte} aria-hidden="true">
              {[[o.x, o.y, -1, -1], [o.x + w, o.y, 1, -1], [o.x, o.y + h, -1, 1], [o.x + w, o.y + h, 1, 1]].map(([x, y, dx, dy], i) => (
                <path key={i} d={`M${x! + dx! * 6} ${y}h${dx! * 16}M${x} ${y! + dy! * 6}v${dy! * 16}`} />
              ))}
            </svg>
            {marcas.map((m) => {
              const r = rect(m);
              const on = m.id === selecionada;
              return (
                <div key={m.id} className={css.marca} data-on={on} data-s={m.status}>
                  {m.w != null && <span className={css.area} style={r} />}
                  <button type="button" className="marcador" data-s={m.status} data-marcador={m.id} aria-pressed={on} style={{ left: r.left, top: r.top }} onClick={() => { if (!moveu.current) selecionar(m.id); moveu.current = false; }} aria-label={`Comentário ${m.number}, de ${m.author}: ${m.body.slice(0, 80)}`}>{m.number}</button>
                </div>
              );
            })}
            {area && <span className={`${css.area} ${css.nova}`} style={rect(area)} />}
            {rascunho && <span className={`marcador ${css.rascunho}`} style={{ left: rect(rascunho).left, top: rect(rascunho).top }} aria-hidden="true">+</span>}
            {rascunho && size && (
              <div data-solto className={css.balao} style={{ '--x': `${clamp(rect(rascunho).left + rect(rascunho).width + 20, 12, Math.max(12, size.width - 332))}px`, '--y': `${clamp(rect(rascunho).top, 12, Math.max(12, size.height - 250))}px` } as React.CSSProperties}>{children}</div>
            )}
          </>
        )}
      </div>
      <div className={css.zoom} role="group" aria-label="Zoom">
        <button type="button" onClick={() => zoom(0.8)} aria-label="Diminuir zoom">−</button>
        <output className="mono" aria-label="Zoom atual">{view ? Math.round(view.scale * 100) : 100}%</output>
        <button type="button" onClick={() => zoom(1.25)} aria-label="Aumentar zoom">+</button>
        <button type="button" onClick={() => size && setView(encaixar(size))}>Ajustar</button>
      </div>
    </div>
  );
}
