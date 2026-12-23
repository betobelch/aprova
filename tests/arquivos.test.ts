import PDFDocument from 'pdfkit';
import sharp from 'sharp';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Db } from '@aprova/db';
import * as s from '@aprova/server';
import * as fila from '@aprova/server/worker';
import { makeMember, makeReview, openDb } from './helpers';
import { files } from './storage-mock';

vi.mock('../packages/server/src/storage', () => import('./storage-mock'));
let db: Db;
beforeAll(async () => void (db = await openDb()));

const collect = async (b: Buffer) => {
  const out = [];
  for await (const p of fila.renderArtwork(b)) out.push(p);
  return out;
};
const pdf = (pages: number) =>
  new Promise<Buffer>((ok) => {
    const doc = new PDFDocument({ size: [300, 200], autoFirstPage: false });
    const parts: Buffer[] = [];
    doc.on('data', (c: Buffer) => parts.push(c)).on('end', () => ok(Buffer.concat(parts)));
    for (let i = 0; i < pages; i++) doc.addPage().rect(0, 0, 150, 200).fill('#1C1C1A').fontSize(20).text(`Página ${i + 1}`, 170, 50);
    doc.end();
  });

describe('processamento', () => {
  it('remove EXIF e GPS e aplica a orientação', async () => {
    const jpg = await sharp({ create: { width: 200, height: 100, channels: 3, background: '#336699' } }).withExif({ IFD0: { Copyright: 'SEGREDO', Orientation: '6' }, IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '30/1 1/1 0/1' } }).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    expect((await sharp(jpg).metadata()).exif).toBeDefined();
    const [page] = await collect(jpg);
    expect([page!.width, page!.height]).toEqual([100, 200]);
    const m = await sharp(page!.image).metadata();
    expect([m.exif, m.xmp, m.iptc]).toEqual([undefined, undefined, undefined]);
    expect(page!.image.includes('SEGREDO')).toBe(false);
  });
  it('PDF vira uma imagem por página, com o desenho no lugar', async () => {
    const pages = await collect(await pdf(3));
    expect(pages).toHaveLength(3);
    expect(pages[0]).toMatchObject({ width: 1800, height: 1200 });
    const at = async (left: number) => [...(await sharp(pages[0]!.image).extract({ left, top: 1000, width: 1, height: 1 }).removeAlpha().raw().toBuffer())];
    expect((await at(300))[0]).toBeLessThan(50);
    expect((await at(1500))[0]).toBeGreaterThan(240);
  });
  it('página muito comprida não é cortada', async () => {
    const [p] = await collect(await sharp({ create: { width: 300, height: 17000, channels: 3, background: '#fff' } }).png().toBuffer());
    expect(p).toMatchObject({ height: 17000, mime: 'image/jpeg' });
  });
  it('arquivo falso ou corrompido vira erro claro, devolve a cota e apaga o bruto', async () => {
    const ctx = await makeMember(db);
    const r = await makeReview(db, ctx);
    const send = (file: Buffer) => s.createVersion(db, ctx, r.piece.id, { file, fileName: 'x.png', carryOpen: false });
    await expect(send(Buffer.from('<svg/>'))).rejects.toThrow('Formato não aceito');
    const before = (await s.usage(db, ctx.studioId)).storageBytes;
    const v = await send(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(500, 7)]));
    await fila.processVersion(db, v.id);
    expect(await db.version.findUniqueOrThrow({ where: { id: v.id } })).toMatchObject({ state: 'FAILED', error: expect.stringContaining('corrompida') });
    expect((await s.usage(db, ctx.studioId)).storageBytes).toBe(before);
    expect([...files.keys()].some((k) => k.includes('/bruto/'))).toBe(false);
  });
});
