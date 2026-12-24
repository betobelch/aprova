import Stripe from 'stripe';
import type { Db } from '@aprova/db';
import { assertCan, GRACE_DAYS, PLAN_IDS, PLANS, resolveAccess, type PlanId } from '@aprova/core';
import type { Ctx } from '../context';
import { env } from '../env';
import { link, sendMail } from '../emails';
import { UserError } from '../errors';

let client: Stripe | undefined;
function stripe(): Stripe {
  const key = env.stripe.secretKey;
  if (!key) throw new UserError('A cobrança ainda não está configurada nesta instalação.');
  return (client ??= new Stripe(key));
}
export const billingEnabled = () => Boolean(env.stripe.secretKey && env.stripe.webhookSecret && PLAN_IDS.every((p) => env.stripe.prices[p]));

export async function startCheckout(db: Db, ctx: Ctx, planInput: string): Promise<string> {
  assertCan(ctx.role, 'billing:manage');
  const plan = PLAN_IDS.find((p) => p === planInput);
  const price = plan && env.stripe.prices[plan];
  if (!plan || !price) throw new UserError('A cobrança ainda não está configurada nesta instalação.');
  const studio = await db.studio.findUniqueOrThrow({ where: { id: ctx.studioId } });
  if (studio.stripeSubscriptionId && studio.status !== 'CANCELED') return openPortal(db, ctx);
  await assertFits(db, ctx.studioId, plan);
  let customer = studio.stripeCustomerId;
  if (!customer) {
    const user = await db.user.findUniqueOrThrow({ where: { id: ctx.userId } });
    customer = (await stripe().customers.create({ email: user.email, name: studio.name, metadata: { studioId: studio.id } }, { idempotencyKey: `cliente-${studio.id}` })).id;
    await db.studio.update({ where: { id: studio.id }, data: { stripeCustomerId: customer } });
  }
  const session = await stripe().checkout.sessions.create({ mode: 'subscription', customer, line_items: [{ price, quantity: 1 }], success_url: link('/configuracoes/plano?retorno=ok'), cancel_url: link('/configuracoes/plano'), locale: 'pt-BR' });
  return session.url!;
}

/** Não deixa assinar um plano menor do que o uso atual. */
async function assertFits(db: Db, studioId: string, id: PlanId) {
  const plan = PLANS[id];
  const [projects, members, studio] = await Promise.all([db.project.count({ where: { studioId, archivedAt: null } }), db.membership.count({ where: { studioId } }), db.studio.findUniqueOrThrow({ where: { id: studioId } })]);
  if (projects > plan.activeProjects || members > plan.members || Number(studio.storageBytes) > plan.storageBytes) throw new UserError(`O uso atual passa dos limites do plano ${plan.name}. Escolha um plano maior ou reduza projetos, equipe ou arquivos.`);
}

export async function openPortal(db: Db, ctx: Ctx): Promise<string> {
  assertCan(ctx.role, 'billing:manage');
  const { stripeCustomerId } = await db.studio.findUniqueOrThrow({ where: { id: ctx.studioId } });
  if (!stripeCustomerId) throw new UserError('Ainda não há assinatura para gerenciar.');
  return (await stripe().billingPortal.sessions.create({ customer: stripeCustomerId, return_url: link('/configuracoes/plano') })).url;
}

export const cancelSubscription = async (id: string): Promise<void> => void (await stripe().subscriptions.cancel(id));

export type SubscriptionSnapshot = { id: string; customer: string; status: string; priceId: string | null; periodEnd: Date | null; endedAt: Date | null };

const snapshot = (s: Stripe.Subscription): SubscriptionSnapshot => {
  const item = s.items.data[0];
  return { id: s.id, customer: typeof s.customer === 'string' ? s.customer : s.customer.id, status: s.status, priceId: item?.price.id ?? null, periodEnd: item?.current_period_end ? new Date(item.current_period_end * 1000) : null, endedAt: s.ended_at ? new Date(s.ended_at * 1000) : null };
};

