import Link from 'next/link';
import { cadastrar } from '@/app/acoes/conta';
import { Aceite, Campo, Formulario } from '@/components/formulario';
import { Folha } from '@/components/marca';

export const metadata = { title: 'Criar conta' };
export default function Cadastro() {
  return (
    <Folha titulo="Criar conta">
      <p className="suave">14 dias de teste, sem cartão. Já tem conta? <Link href="/entrar">Entre</Link>.</p>
      <Formulario action={cadastrar} enviar="Criar conta">
        <Campo nome="studioName" rotulo="Nome do estúdio" dica="Aparece para os seus clientes. Pode ser o seu nome." autoComplete="organization" />
        <Campo nome="name" rotulo="Seu nome" autoComplete="name" />
        <Campo nome="email" rotulo="E-mail" type="email" autoComplete="email" />
        <Campo nome="password" rotulo="Senha" type="password" autoComplete="new-password" dica="Pelo menos 10 caracteres." />
        <Aceite />
      </Formulario>
    </Folha>
  );
}
