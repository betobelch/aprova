// Tela de revisão com dados locais (/demonstracao): não precisa de banco.
import { auditar, caixa, expect, folha, foto, test } from './apoio';

const marcador = (id: string) => `[data-marcador="${id}"]`;

test('marcadores acompanham o zoom e se ligam à lista', async ({ page }) => {
  await page.goto('/demonstracao');
  await expect(page.locator('[data-marcador]')).toHaveCount(3);
  await expect(folha(page)).toBeVisible();
  // Espera os marcadores terminarem de surgir antes de medir.
  await expect.poll(async () => (await caixa(page.locator(marcador('c2')))).width).toBe(26);
  const relacao = async () => {
    const [i, m] = [await caixa(folha(page)), await caixa(page.locator(marcador('c2')))];
    return { x: (m.x + m.width / 2 - i.x) / i.width, y: (m.y + m.height / 2 - i.y) / i.height, folha: i.width, marcador: m.width };
  };
  const antes = await relacao();
  const mesa = await caixa(page.locator('[data-marca]').first());
  await page.mouse.move(mesa.x + 400, mesa.y + 300);
  await page.keyboard.down('Control');
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
  await expect.poll(async () => (await relacao()).folha).toBeGreaterThan(antes.folha * 1.5);
  const depois = await relacao();
  expect(depois.x).toBeCloseTo(0.36, 2);
  expect(depois.y).toBeCloseTo(0.545, 2);
  expect(depois.marcador).toBeCloseTo(antes.marcador, 0);

  await page.getByRole('button', { name: 'Ajustar' }).click();
  await page.locator(marcador('c1')).click();
  await expect(page.locator('svg path').filter({ visible: true }).last()).toBeAttached();
  await page.waitForTimeout(400);
  const aprovar = await caixa(page.getByRole('button', { name: 'Aprovar esta versão' }));
  expect(aprovar.x + aprovar.width, 'botão de aprovar dentro do painel, com margem').toBeLessThanOrEqual(1280 - 12);
  await foto(page, 'revisao-selecionado');
  await auditar(page, 'revisão');
});

test('ponto, área e teclado criam comentários; HTML aparece como texto', async ({ page }) => {
  await page.goto('/demonstracao');
  await expect(folha(page)).toBeVisible();
  const img = await caixa(folha(page));
  await page.mouse.click(img.x + img.width * 0.8, img.y + 120);
  const texto = page.locator('[data-solto] textarea');
  await texto.fill('<b>Ponto</b> novo');
  await page.locator('[data-solto]').getByRole('button', { name: 'Comentar' }).click();
  await expect(page.locator('[data-item="c4"]')).toContainText('<b>Ponto</b> novo');
  await expect(page.locator('[data-item="c4"] b')).toHaveCount(0);

  await page.mouse.move(img.x + img.width * 0.55, img.y + 160);
  await page.mouse.down();
  await page.mouse.move(img.x + img.width * 0.9, img.y + 280, { steps: 6 });
  await page.mouse.up();
  await texto.fill('Área nova');
  await page.locator('[data-solto]').getByRole('button', { name: 'Comentar' }).click();
  await expect(page.locator(marcador('c5'))).toBeVisible();
  const largura = await page.locator(marcador('c5')).evaluate((m) => m.previousElementSibling!.getBoundingClientRect().width / document.querySelector('[data-pronta]')!.getBoundingClientRect().width);
  expect(largura).toBeCloseTo(0.35, 1);

  await page.locator('[data-marca="true"][tabindex]').first().focus();
  await page.keyboard.press('Enter');
  await expect(texto).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(texto).toHaveCount(0);
});

test('aprovar pede confirmação e trava a versão; a anterior é só leitura', async ({ page }) => {
  await page.goto('/demonstracao');
  await page.locator('header select').selectOption('v1');
  await expect(page.getByText('versão anterior')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Aprovar esta versão' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ver a v2' }).click();
  await page.getByRole('button', { name: 'Aprovar esta versão' }).click();
  const dialogo = page.getByRole('dialog');
  await expect(dialogo).toBeVisible();
  await page.waitForTimeout(300);
  await auditar(page, 'diálogo de aprovação');
  await dialogo.getByRole('button', { name: 'Aprovar esta versão' }).click();
  await expect(page.getByText(/Versão 2 aprovada por Ana em \d\d\/\d\d às \d\dh\d\d\./)).toBeVisible();
  await expect(page.locator('[data-marca="true"][tabindex]')).toHaveCount(0);
});

test('comparação com controle deslizante e lado a lado', async ({ page }) => {
  await page.goto('/demonstracao/comparar');
  const controle = page.locator('input[type=range]');
  const c = await caixa(controle);
  await page.mouse.move(c.x + c.width / 2, 400);
  await page.mouse.down();
  await page.mouse.move(c.x + c.width * 0.3, 400, { steps: 6 });
  await page.mouse.up();
  expect(Math.abs(Number(await controle.inputValue()) - 30)).toBeLessThan(3);
  await foto(page, 'comparar');
  await page.getByText('Lado a lado').click();
  await foto(page, 'comparar-lado');
});

test('no celular: pinça, toque longo e lista recolhida', async ({ browser }) => {
  const contexto = await browser.newContext({ viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true, locale: 'pt-BR' });
  const page = await contexto.newPage();
  await page.goto('/demonstracao');
  await expect(folha(page)).toBeVisible();
  await expect(page.locator('#comentarios')).toBeHidden();
  const cdp = await contexto.newCDPSession(page);
  const toque = (type: 'touchStart' | 'touchMove' | 'touchEnd', pontos: number[][]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pontos.map(([x, y], id) => ({ x: x!, y: y!, id })) });
  const antes = (await caixa(folha(page))).width;
  const m = await caixa(page.locator(marcador('c3')));
  const [x, y] = [m.x + 60, m.y + 13];
  await toque('touchStart', [[x, y]]);
  await toque('touchEnd', []);
  await expect(page.locator('[data-solto]')).toHaveCount(0);
  // Um dos dedos da pinça começa em cima de um marcador.
  await toque('touchStart', [[m.x + 13, y], [x + 30, y]]);
  for (let i = 1; i <= 5; i++) await toque('touchMove', [[m.x + 13 - i * 10, y], [x + 30 + i * 10, y]]);
  await toque('touchEnd', []);
  await expect.poll(async () => (await caixa(folha(page))).width).toBeGreaterThan(antes * 1.8);
  await page.getByRole('button', { name: 'Ajustar' }).tap();
  await toque('touchStart', [[x, y]]);
  await page.waitForTimeout(600);
  await toque('touchEnd', []);
  await expect(page.locator('[data-solto] textarea')).toBeVisible();
  await contexto.close();
});
