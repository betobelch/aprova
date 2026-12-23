export const PLAN_IDS = ['SOLO', 'STUDIO', 'AGENCY'] as const;
export type PlanId = (typeof PLAN_IDS)[number];

const GB = 1024 ** 3;

export type Plan = {
  id: PlanId;
  name: string;
  priceCents: number;
  activeProjects: number;
  storageBytes: number;
  members: number;
  branding: boolean;
};

export const PLANS: Record<PlanId, Plan> = {
  SOLO: { id: 'SOLO', name: 'Solo', priceCents: 3900, activeProjects: 5, storageBytes: 5 * GB, members: 1, branding: false },
  STUDIO: { id: 'STUDIO', name: 'Estúdio', priceCents: 9900, activeProjects: 25, storageBytes: 50 * GB, members: 5, branding: true },
  AGENCY: { id: 'AGENCY', name: 'Agência', priceCents: 24900, activeProjects: 100, storageBytes: 250 * GB, members: 20, branding: true },
};

export const TRIAL_DAYS = 14;
export const GRACE_DAYS = 7;
/** No teste, o estúdio usa os limites do plano intermediário. */
export const TRIAL_PLAN: PlanId = 'STUDIO';

export type SubscriptionStatus = 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELED';

export type BillingState = {
  plan: PlanId;
  status: SubscriptionStatus;
  trialEndsAt: Date | null;
  graceUntil: Date | null;
  currentPeriodEnd: Date | null;
};

export type Access = { writable: boolean; plan: Plan; reason: null | 'trial-ended' | 'payment' | 'canceled' };

/**
 * Situação de cobrança → o que o estúdio pode fazer. Bloqueado significa somente leitura:
 * nada é apagado, e clientes continuam vendo e respondendo o que já foi enviado.
 */
export function resolveAccess(b: BillingState, now = new Date()): Access {
  const after = (d: Date | null) => d !== null && d.getTime() > now.getTime();
  switch (b.status) {
    case 'TRIALING':
      return { plan: PLANS[TRIAL_PLAN], writable: after(b.trialEndsAt), reason: after(b.trialEndsAt) ? null : 'trial-ended' };
    case 'ACTIVE':
      return { plan: PLANS[b.plan], writable: true, reason: null };
    case 'PAST_DUE':
      return { plan: PLANS[b.plan], writable: after(b.graceUntil), reason: after(b.graceUntil) ? null : 'payment' };
    case 'CANCELED':
      // Cancelou, mas o período pago ainda vale.
      return { plan: PLANS[b.plan], writable: after(b.currentPeriodEnd), reason: after(b.currentPeriodEnd) ? null : 'canceled' };
  }
}
