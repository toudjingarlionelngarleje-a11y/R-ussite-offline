import { PaymentOrder, PaymentOrderStatus, PremiumPlanId } from '../types';
import { getSupabaseClient } from './supabaseSync';

/**
 * v43.0 — Persistance Cloud des demandes de paiement Mobile Money.
 * Les demandes créées hors ligne restent locales puis sont renvoyées dès le retour du réseau.
 */

const TABLE = 'payment_orders';

type PaymentOrderRow = Record<string, unknown>;

export function paymentOrderToRow(order: PaymentOrder): PaymentOrderRow {
  return {
    id: order.id,
    profile_id: order.profileId,
    profile_name: order.profileName,
    email: order.email.trim().toLowerCase(),
    plan_id: order.planId,
    amount_fcfa: order.amountFcfa,
    method: order.method,
    sender_number: order.senderNumber,
    reference: order.reference,
    note: order.note ?? null,
    status: order.status,
    owner_note: order.ownerNote ?? null,
    created_at: order.createdAt,
    reviewed_at: order.reviewedAt ?? null,
  };
}

export function rowToPaymentOrder(row: PaymentOrderRow): PaymentOrder | null {
  const id = typeof row.id === 'string' ? row.id : '';
  const email = typeof row.email === 'string' ? row.email : '';
  const planId = row.plan_id;
  const method = row.method;
  if (!id || !email) return null;
  if (planId !== 'semaine' && planId !== 'mois' && planId !== 'an') return null;
  if (method !== 'airtel_money' && method !== 'moov_money' && method !== 'especes_agent') return null;
  const status: PaymentOrderStatus =
    row.status === 'valide' || row.status === 'refuse' ? row.status : 'en_attente';
  return {
    id,
    profileId: String(row.profile_id ?? ''),
    profileName: String(row.profile_name ?? ''),
    email: email.toLowerCase(),
    planId: planId as PremiumPlanId,
    amountFcfa: Number(row.amount_fcfa ?? 0),
    method,
    senderNumber: String(row.sender_number ?? ''),
    reference: String(row.reference ?? ''),
    note: row.note ? String(row.note) : undefined,
    status,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    reviewedAt: row.reviewed_at ? String(row.reviewed_at) : undefined,
    ownerNote: row.owner_note ? String(row.owner_note) : undefined,
  };
}

export async function savePaymentOrderToCloud(
  order: PaymentOrder
): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase non configuré.' };
  try {
    const { error } = await sb.from(TABLE).upsert(paymentOrderToRow(order));
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Erreur réseau Cloud.' };
  }
}

export async function fetchPaymentOrdersFromCloud(): Promise<{
  orders: PaymentOrder[];
  error?: string;
}> {
  const sb = getSupabaseClient();
  if (!sb) return { orders: [] };
  try {
    const { data, error } = await sb
      .from(TABLE)
      .select('*')
      .order('created_at', { ascending: false })
      .limit(300);
    if (error) return { orders: [], error: error.message };
    const orders = (data ?? [])
      .map((row) => rowToPaymentOrder(row as PaymentOrderRow))
      .filter((order): order is PaymentOrder => Boolean(order));
    return { orders };
  } catch (err) {
    return { orders: [], error: err instanceof Error ? err.message : 'Erreur réseau Cloud.' };
  }
}

export async function updatePaymentOrderInCloud(
  orderId: string,
  patch: { status: PaymentOrderStatus; ownerNote?: string; reviewedAt?: string }
): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase non configuré.' };
  try {
    const { error } = await sb
      .from(TABLE)
      .update({
        status: patch.status,
        owner_note: patch.ownerNote ?? null,
        reviewed_at: patch.reviewedAt ?? new Date().toISOString(),
      })
      .eq('id', orderId);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Erreur réseau Cloud.' };
  }
}

/** Fusionne les demandes locales et Cloud (la version Cloud la plus récente gagne). */
export function mergePaymentOrders(local: PaymentOrder[], cloud: PaymentOrder[]): PaymentOrder[] {
  const byId = new Map<string, PaymentOrder>();
  for (const order of local) byId.set(order.id, order);
  for (const order of cloud) {
    const existing = byId.get(order.id);
    if (!existing) {
      byId.set(order.id, order);
      continue;
    }
    const localReviewed = Boolean(existing.reviewedAt) && existing.status !== 'en_attente';
    const cloudReviewed = Boolean(order.reviewedAt) && order.status !== 'en_attente';
    if (cloudReviewed && !localReviewed) byId.set(order.id, order);
    else if (cloudReviewed === localReviewed) {
      const winner = (order.reviewedAt ?? order.createdAt) >= (existing.reviewedAt ?? existing.createdAt) ? order : existing;
      byId.set(order.id, winner);
    }
  }
  return Array.from(byId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Attribution Premium côté Cloud quand le profil n’existe pas sur l’appareil du propriétaire. */
export async function grantPremiumInCloud(
  email: string,
  premiumUntil: string,
  planId: PremiumPlanId
): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase non configuré.' };
  try {
    const { error } = await sb
      .from('user_profiles')
      .update({
        plan: 'premium',
        premium_until: premiumUntil,
        premium_plan: planId,
        premium_since: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('email', email.trim().toLowerCase());
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Erreur réseau Cloud.' };
  }
}
