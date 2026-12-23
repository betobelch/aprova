import {
  CreateBucketCommand, DeleteObjectsCommand, GetObjectCommand, HeadBucketCommand, ListObjectsV2Command, PutObjectCommand, S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from './env';

let internal: S3Client | undefined;
let signer: S3Client | undefined;

function client(endpoint: string | undefined) {
  const { region, accessKeyId, secretAccessKey } = env.s3;
  return new S3Client({
    region, credentials: { accessKeyId, secretAccessKey },
    ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
    requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED',
  });
}
const s3 = () => (internal ??= client(env.s3.endpoint));

export async function ensureBucket(): Promise<void> {
  const Bucket = env.s3.bucket;
  try {
    await s3().send(new HeadBucketCommand({ Bucket }));
  } catch {
    await s3().send(new CreateBucketCommand({ Bucket }));
  }
}

export async function putObject(key: string, body: Uint8Array, contentType: string): Promise<void> {
  await s3().send(new PutObjectCommand({ Bucket: env.s3.bucket, Key: key, Body: body, ContentType: contentType, CacheControl: 'private, max-age=900' }));
}

export async function getObject(key: string): Promise<Buffer> {
  const r = await s3().send(new GetObjectCommand({ Bucket: env.s3.bucket, Key: key }));
  return Buffer.from(await r.Body!.transformToByteArray());
}

export async function deleteKeys(keys: string[]): Promise<void> {
  for (let i = 0; i < keys.length; i += 1000)
    await s3().send(new DeleteObjectsCommand({ Bucket: env.s3.bucket, Delete: { Objects: keys.slice(i, i + 1000).map((Key) => ({ Key })), Quiet: true } }));
}

export async function listKeys(prefix: string): Promise<string[]> {
  const keys: string[] = [];
  let token: string | undefined;
  do {
    const r = await s3().send(new ListObjectsV2Command({ Bucket: env.s3.bucket, Prefix: prefix, ContinuationToken: token }));
    for (const o of r.Contents ?? []) if (o.Key) keys.push(o.Key);
    token = r.IsTruncated ? r.NextContinuationToken : undefined;
  } while (token);
  return keys;
}

const WINDOW_MS = 5 * 60 * 1000;
/**
 * Link assinado, válido por 10 a 15 minutos. A hora da assinatura é arredondada para janelas de 5 minutos:
 * atualizações da tela dentro da janela geram a mesma URL, e o navegador reaproveita a imagem em cache.
 */
export function signedUrl(key: string, download?: string): Promise<string> {
  signer ??= client(env.s3.publicEndpoint);
  return getSignedUrl(
    signer,
    new GetObjectCommand({
      Bucket: env.s3.bucket, Key: key,
      ...(download ? { ResponseContentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(download)}` } : {}),
    }),
    { expiresIn: 900, signingDate: new Date(Math.floor(Date.now() / WINDOW_MS) * WINDOW_MS) },
  );
}
