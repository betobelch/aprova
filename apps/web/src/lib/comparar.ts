import { notFound } from 'next/navigation';
import { getReview, type Actor } from '@aprova/server';
import { db, or404 } from './auth';

/** Carrega as duas versões. Sem escolha, compara a mais nova com a anterior. */
export async function dadosComparar(actor: Actor, ids: string[], escolha: { a?: string; b?: string }) {
  const b = ids.find((x) => x === escolha.b) ?? ids[0];
  const a = ids.find((x) => x === escolha.a) ?? ids[1];
  if (!a || !b) notFound();
  const [ra, rb] = await Promise.all([a, b].map((id) => or404(getReview(db, actor, id))));
  const lado = (r: typeof ra) => ({ id: r!.version.id, number: r!.version.number, createdAt: r!.version.createdAt, pages: r!.pages.map(({ url, width, height }) => ({ url, width, height })) });
  return { a: lado(ra), b: lado(rb) };
}
