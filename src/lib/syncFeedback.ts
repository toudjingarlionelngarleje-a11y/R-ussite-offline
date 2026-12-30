/**
 * v80.18 — « Ce genre de message ne doit pas être là en cas d'erreur. »
 *
 * Défaut mesuré (capture du 12 décembre 2026, écran d'accueil de l'application) :
 * deux bandeaux rouges empilés, contenant chacun
 * « Erreur de synchronisation Supabase : Erreur réseau Supabase. Tes données
 * restent sauvegardées sur cet appareil. »
 *
 * Trois fautes dans une seule phrase :
 *   1. **le nom du service et l'erreur brute** sont montrés à l'élève
 *      (« Supabase », « Erreur réseau Supabase ») — un détail technique ;
 *   2. **elle est répétée** : l'échec laissait la file de synchronisation pleine,
 *      donc l'effet de reprise relançait un envoi toutes les 1,5 s, et chaque
 *      échec ajoutait un bandeau ;
 *   3. **elle est alarmante** alors que rien n'est perdu : les données sont bien
 *      sur l'appareil, et la synchronisation reprendra seule.
 *
 * Règle désormais appliquée :
 *   • une synchronisation **automatique** ne parle jamais (son état est déjà
 *     affiché par la pastille « Sync ») ;
 *   • une synchronisation **demandée** par l'élève répond une phrase calme, sans
 *     nom de service ni message d'erreur ;
 *   • les reprises sont espacées (30 s → 10 min) au lieu de boucler ;
 *   • le détail technique reste disponible pour le diagnostic, jamais à l'écran.
 *
 * v80.33 — « Arranges ce problème, pourquoi le message s'affiche, trouve la cause
 * et élimines là sans supprimer les données sauvegardées. » (capture du
 * 30 décembre 2026, application installée : deux bandeaux rouges identiques
 * « Erreur de synchronisation Supabase : Erreur réseau Supabase… »)
 *
 * Mesure : cette phrase n'existe plus dans le code depuis la v80.18 — elle ne
 * peut donc sortir que d'une **version installée plus ancienne** (ou d'un
 * ancien paquet encore en cache). Deux garde-fous sont ajoutés ici pour que le
 * défaut ne puisse plus revenir, quelle que soit la version :
 *   • `safeToastText` : **aucun** message technique ne peut atteindre l'écran,
 *     même si un futur code le demande explicitement ;
 *   • `classifySyncFailure` : un échec **réseau** n'est plus une « erreur »
 *     (l'appareil est simplement en mauvaise connexion) — il redevient calme,
 *     silencieux et réessayé, tandis qu'un vrai refus serveur reste signalé.
 */

/** Déclencheur de la synchronisation : automatique ou demandée par l'élève. */
export type SyncTrigger = 'auto' | 'manual';

/** Phrase affichée quand une synchronisation demandée échoue. Aucun terme technique. */
export const SYNC_FAILURE_MESSAGE =
  'Synchronisation impossible pour le moment. Tes données restent enregistrées sur cet appareil : un nouvel essai se fera automatiquement.';

/** Phrase affichée quand une synchronisation demandée réussit. */
export const SYNC_SUCCESS_MESSAGE = 'Synchronisation terminée : tout est à jour.';

/** Phrase affichée quand l'élève demande une synchronisation hors connexion. */
export const SYNC_OFFLINE_MESSAGE =
  'Sans connexion pour le moment : tes données restent enregistrées sur cet appareil, et la synchronisation reprendra dès le retour du réseau.';

/** Paliers d'attente avant reprise automatique (5 tentatives, puis 10 min). */
export const SYNC_BACKOFF_MS = [30_000, 60_000, 120_000, 300_000, 600_000] as const;

/** Délai avant la prochaine tentative, selon le nombre d'échecs consécutifs. */
export function nextSyncDelayMs(failures: number): number {
  const index = Math.max(0, Math.min(SYNC_BACKOFF_MS.length - 1, Math.trunc(failures) - 1));
  if (!Number.isFinite(index)) return SYNC_BACKOFF_MS[0];
  return SYNC_BACKOFF_MS[Math.max(0, index)];
}

/** La reprise automatique est-elle autorisée maintenant ? */
export function canAttemptSync(input: {
  failures: number;
  lastFailureAt: number | null;
  now: number;
}): boolean {
  const failures = Math.max(0, Math.trunc(input.failures) || 0);
  if (failures === 0) return true;
  if (input.lastFailureAt === null) return true;
  const elapsed = input.now - input.lastFailureAt;
  if (!Number.isFinite(elapsed)) return true;
  return elapsed >= nextSyncDelayMs(failures);
}

/**
 * Texte à afficher (ou `null` pour ne rien afficher) selon le déclencheur.
 * Une synchronisation automatique est toujours silencieuse — c'est ce qui met
 * fin aux bandeaux empilés.
 */
export function syncOutcomeMessage(input: {
  trigger: SyncTrigger;
  ok: boolean;
  offline?: boolean;
}): string | null {
  if (input.trigger === 'auto') return null;
  if (input.offline) return SYNC_OFFLINE_MESSAGE;
  return input.ok ? SYNC_SUCCESS_MESSAGE : SYNC_FAILURE_MESSAGE;
}

