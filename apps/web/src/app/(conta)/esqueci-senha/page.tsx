import { esqueciSenha } from '@/app/acoes/conta';
import { Campo, Formulario } from '@/components/formulario';
import { Folha } from '@/components/marca';

export const metadata = { title: 'Nova senha' };
export default function EsqueciSenha() {
  return <Folha titulo="Esqueci a senha"><p className="suave">Enviamos um link para criar outra.</p><Formulario action={esqueciSenha} enviar="Enviar link"><Campo nome="email" rotulo="E-mail" type="email" autoComplete="email" /></Formulario></Folha>;
}
