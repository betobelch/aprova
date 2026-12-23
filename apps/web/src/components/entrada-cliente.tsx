import { entrarNoLink } from '@/app/acoes/cliente';
import { Campo, Formulario } from './formulario';
import { Folha } from './marca';

export const LinkEncerrado = () => <Folha titulo="Este link não está disponível"><p>Ele pode ter vencido ou sido encerrado. Peça um novo link a quem enviou o layout para você.</p></Folha>;

export function EntradaCliente({ token, destino, estudio, logo, senha }: { token: string; destino: string; estudio: string; logo: string | null; senha: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <Folha titulo={`${estudio} quer sua opinião`} marca={logo ? <img src={logo} alt={estudio} style={{ maxHeight: 40, maxWidth: 200 }} /> : <strong>{estudio}</strong>}>
      <p>Diga quem você é para ver o layout. Não precisa criar conta.</p>
      <Formulario action={entrarNoLink.bind(null, token, destino)} enviar="Ver o layout" variante="cheio grande">
        <Campo nome="name" rotulo="Seu nome" autoComplete="name" />
        <Campo nome="email" rotulo="Seu e-mail" type="email" autoComplete="email" dica="Para avisar quando houver uma nova versão." />
        {senha && <Campo nome="password" rotulo="Senha do link" type="password" autoComplete="off" dica="Foi enviada pelo estúdio." />}
        <p className="suave">Seu nome, e-mail e endereço IP ficam registrados nos comentários e na aprovação. Veja a <a href="/privacidade" target="_blank">política de privacidade</a>.</p>
      </Formulario>
    </Folha>
  );
}
