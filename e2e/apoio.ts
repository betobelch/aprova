import { createRequire } from 'node:module';
import { expect, test as base, type Locator, type Page } from '@playwright/test';

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

/** Todo teste falha se a página registrar um erro no console. */
export const test = base.extend<{ semErros: void }>({
  semErros: [async ({ context }, use) => {
    const erros: string[] = [];
    context.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
    context.on('weberror', (e) => erros.push(String(e.error())));
    await use();
    expect(erros, 'erros no console').toEqual([]);
  }, { auto: true }],
});
export { expect };

/** WCAG A e AA pelo axe, e nenhuma rolagem horizontal. */
export async function auditar(page: Page, nome: string) {
  // Pelo protocolo de depuração, para a política de conteúdo da página continuar valendo.
  await page.evaluate(await (await import('node:fs/promises')).readFile(AXE, 'utf8'));
  const falhas = await page.evaluate(async () => {
    const { axe } = window as unknown as { axe: { run: (d: Document, o: object) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: string[] }> }> }> } };
    const r = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'], iframes: false });
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
  });
  expect(falhas, `axe em ${nome}`).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `rolagem horizontal em ${nome}`).toBeLessThanOrEqual(0);
}

export const foto = (page: Page, nome: string, fullPage = false) => page.screenshot({ path: `docs/capturas/${nome}.png`, fullPage });
export const caixa = async (l: Locator) => (await l.boundingBox())!;
export const folha = (page: Page | ReturnType<Page['frameLocator']>) => page.locator('[data-pronta="true"]');

const MAIL = process.env.E2E_MAIL ?? 'http://localhost:8125';
type Mensagem = { Text: string; Attachments: unknown[] };
/** Espera um e-mail chegar na caixa de testes (Mailpit). */
export async function email(para: string, assunto: string): Promise<Mensagem> {
  let achado: Mensagem | undefined;
  await expect(async () => {
    const { messages = [] } = (await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${para}`)}`)).json()) as { messages?: Array<{ ID: string; Subject: string }> };
    const m = messages.find((x) => x.Subject.includes(assunto));
    expect(m, `"${assunto}" para ${para}`).toBeTruthy();
    achado = (await (await fetch(`${MAIL}/api/v1/message/${m!.ID}`)).json()) as Mensagem;
  }).toPass({ timeout: 45_000 });
  return achado!;
}
