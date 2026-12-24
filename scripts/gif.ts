// Grava docs/demonstracao.gif: o cliente comenta e o painel do estúdio muda na hora.
// Uso: npm run gif (com a infraestrutura, a fila e a aplicação no ar)
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'msedge' } : {});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
const quadros: Array<{ png: Buffer; ms: number }> = [];
const quadro = async (ms: number) => void quadros.push({ png: await sharp(await page.screenshot()).resize({ width: 960 }).png().toBuffer(), ms });

await page.goto('http://localhost:3300/experimentar');
await page.getByRole('button', { name: 'Abrir a demonstração' }).click();
const cliente = page.frameLocator('iframe[title="Área do cliente"]');
const estudio = page.frameLocator('iframe[title="Painel do estúdio"]');
const folha = cliente.locator('[data-pronta="true"]');
await folha.waitFor();
await estudio.getByText('Livraria Maré').first().waitFor();
await page.waitForTimeout(800);
await quadro(1600);
const i = (await folha.boundingBox())!;
await page.mouse.click(i.x + i.width * 0.72, i.y + i.height * 0.2);
const campo = cliente.locator('[data-solto] textarea');
await campo.waitFor();
await page.waitForTimeout(350);
await quadro(700);
const texto = 'Essa foto ficou ótima.';
for (let n = 4; n < texto.length + 4; n += 4) {
  await campo.fill(texto.slice(0, n));
  await quadro(130);
}
await quadro(500);
await cliente.locator('[data-solto]').getByRole('button', { name: 'Comentar' }).click();
await estudio.getByText(texto).waitFor();
await page.waitForTimeout(500);
await quadro(2600);
await cliente.getByRole('button', { name: 'Aprovar esta versão' }).click();
await page.waitForTimeout(400);
await quadro(1500);
await cliente.getByRole('dialog').getByRole('button', { name: 'Aprovar esta versão' }).click();
await cliente.getByText(/aprovada por Ana/).first().waitFor();
await page.waitForTimeout(1200);
await quadro(3000);
await browser.close();
const info = await sharp(quadros.map((q) => q.png), { join: { animated: true } }).gif({ delay: quadros.map((q) => q.ms), loop: 0, colours: 128, dither: 0 }).toFile('docs/demonstracao.gif');
console.log(`docs/demonstracao.gif: ${Math.round(info.size / 1024)} KB, ${quadros.length} quadros`);
