'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Mantém o painel em dia: quando algo muda em qualquer peça do estúdio, os dados são pedidos de novo. */
export function AoVivo() {
  const router = useRouter();
  useEffect(() => {
    const es = new EventSource('/api/painel/eventos');
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Várias mudanças seguidas viram uma atualização só.
    es.onmessage = () => { clearTimeout(timer); timer = setTimeout(() => router.refresh(), 150); };
    return () => { clearTimeout(timer); es.close(); };
  }, [router]);
  return null;
}
