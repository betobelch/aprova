import Link from 'next/link';

/** Marca de registro: as três tintas de processo levemente fora de posição e o preto por cima. Decorativa. */
export function Registro({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {([['var(--ciano)', -0.9, 0], ['var(--magenta)', 0.9, 0], ['var(--amarelo)', 0, 1], ['var(--tinta)', 0, 0]] as const).map(([color, x, y]) => (
        <path key={color} transform={`translate(${x} ${y})`} stroke={color} strokeWidth="1.3" d="M12 1v22M1 12h22M18.5 12a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z" />
      ))}
    </svg>
  );
}

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link className="logo" href={href}>
      <Registro /> Aprova
    </Link>
  );
}

export const Cantos = () => (
  <span className="cantos" aria-hidden="true"><i /><i /><i /><i /></span>
);

/** Folha sobre a mesa de luz, para as telas de entrada. */
export function Folha({ titulo, children, marca }: { titulo: string; children: React.ReactNode; marca?: React.ReactNode }) {
  return (
    <main className="balcao">
      <div className="folha">
        <Cantos />
        {marca ?? <Logo />}
        <h1>{titulo}</h1>
        {children}
      </div>
    </main>
  );
}