/** Confere a assinatura do webhook e aplica o estado atual da assinatura, buscado no Stripe. */
export async function handleStripeWebhook(db: Db, rawBody: string, signature: string | null): Promise<'ok' | 'repeated'> {
  const secret = env.stripe.webhookSecret;
  if (!secret || !signature) throw new UserError('Assinatura ausente.');
  let event: Stripe.Event;
  try {
    event = await stripe().webhooks.constructEventAsync(rawBody, signature, secret);
  } catch {
    throw new UserError('Assinatura inválida.');
  }
  if (await db.billingEvent.findUnique({ where: { id: event.id } })) return 'repeated';
  if (event.type.startsWith('customer.subscription.')) {
    // Eventos podem chegar fora de ordem: vale sempre o estado atual, não o do evento.
    const { id } = event.data.object as Stripe.Subscription;
    await applySubscription(db, snapshot(await stripe().subscriptions.retrieve(id)));
  }
  await db.billingEvent.createMany({ data: [{ id: event.id, type: event.type }], skipDuplicates: true });
  return 'ok';
}

export async function applySubscription(db: Db, s: SubscriptionSnapshot, now = new Date()): Promise<void> {
  const studio = await db.studio.findUnique({ where: { stripeCustomerId: s.customer } });
  if (!studio || s.status === 'incomplete' || s.status === 'incomplete_expired') return;
  const ended = s.status === 'canceled' || s.status === 'unpaid';
  // O fim de uma assinatura antiga não derruba a nova.
  if (ended && studio.stripeSubscriptionId && studio.stripeSubscriptionId !== s.id) return;
  const plan = PLAN_IDS.find((p) => env.stripe.prices[p] === s.priceId) ?? studio.plan;
  const status = ended ? 'CANCELED' : s.status === 'past_due' ? 'PAST_DUE' : 'ACTIVE';
  const startsGrace = status === 'PAST_DUE' && studio.status !== 'PAST_DUE';
  const graceUntil = status === 'PAST_DUE' ? (startsGrace ? new Date(now.getTime() + GRACE_DAYS * 864e5) : studio.graceUntil) : null;
  await db.studio.update({
    where: { id: studio.id },
    data: { plan, status, graceUntil, stripeSubscriptionId: s.id, currentPeriodEnd: ended ? (s.endedAt ?? now) : s.periodEnd, canceledAt: ended ? (studio.canceledAt ?? now) : null },
  });
  if (startsGrace) {
    const owner = await db.membership.findFirst({ where: { studioId: studio.id, role: 'OWNER' }, include: { user: true } });
    if (owner) await sendMail(owner.user.email, { subject: 'Não conseguimos cobrar sua assinatura', title: 'O pagamento não foi concluído', lines: [`Você tem ${GRACE_DAYS} dias para regularizar. Depois disso, o estúdio fica somente para leitura. Nada é apagado.`], action: { label: 'Atualizar pagamento', url: link('/configuracoes/plano') } });
  }
}

/** Painel do dono do SaaS. Quem chama já conferiu isSuperAdmin. */
export async function adminOverview(db: Db, now = new Date()) {
  const studios = await db.studio.findMany({
    where: { demoExpiresAt: null },
    orderBy: { createdAt: 'desc' },
    include: { memberships: { where: { role: 'OWNER' }, include: { user: { select: { email: true } } } }, _count: { select: { memberships: true, clients: true } } },
  });
  const rows = studios.map((s) => ({ id: s.id, name: s.name, owner: s.memberships[0]?.user.email ?? '', plan: s.plan, status: s.status, access: resolveAccess(s, now), trialEndsAt: s.trialEndsAt, canceledAt: s.canceledAt, storageBytes: Number(s.storageBytes), members: s._count.memberships, createdAt: s.createdAt }));
  const paying = rows.filter((r) => r.status === 'ACTIVE' || (r.status === 'PAST_DUE' && r.access.writable));
  const monthAgo = now.getTime() - 30 * 864e5;
  return {
    rows, paying: paying.length, mrrCents: paying.reduce((t, r) => t + PLANS[r.plan].priceCents, 0),
    trials: rows.filter((r) => r.status === 'TRIALING' && r.access.writable).length,
    canceled30d: rows.filter((r) => r.canceledAt && r.canceledAt.getTime() > monthAgo).length,
    storageBytes: rows.reduce((t, r) => t + r.storageBytes, 0),
  };
}
