'use client';
import { Falha } from '@/components/falha';

export default function Erro({ reset }: { reset: () => void }) {
  return <main className="miolo"><Falha titulo="A versão não abriu" texto="Os comentários estão salvos. Tente de novo em alguns segundos." tentar={reset} voltar={{ href: '/painel', texto: 'Ir para o painel' }} /></main>;
}
