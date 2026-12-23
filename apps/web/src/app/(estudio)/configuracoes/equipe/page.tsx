import { can, ROLE_HINTS, ROLE_LABELS, shortDate } from '@aprova/core';
import { listInvitations, listMembers } from '@aprova/server';
import { cancelarConvite, convidar, mudarPerfil, removerMembro } from '@/app/acoes/estudio';
import { Confirmar } from '@/components/dialogo';
import { Campo, Escolha, Formulario } from '@/components/formulario';
import { db, requireContext } from '@/lib/auth';

export const metadata = { title: 'Equipe' };
const PERFIS: Array<[string, string]> = [['DESIGNER', ROLE_LABELS.DESIGNER], ['VIEWER', ROLE_LABELS.VIEWER]];
export default async function Equipe() {
  const { ctx } = await requireContext();
  const dono = can(ctx.role, 'members:manage');
  const [membros, convites] = await Promise.all([listMembers(db, ctx), dono ? listInvitations(db, ctx) : []]);
  return (
    <>
      <div className="rolar"><table><thead><tr><th>Pessoa</th><th>Perfil</th>{dono && <th><span className="so-leitor">Ações</span></th>}</tr></thead><tbody>
        {membros.map((m) => <tr key={m.id}><td><strong>{m.user.name}</strong><br /><span className="suave">{m.user.email}</span></td><td>{ROLE_LABELS[m.role]}</td>{dono && <td className="num">{m.role !== 'OWNER' && <span style={{ display: 'inline-flex', gap: 8 }}>
          <Confirmar botao="Mudar perfil" classe="botao nu" titulo={`Perfil de ${m.user.name}`} texto={`${ROLE_HINTS.DESIGNER} O visualizador só acompanha.`} confirmar="Salvar perfil" action={mudarPerfil.bind(null, m.id)}><Escolha nome="role" rotulo="Perfil" opcoes={PERFIS} padrao={m.role} /></Confirmar>
          <Confirmar botao="Remover" classe="botao nu" titulo={`Remover ${m.user.name}?`} texto="A pessoa perde o acesso agora. Os comentários dela continuam nas peças." confirmar="Remover da equipe" action={removerMembro.bind(null, m.id)} /></span>}</td>}</tr>)}
        {convites.map((c) => <tr key={c.id}><td>{c.email}<br /><span className="suave">Convite até {shortDate(c.expiresAt)}</span></td><td>{ROLE_LABELS[c.role]}</td><td className="num"><Confirmar botao="Cancelar convite" classe="botao nu" titulo="Cancelar o convite?" texto={`O link enviado para ${c.email} deixa de funcionar.`} confirmar="Cancelar convite" action={cancelarConvite.bind(null, c.id)} /></td></tr>)}
      </tbody></table></div>
      {dono && <section className="secao estreito"><h2>Convidar</h2><Formulario action={convidar} enviar="Enviar convite"><div className="linha-form"><Campo nome="email" rotulo="E-mail" type="email" /><Escolha nome="role" rotulo="Perfil" opcoes={PERFIS} /></div><p className="suave">Designer: {ROLE_HINTS.DESIGNER.toLowerCase()} Visualizador: {ROLE_HINTS.VIEWER.toLowerCase()}</p></Formulario></section>}
    </>
  );
}
