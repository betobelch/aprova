import { getPiece } from '@aprova/server';
import { Comparar } from '@/components/revisao/comparar';
import { db, or404, requireContext } from '@/lib/auth';
import { dadosComparar } from '@/lib/comparar';

export const metadata = { title: 'Comparar versões' };
export default async function Pagina({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ a?: string; b?: string }> }) {
  const { ctx } = await requireContext();
  const p = await or404(getPiece(db, ctx, (await params).id));
  const versoes = p.versions.filter((v) => v.state === 'READY').map(({ id, number, createdAt }) => ({ id, number, createdAt }));
  return <Comparar peca={p.name} base={`/pecas/${p.id}`} versoes={versoes} {...await dadosComparar({ kind: 'member', ...ctx }, versoes.map((v) => v.id), await searchParams)} />;
}
