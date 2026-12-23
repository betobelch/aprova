import { Folha } from '@/components/marca';

export const metadata = { title: 'Confirme seu e-mail' };
export default async function Confirme({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  return <Folha titulo="Confirme seu e-mail"><p>Enviamos um link para <strong>{email?.slice(0, 254) || 'o seu e-mail'}</strong>. Abra a mensagem para entrar.</p><p className="suave">Não chegou? Veja o spam. Ao tentar entrar, enviamos um novo link.</p></Folha>;
}
