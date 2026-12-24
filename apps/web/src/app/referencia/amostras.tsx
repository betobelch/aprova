'use client';
import { Falha } from '@/components/falha';
import { useState } from 'react';
import { Dialogo } from '@/components/dialogo';

export function AmostraDialogo() {
  const [aberto, setAberto] = useState(false);
  return <><button className="botao" style={{ justifySelf: 'start' }} onClick={() => setAberto(true)}>Abrir diálogo</button><Dialogo aberto={aberto} fechar={() => setAberto(false)} titulo="Revogar o link?"><p>Quem tem este link perde o acesso na hora.</p><div className="acoes"><button className="botao" onClick={() => setAberto(false)}>Cancelar</button><button className="botao perigo" onClick={() => setAberto(false)}>Revogar link</button></div></Dialogo></>;
}

export const AmostraFalha = () => <Falha titulo="O painel não carregou" texto="Suas peças estão salvas. Tente de novo em alguns segundos." tentar={() => {}} voltar={{ href: '/referencia', texto: 'Voltar' }} />;
