import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/geist-mono';
import '@fontsource/instrument-serif/400.css';
import '@/styles/tokens.css';
import '@/styles/base.css';
import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: { default: 'Aprova: revisão e aprovação de layouts', template: '%s · Aprova' },
  description: 'Envie layouts, receba comentários fixados na imagem e registre a aprovação do cliente com comprovante em PDF.',
};
/** Cada resposta leva um nonce próprio na política de conteúdo; páginas pré-geradas não teriam como recebê-lo. */
export const dynamic = 'force-dynamic';
export const viewport: Viewport = { themeColor: '#fafaf8', width: 'device-width', initialScale: 1 };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}
