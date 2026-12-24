'use client';
import Link from 'next/link';

/** Erro de uma tela: diz o que não carregou e oferece a saída. O resto da navegação continua no lugar. */
export function Falha({ titulo, texto, tentar, voltar }: { titulo: string; texto: string; tentar: () => void; voltar?: { href: string; texto: string } }) {
  return (
    <div className="falha" role="alert"><h1>{titulo}</h1><p>{texto}</p>
      <div className="acoes"><button type="button" className="botao cheio" onClick={tentar}>Tentar de novo</button>{voltar && <Link className="botao" href={voltar.href}>{voltar.texto}</Link>}</div></div>
  );
}
