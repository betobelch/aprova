import sharp from 'sharp';
import { UserError } from './errors';

export const LIMITS = { limitInputPixels: 150_000_000, failOn: 'error' } as const;

/** Anexos e logo: mesma limpeza, em tamanho menor. PDFs de anexo passam como estão e só são servidos para download. */
export async function cleanSmallImage(input: Buffer, maxSide: number): Promise<Buffer> {
  try {
    return await sharp(input, LIMITS).autoOrient().toColorspace('srgb')
      .resize({ width: maxSide, height: maxSide, fit: 'inside', withoutEnlargement: true }).webp({ quality: 88 }).toBuffer();
  } catch {
    throw new UserError('Não foi possível ler a imagem.');
  }
}

export const toPng = (input: Buffer): Promise<Buffer> => sharp(input).png().toBuffer();
