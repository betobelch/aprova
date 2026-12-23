import { createRequire } from 'node:module';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { fullDateTime } from '@aprova/core';

const require = createRequire(import.meta.url);
const font = (pkg: string, file: string) => path.join(path.dirname(require.resolve(`${pkg}/package.json`)), 'files', file);

export type ReceiptData = {
  studio: string; client: string; project: string; piece: string; version: number; pages: number; fileName: string; fileSha256: string;
  name: string; email: string; ip: string; at: Date; code: string; note: string | null; thumb: Buffer; openComments: number;
};

const INK = '#1C1C1A';
const SOFT = '#5F5E58';
const GREEN = '#2F5D3A';

/** Folha de prova A4: marcas de corte e de registro, miniatura da versão aprovada, dados e assinatura. */
export function buildReceipt(d: ReceiptData): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: `Comprovante de aprovação ${d.code}`, Author: 'Aprova', Subject: `${d.piece}, versão ${d.version}` }, lang: 'pt-BR' });
  doc.registerFont('texto', font('@fontsource/instrument-sans', 'instrument-sans-latin-400-normal.woff'));
  doc.registerFont('forte', font('@fontsource/instrument-sans', 'instrument-sans-latin-600-normal.woff'));
  doc.registerFont('mono', font('@fontsource/geist-mono', 'geist-mono-latin-400-normal.woff'));
  doc.registerFont('serifa', font('@fontsource/instrument-serif', 'instrument-serif-latin-400-normal.woff'));
  doc.registerFont('assinatura', font('@fontsource/instrument-serif', 'instrument-serif-latin-400-italic.woff'));
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((ok, fail) => {
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => ok(Buffer.concat(chunks)));
    doc.on('error', fail);
  });

  const W = doc.page.width;
  const H = doc.page.height;
  const M = 42;
  // Marcas de corte
  doc.lineWidth(0.5).strokeColor(INK);
  for (const [x, dx] of [[M, -1], [W - M, 1]] as const)
    for (const [y, dy] of [[M, -1], [H - M, 1]] as const) {
      doc.moveTo(x + dx * 6, y).lineTo(x + dx * 26, y).stroke();
      doc.moveTo(x, y + dy * 6).lineTo(x, y + dy * 26).stroke();
    }
  // Marcas de registro: ciano, magenta e amarelo levemente fora de posição
  const registration = (x: number, y: number) => {
    for (const [color, ox, oy] of [['#00AEEF', -0.7, 0], ['#EC008C', 0.7, 0], ['#FFF200', 0, 0.8], [INK, 0, 0]] as const) {
      doc.lineWidth(0.5).strokeColor(color).circle(x + ox, y + oy, 5).stroke();
      doc.moveTo(x + ox - 9, y + oy).lineTo(x + ox + 9, y + oy).moveTo(x + ox, y + oy - 9).lineTo(x + ox, y + oy + 9).stroke();
    }
  };
  registration(W / 2, 22);
  registration(W / 2, H - 22);
  registration(22, H / 2);
  registration(W - 22, H / 2);

  const L = M + 26;
  const inner = W - L * 2;
  const one = { lineBreak: false, ellipsis: true, height: 14 } as const;
  doc.fillColor(SOFT).font('mono').fontSize(8.5).text('COMPROVANTE DE APROVAÇÃO', L, 72, { characterSpacing: 0.6 });
  doc.text(d.code, L, 72, { width: inner, align: 'right' });
  doc.fillColor(INK).font('serifa').fontSize(32).text(d.piece, L, 92, { width: inner, height: 76, ellipsis: true, lineGap: -4 });
  let y = doc.y + 6;
  doc.fillColor(SOFT).font('texto').fontSize(10.5).text(`${d.client}, ${d.project}`, L, y, { width: inner, ...one });
  y += 26;

  // Miniatura com moldura de corte
  const boxW = 210;
  const boxH = 270;
  doc.rect(L, y, boxW, boxH).fill('#D9D9D6');
  doc.image(d.thumb, L + 14, y + 14, { fit: [boxW - 28, boxH - 28], align: 'center', valign: 'center' });
  doc.lineWidth(0.5).rect(L, y, boxW, boxH).stroke(INK);

  // Carimbo
  const X = L + boxW + 28;
  const colW = inner - boxW - 28;
  doc.lineWidth(1.2).strokeColor(GREEN).rect(X, y, colW, 60).stroke();
  doc.fillColor(GREEN).font('forte').fontSize(15).text(`Versão ${d.version} aprovada`, X + 14, y + 10, { width: colW - 28, ...one, height: 20 });
  const [when, zone] = fullDateTime(d.at).split(' (');
  doc.font('mono').fontSize(8).text(when!, X + 14, y + 31, { width: colW - 28, ...one }).text(zone!.replace(')', ''), X + 14, y + 42, { width: colW - 28, ...one });

  let ry = y + 78;
  const row = (label: string, value: string, mono = false) => {
    doc.fillColor(SOFT).font('mono').fontSize(7.5).text(label.toUpperCase(), X, ry, { characterSpacing: 0.4 });
    doc.fillColor(INK).font(mono ? 'mono' : 'texto').fontSize(mono ? 9 : 10.5).text(value, X, ry + 11, { width: colW, height: 26, ellipsis: true });
    ry = doc.y + 9;
  };
  row('Aprovado por', d.name);
  row('E-mail', d.email);
  row('Endereço IP', d.ip, true);
  row('Estúdio', d.studio);
  row('Arquivo', `${d.fileName} (${d.pages} ${d.pages === 1 ? 'página' : 'páginas'})`);

  y = Math.max(y + boxH, ry) + 26;
  doc.fillColor(SOFT).font('mono').fontSize(7.5).text('SHA-256 DO ARQUIVO ENVIADO', L, y, { characterSpacing: 0.4 });
  doc.fillColor(INK).fontSize(9).text(d.fileSha256, L, y + 12, { width: inner });
  y = doc.y + 14;
  if (d.note) {
    doc.fillColor(SOFT).font('mono').fontSize(7.5).text('OBSERVAÇÃO DO CLIENTE', L, y, { characterSpacing: 0.4 });
    doc.fillColor(INK).font('texto').fontSize(10).text(d.note, L, y + 12, { width: inner, height: 58, ellipsis: true });
    y = doc.y + 14;
  }
  if (d.openComments > 0)
    doc.fillColor(INK).font('texto').fontSize(9.5).text(`Havia ${d.openComments} ${d.openComments === 1 ? 'comentário aberto' : 'comentários abertos'} no momento da aprovação.`, L, y, { width: inner });

  // Assinatura
  const sy = H - 172;
  doc.fillColor(INK).font('assinatura').fontSize(28).text(d.name, L, sy - 36, { width: inner * 0.62, lineBreak: false, ellipsis: true, height: 36 });
  doc.lineWidth(0.6).strokeColor(INK).moveTo(L, sy).lineTo(L + inner * 0.62, sy).stroke();
  doc.fillColor(SOFT).font('texto').fontSize(8.5).text('Aceite eletrônico registrado no link de revisão', L, sy + 6);
  doc.fontSize(8.5).text(
    'Documento gerado automaticamente pelo Aprova. Registra quem aprovou, quando, de qual endereço IP e qual arquivo. A identificação foi informada pela própria pessoa ao acessar o link enviado pelo estúdio. Não é uma assinatura digital com certificado ICP-Brasil.',
    L, H - 118, { width: inner, lineGap: 1.5 },
  );
  doc.end();
  return done;
}
