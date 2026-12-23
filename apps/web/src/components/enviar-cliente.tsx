'use client';
import { useState, useTransition } from 'react';
import { plural } from '@aprova/core';
import { enviarAoCliente } from '@/app/acoes/estudio';
import { Copiar, Dialogo } from './dialogo';

/** Um clique: mostra a versão ao cliente, avisa quem já entrou e entrega o link pronto para copiar. */
export function EnviarCliente({ projectId, versionId, enviada }: { projectId: string; versionId: string; enviada: boolean }) {
  const [r, setR] = useState<Awaited<ReturnType<typeof enviarAoCliente>> | null>(null);
  const [aberto, setAberto] = useState(false);
  // Guardado no clique: enviar muda "enviada" enquanto o diálogo está aberto.
  const [titulo, setTitulo] = useState('');
  const [ocupado, iniciar] = useTransition();
  return (
    <>
      <button type="button" className={`botao ${enviada ? '' : 'cheio'}`} disabled={ocupado} onClick={() => iniciar(async () => { setTitulo(enviada ? 'Link do cliente' : 'Versão enviada'); setR(await enviarAoCliente(projectId, enviada ? null : versionId)); setAberto(true); })}>{ocupado ? 'Aguarde…' : enviada ? 'Link do cliente' : 'Enviar ao cliente'}</button>
      <Dialogo aberto={aberto} fechar={() => setAberto(false)} titulo={r?.erro ? 'Não foi possível enviar' : titulo}>
        {r?.erro ? <p>{r.erro}</p> : r?.url && (
          <div className="formulario">
            <p>{r.avisados ? `Avisamos ${plural(r.avisados, 'pessoa', 'pessoas')} por e-mail. ` : ''}Mande este link ao cliente. Ele entra com nome e e-mail, sem criar conta.</p>
            <input className="entrada mono" readOnly value={r.url} aria-label="Link do cliente" onFocus={(e) => e.target.select()} />
            <div className="acoes"><button type="button" className="botao" onClick={() => setAberto(false)}>Fechar</button><Copiar texto={r.url} classe="botao cheio" /></div>
          </div>
        )}
      </Dialogo>
    </>
  );
}
