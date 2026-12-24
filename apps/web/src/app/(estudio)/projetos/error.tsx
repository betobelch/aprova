'use client';
import { Falha } from '@/components/falha';

export default function Erro({ reset }: { reset: () => void }) {
  return <Falha titulo="A lista de projetos não carregou" texto="Seus projetos estão salvos. Tente de novo em alguns segundos." tentar={reset} voltar={{ href: '/painel', texto: 'Ir para o painel' }} />;
}
