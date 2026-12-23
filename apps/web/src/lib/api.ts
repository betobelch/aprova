import { NextResponse, type NextRequest } from 'next/server';
import { ForbiddenError, MB } from '@aprova/core';
import { env, NotFoundError, RateLimitError, UserError, type Actor } from '@aprova/server';
import { getActor } from './auth';

type Handler<P> = (ctx: { req: NextRequest; params: P; actor: Actor }) => Promise<unknown>;

/** Toda rota: confere a origem em escritas, identifica quem chama e traduz erros em JSON. */
export function route<P>(handler: Handler<P>) {
  return async (req: NextRequest, { params }: { params: Promise<P> }) => {
    try {
      if (req.method !== 'GET' && req.headers.get('origin') !== new URL(env.appUrl).origin) return NextResponse.json({ error: 'Origem não permitida.' }, { status: 403 });
      const actor = await getActor(req.nextUrl.searchParams.get('link'));
      if (!actor) return NextResponse.json({ error: 'Seu acesso terminou. Abra o link ou entre de novo.' }, { status: 401 });
      const out = await handler({ req, params: await params, actor });
      return out instanceof Response ? out : NextResponse.json(out ?? { ok: true }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (e) {
      const status = e instanceof NotFoundError ? 404 : e instanceof RateLimitError ? 429 : e instanceof ForbiddenError ? 403 : e instanceof UserError ? 422 : 500;
      if (status === 500) console.error(e);
      const fields = e instanceof UserError ? e.fieldErrors : {};
      return NextResponse.json({ error: status === 500 ? 'Algo falhou do nosso lado. Tente de novo.' : (Object.values(fields)[0] ?? (e as Error).message) }, { status });
    }
  };
}

/** Lê o formulário só depois de conferir o tamanho declarado. */
export async function readForm(req: NextRequest, maxBytes: number): Promise<FormData> {
  const length = Number(req.headers.get('content-length'));
  if (!length) throw new UserError('Envio sem tamanho declarado.');
  if (length > maxBytes + MB) throw new UserError(`O arquivo passa de ${Math.round(maxBytes / MB)} MB.`);
  try {
    return await req.formData();
  } catch {
    throw new UserError('O envio chegou incompleto. Tente de novo.');
  }
}

export async function fileFrom(form: FormData, name: string): Promise<{ file: Buffer; fileName: string } | null> {
  const f = form.get(name);
  return f instanceof File && f.size > 0 ? { file: Buffer.from(await f.arrayBuffer()), fileName: f.name } : null;
}
export const str = (form: FormData, name: string): string => {
  const v = form.get(name);
  return typeof v === 'string' ? v : '';
};
export const json = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch {
    throw new UserError('Pedido inválido.');
  }
};
