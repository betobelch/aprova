// Controla o Microsoft Edge (ou Chrome) em modo headless pelo DevTools Protocol.
// Sem dependências: só Node 22+ (WebSocket e fetch nativos). Usado pelos roteiros de scripts/e2e.

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';


const CANDIDATOS = [
  process.env.NAVEGADOR,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

export const espera = (ms) => new Promise((r) => setTimeout(r, ms));

export async function abrirNavegador({ base, portaDepuracao = 9350 }) {
  const exe = CANDIDATOS.find((c) => existsSync(c));
  if (!exe) throw new Error('Edge/Chrome não encontrado. Defina NAVEGADOR=caminho/do/navegador');

  const perfil = mkdtempSync(path.join(tmpdir(), 'aprova-e2e-'));
  const proc = spawn(exe, [
    '--headless=new', `--remote-debugging-port=${portaDepuracao}`, `--user-data-dir=${perfil}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars',
    '--lang=pt-BR', 'about:blank',
  ], { stdio: 'ignore' });

  let wsUrl;
  for (let i = 0; i < 60 && !wsUrl; i++) {
    try {
      const alvos = await (await fetch(`http://127.0.0.1:${portaDepuracao}/json/list`)).json();
      wsUrl = alvos.find((a) => a.type === 'page')?.webSocketDebuggerUrl;
    } catch { /* ainda subindo */ }
    if (!wsUrl) await espera(200);
  }
  if (!wsUrl) throw new Error('O navegador não respondeu ao DevTools Protocol.');

  const ws = new WebSocket(wsUrl);
  await new Promise((ok, falha) => { ws.onopen = ok; ws.onerror = falha; });
  let id = 0;
  const pendentes = new Map();
  const ouvintes = new Map();
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id && pendentes.has(msg.id)) {
      const { ok, falha } = pendentes.get(msg.id);
      pendentes.delete(msg.id);
      if (msg.error) falha(new Error(msg.error.message));
      else ok(msg.result);
    } else if (msg.method) {
      (ouvintes.get(msg.method) || []).forEach((fn) => fn(msg.params));
    }
  };
  const enviar = (method, params = {}) => new Promise((ok, falha) => {
    const n = ++id;
    pendentes.set(n, { ok, falha });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  const ouvir = (evento, fn) => ouvintes.set(evento, [...(ouvintes.get(evento) || []), fn]);
  const parar = (evento, fn) => ouvintes.set(evento, (ouvintes.get(evento) || []).filter((x) => x !== fn));

  await enviar('Page.enable');
  await enviar('Runtime.enable');
  await enviar('Log.enable');
  await enviar('Emulation.setFocusEmulationEnabled', { enabled: true });

  async function avaliar(expressao) {
    const r = await enviar('Runtime.evaluate', { expression: expressao, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`Falha ao avaliar: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result.value;
  }

  async function navegar(caminho) {
    const carregou = new Promise((ok) => {
      const fn = () => { parar('Page.loadEventFired', fn); ok(); };
      ouvir('Page.loadEventFired', fn);
    });
    await enviar('Page.navigate', { url: caminho.startsWith('http') ? caminho : `${base}${caminho}` });
    await carregou;
    await avaliar('document.fonts.ready.then(() => true)');
    await espera(200);
  }

  async function tamanho({ width, height, deviceScaleFactor = 1, mobile = false }) {
    await enviar('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile });
  }

  // Captura a página inteira (ou só a área visível, se paginaInteira = false).
  async function capturar({ width, paginaInteira = true, alturaFixa, formato = 'png', qualidade }) {
    await avaliar(`Promise.all([...document.images].map((i) => { i.loading = 'eager'; return i.decode().catch(() => {}); })).then(() => true)`);
    await espera(150);
    let height = alturaFixa;
    if (!height) {
      const { cssContentSize, cssLayoutViewport } = await enviar('Page.getLayoutMetrics');
      height = Math.ceil(paginaInteira ? cssContentSize.height : cssLayoutViewport.clientHeight);
    }
    // Só a área visível: sem clip, para respeitar a rolagem atual da página.
    const { data } = await enviar('Page.captureScreenshot', {
      format: formato, quality: qualidade, captureBeyondViewport: paginaInteira,
      ...(paginaInteira || alturaFixa ? { clip: { x: 0, y: 0, width, height, scale: 1 } } : {}),
    });
    return { buffer: Buffer.from(data, 'base64'), height };
  }

  async function fechar() {
    ws.close();
    proc.kill();
    await espera(500);
    try { rmSync(perfil, { recursive: true, force: true }); } catch { /* o navegador pode ainda segurar arquivos */ }
  }

  return { enviar, ouvir, avaliar, navegar, tamanho, capturar, fechar };
}
