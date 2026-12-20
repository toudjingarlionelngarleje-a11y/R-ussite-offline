/**
 * v80.28 — Reprise d'inscription : le mot de passe d'un compte neuf reste
 * **en mémoire vive**, le temps que Supabase le confirme.
 *
 * Le défaut mesuré (v80.27) : `createCloudAccount` — la création de l'identité
 * Supabase, celle qui ouvre la session et sans laquelle la RLS refuse
 * l'écriture de la fiche — n'était appelée qu'à l'instant de l'inscription.
 * Un compte créé hors connexion (ou pendant que Supabase ne répondait pas)
 * n'avait donc **jamais** d'identité Cloud : la reprise automatique réessayait
 * ensuite d'écrire la fiche, ce que la politique `user_profiles_own_insert`
 * (`owner_uid = auth.uid()`) refusait indéfiniment. Le compte restait sur
 * l'appareil, contrairement à la promesse « enregistrement automatique dès le
 * retour d'Internet ».
 *
 * Il manquait une seule chose pour finir la chaîne : le mot de passe. Il n'est
 * ni récupérable (l'application ne garde qu'une empreinte PBKDF2) ni
 * redemandable sans interrompre l'élève. D'où ce registre **volontairement
 * volatil** :
 *
 *  - il vit dans une `Map` JavaScript, donc uniquement en mémoire vive ;
 *  - **rien n'est écrit** dans `localStorage`, `sessionStorage`, IndexedDB ni
 *    dans l'état persisté de l'application (aucun import de ces API ici) ;
 *  - une entrée disparaît dès que Supabase a confirmé le compte
 *    (`forgetRegistration`) ;
 *  - tout disparaît à la fermeture de l'application : au pire, le compte reste
 *    local et l'écran de synchronisation le dit, comme avant.
 */

export interface PendingRegistration {
  /** Adresse normalisée (minuscules, sans espaces) : clé du registre. */
  email: string;
  /** Mot de passe saisi à l'inscription — en mémoire vive seulement. */
  password: string;
  /** Identifiant local du profil au moment de l'inscription. */
  profileId: string;
  name: string;
  createdAt: string;
  attempts: number;
  lastAttemptAt?: string;
  lastError?: string;
}

/** Au-delà, on garde les inscriptions les plus récentes (un appareil partagé). */
export const MAX_PENDING_REGISTRATIONS = 8;

const registry = new Map<string, PendingRegistration>();

export function normalizeRegistrationEmail(email: string): string {
  return (email ?? '').trim().toLowerCase();
}

/**
 * Retient une inscription en cours. Un même compte retenu deux fois est mis à
 * jour, jamais dupliqué.
 */
export function rememberRegistration(input: {
  email: string;
  password: string;
  profileId: string;
  name?: string;
  now?: string;
}): PendingRegistration | null {
  const email = normalizeRegistrationEmail(input.email);
  if (!email || !email.includes('@')) return null;
  // Sans mot de passe, la reprise ne peut pas créer l'identité Cloud : inutile
  // de garder une entrée qui ne servira à rien.
  if (!input.password) return null;

  const now = input.now ?? new Date().toISOString();
  const previous = registry.get(email);
  const entry: PendingRegistration = {
    email,
    password: input.password,
    profileId: input.profileId || previous?.profileId || '',
    name: input.name || previous?.name || email,
    createdAt: previous?.createdAt ?? now,
    attempts: previous?.attempts ?? 0,
    lastAttemptAt: previous?.lastAttemptAt,
    lastError: previous?.lastError,
  };
  registry.delete(email);
  registry.set(email, entry);
  while (registry.size > MAX_PENDING_REGISTRATIONS) {
    const oldest = registry.keys().next().value;
    if (oldest === undefined) break;
    registry.delete(oldest);
  }
  return entry;
}

/** Inscriptions encore à confirmer dans Supabase, de la plus ancienne à la plus récente. */
export function listPendingRegistrations(): PendingRegistration[] {
  return Array.from(registry.values());
}

export function countPendingRegistrations(): number {
  return registry.size;
}

export function getPendingRegistration(email: string): PendingRegistration | undefined {
  return registry.get(normalizeRegistrationEmail(email));
}

/** Appelée quand Supabase a réellement confirmé le compte. */
export function forgetRegistration(email: string): boolean {
  return registry.delete(normalizeRegistrationEmail(email));
}

/** Trace un essai : sert au diagnostic, jamais affiché tel quel à l'élève. */
export function noteRegistrationAttempt(email: string, error?: string, now?: string): void {
  const key = normalizeRegistrationEmail(email);
  const entry = registry.get(key);
  if (!entry) return;
  registry.set(key, {
    ...entry,
    attempts: entry.attempts + 1,
    lastAttemptAt: now ?? new Date().toISOString(),
    lastError: error ? error.slice(0, 200) : undefined,
  });
}

/** Vide le registre (tests, ou déconnexion complète de l'appareil). */
export function clearPendingRegistrations(): void {
  registry.clear();
}

/**
 * Vrai si un message d'erreur indique que le mot de passe retenu ne peut pas
 * ouvrir de session (compte déjà existant avec un autre mot de passe, 2FA…).
 * Dans ce cas il est inutile de réessayer indéfiniment : l'élève se connecte.
 */
export function isUnrecoverableRegistrationError(error?: string | null): boolean {
  const raw = (error ?? '').toLowerCase();
  if (!raw) return false;
  return (
    raw.includes('already registered') ||
    raw.includes('user already exists') ||
    raw.includes('invalid login credentials') ||
    raw.includes('email not confirmed')
  );
}
