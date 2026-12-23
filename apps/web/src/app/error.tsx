'use client';
export default function Erro({ reset }: { reset: () => void }) {
  return <main className="balcao"><div className="folha"><h1 style={{ marginTop: 0 }}>Algo falhou do nosso lado</h1><p>Seu trabalho está salvo. Tente carregar de novo.</p><button className="botao cheio" onClick={reset}>Tentar de novo</button></div></main>;
}
