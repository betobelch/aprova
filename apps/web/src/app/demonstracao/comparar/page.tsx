import { Comparar } from '@/components/revisao/comparar';
import { comparacao } from '@/lib/demo';

export const metadata = { title: 'Comparar versões' };
export default function Pagina() {
  const [a, b] = comparacao;
  return <Comparar peca="Home do site" base="/demonstracao" versoes={[]} a={a!} b={b!} />;
}
