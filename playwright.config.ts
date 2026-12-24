import { defineConfig } from '@playwright/test';

// Precisa do build (npm run build). O fluxo e a demonstração também pedem infraestrutura, migrações e npm run worker.
export default defineConfig({
  testDir: 'e2e',
  outputDir: '.data/playwright',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  workers: 2,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: 'http://localhost:3300', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', viewport: { width: 1280, height: 800 }, trace: 'retain-on-failure', screenshot: 'only-on-failure',
    // No Windows usa o Edge já instalado; na integração contínua, o Chromium do Playwright.
    ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
  },
  webServer: { command: 'npm start', url: 'http://localhost:3300/referencia', reuseExistingServer: true, timeout: 30_000 },
});
