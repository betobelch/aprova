'use client';
import { useEffect, useRef, useState } from 'react';
import { Formulario, type Action } from './formulario';

/** <dialog> nativo: foco preso, Esc fecha e o foco volta para onde estava. */
export function Dialogo({ aberto, fechar, titulo, children }: { aberto: boolean; fechar: () => void; titulo: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (aberto && !d?.open) d?.showModal();
    if (!aberto && d?.open) d.close();
  }, [aberto]);
  return (
    <dialog ref={ref} onClose={fechar} aria-label={titulo} onClick={(e) => e.target === ref.current && fechar()}>
      {aberto && <><h2>{titulo}</h2>{children}</>}
    </dialog>
  );
}

/** Botão que pede confirmação antes de uma ação de servidor. */
export function Confirmar({ botao, titulo, texto, confirmar, action, classe = 'botao', children }: { botao: string; titulo: string; texto: string; confirmar: string; action: Action; classe?: string; children?: React.ReactNode }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" className={classe} onClick={() => setAberto(true)}>{botao}</button>
      <Dialogo aberto={aberto} fechar={() => setAberto(false)} titulo={titulo}>
        <p style={{ marginBottom: 'var(--e-4)' }}>{texto}</p>
        <Formulario action={action} enviar={confirmar} variante="perigo" aoConcluir={() => setAberto(false)}>{children}</Formulario>
      </Dialogo>
    </>
  );
}

export function Copiar({ texto, rotulo = 'Copiar link', classe = 'botao' }: { texto: string; rotulo?: string; classe?: string }) {
  const [copiado, setCopiado] = useState(false);
  useEffect(() => {
    if (!copiado) return;
    const t = setTimeout(() => setCopiado(false), 2500);
    return () => clearTimeout(t);
  }, [copiado]);
  return (
    <button type="button" className={classe} onClick={() => navigator.clipboard.writeText(texto).then(() => setCopiado(true)).catch(() => window.prompt('Copie o link:', texto))}>
      <span aria-live="polite">{copiado ? 'Link copiado' : rotulo}</span>
    </button>
  );
}
