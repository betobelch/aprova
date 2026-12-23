import { PaginaTexto } from '@/components/marketing';

export const metadata = { title: 'Política de privacidade' };
export default function Privacidade() {
  return (
    <PaginaTexto titulo="Política de privacidade">
      <h2>Quem decide sobre os dados</h2><p>Nos dados de conta e cobrança, o Aprova é o controlador. Nos dados dos clientes que entram por um link, o estúdio que enviou o link é o controlador, e o Aprova trata esses dados em nome dele, conforme a LGPD (Lei 13.709/2018).</p>
      <h2>O que guardamos</h2><ul><li>De quem tem conta: nome, e-mail, senha em forma de hash e sessões, com IP e navegador.</li><li>De quem entra por um link: nome, e-mail, comentários, IP, navegador e data dos acessos.</li><li>Das aprovações: nome, e-mail, data, hora, IP e a versão aprovada.</li><li>Dos arquivos: as imagens geradas a partir do envio, sem metadados como localização e modelo da câmera. O arquivo original é apagado depois de processado.</li></ul>
      <h2>Para quê</h2><p>Para prestar o serviço, provar as aprovações, avisar sobre versões e comentários e proteger as contas. Não vendemos dados nem usamos seus arquivos para publicidade.</p>
      <h2>Com quem dividimos</h2><p>Com fornecedores de hospedagem, armazenamento e envio de e-mail, e com o Stripe para pagamentos. Não guardamos dados de cartão. Se o estúdio configurar webhooks, avisos com nomes de peças e de quem aprovou seguem para o endereço escolhido por ele.</p>
      <h2>Cookies</h2><p>Só os necessários para manter você conectado. Sem rastreadores.</p>
      <h2>Por quanto tempo</h2><p>Enquanto o estúdio existir. Ao excluir a conta do dono, apagamos o estúdio, os arquivos e os dados dos clientes dele. Cópias de segurança, se houver, expiram no prazo do fornecedor.</p>
      <h2>Seus direitos</h2><p>Você pode pedir acesso, correção, portabilidade ou exclusão. Quem tem conta pode excluí-la em Configurações, Sua conta. Se você entrou por um link, fale primeiro com o estúdio que o enviou.</p>
    </PaginaTexto>
  );
}
