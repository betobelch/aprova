import Link from 'next/link';
import { ROLE_HINTS, ROLE_LABELS } from '@aprova/core';
import { findInvitation } from '@aprova/server';
import { aceitarConvite, sair } from '@/app/acoes/conta';
import { Aceite, Campo, Formulario } from '@/components/formulario';
import { Folha } from '@/components/marca';
import { db, getSession } from '@/lib/auth';

export const metadata = { title: 'Convite', referrer: 'no-referrer' as const };
export default async function Convite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const inv = await findInvitation(db, token);
  if (!inv) return <Folha titulo="Convite indisponível"><p>Ele expirou, foi cancelado ou já foi usado. Peça outro ao dono do estúdio.</p></Folha>;
  const session = await getSession();
  const mesma = session?.user.email === inv.email;
  return (
    <Folha titulo={`Entrar na equipe ${inv.studio.name}`}>
      <p>Perfil: <strong>{ROLE_LABELS[inv.role]}</strong>. {ROLE_HINTS[inv.role]}</p>
      {mesma ? <Formulario action={aceitarConvite} enviar="Aceitar convite"><input type="hidden" name="token" value={token} /></Formulario>
        : session ? <form action={sair}><p>O convite é para {inv.email}, e você entrou como {session.user.email}.</p><button className="botao">Sair e trocar de conta</button></form>
        : inv.hasAccount ? <Link className="botao cheio" href={`/entrar?convite=${token}`}>Entrar para aceitar</Link>
        : <Formulario action={aceitarConvite} enviar="Criar conta e entrar"><input type="hidden" name="token" value={token} /><p className="suave">Conta para {inv.email}</p><Campo nome="name" rotulo="Seu nome" autoComplete="name" /><Campo nome="password" rotulo="Senha" type="password" autoComplete="new-password" dica="Pelo menos 10 caracteres." /><Aceite /></Formulario>}
    </Folha>
  );
}
