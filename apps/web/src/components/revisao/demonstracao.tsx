'use client';
import { useState } from 'react';
import { criarServidorLocal, revisaoInicial } from '@/lib/demo';
import { Revisao } from './revisao';

export function Demonstracao() {
  const [local] = useState(criarServidorLocal);
  const [inicial] = useState(revisaoInicial);
  return <Revisao inicial={inicial} local={local} base="/demonstracao" voltar={{ href: '/', texto: 'Voltar para o início' }} acoes={<span className="carimbo so-largo">Demonstração</span>} />;
}
