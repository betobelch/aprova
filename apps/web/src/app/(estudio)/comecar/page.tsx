import Link from 'next/link';
import { EnviarArquivo } from '@/components/enviar-arquivo';
import { Campo } from '@/components/formulario';
import { requireContext } from '@/lib/auth';

export const metadata = { title: 'Primeiro projeto' };
export default async function Comecar() {
  const { user } = await requireContext();
  return (
    <div className="estreito">
      <div className="cabeca"><div><h1>Envie o primeiro layout, {user.name.split(' ')[0]}</h1><p className="suave">Depois do envio, você confere a imagem e copia o link para o cliente.</p></div></div>
      <EnviarArquivo url="/api/comecar" enviar="Criar projeto e enviar">
        <div className="linha-form"><Campo nome="cliente" rotulo="Cliente" placeholder="Padaria Aurora" /><Campo nome="projeto" rotulo="Projeto" placeholder="Site novo" /></div>
        <Campo nome="peca" rotulo="Peça" placeholder="Home do site" dica="O que o cliente vai revisar. Um projeto pode ter várias peças." />
      </EnviarArquivo>
      <p style={{ marginTop: 'var(--e-5)' }}><Link href="/projetos">Prefiro montar o projeto antes</Link></p>
    </div>
  );
}
