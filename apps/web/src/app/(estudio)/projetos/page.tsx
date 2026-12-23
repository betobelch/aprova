import Link from 'next/link';
import { can, plural } from '@aprova/core';
import { listClients } from '@aprova/server';
import { criarProjeto } from '@/app/acoes/estudio';
import { Campo, Escolha, Formulario } from '@/components/formulario';
import { db, requireContext } from '@/lib/auth';

export const metadata = { title: 'Projetos' };
export default async function Projetos() {
  const { ctx } = await requireContext();
  const clientes = await listClients(db, ctx);
  return (
    <>
      <div className="cabeca"><h1>Projetos</h1></div>
      {clientes.length === 0 && <p className="vazio">Nenhum projeto ainda.</p>}
      {clientes.map((c) => (
        <section className="secao" key={c.id} style={{ marginTop: 'var(--e-5)' }}>
          <h2>{c.name}</h2>
          <div className="rolar"><table><thead className="so-leitor"><tr><th>Projeto</th><th>Peças</th><th>Situação</th></tr></thead><tbody>
            {c.projects.map((p) => <tr key={p.id}><td><Link href={`/projetos/${p.id}`}><strong>{p.name}</strong></Link></td><td className="suave">{plural(p._count.pieces, 'peça', 'peças')}</td><td className="num suave">{p.archivedAt ? 'Arquivado' : 'Ativo'}</td></tr>)}
          </tbody></table></div>
        </section>
      ))}
      {can(ctx.role, 'work:write') && (
        <section className="secao estreito" id="novo"><h2>Novo projeto</h2>
          <Formulario action={criarProjeto} enviar="Criar projeto">
            <Campo nome="name" rotulo="Nome do projeto" placeholder="Site novo" />
            {clientes.length > 0 && <Escolha nome="clientId" rotulo="Cliente" opcoes={[['', 'Novo cliente'], ...clientes.map((c) => [c.id, c.name] as [string, string])]} />}
            <Campo nome="clientName" rotulo={clientes.length ? 'Nome do novo cliente' : 'Cliente'} dica={clientes.length ? 'Preencha só se escolheu "Novo cliente".' : undefined} />
          </Formulario>
        </section>
      )}
    </>
  );
}
