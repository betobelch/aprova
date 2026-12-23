import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { MAX_PDF_PAGES, sniff } from '@aprova/core';
import { UserError } from '../errors';
import { LIMITS } from '../images';

const WEBP_MAX = 16383;

export type RenderedPage = { image: Buffer; mime: string; ext: string; thumb: Buffer; width: number; height: number };

/**
 * Regrava a imagem a partir dos pixels: EXIF, GPS, XMP e qualquer dado anexado ficam para trás.
 * A orientação do EXIF é aplicada antes, e as cores são convertidas para sRGB.
 */
async function render(input: Buffer): Promise<RenderedPage> {
  const base = sharp(input, LIMITS).autoOrient().toColorspace('srgb');
  const { data, info } = await base.raw().toBuffer({ resolveWithObject: true });
  const raw = () => sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels }, limitInputPixels: false });
  const tall = info.width > WEBP_MAX || info.height > WEBP_MAX;
  const [image, thumb] = await Promise.all([
    tall
      ? raw().flatten({ background: '#ffffff' }).jpeg({ quality: 90, mozjpeg: true }).toBuffer()
      : raw().webp({ quality: 92, smartSubsample: true }).toBuffer(),
    raw().resize({ width: 480, height: 600, fit: 'cover', position: 'top', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer(),
  ]);
  return { image, thumb, mime: tall ? 'image/jpeg' : 'image/webp', ext: tall ? 'jpg' : 'webp', width: info.width, height: info.height };
}

const PDF_LONG_SIDE = 2400;

async function* pdfPages(input: Buffer): AsyncGenerator<Buffer> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const root = path.dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
  const dir = (name: string) => pathToFileURL(path.join(root, name)).href + '/';
  const { createCanvas } = await import('@napi-rs/canvas');
  const task = pdfjs.getDocument({
    data: new Uint8Array(input), verbosity: 0,
    standardFontDataUrl: dir('standard_fonts'), cMapUrl: dir('cmaps'), wasmUrl: dir('wasm'), iccUrl: dir('iccs'),
  });
  let doc: Awaited<typeof task.promise>;
  try {
    doc = await task.promise;
  } catch (e) {
    const locked = e instanceof Error && e.name === 'PasswordException';
    throw new UserError(locked ? 'O PDF está protegido por senha. Exporte sem senha e envie de novo.' : 'Não foi possível ler o PDF. Exporte de novo e tente outra vez.');
  }
  try {
    if (doc.numPages > MAX_PDF_PAGES) throw new UserError(`O PDF tem ${doc.numPages} páginas. O limite é ${MAX_PDF_PAGES}.`);
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(PDF_LONG_SIDE / Math.max(size.width, size.height), 6) });
      const canvas = createCanvas(Math.max(1, Math.round(viewport.width)), Math.max(1, Math.round(viewport.height)));
      await page.render({ canvas: canvas as never, viewport, background: '#ffffff' }).promise;
      yield await canvas.encode('png');
      page.cleanup();
    }
  } finally {
    await task.destroy();
  }
}

/** Uma página por vez, para um PDF grande não ocupar toda a memória. */
export async function* renderArtwork(input: Buffer): AsyncGenerator<RenderedPage> {
  const kind = sniff(input);
  if (!kind) throw new UserError('Formato não aceito. Envie PNG, JPG, WebP ou PDF.');
  if (kind === 'pdf') {
    for await (const png of pdfPages(input)) yield await render(png);
    return;
  }
  try {
    yield await render(input);
  } catch {
    throw new UserError('Não foi possível ler a imagem. Ela pode estar corrompida ou ser grande demais (limite de 150 megapixels).');
  }
}

