import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { PrismaPGlite } from 'pglite-prisma-adapter';
import sharp from 'sharp';
import { PrismaClient, type Db } from '@aprova/db';
import type { Role } from '@aprova/core';
import { captureJobs, createLink, createPiece, createProject, createVersion, enterLink, publishVersion, resolveReviewer, type Ctx, type JobName } from '@aprova/server';
import { processVersion } from '@aprova/server/worker';

export type CapturedJob = { name: JobName; data: any; id?: string; delay?: number }; // eslint-disable-line @typescript-eslint/no-explicit-any
export const jobs: CapturedJob[] = [];

export async function openDb(): Promise<Db> {
  const pg = new PGlite();
  const dir = path.resolve(import.meta.dirname, '../packages/db/prisma/migrations');
  for (const name of fs.readdirSync(dir).sort()) {
    const file = path.join(dir, name, 'migration.sql');
    if (fs.existsSync(file)) await pg.exec(fs.readFileSync(file, 'utf8'));
  }
  captureJobs((name, data, o) => void jobs.push({ name, data, ...o }));
  return new PrismaClient({ adapter: new PrismaPGlite(pg) }) as unknown as Db;
}

let n = 0;
export async function makeMember(db: Db, role: Role = 'OWNER', studioId?: string): Promise<Ctx & { email: string }> {
  const i = ++n;
  const user = await db.user.create({ data: { email: `pessoa${i}@teste.dev`, name: `Pessoa ${i}`, passwordHash: 'x', emailVerifiedAt: new Date() } });
  studioId ??= (await db.studio.create({ data: { name: `Estúdio ${i}`, trialEndsAt: new Date(Date.now() + 864e5) } })).id;
  await db.membership.create({ data: { studioId, userId: user.id, role } });
  return { userId: user.id, studioId, role, name: user.name, email: user.email };
}

export const png = (width = 60, height = 40, color = '#d3381c') => sharp({ create: { width, height, channels: 3, background: color } }).png().toBuffer();

/** Projeto com uma peça, v1 enviada ao cliente e um cliente que já entrou pelo link. */
export async function makeReview(db: Db, ctx: Ctx, password?: string) {
  const project = await createProject(db, ctx, { name: 'Site novo', clientName: 'Padaria' });
  const piece = await createPiece(db, ctx, project.id, { name: 'Home do site' });
  const link = await createLink(db, ctx, project.id, { password });
  const token = link.url.split('/r/')[1]!;
  const v1 = await createVersion(db, ctx, piece.id, { file: await png(), fileName: 'home.png', carryOpen: false });
  await processVersion(db, v1.id);
  await publishVersion(db, ctx, v1.id);
  const meta = { ip: '203.0.113.9', userAgent: 'teste' };
  const { session } = await enterLink(db, token, { name: 'Ana Cliente', email: `ana${n}@cliente.dev`, password }, meta);
  const client = (await resolveReviewer(db, token, session, meta))!.actor!;
  return { project, piece, link, token, session, v1, client, member: { kind: 'member' as const, ...ctx } };
}
