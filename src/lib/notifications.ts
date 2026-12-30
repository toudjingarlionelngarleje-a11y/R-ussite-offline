// v80.34 — `import type` : ces symboles sont uniquement des types (l'import est
// retiré du JavaScript produit, et le module reste testable en isolation).
import type {
  AppNotification,
  NotificationAction,
  NotificationAudience,
  NotificationKind,
  PaymentOrder,
  SessionRecord,
  UserProfile,
} from '../types';

/**
 * v48.0 — Centre de notifications : rappels de série, alertes Propriétaire.
 *
 * Deux publics distincts :
 *  • l’élève reçoit des rappels de **série de travail** (streak) : démarrage de
 *    série, série en danger, paliers atteints (3, 7, 14, 30, 50, 100 jours) ;
 *  • le **propriétaire** reçoit une alerte pour chaque inscription et pour
 *    chaque paiement Premium (demande reçue, paiement validé, paiement refusé).
 *
 * Toutes les fonctions de ce module sont pures et déterministes : les
 * identifiants sont dérivés de la donnée source, ce qui garantit qu’une même
 * alerte n’est jamais créée deux fois, même après un rechargement ou une
 * synchronisation Cloud.
 */

export type { AppNotification, NotificationAction, NotificationAudience, NotificationKind };

export const STREAK_MILESTONES = [3, 7, 14, 30, 50, 100] as const;

export const MAX_STORED_NOTIFICATIONS = 240;

/** Clé de jour locale (AAAA-MM-JJ), sans dépendance à la timezone serveur. */
export function dateKey(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function dayOffset(key: string, offset: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, (m ?? 1) - 1, d ?? 1);
  date.setDate(date.getDate() + offset);
  return dateKey(date);
}

/** Jours distincts où l’élève a réellement travaillé (session terminée). */
export function studiedDays(sessions: SessionRecord[]): Set<string> {
  const days = new Set<string>();
  for (const session of sessions) {
    const raw = session.completedAt || session.startedAt;
    if (!raw) continue;
    const key = dateKey(raw);
    if (key) days.add(key);
  }
  return days;
}

/**
 * Série courante : nombre de jours consécutifs travaillés en terminant
 * aujourd’hui ou hier (une série reste vivante tant que la veille est acquise).
 */
export function computeStreak(sessions: SessionRecord[], now: Date = new Date()): number {
  const days = studiedDays(sessions);
  if (days.size === 0) return 0;
  const today = dateKey(now);
  const yesterday = dayOffset(today, -1);
  let cursor = days.has(today) ? today : days.has(yesterday) ? yesterday : '';
  if (!cursor) return 0;
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor = dayOffset(cursor, -1);
  }
  return streak;
}

export function hasStudiedToday(sessions: SessionRecord[], now: Date = new Date()): boolean {
  return studiedDays(sessions).has(dateKey(now));
}

export function nextMilestone(streak: number): number {
  return STREAK_MILESTONES.find((m) => m > streak) ?? Math.ceil((streak + 1) / 50) * 50;
}

/**
 * Rappels de série pour un élève donné.
 * Trois intentions : démarrer, sauver une série en cours, fêter un palier.
 */
