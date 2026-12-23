import { NextResponse, type NextRequest } from 'next/server';
import { handleStripeWebhook, UserError } from '@aprova/server';
import { db } from '@/lib/auth';

/** Sem sessão: quem autentica o Stripe é a assinatura, conferida sobre o corpo exato. */
export async function POST(req: NextRequest) {
  try {
    return NextResponse.json({ result: await handleStripeWebhook(db, await req.text(), req.headers.get('stripe-signature')) });
  } catch (e) {
    if (e instanceof UserError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: 'falha' }, { status: 500 }); // o Stripe tenta de novo
  }
}
