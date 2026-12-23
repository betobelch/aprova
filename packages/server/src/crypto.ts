import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { env } from './env';

/** Token aleatório de 256 bits, seguro para URLs e cookies. */
export const generateToken = (bytes = 32): string => randomBytes(bytes).toString('base64url');
export const sha256 = (value: string | Uint8Array): string => createHash('sha256').update(value).digest('hex');
export const hmac = (secret: string, value: string): string => createHmac('sha256', secret).update(value).digest('hex');

const key = () => Buffer.from(hkdfSync('sha256', env.appSecret, 'aprova', 'segredos-em-repouso', 32));

/** AES-256-GCM: iv (12) + etiqueta (16) + texto cifrado, em base64url. */
export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}

export function unseal(sealed: string): string {
  const raw = Buffer.from(sealed, 'base64url');
  const d = createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12), { authTagLength: 16 });
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8');
}
