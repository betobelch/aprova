import Link from 'next/link';
import { redirect } from 'next/navigation';
import { can } from '@aprova/core';
import { getPiece, getReview } from '@aprova/server';
import { EnviarCliente } from '@/components/enviar-cliente';
import { Revisao } from '@/components/revisao/revisao';
import { db, or404, requireContext } from '@/lib/auth';

export const metadata = { title: 'Peça' };
export default async function Peca({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ v?: string }> }) {
  const { ctx } = await requireContext();
  const p = await or404(getPiece(db, ctx, (await params).id));
  const { v } = await searchParams;
  const versao = p.versions.find((x) => x.id === v) ?? p.versions[0];
  if (!versao) redirect(can(ctx.role, 'work:write') ? `/pecas/${p.id}/nova` : `/projetos/${p.projectId}`);
  const r = await or404(getReview(db, { kind: 'member', ...ctx }, versao.id));
  return (
    <Revisao key={versao.id} inicial={r} base={`/pecas/${p.id}`} voltar={{ href: `/projetos/${p.projectId}`, texto: `Voltar para ${p.project.name}` }}
      acoes={r.viewer.canWrite && <>
        {versao.state !== 'PROCESSING' && <Link className="botao" href={`/pecas/${p.id}/nova`}>Nova versão</Link>}
        <EnviarSePronta estado={versao.state} atual={r.version.current}><EnviarCliente projectId={p.projectId} versionId={versao.id} enviada={Boolean(versao.publishedAt)} /></EnviarSePronta>
      </>} />
  );
}
const EnviarSePronta = ({ estado, atual, children }: { estado: string; atual: boolean; children: React.ReactNode }) => (estado === 'READY' && atual ? children : null);
