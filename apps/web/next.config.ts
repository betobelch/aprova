import path from 'node:path';
import { config as loadEnv } from 'dotenv';
import type { NextConfig } from 'next';

// No monorepo, o .env fica na raiz.
loadEnv({ path: path.resolve(import.meta.dirname, '../../.env'), quiet: true });

const config: NextConfig = {
  poweredByHeader: false,
  output: process.env.STANDALONE ? 'standalone' : undefined,
  outputFileTracingRoot: path.resolve(import.meta.dirname, '../..'),
  transpilePackages: ['@aprova/db', '@aprova/core', '@aprova/server'],
  serverExternalPackages: ['@node-rs/argon2', 'pg', '@prisma/adapter-pg', 'sharp', 'bullmq', 'ioredis'],
  experimental: { serverActions: { bodySizeLimit: '3mb' } },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
      // O endereço do link do cliente contém o token: ele não pode sair em Referer nem ficar em buscadores.
      { source: '/r/:path*', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'Cache-Control', value: 'private, no-store' }] },
    ];
  },
};

export default config;
