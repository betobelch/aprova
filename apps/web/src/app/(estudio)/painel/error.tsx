'use client';
import { Falha } from '@/components/falha';

export default function Erro({ reset }: { reset: () => void }) {
  return <Falha titulo="O painel não carregou" texto="Suas peças estão salvas. Tente de novo em alguns segundos." tentar={reset} />;
}
