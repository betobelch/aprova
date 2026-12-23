import Link from 'next/link';
import { redirect } from 'next/navigation';
import { entrar } from '@/app/acoes/conta';
import { Campo, Formulario } from '@/components/formulario';
import { Folha } from '@/components/marca';
import { getSession } from '@/lib/auth';

export const metadata = { title: 'Entrar' };
export default async function Entrar({ searchParams }: { searchParams: Promise<{ convite?: string }> }) {
  if (await getSession()) redirect('/painel');
  const { convite } = await searchParams;
  return (
    <Folha titulo="Entrar">
      <p className="suave">Não tem conta? <Link href="/cadastro">Comece o teste de 14 dias</Link>.</p>
      <Formulario action={entrar} enviar="Entrar">
        {convite && <input type="hidden" name="convite" value={convite} />}
        <Campo nome="email" rotulo="E-mail" type="email" autoComplete="email" required />
        <Campo nome="password" rotulo="Senha" type="password" autoComplete="current-password" required />
      </Formulario>
      <p style={{ margin: 'var(--e-4) 0 0' }}><Link href="/esqueci-senha">Esqueci a senha</Link></p>
    </Folha>
  );
}
