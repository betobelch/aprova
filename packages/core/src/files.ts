export const MB = 1024 * 1024;
export const MAX_ARTWORK_BYTES = 50 * MB;
export const MAX_ATTACHMENT_BYTES = 5 * MB;
export const MAX_LOGO_BYTES = 2 * MB;
export const MAX_PDF_PAGES = 60;

export type FileKind = 'png' | 'jpeg' | 'webp' | 'pdf';
export const MIME: Record<FileKind, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

/** Tipo real pelo conteúdo (assinatura dos primeiros bytes). Nome e Content-Type enviados são ignorados. */
export function sniff(bytes: Uint8Array): FileKind | null {
  const at = (offset: number, ...expected: number[]) => expected.every((b, i) => bytes[offset + i] === b);
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'png';
  if (at(0, 0xff, 0xd8, 0xff)) return 'jpeg';
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'webp';
  if (at(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return 'pdf';
  return null;
}
