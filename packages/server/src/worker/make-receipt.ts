import type { Db } from '@aprova/db';
import { dateTime } from '@aprova/core';
import { link, sendMail } from '../emails';
import { toPng } from '../images';
import { notifyPiece } from '../queue';
import { receiptName, teamEmails } from '../services/decisions';
import { linkUrl } from '../services/links';
import { pieceDir } from '../services/versions';
import { getObject, putObject } from '../storage';
import { buildReceipt } from './receipt';

/** Trabalho da fila: gera o PDF e envia à equipe e a quem aprovou. Pode rodar de novo sem duplicar. */
export async function makeReceipt(db: Db, decisionId: string): Promise<void> {
  const d = await db.decision.findUnique({
    where: { id: decisionId },
    include: { version: { include: { pages: { orderBy: { index: 'asc' }, select: { thumbKey: true } }, piece: { include: { project: { include: { client: true } } } } } } },
  });
  if (!d || d.type !== 'APPROVED') return;
  const { version: v } = d;
  const { piece } = v;
  const studio = await db.studio.findUniqueOrThrow({ where: { id: d.studioId } });
  const key = d.receiptKey ?? `${pieceDir(d.studioId, piece.id)}/comprovantes/${d.code}.pdf`;
  if (!d.receiptKey) {
    const pdf = await buildReceipt({
      studio: studio.name, client: piece.project.client.name, project: piece.project.name, piece: piece.name, version: v.number, pages: v.pages.length, fileName: v.fileName, fileSha256: d.fileSha256,
      name: d.name, email: d.email, ip: d.ip, at: d.createdAt, code: d.code, note: d.note, thumb: await toPng(await getObject(v.pages[0]!.thumbKey)),
      openComments: await db.comment.count({ where: { versionId: v.id, status: 'OPEN', createdAt: { lte: d.createdAt } } }),
    });
    await putObject(key, pdf, 'application/pdf');
    await db.decision.updateMany({ where: { id: d.id, receiptKey: null }, data: { receiptKey: key } });
  }
  const attachment = { key, fileName: receiptName(piece.name, v.number) };
  const title = `Versão ${v.number} aprovada por ${d.name} em ${dateTime(d.createdAt)}.`;
  for (const [i, email] of (await teamEmails(db, d.studioId)).entries())
    await sendMail(email, { subject: `${piece.name}: versão ${v.number} aprovada`, title, lines: [`${piece.name}, ${piece.project.name}. O comprovante está em anexo.`], action: { label: 'Abrir a peça', url: link(`/pecas/${piece.id}`) } }, { id: `aprovada-${d.id}-${i}`, attachment });
  const share = await db.shareLink.findFirst({ where: { projectId: piece.projectId, revokedAt: null, reviewers: { some: { email: d.email } } } });
  await sendMail(d.email, { subject: `Comprovante: ${piece.name}, versão ${v.number}`, title: `Você aprovou a versão ${v.number} de ${piece.name}`, lines: [`Registro ${d.code}, em ${dateTime(d.createdAt)}. O comprovante está em anexo.`], ...(share ? { action: { label: 'Ver a versão aprovada', url: `${linkUrl(share)}/${piece.id}` } } : {}), foot: `Enviado em nome de ${studio.name}.` }, { id: `aprovada-${d.id}-cliente`, attachment });
  await notifyPiece(piece.id, d.studioId);
}
