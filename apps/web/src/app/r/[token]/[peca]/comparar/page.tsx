import { notFound } from 'next/navigation';
import { getReview, reviewerPieces } from '@aprova/server';
import { Comparar } from '@/components/revisao/comparar';
import { db, or404 } from '@/lib/auth';
import { portaria } from '@/lib/cliente';
import { dadosComparar } from '@/lib/comparar';

export const metadata = { title: 'Comparar versões', referrer: 'no-referrer' as const, robots: { index: false } };
export default async function CompararCliente({ params, searchParams }: { params: Promise<{ token: string; peca: string }>; searchParams: Promise<{ a?: string; b?: string }> }) {
  const { token, peca } = await params;
  const p = await portaria(token, `/${peca}`);
  if (p.tela) return p.tela;
  const atual = (await reviewerPieces(db, p.actor)).find((x) => x.id === peca);
  if (!atual) notFound();
  const { versions, piece } = await or404(getReview(db, p.actor, atual.versionId));
  const versoes = versions.map(({ id, number, createdAt }) => ({ id, number, createdAt }));
  return <Comparar peca={piece.name} base={`/r/${token}/${peca}`} versoes={versoes} {...await dadosComparar(p.actor, versoes.map((v) => v.id), await searchParams)} />;
}
