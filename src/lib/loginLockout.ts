/**
 * v80.4 — Le verrouillage anti-bruteforce est **local** : il ne doit jamais
 * refuser un mot de passe que le serveur accepte.
 *
 * Défaut mesuré : `loginAccount` testait `lockoutUntil` **avant** toute
 * vérification. Un élève qui se trompait cinq fois (fautes de frappe) restait
 * bloqué cinq minutes — même en saisissant ensuite le bon mot de passe, même
 * alors que le serveur l'aurait accepté. C'était exactement l'écran « 5 échecs
 * détectés : compte temporairement verrouillé » rapporté, avec une issue
 * invisible autre que « attends ».
 *
 * Règle retenue :
 *   • Cloud joignable → la tentative passe : le serveur tranche (il limite
 *     lui-même le débit). Une authentification réussie remet le compteur à zéro.
 *   • Hors connexion → le verrou local s'applique, car il n'y a personne
 *     d'autre pour arbitrer ; le message dit combien de temps reste.
 */
export interface LockoutInput {
  /** Réglage « protection contre les attaques par force brute ». */
  enabled: boolean;
  /** Date ISO de fin de verrouillage, ou `null`. */
  lockoutUntil: string | null;
  /** Vrai si le Cloud peut répondre (réseau + accès autorisé). */
  cloudUsable: boolean;
  /** Instant de référence (injectable pour les tests). */
  now?: number;
  /**
   * v80.7 — version de l’application qui a écrit ce verrou. Un verrou écrit par
   * une version précédente est **périmé** : les règles de connexion ont changé
   * (v80.4, v80.7) et un compteur hérité ne doit plus peser sur l’élève.
   */
  lockVersion?: string | null;
  /** Version courante de l’application. */
  currentVersion?: string;
}

export interface LockoutDecision {
  /** Vrai si la tentative doit être refusée sans même vérifier le mot de passe. */
  blocked: boolean;
  /** Millisecondes restantes ; 0 si aucun verrou actif. */
  remainingMs: number;
  /** Minutes restantes, arrondies au-dessus ; 0 si aucun verrou actif. */
  remainingMinutes: number;
  /** Explication à afficher, ou `null` quand rien ne bloque. */
  message: string | null;
}

export function lockVersionStale(
  lockVersion: string | null | undefined,
  currentVersion: string | undefined
): boolean {
  if (!lockVersion || !currentVersion) return false;
  return lockVersion !== currentVersion;
}

export function evaluateLockout(input: LockoutInput): LockoutDecision {
  const none: LockoutDecision = { blocked: false, remainingMs: 0, remainingMinutes: 0, message: null };
  if (!input.enabled || !input.lockoutUntil) return none;

  // v80.7 — un verrou hérité d’une ancienne version ne s’applique plus.
  if (lockVersionStale(input.lockVersion, input.currentVersion)) return none;

  const until = new Date(input.lockoutUntil).getTime();
  if (!Number.isFinite(until)) return none;

  const now = input.now ?? Date.now();
  const remainingMs = until - now;
  if (remainingMs <= 0) return none;

  const remainingMinutes = Math.max(1, Math.ceil(remainingMs / 60_000));

  // Le serveur est l'autorité quand il est joignable : on ne bloque pas.
  if (input.cloudUsable) {
    return { blocked: false, remainingMs, remainingMinutes, message: null };
  }

  return {
    blocked: true,
    remainingMs,
    remainingMinutes,
    message:
      `Verrouillage anti-bruteforce actif (${remainingMinutes} min restante(s)) après trop d’échecs ` +
      'hors connexion. Reconnecte-toi à Internet : le serveur vérifiera ton mot de passe immédiatement.',
  };
}

/**
 * Valeur de `lockoutUntil` à conserver après un échec.
 *
 * Défaut corrigé au passage : un échec pendant un verrou actif écrivait
 * `lockoutUntil: null` (le compteur n'ayant pas atteint 5), ce qui **levait** le
 * verrou au lieu de le maintenir.
 */
export function nextLockoutUntil(input: {
  triggerLock: boolean;
  lockUntil: string | null;
  current: string | null;
  remainingMs: number;
}): string | null {
  if (input.triggerLock) return input.lockUntil;
  if (input.remainingMs > 0) return input.current;
  return null;
}
