import { GRACE_DAYS, TRIAL_DAYS } from '@aprova/core';
import { PaginaTexto } from '@/components/marketing';

export const metadata = { title: 'Termos de uso' };
export default function Termos() {
  return (
    <PaginaTexto titulo="Termos de uso">
      <h2>O serviço</h2><p>O Aprova permite que estúdios enviem layouts a clientes, recebam comentários e registrem aprovações.</p>
      <h2>Conta e equipe</h2><p>Quem cria o estúdio é o dono da conta e responde por quem convida. Mantenha sua senha em segredo e revogue links que não usa mais.</p>
      <h2>Seu conteúdo</h2><p>Os arquivos continuam sendo seus. Usamos apenas para mostrar às pessoas que você escolheu. Você declara ter direito de usar o que envia.</p>
      <h2>Aprovações</h2><p>O comprovante registra os dados informados por quem acessou o link e os dados técnicos do acesso. Não é uma assinatura digital com certificado ICP-Brasil, e não verificamos documentos de identidade.</p>
      <h2>Teste, pagamento e atraso</h2><p>O teste dura {TRIAL_DAYS} dias. Os planos são mensais e renovam até o cancelamento, que vale para o fim do período pago. Se um pagamento falhar, há {GRACE_DAYS} dias de tolerância. Depois disso, o estúdio fica somente para leitura.</p>
      <h2>Uso indevido</h2><p>Não envie conteúdo ilegal, programas maliciosos nem material de terceiros sem autorização. Podemos suspender contas que façam isso.</p>
      <h2>Encerramento</h2><p>Você pode excluir a conta quando quiser, em Configurações, Sua conta. Baixe antes os comprovantes que precisar guardar.</p>
    </PaginaTexto>
  );
}
