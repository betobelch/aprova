import { NextResponse, type NextRequest } from 'next/server';

const storage = () => {
  try {
    return new URL(process.env.S3_PUBLIC_ENDPOINT || process.env.S3_ENDPOINT || '').origin;
  } catch {
    return 'https://*.amazonaws.com';
  }
};

/** Política de conteúdo com nonce por página: um script injetado em texto de comentário não executa. */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const dev = process.env.NODE_ENV === 'development';
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${storage()}`,
    "font-src 'self'",
    `connect-src 'self'${dev ? ' ws:' : ''}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self' https://checkout.stripe.com https://billing.stripe.com",
    "frame-ancestors 'self'", // a demonstração mostra cliente e estúdio lado a lado,
  ].join('; ');
  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

// Fora: arquivos estáticos e /api (o proxy limitaria o tamanho dos envios).
export const config = { matcher: ['/((?!api/|_next/static|_next/image|amostras/|icon.svg).*)'] };
