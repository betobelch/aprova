// Gera docs/capturas/comprovante.pdf e .webp com dados fictícios, para revisar o desenho.
import fs from 'node:fs';
import { toPng } from '../packages/server/src/images';
import { buildReceipt, renderArtwork } from '../packages/server/src/worker';

const pdf = await buildReceipt({
  studio: 'Estúdio Exemplo', client: 'Padaria Aurora', project: 'Site novo', piece: 'Home do site', version: 3, pages: 1, fileName: 'home-v3.png', fileSha256: '9f2c1d'.padEnd(64, '7b'),
  name: 'Ana Exemplo', email: 'ana@exemplo.com', ip: '203.0.113.9', at: new Date('2026-12-18T17:32:08Z'), code: 'AP-7K2M-Q9XR-4TBN', note: 'Ficou ótimo. Pode publicar na segunda.', thumb: await toPng(fs.readFileSync('apps/web/public/amostras/home-v2-mini.webp')), openComments: 1,
});
fs.mkdirSync('docs/capturas', { recursive: true });
fs.writeFileSync('docs/capturas/comprovante.pdf', pdf);
for await (const p of renderArtwork(pdf)) fs.writeFileSync('docs/capturas/comprovante.webp', p.image);
