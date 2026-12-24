// Demonstração pública: cliente e estúdio lado a lado. Precisa da infraestrutura e da fila.
import { auditar, caixa, expect, folha, foto, test } from './apoio';

test('comentar como cliente atualiza o painel do estúdio na hora', async ({ page }) => {
  await page.goto('/experimentar');
  await auditar(page, 'abertura da demonstração');
  await page.getByRole('button', { name: 'Abrir a demonstração' }).click();
  const cliente = page.frameLocator('iframe[title="Área do cliente"]');
  const estudio = page.frameLocator('iframe[title="Painel do estúdio"]');
  await expect(folha(cliente)).toBeVisible();
  await expect(estudio.getByRole('heading', { name: 'Painel', exact: true })).toBeVisible();
  await expect(estudio.getByText('Livraria Maré').first()).toBeVisible();
  await expect(estudio.getByText('Meu comentário de teste')).toHaveCount(0);

  const i = await caixa(folha(cliente));
  await page.mouse.click(i.x + i.width * 0.75, i.y + i.height * 0.2);
  await cliente.locator('[data-solto] textarea').fill('Meu comentário de teste');
  await cliente.locator('[data-solto]').getByRole('button', { name: 'Comentar' }).click();
  await expect(estudio.getByText('Meu comentário de teste'), 'painel em tempo real').toBeVisible({ timeout: 5000 });
  await foto(page, 'experimentar');
  await auditar(page, 'demonstração');

  await page.setViewportSize({ width: 375, height: 760 });
  await expect(page.locator('iframe[title="Painel do estúdio"]')).toBeHidden();
  await page.getByRole('button', { name: 'O estúdio vê' }).click();
  await expect(estudio.getByText('Meu comentário de teste')).toBeVisible();
  await foto(page, 'experimentar-celular');
});
