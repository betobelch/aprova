import { defineConfig } from 'vitest/config';

// Os testes de integração usam o PostgreSQL embutido no processo (PGlite) com as migrações reais,
// então rodam sem Docker e cada arquivo tem o próprio banco.
export default defineConfig({
  test: {
    include: ['packages/**/*.test.ts', 'apps/**/*.test.ts', 'tests/**/*.test.ts'],
    env: {
      APP_URL: 'http://localhost:3300', APP_SECRET: 'segredo-so-de-teste', REDIS_URL: 'redis://nao-usado', SMTP_URL: 'smtp://nao-usado',
      S3_ENDPOINT: 'http://nao-usado', S3_BUCKET: 'teste', S3_ACCESS_KEY: 'x', S3_SECRET_KEY: 'x', DIGEST_WINDOW_SECONDS: '600',
      STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_teste', STRIPE_PRICE_SOLO: 'price_solo', STRIPE_PRICE_STUDIO: 'price_studio', STRIPE_PRICE_AGENCY: 'price_agency',
    },
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