export function buildStreakNotifications(params: {
  profileId: string;
  sessions: SessionRecord[];
  now?: Date;
}): AppNotification[] {
  const { profileId, sessions } = params;
  const now = params.now ?? new Date();
  const today = dateKey(now);
  const createdAt = now.toISOString();
  const streak = computeStreak(sessions, now);
  const studied = hasStudiedToday(sessions, now);
  const out: AppNotification[] = [];

  if (!profileId) return out;

  if (studied) {
    if ((STREAK_MILESTONES as readonly number[]).includes(streak)) {
      out.push({
        id: `n-streak-${profileId}-${today}-win-${streak}`,
        kind: 'streak-win',
        audience: 'user',
        profileId,
        emoji: streak >= 30 ? '🏆' : streak >= 7 ? '🎉' : '🔥',
        title: `Série de ${streak} jours atteinte !`,
        body:
          streak >= 30
            ? `${streak} jours d’affilée : ta régularité est devenue une force. Garde le rythme jusqu’à l’examen.`
            : `${streak} jours consécutifs de travail. Reviens demain pour ne pas casser la série — 10 minutes suffisent.`,
        createdAt,
        readAt: null,
        action: { screen: 'dashboard', label: 'Voir ma série' },
      });
    }
    return out;
  }

  if (streak > 0) {
    out.push({
      id: `n-streak-${profileId}-${today}-risk`,
      kind: 'streak-risk',
      audience: 'user',
      profileId,
      emoji: '⏳',
      title: `Ta série de ${streak} jour${streak > 1 ? 's' : ''} est en danger`,
      body: `Tu n’as pas encore travaillé aujourd’hui. Une session de 10 minutes suffit pour garder ta série et progresser vers ${nextMilestone(streak)} jours.`,
      createdAt,
      readAt: null,
      action: { screen: 'training', label: 'Sauver ma série' },
    });
    return out;
  }

  out.push({
    id: `n-streak-${profileId}-${today}-start`,
    kind: 'streak-start',
    audience: 'user',
    profileId,
    emoji: '🚀',
    title: 'Lance ta première série de la journée',
    body: 'Dix minutes de QCM ou une flashcard suffisent pour démarrer une série. Les séries se construisent jour après jour, sans pression.',
    createdAt,
    readAt: null,
    action: { screen: 'training', label: 'Commencer 10 min' },
  });
  return out;
}

const CATEGORY_LABEL: Record<string, string> = {
  lyceen: 'Lycéen',
  etudiant: 'Étudiant',
  concours: 'Concours administratif',
  grandes_ecoles: 'Grandes écoles',
  certification: 'Certification professionnelle',
  reconversion: 'Reconversion',
  enseignant: 'Enseignant',
  etablissement: 'Établissement',
};

const METHOD_LABEL: Record<string, string> = {
  airtel_money: 'Airtel Money',
  moov_money: 'Moov Money',
  especes_agent: 'Espèces (agent agréé)',
  airtel: 'Airtel Money',
  moov: 'Moov Money',
  especes: 'Espèces (agent agréé)',
};

const PLAN_LABEL: Record<string, string> = {
  semaine: '1 semaine',
  mois: '1 mois',
  an: '1 an',
};

export function formatFcfaShort(amount: number): string {
  return `${new Intl.NumberFormat('fr-FR').format(Math.max(0, Math.round(amount)))} FCFA`;
}

/** Alerte propriétaire à chaque nouvelle inscription (hors comptes propriétaires). */
export function buildOwnerSignupNotifications(profiles: UserProfile[]): AppNotification[] {
  const out: AppNotification[] = [];
  for (const profile of profiles) {
    if (!profile?.id || profile.role === 'owner') continue;
    const created = profile.createdAt || new Date().toISOString();
    const plan = profile.plan === 'premium' ? 'Premium' : 'Gratuit';
    out.push({
      id: `n-owner-signup-${profile.id}`,
      kind: 'owner-signup',
      audience: 'owner',
      profileId: null,
      emoji: '🆕',
      title: `Nouvelle inscription : ${profile.name || profile.email}`,
      body: `${profile.email} · ${CATEGORY_LABEL[profile.category] ?? profile.category}${
        profile.country ? ` · ${profile.country}` : ''
      } · compte ${plan}.`,
      createdAt: created,
      readAt: null,
      action: { screen: 'owner-hub', label: 'Ouvrir la console' },
    });
  }
  return out;
}

