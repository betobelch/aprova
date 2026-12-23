import { getReview, subscribePiece } from '@aprova/server';
import { route } from '@/lib/api';
import { db } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/** Server-Sent Events. Só o sinal "mudou": os dados vêm de GET /api/revisao/:id, que confere o acesso de novo. */
export const GET = route<{ versao: string }>(async ({ req, params, actor }) => {
  const { piece } = await getReview(db, actor, params.versao);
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
      const unsubscribe = await subscribePiece(piece.id, () => send('data: mudou\n\n'));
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
});
