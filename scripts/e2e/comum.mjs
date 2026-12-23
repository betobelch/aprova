import fs from 'node:fs';
import path from 'node:path';
import { abrirNavegador, espera } from './navegador.mjs';

const RAIZ = path.resolve(import.meta.dirname, '../..');
const OUT = path.join(RAIZ, 'docs/capturas');
fs.mkdirSync(OUT, { recursive: true });
const AXE = fs.readFileSync(path.join(RAIZ, 'node_modules/axe-core/axe.min.js'), 'utf8');

/** Navegador com atalhos de roteiro: clicar de verdade (por coordenadas), digitar, esperar, auditar e capturar. */
export async function iniciar(base, portaDepuracao) {
  const b = await abrirNavegador({ base, portaDepuracao });
  const erros = [];
  let falhas = 0;
  b.ouvir('Runtime.exceptionThrown', (p) => erros.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
  b.ouvir('Log.entryAdded', ({ entry }) => entry.level === 'error' && erros.push(`${entry.text} ${entry.url ?? ''}`));
  b.ouvir('Runtime.consoleAPICalled', (p) => p.type === 'error' && erros.push(p.args.map((a) => a.value ?? a.description).join(' ')));
  const mouse = (type, x, y, extra = {}) => b.enviar('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...extra });
  const t = {
    ...b, erros, espera, mouse,
    ok(nome, cond, extra = '') { if (!cond) falhas++; console.log(`${cond ? '✓' : '✗'} ${nome}${extra !== '' && !cond ? ` (${JSON.stringify(extra)})` : ''}`); },
    async ate(expr, nome, ms = 10000) {
      const fim = Date.now() + ms;
      while (Date.now() < fim) { try { const v = await b.avaliar(`(() => { const v = (${expr}); return v instanceof Node ? true : v; })()`); if (v) return v; } catch { /* navegando */ } await espera(100); }
      throw new Error(`Esperou demais: ${nome ?? expr}. Página: ${await b.avaliar('location.pathname + " | " + document.body.innerText.slice(0, 300)')}`);
    },
    caixa: (sel) => b.avaliar(`(() => { const r = document.querySelector(${JSON.stringify(sel)})?.getBoundingClientRect(); return r && { x: r.x, y: r.y, w: r.width, h: r.height }; })()`),
    async clicar(texto, sel = 'button, a, label, summary') {
      const p = await t.ate(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].filter((e) => e.offsetParent !== null || e.closest('dialog[open]')).findLast((e) => e.textContent.trim().startsWith(${JSON.stringify(texto)}) || e.getAttribute('aria-label')?.startsWith(${JSON.stringify(texto)})); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`, `botão "${texto}"`);
      await t.ponto(p.x, p.y);
    },
    async ponto(x, y) { await mouse('mouseMoved', x, y, { buttons: 0, button: 'none' }); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); await espera(80); },
    async arrastar(x1, y1, x2, y2) { await mouse('mousePressed', x1, y1); for (let i = 1; i <= 6; i++) await mouse('mouseMoved', x1 + ((x2 - x1) * i) / 6, y1 + ((y2 - y1) * i) / 6); await mouse('mouseReleased', x2, y2); await espera(80); },
    async digitar(sel, texto) { await t.ate(`!!document.querySelector(${JSON.stringify(sel)})`, sel); await b.avaliar(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.focus(); e.select?.(); })()`); await b.enviar('Input.insertText', { text: texto }); },
    async arquivo(sel, file) { await b.enviar('DOM.enable'); const { root } = await b.enviar('DOM.getDocument'); const { nodeId } = await b.enviar('DOM.querySelector', { nodeId: root.nodeId, selector: sel }); await b.enviar('DOM.setFileInputFiles', { nodeId, files: [path.join(RAIZ, file)] }); },
    async auditar(nome) {
      await b.avaliar(AXE);
      const v = await b.avaliar(`axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }).then((r) => r.violations.map((v) => v.id + ' x' + v.nodes.length + ' ' + v.nodes[0].target.join(' ') + ' ' + (v.nodes[0].any[0]?.message ?? '')))`);
      t.ok(`axe sem violações WCAG A/AA: ${nome}`, v.length === 0, v);
      const [sw, iw] = await b.avaliar('[document.documentElement.scrollWidth, innerWidth]');
      t.ok(`sem rolagem horizontal: ${nome}`, sw <= iw, [sw, iw]);
    },
    async foto(nome, width, paginaInteira = false) { const { buffer } = await b.capturar({ width, paginaInteira }); fs.writeFileSync(path.join(OUT, `${nome}.png`), buffer); },
    async fim() { t.ok('nenhum erro no console', erros.length === 0, erros); await b.fechar(); console.log(falhas ? `${falhas} falha(s)` : 'Tudo certo'); process.exit(falhas ? 1 : 0); },
  };
  return t;
}