/** Alertes propriétaire sur les paiements Premium (demande, validation, refus). */
export function buildOwnerPaymentNotifications(orders: PaymentOrder[]): AppNotification[] {
  const out: AppNotification[] = [];
  for (const order of orders) {
    if (!order?.id) continue;
    const method = METHOD_LABEL[order.method] ?? order.method;
    const plan = PLAN_LABEL[order.planId] ?? order.planId;
    if (order.status === 'valide') {
      out.push({
        id: `n-owner-pay-${order.id}-paid`,
        kind: 'owner-payment-paid',
        audience: 'owner',
        profileId: null,
        emoji: '💰',
        title: `Paiement encaissé : ${formatFcfaShort(order.amountFcfa)}`,
        body: `${order.profileName || order.email} a payé ${formatFcfaShort(order.amountFcfa)} (${method}, plan ${plan}) — référence ${order.reference}. Premium activé.`,
        createdAt: order.reviewedAt ?? order.createdAt,
        amountFcfa: order.amountFcfa,
        readAt: null,
        action: { screen: 'owner-hub', label: 'Voir le paiement' },
      });
    } else if (order.status === 'refuse') {
      out.push({
        id: `n-owner-pay-${order.id}-refused`,
        kind: 'owner-payment-refused',
        audience: 'owner',
        profileId: null,
        emoji: '🚫',
        title: `Paiement refusé : ${formatFcfaShort(order.amountFcfa)}`,
        body: `${order.profileName || order.email} — ${method}, référence ${order.reference}.`,
        createdAt: order.reviewedAt ?? order.createdAt,
        amountFcfa: order.amountFcfa,
        readAt: null,
        action: { screen: 'owner-hub', label: 'Voir la demande' },
      });
    } else {
      out.push({
        id: `n-owner-pay-${order.id}-request`,
        kind: 'owner-payment-request',
        audience: 'owner',
        profileId: null,
        emoji: '🔔',
        title: `Nouvelle demande Premium : ${formatFcfaShort(order.amountFcfa)}`,
        body: `${order.profileName || order.email} déclare un paiement ${method} (plan ${plan}), référence ${order.reference}. À vérifier puis valider.`,
        createdAt: order.createdAt,
        amountFcfa: order.amountFcfa,
        readAt: null,
        action: { screen: 'owner-hub', label: 'Vérifier maintenant' },
      });
    }
  }
  return out;
}

/** Fusionne sans doublon (identifiant = clé), conserve l’état de lecture, plafonne. */
export function mergeNotifications(
  existing: AppNotification[] = [],
  incoming: AppNotification[] = []
): AppNotification[] {
  const byId = new Map<string, AppNotification>();
  for (const n of existing) {
    if (n?.id) byId.set(n.id, n);
  }
  for (const n of incoming) {
    if (!n?.id) continue;
    const previous = byId.get(n.id);
    byId.set(n.id, previous ? { ...n, readAt: previous.readAt ?? n.readAt ?? null } : n);
  }
  return [...byId.values()]
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))
    .slice(0, MAX_STORED_NOTIFICATIONS);
}

/** Notifications visibles pour un public (et un profil pour l’élève). */
export function visibleNotifications(
  notifications: AppNotification[] = [],
  audience: NotificationAudience,
  profileId: string | null
): AppNotification[] {
  return notifications.filter((n) =>
    n.audience === 'owner' ? audience === 'owner' : audience === 'user' && n.profileId === profileId
  );
}

export function unreadCount(notifications: AppNotification[] = []): number {
  return notifications.filter((n) => !n.readAt).length;
}

export function markRead(notifications: AppNotification[], id: string, at = new Date().toISOString()): AppNotification[] {
  return notifications.map((n) => (n.id === id ? { ...n, readAt: n.readAt ?? at } : n));
}

export function markAllRead(
  notifications: AppNotification[],
  audience: NotificationAudience,
  profileId: string | null,
  at = new Date().toISOString()
): AppNotification[] {
  const targets = new Set(
    visibleNotifications(notifications, audience, profileId).map((n) => n.id)
  );
  return notifications.map((n) => (targets.has(n.id) ? { ...n, readAt: n.readAt ?? at } : n));
}

export function clearFor(
  notifications: AppNotification[],
  audience: NotificationAudience,
  profileId: string | null
): AppNotification[] {
  const targets = new Set(
    visibleNotifications(notifications, audience, profileId).map((n) => n.id)
  );
  return notifications.filter((n) => !targets.has(n.id));
}

/** Texte court « il y a … » pour l’interface. */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Math.max(0, now.getTime() - then);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'hier';
  if (days < 30) return `il y a ${days} j`;
  const months = Math.floor(days / 30);
  return `il y a ${months} mois`;
}
