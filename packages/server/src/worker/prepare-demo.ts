import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { sha256 } from '../crypto';
import { DEMO_PREFIX, type DemoImages } from '../services/demo';
import { DEMO_PROJECTS } from '../services/demo-content';
import { putObject } from '../storage';

/** Envia os layouts de exemplo ao armazenamento. A fila chama ao iniciar; repetir não duplica nada. */
export async function prepareDemo(dir: string): Promise<void> {
  const images: DemoImages = {};
  for (const name of new Set(DEMO_PROJECTS.flatMap((p) => p.pieces.flatMap((x) => x.versions.map((v) => v.image))))) {
    const file = fs.readFileSync(path.join(dir, `${name}.webp`));
    const { width, height } = await sharp(file).metadata();
    images[name] = { width: width!, height: height!, size: file.length, sha256: sha256(file) };
    await putObject(`${DEMO_PREFIX}${name}.webp`, file, 'image/webp');
    await putObject(`${DEMO_PREFIX}${name}-mini.webp`, fs.readFileSync(path.join(dir, `${name}-mini.webp`)), 'image/webp');
  }
  await putObject(`${DEMO_PREFIX}imagens.json`, Buffer.from(JSON.stringify(images)), 'application/json');
}
