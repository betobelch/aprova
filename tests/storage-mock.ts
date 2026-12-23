/** Armazenamento em memória, com a mesma interface de packages/server/src/storage.ts. */
export const files = new Map<string, Buffer>();
export const ensureBucket = async () => {};
export const putObject = async (key: string, body: Uint8Array) => void files.set(key, Buffer.from(body));
export const getObject = async (key: string) => {
  const f = files.get(key);
  if (!f) throw new Error(`NoSuchKey ${key}`);
  return f;
};
export const deleteKeys = async (keys: string[]) => keys.forEach((k) => files.delete(k));
export const listKeys = async (prefix: string) => [...files.keys()].filter((k) => k.startsWith(prefix));
export const signedUrl = async (key: string) => `https://arquivos.teste/${key}`;
