import Link from 'next/link';
import { Folha } from '@/components/marca';

export default function NaoEncontrada() {
  return <Folha titulo="Página não encontrada"><p>O endereço está errado ou você não tem acesso a este conteúdo.</p><Link className="botao" href="/">Ir para o início</Link></Folha>;
}
