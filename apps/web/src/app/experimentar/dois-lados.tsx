'use client';
import { useState } from 'react';
import css from './experimentar.module.css';

/** Cliente e estúdio ao mesmo tempo. Em telas estreitas, um de cada vez; os dois continuam abertos. */
export function DoisLados({ cliente }: { cliente: string }) {
  const [lado, setLado] = useState<'cliente' | 'estudio'>('cliente');
  return (
    <>
      <div className={css.escolha} role="group" aria-label="Lado da demonstração">
        <button type="button" aria-pressed={lado === 'cliente'} onClick={() => setLado('cliente')}>O cliente vê</button>
        <button type="button" aria-pressed={lado === 'estudio'} onClick={() => setLado('estudio')}>O estúdio vê</button>
      </div>
      <main className={css.lados} data-lado={lado}>
        <section aria-label="O cliente vê"><h1 className={css.nome}>O cliente vê <span className="suave">Ana, da Padaria Aurora. Clique na imagem para comentar.</span></h1><iframe src={cliente} title="Área do cliente" /></section>
        <section aria-label="O estúdio vê"><h2 className={css.nome}>O estúdio vê <span className="suave">Lia, do Estúdio Prado. Atualiza sozinho.</span></h2><iframe src="/painel" title="Painel do estúdio" /></section>
      </main>
    </>
  );
}
