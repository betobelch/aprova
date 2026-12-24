import type { Db, Prisma } from '@aprova/db';
import { UserError } from '../errors';
import { notifyPiece } from '../queue';
import { failVersion, pieceDir, rawKey } from '../services/versions';
import { deleteKeys, getObject, putObject } from '../storage';
import { renderArtwork } from './render';

/** Trabalho da fila: gera as páginas e miniaturas, apaga o arquivo bruto e leva os comentários abertos. */
export async function processVersion(db: Db, id: string): Promise<void> {
  const v = await db.version.findUnique({ where: { id } });
  if (!v || v.state !== 'PROCESSING') return;
  const pages: Prisma.PageCreateManyInput[] = [];
  let stored = 0;
  try {
    for await (const p of renderArtwork(await getObject(rawKey(v)))) {
      const index = pages.length;
      const base = `${pieceDir(v.studioId, v.pieceId)}/versoes/${v.id}/${index}`;
      await Promise.all([putObject(`${base}.${p.ext}`, p.image, p.mime), putObject(`${base}-mini.webp`, p.thumb, 'image/webp')]);
      stored += p.image.length + p.thumb.length;
      pages.push({ studioId: v.studioId, versionId: v.id, index, width: p.width, height: p.height, imageKey: `${base}.${p.ext}`, thumbKey: `${base}-mini.webp` });
    }
  } catch (e) {
    if (e instanceof UserError) return failVersion(db, id, e.message);
    throw e; // falha de infraestrutura: a fila tenta de novo
  }
  await db.$transaction(async (tx) => {
    const { count } = await tx.version.updateMany({ where: { id, state: 'PROCESSING' }, data: { state: 'READY', storedBytes: stored } });
    if (!count) return;
    await tx.page.createMany({ data: pages });
    await tx.$executeRaw`UPDATE studios SET storage_bytes = GREATEST(0, storage_bytes + ${stored - v.storedBytes}) WHERE id = ${v.studioId}`;
    if (v.carryOpen) await carryComments(tx, v, pages.length);
  });
  await deleteKeys([rawKey(v)]).catch((e) => console.error('[arquivo bruto]', e));
  await notifyPiece(v.pieceId, v.studioId);
}

type Tx = Pick<Db, 'comment' | 'version' | 'attachment' | 'reply'>;
async function carryComments(tx: Tx, to: { id: string; studioId: string; pieceId: string }, pageCount: number): Promise<number> {
  const open = await tx.comment.findMany({
    where: { studioId: to.studioId, status: 'OPEN', carriedAt: null, version: { pieceId: to.pieceId }, NOT: { versionId: to.id } },
    include: { replies: { orderBy: { createdAt: 'asc' } }, attachments: true }, orderBy: [{ version: { number: 'asc' } }, { number: 'asc' }],
  });
  const last = await tx.comment.aggregate({ where: { versionId: to.id }, _max: { number: true } });
  let number = last._max.number ?? 0;
  for (const c of open) {
    const copy = await tx.comment.create({
      data: {
        studioId: c.studioId, versionId: to.id, pageIndex: Math.min(c.pageIndex, pageCount - 1), number: ++number, x: c.x, y: c.y, w: c.w, h: c.h, body: c.body,
        assigneeId: c.assigneeId, authorUserId: c.authorUserId, reviewerId: c.reviewerId, authorName: c.authorName, carriedFromId: c.id, notifiedAt: c.notifiedAt, createdAt: c.createdAt,
      },
    });
    const files = (replyId: string | null, newReplyId: string | null) =>
      // O arquivo é o mesmo; tamanho zero para não contar duas vezes na cota.
      c.attachments.filter((a) => a.replyId === replyId).map(({ fileName, mime, key }) => ({ studioId: c.studioId, commentId: copy.id, replyId: newReplyId, fileName, mime, key, sizeBytes: 0 }));
    const rows = files(null, null);
    for (const r of c.replies) {
      const nr = await tx.reply.create({ data: { studioId: r.studioId, commentId: copy.id, body: r.body, authorUserId: r.authorUserId, reviewerId: r.reviewerId, authorName: r.authorName, notifiedAt: r.notifiedAt, createdAt: r.createdAt } });
      rows.push(...files(r.id, nr.id));
    }
    if (rows.length) await tx.attachment.createMany({ data: rows });
    await tx.comment.update({ where: { id: c.id }, data: { carriedAt: new Date() } });
  }
  return open.length;
}
