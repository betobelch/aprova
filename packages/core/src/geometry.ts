/**
 * Posições em fração (0 a 1) da largura e da altura da página.
 * Um ponto tem só x e y; uma área tem também w e h.
 */
export type Anchor = { x: number; y: number; w?: number | null; h?: number | null };
export type View = { scale: number; tx: number; ty: number };
export type Size = { width: number; height: number };

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const round = (v: number) => Math.round(v * 1e6) / 1e6;

/** Arrastos menores que isto (px de tela) contam como clique. */
export const DRAG_THRESHOLD = 6;
export const MAX_SCALE = 8;

export function toRelative(p: { x: number; y: number }, view: View, page: Size): { x: number; y: number } {
  return {
    x: round(clamp((p.x - view.tx) / view.scale / page.width, 0, 1)),
    y: round(clamp((p.y - view.ty) / view.scale / page.height, 0, 1)),
  };
}

export function toScreen(p: { x: number; y: number }, view: View, page: Size): { x: number; y: number } {
  return { x: p.x * page.width * view.scale + view.tx, y: p.y * page.height * view.scale + view.ty };
}

export function areaFrom(a: { x: number; y: number }, b: { x: number; y: number }): Required<Anchor> {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: round(Math.abs(a.x - b.x)), h: round(Math.abs(a.y - b.y)) };
}

export function isValidAnchor(a: Anchor): boolean {
  const unit = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
  if (!unit(a.x) || !unit(a.y)) return false;
  if (a.w == null && a.h == null) return true;
  return unit(a.w) && unit(a.h) && a.w! > 0 && a.h! > 0 && a.x + a.w! <= 1.000001 && a.y + a.h! <= 1.000001;
}

/** Encaixa a página inteira na área visível, centralizada, sem ampliar além do tamanho real. */
export function fitView(page: Size, box: Size, padding = 32): View {
  const scale = Math.max(
    0.01,
    Math.min((box.width - padding * 2) / page.width, (box.height - padding * 2) / page.height, 1),
  );
  return { scale, tx: (box.width - page.width * scale) / 2, ty: (box.height - page.height * scale) / 2 };
}

/** Encaixa pela largura e começa do topo: melhor para páginas muito compridas. */
export function fitWidth(page: Size, box: Size, padding = 32): View {
  const scale = Math.max(0.01, Math.min((box.width - padding * 2) / page.width, 1));
  const height = page.height * scale;
  return { scale, tx: (box.width - page.width * scale) / 2, ty: height + padding * 2 < box.height ? (box.height - height) / 2 : padding };
}

/** Zoom que mantém parado o ponto da imagem que está sob o cursor. */
export function zoomAt(view: View, factor: number, at: { x: number; y: number }, minScale: number): View {
  const scale = clamp(view.scale * factor, minScale, MAX_SCALE);
  const k = scale / view.scale;
  return { scale, tx: at.x - (at.x - view.tx) * k, ty: at.y - (at.y - view.ty) * k };
}

/** Impede a página de sair inteira da área visível. */
export function keepInside(view: View, page: Size, box: Size, margin = 80): View {
  const w = page.width * view.scale;
  const h = page.height * view.scale;
  return {
    scale: view.scale,
    tx: clamp(view.tx, Math.min(margin - w, 0), Math.max(box.width - margin, 0)),
    ty: clamp(view.ty, Math.min(margin - h, 0), Math.max(box.height - margin, 0)),
  };
}
