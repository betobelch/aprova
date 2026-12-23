import { confirmarEmail } from '@/app/acoes/conta';
import { Formulario } from '@/components/formulario';
import { Folha } from '@/components/marca';

export const metadata = { title: 'Confirmar e-mail', referrer: 'no-referrer' as const };
/** Com botão, e não ao abrir: antivírus de e-mail visitam links e gastariam o token antes da pessoa. */
export default async function VerificarEmail({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return <Folha titulo="Confirmar e-mail"><p>Falta um clique para abrir o seu estúdio.</p><Formulario action={confirmarEmail} enviar="Confirmar e entrar"><input type="hidden" name="token" value={(await searchParams).token ?? ''} /></Formulario></Folha>;
}
