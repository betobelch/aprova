import { sair } from '@/app/acoes/conta';
import { Folha } from '@/components/marca';

export const metadata = { title: 'Sem estúdio' };
export default function SemEstudio() {
  return <Folha titulo="Você não faz parte de um estúdio"><p>Seu acesso à equipe foi removido. Peça um novo convite ao dono do estúdio.</p><form action={sair}><button className="botao">Sair</button></form></Folha>;
}
