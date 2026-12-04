import {
  OwnerGlobalSettings,
  PaymentMethodId,
  PaymentOrder,
  PaymentOrderStatus,
  PremiumPlan,
  PremiumPlanId,
  UserProfile,
} from '../types';

/**
 * v43.0 — Réussite Plus : paiement par Mobile Money (Airtel Money, Moov Money)
 * et espèces auprès d’un agent. Les numéros de réception sont configurés
 * exclusivement par le propriétaire dans son espace.
 */

export const PREMIUM_PLANS: PremiumPlan[] = [
  {
    id: 'semaine',
    label: '1 semaine',
    priceFcfa: 1500,
    durationDays: 7,
    equivalent: '1 500 FCFA / semaine',
    description: 'Idéal pour préparer une évaluation ou un devoir surveillé.',
  },
  {
    id: 'mois',
    label: '1 mois',
    priceFcfa: 6000,
    durationDays: 30,
    equivalent: '6 000 FCFA / mois',
    description: 'Le choix le plus courant pour un mois de révisions complet.',
    highlight: true,
  },
  {
    id: 'an',
    label: '1 an',
    priceFcfa: 72000,
    durationDays: 365,
    equivalent: '72 000 FCFA / an',
    description: 'Toute l’année scolaire et universitaire, sans interruption.',
  },
];

export const DEFAULT_PREMIUM_PLAN_ID: PremiumPlanId = 'mois';

export function getPremiumPlan(planId: PremiumPlanId): PremiumPlan {
  return PREMIUM_PLANS.find((plan) => plan.id === planId) ?? PREMIUM_PLANS[1];
}

export interface PaymentMethodMeta {
  id: PaymentMethodId;
  label: string;
  shortLabel: string;
  network: string;
  /** Champ de `OwnerGlobalSettings` qui contient le numéro de réception. */
  numberField: keyof OwnerGlobalSettings;
  holderField: keyof OwnerGlobalSettings;
  hint: string;
  placeholder: string;
}

export const PAYMENT_METHODS: PaymentMethodMeta[] = [
  {
    id: 'airtel_money',
    label: 'Airtel Money',
    shortLabel: 'Airtel',
    network: 'Airtel Tchad',
    numberField: 'airtelMoneyNumber',
    holderField: 'airtelMoneyName',
    hint: 'Envoie le montant exact au numéro Airtel Money du propriétaire, puis invente/relève l’identifiant de la transaction.',
    placeholder: 'Ex. 66 12 34 56',
  },
  {
    id: 'moov_money',
    label: 'Moov Money',
    shortLabel: 'Moov',
    network: 'Moov Africa Tchad',
    numberField: 'moovMoneyNumber',
    holderField: 'moovMoneyName',
    hint: 'Envoie le montant exact au numéro Moov Money du propriétaire, puis saisis l’identifiant de transaction reçu par SMS.',
    placeholder: 'Ex. 90 12 34 56',
  },
  {
    id: 'especes_agent',
    label: 'Espèces (agent agréé)',
    shortLabel: 'Espèces',
    network: 'Dépôt auprès d’un agent',
    numberField: 'cashAgentInstructions',
    holderField: 'airtelMoneyName',
    hint: 'Dépose le montant auprès de l’agent indiqué par le propriétaire et conserve le reçu.',
    placeholder: 'N° de reçu ou de dépôt',
  },
];

export function getPaymentMethod(method: PaymentMethodId): PaymentMethodMeta {
  return PAYMENT_METHODS.find((item) => item.id === method) ?? PAYMENT_METHODS[0];
}

export const PAYMENT_METHOD_LABEL: Record<PaymentMethodId, string> = {
  airtel_money: 'Airtel Money',
  moov_money: 'Moov Money',
  especes_agent: 'Espèces (agent agréé)',
};

export function formatFcfa(amount: number): string {
  return `${Math.round(amount).toLocaleString('fr-FR').replace(/\u202f/g, ' ')} FCFA`;
}

/** Ne conserve que les chiffres (les opérateurs acceptent +235 ou des espaces). */
export function normalizePhoneNumber(value: string): string {
  return (value ?? '').replace(/[^\d]/g, '');
}

/** Numéro tchadien : 8 chiffres (ou 11 avec l’indicatif 235), tolérant sur les préfixes. */
export function isValidPhoneNumber(value: string): boolean {
  const digits = normalizePhoneNumber(value);
  if (digits.length === 11 && digits.startsWith('235')) return true;
  return digits.length >= 8 && digits.length <= 12;
}

export function formatPhoneNumber(value: string): string {
  const digits = normalizePhoneNumber(value);
  if (digits.length === 11 && digits.startsWith('235')) {
    return `+235 ${digits.slice(3, 5)} ${digits.slice(5, 7)} ${digits.slice(7, 9)} ${digits.slice(9)}`;
  }
  if (digits.length === 8) return `${digits.slice(0, 2)} ${digits.slice(2, 4)} ${digits.slice(4, 6)} ${digits.slice(6)}`;
  return value.trim();
}

