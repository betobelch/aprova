'use client';
import { Falha } from '@/components/falha';

export default function Erro({ reset }: { reset: () => void }) {
  return <main className="miolo"><Falha titulo="O layout não abriu" texto="Seus comentários estão salvos. Tente de novo em alguns segundos." tentar={reset} /></main>;
}
