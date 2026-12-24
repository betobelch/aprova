'use client';
import { Falha } from '@/components/falha';

export default function Erro({ reset }: { reset: () => void }) {
  return <Falha titulo="As configurações não carregaram" texto="Nada foi alterado. Tente de novo em alguns segundos." tentar={reset} voltar={{ href: '/painel', texto: 'Ir para o painel' }} />;
}
