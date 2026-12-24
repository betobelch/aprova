import type { NextRequest } from 'next/server';
import { subscribe } from '@aprova/server';

/** Server-Sent Events. Só o sinal "mudou": cada tela busca os dados de novo, e o acesso é conferido nessa busca. */
export function eventos(req: NextRequest, canal: string): Response {
  const encoder = new TextEncoder();
  let close = () => {};
  const stream = new ReadableStream({
    async start(controller) {
      const send = (s: string) => {
        try {
          controller.enqueue(encoder.encode(s));
        } catch {
          close();
        }
      };
      const unsubscribe = await subscribe(canal, () => send('data: mudou\n\n'));
      const beat = setInterval(() => send(': ok\n\n'), 25_000);
      close = () => {
        clearInterval(beat);
        unsubscribe();
      };
      req.signal.addEventListener('abort', () => {
        close();
        try { controller.close(); } catch { /* já fechado */ }
      });
      if (req.signal.aborted) close();
      // Já inscrito: o primeiro sinal cobre o que mudou antes de a conexão abrir ou enquanto ela esteve fora.
      send('retry: 3000\ndata: mudou\n\n');
    },
    cancel: () => close(),
  });
  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' } });
}
