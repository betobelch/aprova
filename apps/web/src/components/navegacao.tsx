'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function Navegacao({ itens, rotulo, className }: { itens: Array<[string, string]>; rotulo: string; className?: string }) {
  const path = usePathname();
  const atual = itens.filter(([href]) => path === href || path.startsWith(`${href}/`)).sort((a, b) => b[0].length - a[0].length)[0]?.[0];
  return <nav aria-label={rotulo} className={className}>{itens.map(([href, t]) => <Link key={href} href={href} aria-current={href === atual ? 'page' : undefined}>{t}</Link>)}</nav>;
}
