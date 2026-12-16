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
  'erreur réseau',
  'erreur reseau',
  'fetch',
  'http 5',
  'http 4',
  'postgrest',
  'jwt',
  'rls',
  'row-level',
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
