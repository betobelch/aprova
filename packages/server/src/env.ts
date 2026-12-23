const need = (name: string): string => {
  const v = process.env[name];
  if (!v) throw new Error(`Variável ${name} não definida (ver .env.example).`);
  return v;
};

export const env = {
  get appUrl() { return (process.env.APP_URL ?? 'http://localhost:3300').replace(/\/$/, ''); },
  get secureCookies() { return this.appUrl.startsWith('https://'); },
  get appSecret() { return need('APP_SECRET'); },
  get redisUrl() { return need('REDIS_URL'); },
  /** Quantos proxies confiáveis existem na frente da aplicação (ver clientIp em apps/web/src/lib/auth.ts). */
  get proxyHops() { return Math.max(1, Number(process.env.PROXY_HOPS ?? 1)); },
  get smtpUrl() { return need('SMTP_URL'); },
  get mailFrom() { return process.env.MAIL_FROM ?? 'Aprova <nao-responda@aprova.local>'; },
  get digestWindowMs() { return Number(process.env.DIGEST_WINDOW_SECONDS ?? 600) * 1000; },
  get s3() {
    const endpoint = process.env.S3_ENDPOINT || undefined;
    return {
      endpoint,
      publicEndpoint: process.env.S3_PUBLIC_ENDPOINT || endpoint,
      region: process.env.S3_REGION ?? 'us-east-1',
      bucket: need('S3_BUCKET'),
      accessKeyId: need('S3_ACCESS_KEY'),
      secretAccessKey: need('S3_SECRET_KEY'),
    };
  },
  get stripe() {
    return {
      secretKey: process.env.STRIPE_SECRET_KEY || null,
      webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || null,
      prices: {
        SOLO: process.env.STRIPE_PRICE_SOLO || null,
        STUDIO: process.env.STRIPE_PRICE_STUDIO || null,
        AGENCY: process.env.STRIPE_PRICE_AGENCY || null,
      },
    };
  },
};
