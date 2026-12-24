// Fluxo completo com banco, fila, armazenamento e e-mail reais.
import { auditar, caixa, email, expect, folha, foto, test } from './apoio';

test('enviar, comentar, nova versão, aprovar e gerar o comprovante', async ({ page, browser, request }) => {
  const id = Date.now().toString(36);
  const dona = `dona-${id}@teste.dev`;
  const ana = `ana-${id}@teste.dev`;
  const inicio = Date.now();

  await page.goto('/cadastro');
  await page.locator('[name=studioName]').fill('Estúdio Teste');
  await page.locator('[name=name]').fill('Dona Teste');
  await page.locator('[name=email]').fill(dona);
  await page.locator('[name=password]').fill('senha-de-teste-1');
  await page.locator('[name=aceite]').check();
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await page.waitForURL(/\/cadastro\/confirme/);
  await page.goto((await email(dona, 'Confirme')).Text.match(/https?:\S+token=[\w-]+/)![0]);
  await page.getByRole('button', { name: 'Confirmar e entrar' }).click();

  await page.waitForURL('**/comecar');
  await auditar(page, 'primeiro projeto');
  await page.locator('[name=cliente]').fill('Padaria Aurora');
  await page.locator('[name=projeto]').fill('Site novo');
  await page.locator('[name=peca]').fill('Home do site');
  await page.locator('[name=arquivo]').setInputFiles('apps/web/public/amostras/home-v1.webp');
  await page.getByRole('button', { name: 'Criar projeto e enviar' }).click();
  await expect(folha(page)).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Enviar ao cliente' }).click();
  const link = await page.getByLabel('Link do cliente').inputValue();
  expect(Date.now() - inicio, 'do cadastro ao link').toBeLessThan(120_000);
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click();

  const contexto = await browser.newContext({ locale: 'pt-BR', viewport: { width: 1280, height: 800 } });
  const cliente = await contexto.newPage();
  await cliente.goto(link);
  await auditar(cliente, 'entrada do cliente');
  await cliente.locator('[name=name]').fill('Ana');
  await cliente.locator('[name=email]').fill(ana);
  await cliente.getByRole('button', { name: 'Ver o layout' }).click();
  await cliente.getByRole('link', { name: /Home do site/ }).click();
  await expect(folha(cliente)).toBeVisible();
  await expect(cliente.getByText('Clique na imagem para comentar').or(cliente.locator('[class*=dica]')).first()).toBeVisible();
  const comentar = async (x: number, texto: string) => {
    const i = await caixa(folha(cliente));
    await cliente.mouse.click(i.x + i.width * x, i.y + 150);
    await cliente.locator('[data-solto] textarea').fill(texto);
    await cliente.locator('[data-solto]').getByRole('button', { name: 'Comentar' }).click();
    await expect(cliente.locator('[data-item]').filter({ hasText: texto })).toBeVisible();
  };
  await comentar(0.3, 'Primeiro ajuste');
  await expect(cliente.locator('[class*=dica]')).toHaveCount(0);
  await expect(page.locator('[data-item]').filter({ hasText: 'Primeiro ajuste' }), 'tempo real no estúdio').toBeVisible({ timeout: 5000 });
  await comentar(0.7, 'Segundo ajuste');
  const resumo = await email(dona, '2 novos comentários');
  expect(resumo.Text).toContain('Primeiro ajuste');
  expect(resumo.Text).toContain('Segundo ajuste');
  await cliente.getByRole('button', { name: 'Pedir ajustes' }).click();
  await cliente.getByRole('dialog').getByRole('button', { name: 'Pedir ajustes' }).click();
  await expect(page.getByText('Ana pediu ajustes')).toBeVisible();

  await page.locator('[data-marcador]').first().click();
  await page.getByRole('button', { name: 'Resolver' }).click();
  await expect(page.locator('[data-item][data-s="RESOLVED"]')).toHaveCount(1);
  await page.getByRole('link', { name: 'Nova versão' }).click();
  await page.locator('[name=arquivo]').setInputFiles('apps/web/public/amostras/home-v2.webp');
  await page.getByRole('button', { name: 'Enviar versão 2' }).click();
  await expect(page.locator('header select option:checked')).toHaveText(/^v2/, { timeout: 30_000 });
  await expect(folha(page)).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-item]'), 'só o comentário aberto passa para a v2').toHaveCount(1);
  await expect(page.getByText('Trazido da v1')).toBeVisible();
  await page.getByRole('button', { name: 'Enviar ao cliente' }).click();
  await email(ana, 'versão 2 para revisar');

  await cliente.goto(link);
  await cliente.getByRole('link', { name: /Home do site/ }).click();
  await cliente.getByRole('button', { name: 'Aprovar esta versão' }).click();
  await cliente.getByRole('dialog').getByRole('button', { name: 'Aprovar esta versão' }).click();
  const comprovante = cliente.getByRole('link', { name: 'Baixar comprovante' });
  await expect(comprovante).toBeVisible({ timeout: 30_000 });
  const href = (await comprovante.getAttribute('href'))!;
  expect((await (await contexto.request.get(href)).body()).subarray(0, 5).toString()).toBe('%PDF-');
  expect((await request.get(new URL(href, link).href)).status(), 'sem sessão, o comprovante não abre').toBe(401);
  expect((await email(dona, 'aprovada')).Attachments).toHaveLength(1);
  expect((await email(ana, 'Comprovante')).Attachments).toHaveLength(1);
  await foto(cliente, 'fluxo-aprovada');
  expect((await page.request.get('/admin')).status(), '/admin não existe para os outros').toBe(404);
  await contexto.close();
});
