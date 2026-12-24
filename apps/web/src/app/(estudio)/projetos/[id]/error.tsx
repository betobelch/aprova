'use client';
import { Falha } from '@/components/falha';

export default function Erro({ reset }: { reset: () => void }) {
  return <Falha titulo="O projeto não carregou" texto="As peças e os links continuam como estavam. Tente de novo em alguns segundos." tentar={reset} voltar={{ href: '/projetos', texto: 'Ver projetos' }} />;
}