/** Le numéro de réception configuré par le propriétaire pour cette méthode. */
export function getPaymentNumber(method: PaymentMethodId, settings?: OwnerGlobalSettings | null): string {
  if (!settings) return '';
  const meta = getPaymentMethod(method);
  const raw = settings[meta.numberField];
  return typeof raw === 'string' ? raw.trim() : '';
}

/** Une méthode n’est proposée que si le propriétaire a saisi un numéro (ou des consignes). */
export function isPaymentMethodAvailable(
  method: PaymentMethodId,
  settings?: OwnerGlobalSettings | null
): boolean {
  if (!settings?.paymentsEnabled) return false;
  return getPaymentNumber(method, settings).length > 0;
}

export function availablePaymentMethods(
  settings?: OwnerGlobalSettings | null
): PaymentMethodMeta[] {
  return PAYMENT_METHODS.filter((method) => isPaymentMethodAvailable(method.id, settings));
}

/** Référence lisible et unique d’une demande de paiement (ex. RO-M-7F3K2A). */
export function buildPaymentReference(planId: PremiumPlanId, seed: number = Date.now()): string {
  const prefix = planId === 'semaine' ? 'S' : planId === 'an' ? 'A' : 'M';
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let value = Math.abs(Math.floor(seed));
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += alphabet[value % alphabet.length];
    value = Math.floor(value / alphabet.length) + (i + 1) * 7;
  }
  return `RO-${prefix}-${suffix}`;
}

export function computePremiumUntil(
  planId: PremiumPlanId,
  from: string | Date = new Date()
): string {
  const plan = getPremiumPlan(planId);
  const start = new Date(from);
  const base = Number.isNaN(start.getTime()) ? new Date() : start;
  const end = new Date(base.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);
  return end.toISOString();
}

/** Prolonge un abonnement existant au lieu de le remplacer. */
export function extendPremiumUntil(
  planId: PremiumPlanId,
  currentUntil?: string | null,
  now: Date = new Date()
): string {
  const current = currentUntil ? new Date(currentUntil) : null;
  const start = current && !Number.isNaN(current.getTime()) && current.getTime() > now.getTime() ? current : now;
  return computePremiumUntil(planId, start);
}

export function premiumDaysLeft(profile?: Pick<UserProfile, 'plan' | 'premiumUntil'> | null, now: Date = new Date()): number {
  if (!profile || profile.plan !== 'premium') return 0;
  if (!profile.premiumUntil) return 3650;
  const until = new Date(profile.premiumUntil).getTime();
  if (Number.isNaN(until)) return 0;
  return Math.max(0, Math.ceil((until - now.getTime()) / (24 * 60 * 60 * 1000)));
}

export function isPremiumExpired(
  profile?: Pick<UserProfile, 'plan' | 'premiumUntil'> | null,
  now: Date = new Date()
): boolean {
  if (!profile || profile.plan !== 'premium' || !profile.premiumUntil) return false;
  const until = new Date(profile.premiumUntil).getTime();
  return !Number.isNaN(until) && until <= now.getTime();
}

export const PAYMENT_STATUS_LABEL: Record<PaymentOrderStatus, string> = {
  en_attente: 'En attente de validation',
  valide: 'Validé — Premium activé',
  refuse: 'Refusé',
};

export function buildPaymentOrderId(seed: number = Date.now()): string {
  return `pay-${seed}-${Math.random().toString(36).slice(2, 8)}`;
}

export interface PaymentOrderDraft {
  planId: PremiumPlanId;
  method: PaymentMethodId;
  senderNumber: string;
  reference: string;
  note?: string;
}

export interface PaymentValidationResult {
  ok: boolean;
  errors: string[];
}

export function validatePaymentDraft(
  draft: PaymentOrderDraft,
  settings?: OwnerGlobalSettings | null
): PaymentValidationResult {
  const errors: string[] = [];
  if (!settings?.paymentsEnabled) errors.push('Les paiements sont momentanément désactivés par le propriétaire.');
  if (!isPaymentMethodAvailable(draft.method, settings)) {
    errors.push('Ce moyen de paiement n’est pas encore configuré par le propriétaire.');
  }
  if (!isValidPhoneNumber(draft.senderNumber)) {
    errors.push('Saisis le numéro depuis lequel tu as payé (8 à 12 chiffres).');
  }
  if ((draft.reference ?? '').trim().length < 4) {
    errors.push('Saisis l’identifiant de la transaction reçu par SMS (au moins 4 caractères).');
  }
  return { ok: errors.length === 0, errors };
}

/** Retrouve la demande la plus récente d’un profil. */
export function latestOrderForProfile(orders: PaymentOrder[], profileId: string): PaymentOrder | undefined {
  return orders
    .filter((order) => order.profileId === profileId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

export function pendingOrdersCount(orders: PaymentOrder[]): number {
  return orders.filter((order) => order.status === 'en_attente').length;
}

export function totalCollectedFcfa(orders: PaymentOrder[]): number {
  return orders
    .filter((order) => order.status === 'valide')
    .reduce((sum, order) => sum + order.amountFcfa, 0);
}
