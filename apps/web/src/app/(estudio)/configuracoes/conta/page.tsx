import { excluirConta } from '@/app/acoes/conta';
import { Confirmar } from '@/components/dialogo';
import { Campo } from '@/components/formulario';
import { requireContext } from '@/lib/auth';

export const metadata = { title: 'Sua conta' };
export default async function Conta() {
  const { ctx, user, studio } = await requireContext();
  const dono = ctx.role === 'OWNER';
  return (
    <div className="estreito">
      <p><strong>{user.name}</strong><br /><span className="suave">{user.email}</span></p>
      <section className="secao"><h2>Excluir conta</h2>
        <p style={{ marginBottom: 'var(--e-4)' }}>{dono ? `Como você é dono de ${studio.name}, o estúdio inteiro é apagado: projetos, arquivos, comentários, aprovações, comprovantes e a equipe. A assinatura é cancelada na hora.` : 'Seu acesso e seus dados de conta são apagados. Os comentários que você escreveu continuam nas peças do estúdio, com o seu nome.'}</p>
        <Confirmar botao="Excluir minha conta" classe="botao perigo" titulo="Excluir a conta?" texto="Isso não pode ser desfeito. Antes, baixe os comprovantes que quiser guardar." confirmar="Excluir definitivamente" action={excluirConta}><Campo nome="password" rotulo="Confirme sua senha" type="password" autoComplete="current-password" /></Confirmar>
      </section>
    </div>
  );
}