/** Termes qui ne doivent jamais apparaître dans un message destiné à l'élève. */
export const TECHNICAL_SYNC_TERMS = [
  'supabase',
  'failed to fetch',
  'typeerror',
  'networkerror',
  'network request failed',
  'net::err',
  'err_internet',
  'err_name_not_resolved',
  'erreur réseau',
  'erreur reseau',
  'erreur cloud',
  'fetch',
  'http 5',
  'http 4',
  'postgrest',
  'jwt',
  'rls',
  'row-level',
  'service key',
  'anon key',
];

/**
 * Vrai si le texte contient un détail technique : garde-fou utilisé par les
 * tests, et par le contexte avant d'afficher quoi que ce soit.
 */
export function containsTechnicalDetail(text: string): boolean {
  const value = (text ?? '').toLowerCase();
  return TECHNICAL_SYNC_TERMS.some((term) => value.includes(term));
}

/** Message sûr : on ne laisse jamais passer un texte technique à l'écran. */
export function safeSyncMessage(text: string | null): string | null {
  if (!text) return null;
  return containsTechnicalDetail(text) ? SYNC_FAILURE_MESSAGE : text;
}

/**
 * v80.33 — Phrase de remplacement pour **tout** bandeau qui contiendrait un
 * détail technique, y compris hors synchronisation. Elle rassure sur le seul
 * point qui compte : rien n'est perdu.
 */
export const TOAST_GUARD_MESSAGE =
  'Action impossible pour le moment. Tes données restent enregistrées sur cet appareil : un nouvel essai se fera automatiquement.';

/**
 * v80.33 — Dernier filtre avant l'écran. `notify` passe **tous** ses textes par
 * ici : un message technique est remplacé par une phrase calme, jamais affiché.
 * La phrase d'origine reste disponible pour le diagnostic (journal), pas pour
 * l'élève.
 */
export function safeToastText(text: string): string {
  const value = (text ?? '').trim();
  if (!value) return value;
  return containsTechnicalDetail(value) ? TOAST_GUARD_MESSAGE : value;
}

/** Forme comparable d'un message : deux bandeaux identiques n'en font qu'un. */
export function toastDedupeKey(text: string): string {
  return (text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!…!?]+$/g, '')
    .trim();
}

/**
 * v80.33 — Nature d'un échec de synchronisation.
 *
 * `network` : l'appareil n'a pas pu joindre le serveur (connexion faible,
 * onglet suspendu, reprise du téléphone). Ce n'est **pas** une erreur de
 * l'application : rien à signaler à l'élève, les données restent sur l'appareil
 * et la tentative repart plus tard.
 * `auth` : refus d'identité (jeton absent, expiré, droits) — à réessayer après
 * rafraîchissement, sans alerter non plus.
 * `other` : le reste (contrainte, quota, panne serveur) — signalé calmement.
 */
export type SyncFailureKind = 'network' | 'auth' | 'other';

const NETWORK_MARKERS = [
  'failed to fetch',
  'networkerror',
  'network request failed',
  'net::err',
  'err_internet',
  'err_name_not_resolved',
  'erreur réseau',
  'erreur reseau',
  'network error',
  'network unreachable',
  'load failed',
  'timeout',
  'timed out',
  'aborted',
  'abort',
  'offline',
];

const AUTH_MARKERS = ['jwt', 'token', 'permission denied', 'row-level security', '42501', '401', '403'];

export function classifySyncFailure(message: string | null | undefined): SyncFailureKind {
  const value = (message ?? '').toLowerCase();
  if (!value) return 'network';
  if (NETWORK_MARKERS.some((marker) => value.includes(marker))) return 'network';
  if (AUTH_MARKERS.some((marker) => value.includes(marker))) return 'auth';
  return 'other';
}

/** Vrai si l'échec est purement réseau : il ne doit ni alarmer, ni bloquer. */
export function isNetworkFailure(message: string | null | undefined): boolean {
  return classifySyncFailure(message) === 'network';
}

/**
 * v80.33 — Un échec réseau mérite-t-il un nouvel essai immédiat ?
 * Oui, une fois : un téléphone qui sort de veille échoue souvent au premier
 * appel puis réussit au second. Au-delà, on laisse la reprise espacée faire son
 * travail (30 s → 10 min) sans marteler le réseau.
 */
export function shouldRetrySyncNow(kind: SyncFailureKind, attempt: number): boolean {
  return kind === 'network' && attempt < 1;
}

/**
 * v80.33 — Rejoue **une fois** une opération qui a échoué pour une raison
 * réseau, puis rend le dernier résultat tel quel. Aucune écriture n'est
 * annulée entre les deux essais : c'est l'appelant qui décide de ce qu'il
 * garde (ici, la file de synchronisation reste intacte).
 */
export async function withNetworkRetry<T extends { ok: boolean; errorMessage?: string }>(
  run: () => Promise<T>,
  options?: { delayMs?: number }
): Promise<T> {
  const delayMs = options?.delayMs ?? 900;
  let attempt = 0;
  let result = await run();
  while (!result.ok && shouldRetrySyncNow(classifySyncFailure(result.errorMessage), attempt)) {
    attempt += 1;
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
    result = await run();
  }
  return result;
}
