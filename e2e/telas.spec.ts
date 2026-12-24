// Todas as telas nas três larguras: acessibilidade, rolagem e console. Precisa da infraestrutura e da fila.
import { auditar, expect, folha, foto, test } from './apoio';

const LARGURAS = [1280, 768, 375];
const PUBLICAS = [['/', 'landing'], ['/referencia', 'referencia'], ['/cadastro', 'cadastro'], ['/privacidade', 'privacidade'], ['/demonstracao', 'revisao'], ['/demonstracao/comparar', 'comparacao']];
const ESTUDIO = [['/painel', 'painel'], ['/projetos', 'projetos'], ['/configuracoes', 'configuracoes'], ['/configuracoes/conta', 'conta']];

for (const width of LARGURAS) {
  test(`telas públicas em ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const [rota, nome] of PUBLICAS) {
      await page.goto(rota!);
      await auditar(page, `${nome} ${width}`);
      await foto(page, `${nome}-${width}`, true);
    }
  });
  test(`telas do estúdio e do cliente em ${width} px`, async ({ page }) => {
    await page.goto('/experimentar');
    await page.getByRole('button', { name: 'Abrir a demonstração' }).click();
    const cliente = await page.locator('iframe[title="Área do cliente"]').getAttribute('src');
    await page.setViewportSize({ width, height: 800 });
    for (const [rota, nome] of [...ESTUDIO, [cliente!, 'cliente-peca'], [cliente!.replace(/\/[^/]+$/, ''), 'cliente-pecas']]) {
      await page.goto(rota!);
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
      if (nome === 'cliente-peca') await expect(folha(page)).toBeVisible();
      await auditar(page, `${nome} ${width}`);
      await foto(page, `${nome}-${width}`, true);
    }
    await page.goto('/projetos');
    await page.getByRole('link', { name: 'Site e lançamento' }).click();
    await expect(page.getByRole('heading', { name: 'Site e lançamento' })).toBeVisible();
    await auditar(page, `projeto ${width}`);
    await foto(page, `projeto-${width}`, true);
    await page.getByRole('link', { name: /Home do site/ }).first().click();
    await expect(folha(page)).toBeVisible();
    await auditar(page, `peça ${width}`);
    await foto(page, `peca-${width}`);
  });
}
