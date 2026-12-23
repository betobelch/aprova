import { notFound } from 'next/navigation';
import { getReview, reviewerPieces } from '@aprova/server';
import { Revisao } from '@/components/revisao/revisao';
import { db, or404 } from '@/lib/auth';
import { portaria } from '@/lib/cliente';

export const metadata = { title: 'Revisão', referrer: 'no-referrer' as const, robots: { index: false } };
export default async function PecaCliente({ params, searchParams }: { params: Promise<{ token: string; peca: string }>; searchParams: Promise<{ v?: string }> }) {
  const { token, peca } = await params;
  const p = await portaria(token, `/${peca}`);
  if (p.tela) return p.tela;
  const atual = (await reviewerPieces(db, p.actor)).find((x) => x.id === peca);
  if (!atual) notFound();
  const { v } = await searchParams;
  const r = await or404(getReview(db, p.actor, v ?? atual.versionId));
  if (r.piece.id !== peca) notFound();
  return <Revisao key={r.version.id} inicial={r} link={token} base={`/r/${token}/${peca}`} marca={p.marca} voltar={{ href: `/r/${token}`, texto: 'Voltar para as peças' }} />;
}
