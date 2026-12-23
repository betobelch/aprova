// Tela de revisão, landing e referência no navegador de verdade, sem banco: usa a demonstração pública.
// Uso: npm run build && npm start, e em outro terminal: npm run e2e:demo
import { iniciar } from './comum.mjs';

const t = await iniciar(process.env.E2E_BASE ?? 'http://localhost:3300', 9361);
const desktop = { width: 1280, height: 800 };
try {
  await t.tamanho(desktop);
  for (const [rota, nome] of [['/', 'landing'], ['/referencia', 'referencia'], ['/cadastro', 'cadastro'], ['/privacidade', 'privacidade']]) {
    await t.navegar(rota);
    await t.auditar(nome);
    await t.foto(nome, 1280, true);
  }

  await t.navegar('/demonstracao');
  await t.ate(`document.querySelector('[data-pronta="true"]') && document.querySelectorAll('[data-marcador]').length === 3`, 'mesa pronta');
  await t.espera(400);
  await t.auditar('revisão');
  await t.foto('revisao', 1280);

  // Relação entre marcador e imagem, medida na tela
  const relacao = () => t.avaliar(`(() => { const i = document.querySelector('[data-pronta]').getBoundingClientRect(); const m = document.querySelector('[data-marcador="c2"]').getBoundingClientRect(); return { x: (m.x + m.width / 2 - i.x) / i.width, y: (m.y + m.height / 2 - i.y) / i.height, w: i.width, m: m.width }; })()`);
  const antes = await relacao();
  const mesa = await t.caixa('[data-marca]');
  for (let i = 0; i < 4; i++) await t.enviar('Input.dispatchMouseEvent', { type: 'mouseWheel', x: mesa.x + 400, y: mesa.y + 300, deltaX: 0, deltaY: -100, modifiers: 2 });
  await t.espera(200);
  const depois = await relacao();
  t.ok('zoom com Ctrl + roda amplia a imagem', depois.w > antes.w * 1.5, [antes.w, depois.w]);
  t.ok('marcador acompanha o zoom no mesmo ponto relativo', Math.abs(depois.x - 0.36) < 0.002 && Math.abs(depois.y - 0.545) < 0.002, depois);
  t.ok('marcador não muda de tamanho', Math.abs(depois.m - antes.m) < 0.5);
  await t.clicar('Ajustar');

  // Seleção e linha de ligação
  await t.clicar('Comentário 1');
  await t.espera(400);
  const d = await t.avaliar(`document.querySelector('svg path[d^="M"][fill], main ~ svg path')?.getAttribute('d')`);
  t.ok('linha liga o marcador ao item da lista', /^M[\d.]+ [\d.]+L/.test(d ?? ''), d);
  await t.foto('revisao-selecionado', 1280);

  // Ponto e área
  const img = await t.caixa('[data-pronta]');
  const visivelY = Math.max(img.y, mesa.y) + 120;
  await t.ponto(img.x + img.w * 0.8, visivelY);
  await t.digitar('[data-solto] textarea', '<b>Ponto</b> novo');
  await t.foto('revisao-escrevendo', 1280);
  await t.clicar('Comentar', '[data-solto] button');
  await t.ate(`document.querySelectorAll('[data-marcador]').length === 4`, 'quarto marcador');
  t.ok('comentário com HTML aparece como texto', await t.avaliar(`document.querySelector('[data-item="c4"]').innerText.includes('<b>Ponto</b>') && !document.querySelector('[data-item="c4"] b')`));
  await t.arrastar(img.x + img.w * 0.55, visivelY + 40, img.x + img.w * 0.9, visivelY + 160);
  await t.digitar('[data-solto] textarea', 'Área nova');
  await t.clicar('Comentar', '[data-solto] button');
  await t.ate(`document.querySelectorAll('[data-marcador]').length === 5`, 'marcador de área');
  const area = await t.avaliar(`(() => { const i = document.querySelector('[data-pronta]').getBoundingClientRect(); const a = document.querySelector('[data-marcador="c5"]').previousElementSibling.getBoundingClientRect(); return a.width / i.width; })()`);
  t.ok('arrastar marca a área com a largura certa', Math.abs(area - 0.35) < 0.02, area);

  // Teclado
  await t.avaliar(`document.querySelector('[data-marca]').focus()`);
  await t.enviar('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
  await t.ate(`document.activeElement?.closest('[data-solto]')`, 'rascunho pelo teclado');
  t.ok('Enter comenta no centro, sem mouse', true);
  await t.enviar('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });

  // Versão anterior: só leitura
  await t.avaliar(`(() => { const s = document.querySelector('header select'); s.value = 'v1'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await t.ate(`document.body.innerText.includes('versão anterior')`, 'aviso de versão anterior');
  t.ok('versão anterior não oferece aprovação', !(await t.avaliar(`document.body.innerText.includes('Aprovar esta versão')`)));
  await t.clicar('Ver a v2');

  // Aprovação
  await t.clicar('Aprovar esta versão');
  await t.ate(`document.querySelector('dialog[open]')`, 'diálogo');
  await t.espera(300);
  await t.auditar('diálogo de aprovação');
  await t.foto('aprovar', 1280);
  await t.clicar('Aprovar esta versão', 'dialog[open] button');
  await t.ate(`/Versão 2 aprovada por Ana em \\d\\d\\/\\d\\d às \\d\\dh\\d\\d\\./.test(document.body.innerText)`, 'aprovada');
  await t.espera(300);
  t.ok('versão aprovada trava a imagem', await t.avaliar(`document.querySelector('[data-marca]').dataset.marca === 'false'`));
  await t.foto('aprovada', 1280);

  // Comparação
  await t.navegar('/demonstracao/comparar');
  await t.auditar('comparação');
  const pilha = await t.caixa('input[type=range]');
  await t.arrastar(pilha.x + pilha.w / 2, 400, pilha.x + pilha.w * 0.3, 400);
  t.ok('controle deslizante move a divisão', Math.abs((await t.avaliar(`Number(document.querySelector('input[type=range]').value)`)) - 30) < 3);
  await t.foto('comparar', 1280);
  await t.clicar('Lado a lado');
  await t.foto('comparar-lado', 1280);

  // Celular
  await t.tamanho({ width: 375, height: 760, mobile: true });
  await t.enviar('Emulation.setTouchEmulationEnabled', { enabled: true });
  for (const [rota, nome] of [['/', 'landing-celular'], ['/demonstracao/comparar', 'comparar-celular'], ['/demonstracao', 'revisao-celular']]) {
    await t.navegar(rota);
    await t.espera(400);
    await t.auditar(nome);
    await t.foto(nome, 375, rota === '/');
  }
  t.ok('no celular a lista começa recolhida', await t.avaliar(`document.querySelector('#comentarios').hidden`));
  const im = await t.caixa('[data-pronta]');
  const toque = (type, pts) => t.enviar('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const mk = await t.caixa('[data-marcador="c3"]');
  const [cx, cy] = [mk.x + 60, mk.y + 13]; // um dos dedos da pinça começa sobre o marcador
  await toque('touchStart', [[cx, cy]]);
  await toque('touchEnd', []);
  await t.espera(150);
  t.ok('toque curto não abre comentário', !(await t.avaliar(`!!document.querySelector('[data-solto]')`)));
  await toque('touchStart', [[mk.x + 13, cy], [cx + 30, cy]]);
  for (let i = 1; i <= 5; i++) await toque('touchMove', [[mk.x + 13 - i * 10, cy], [cx + 30 + i * 10, cy]]);
  await toque('touchEnd', []);
  await t.espera(150);
  t.ok('pinça amplia', (await t.caixa('[data-pronta]')).w > im.w * 1.8);
  await t.clicar('Ajustar');
  await toque('touchStart', [[cx, cy]]);
  await t.espera(600);
  await toque('touchEnd', []);
  await t.ate(`document.querySelector('[data-solto] textarea')`, 'toque longo');
  t.ok('toque longo marca um ponto', true);
  await t.espera(300);
  await t.foto('revisao-celular-escrevendo', 375);
} catch (e) {
  t.ok(e.message, false);
  await t.foto('falha', 1280);
}
await t.fim();
