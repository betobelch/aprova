import Link from 'next/link';
import { notFound } from 'next/navigation';
import { can } from '@aprova/core';
import { getPiece } from '@aprova/server';
import { EnviarArquivo } from '@/components/enviar-arquivo';
import { Folha } from '@/components/marca';
import { db, or404, requireContext } from '@/lib/auth';

export const metadata = { title: 'Nova versão' };
export default async function NovaVersao({ params }: { params: Promise<{ id: string }> }) {
  const { ctx } = await requireContext();
  if (!can(ctx.role, 'work:write')) notFound();
  const p = await or404(getPiece(db, ctx, (await params).id));
  const abertos = await db.comment.count({ where: { studioId: ctx.studioId, status: 'OPEN', carriedAt: null, version: { pieceId: p.id } } });
  const n = (p.versions[0]?.number ?? 0) + 1;
  return (
    <Folha titulo={`${p.name}, versão ${n}`} marca={<Link href={p.versions.length ? `/pecas/${p.id}` : `/projetos/${p.projectId}`}>Voltar</Link>}>
      <p className="suave">{p.project.client.name}, {p.project.name}. O cliente só vê depois que você enviar.</p>
      <EnviarArquivo url={`/api/pecas/${p.id}/versoes`} enviar={`Enviar versão ${n}`}>
        <div className="campo"><label htmlFor="nota">O que mudou (opcional)</label><textarea id="nota" name="nota" className="entrada" maxLength={500} /><span className="dica">O cliente vê este texto.</span></div>
        {abertos > 0 && <label className="marcar"><input type="checkbox" name="levar" defaultChecked /> <span>Levar {abertos === 1 ? 'o comentário aberto' : `os ${abertos} comentários abertos`} para a versão {n}</span></label>}
      </EnviarArquivo>
    </Folha>
  );
}
