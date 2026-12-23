import { novaSenha } from '@/app/acoes/conta';
import { Campo, Formulario } from '@/components/formulario';
import { Folha } from '@/components/marca';

export const metadata = { title: 'Nova senha', referrer: 'no-referrer' as const };
export default async function NovaSenha({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return <Folha titulo="Criar nova senha"><p className="suave">Ao salvar, os outros aparelhos são desconectados.</p><Formulario action={novaSenha} enviar="Salvar e entrar"><input type="hidden" name="token" value={(await searchParams).token ?? ''} /><Campo nome="password" rotulo="Nova senha" type="password" autoComplete="new-password" dica="Pelo menos 10 caracteres." /></Formulario></Folha>;
}
