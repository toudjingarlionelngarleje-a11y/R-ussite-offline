import { UserProfile } from '../types';

/**
 * v41.0 — Registre local des sauvegardes de comptes dans le Cloud.
 *
 * Chaque compte créé sur l’appareil reçoit une entrée persistante (localStorage) qui
 * mémorise s’il est réellement présent dans le Cloud, combien de tentatives ont été
 * faites et quand réessayer. Ce registre rend la sauvegarde des comptes :
 *  - **automatique** : un compte jamais confirmé est repris à chaque retour en ligne ;
 *  - **vérifiable** : l’écran de synchronisation affiche l’état réel compte par compte ;
 *  - **résiliente** : les échecs réseau sont réessayés avec un délai progressif.
 */

export const CLOUD_ACCOUNT_LEDGER_KEY = 'reussite-offline-cloud-accounts-v1';
const MAX_ENTRIES = 400;
const MAX_ATTEMPTS_KEPT = 99;
const MAX_RETRY_DELAY_MS = 120_000;

export type CloudAccountStatus = 'pending' | 'synced' | 'error';

/** v80.27 — état de la copie du compte dans Turso. */
export type TursoAccountStatus = 'pending' | 'saved' | 'error';

export interface TursoAccountEntry {
  status: TursoAccountStatus;
  attempts: number;
  /** Empreinte du contenu déjà écrit : identique = rien à renvoyer. */
  signature?: string;
  lastAttemptAt?: string;
  lastSavedAt?: string;
  lastError?: string;
  /** Horodatage ISO avant lequel il est inutile de réessayer. */
  nextRetryAt?: string;
}

export interface CloudAccountEntry {
  /** Email normalisé (minuscules, sans espaces) : clé unique du registre. */
  email: string;
  /** Identifiant local du profil au moment de l’enregistrement. */
  localId: string;
  /** Identifiant canonique renvoyé par le Cloud (si différent du local). */
  cloudId?: string;
  name: string;
  status: CloudAccountStatus;
  attempts: number;
  createdAt: string;
  lastAttemptAt?: string;
  lastSavedAt?: string;
  lastError?: string;
  /** Horodatage ISO avant lequel il est inutile de réessayer. */
  nextRetryAt?: string;
  /**
   * v64.0 — empreinte du contenu du compte au dernier envoi réussi.
   * Tant qu’elle ne change pas, inutile de renvoyer ; dès qu’elle change
   * (progression, profil, plan…), le compte repart au Cloud.
   */
  signature?: string;
  /**
   * v80.27 — copie du compte dans Turso : `undefined` = jamais tentée (donc à
   * faire), `saved` = confirmée, `error` = nouvel essai différé.
   */
  turso?: TursoAccountEntry;
  /**
   * v80.29 — fiche écrite dans Supabase **sans session** (compte créé hors
   * ligne), avant même que l'identité Cloud existe. La fiche sera complétée à
   * la première connexion de l'élève, qui crée l'identité et rattache la ligne.
   */
  provisionedAt?: string;
}

export interface CloudAccountReport {
  /** Nombre de comptes présents sur l’appareil. */
  totalAccounts: number;
  /** Comptes confirmés dans le Cloud (lecture de vérification réussie). */
  savedInCloud: number;
  /** Comptes jamais confirmés, en attente de réseau ou de nouvel essai. */
  pending: number;
  /** Comptes dont la dernière tentative a échoué. */
  failed: number;
  /** v80.27 — comptes déjà écrits dans Turso. */
  savedInTurso: number;
  /** v80.27 — comptes dont la copie Turso reste à faire. */
  tursoPending: number;
  /** v80.29 — fiches écrites sans session (identité Cloud encore à créer). */
  provisionedOnly: number;
  lastSavedAt?: string;
  entries: CloudAccountEntry[];
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function normalizeAccountEmail(email: string): string {
  return (email ?? '').trim().toLowerCase();
}

export function computeRetryDelayMs(attempts: number): number {
  const safe = Math.max(0, Math.min(MAX_ATTEMPTS_KEPT, Math.floor(attempts)));
  return Math.min(MAX_RETRY_DELAY_MS, 2_000 * 2 ** Math.min(safe, 6));
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage) return storage;
  if (typeof localStorage !== 'undefined') return localStorage;
  return null;
}

/** v80.27 — relit l'état Turso d'une entrée sans jamais inventer de valeur. */
export function sanitizeTursoState(raw: unknown): TursoAccountEntry | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const value = raw as Record<string, unknown>;
  const status: TursoAccountStatus =
    value.status === 'saved' || value.status === 'error' ? value.status : 'pending';
  return {
    status,
    attempts: Number.isFinite(Number(value.attempts)) ? Math.max(0, Number(value.attempts)) : 0,
    signature: typeof value.signature === 'string' && value.signature ? value.signature : undefined,
    lastAttemptAt: typeof value.lastAttemptAt === 'string' ? value.lastAttemptAt : undefined,
    lastSavedAt: typeof value.lastSavedAt === 'string' ? value.lastSavedAt : undefined,
    lastError: typeof value.lastError === 'string' ? value.lastError.slice(0, 200) : undefined,
    nextRetryAt: typeof value.nextRetryAt === 'string' ? value.nextRetryAt : undefined,
  };
}

function sanitizeEntry(raw: unknown): CloudAccountEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const email = typeof value.email === 'string' ? normalizeAccountEmail(value.email) : '';
  if (!email || !email.includes('@')) return null;
  const status: CloudAccountStatus =
    value.status === 'synced' || value.status === 'error' ? value.status : 'pending';
  return {
    email,
    localId: typeof value.localId === 'string' && value.localId ? value.localId : `profile-${email}`,
    cloudId: typeof value.cloudId === 'string' && value.cloudId ? value.cloudId : undefined,
    name: typeof value.name === 'string' && value.name ? value.name : email,
    status,
    attempts: Number.isFinite(Number(value.attempts)) ? Math.max(0, Number(value.attempts)) : 0,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : new Date().toISOString(),
    lastAttemptAt: typeof value.lastAttemptAt === 'string' ? value.lastAttemptAt : undefined,
    lastSavedAt: typeof value.lastSavedAt === 'string' ? value.lastSavedAt : undefined,
    lastError: typeof value.lastError === 'string' ? value.lastError.slice(0, 200) : undefined,
    nextRetryAt: typeof value.nextRetryAt === 'string' ? value.nextRetryAt : undefined,
    signature: typeof value.signature === 'string' && value.signature ? value.signature : undefined,
    turso: sanitizeTursoState(value.turso),
    provisionedAt: typeof value.provisionedAt === 'string' ? value.provisionedAt : undefined,
  };
}

export function readCloudAccountLedger(storage?: StorageLike | null): CloudAccountEntry[] {
  const store = resolveStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(CLOUD_ACCOUNT_LEDGER_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const byEmail = new Map<string, CloudAccountEntry>();
    parsed.forEach((item) => {
      const entry = sanitizeEntry(item);
      if (!entry) return;
      const previous = byEmail.get(entry.email);
      // Une entrée confirmée prime sur une entrée en attente ou en erreur.
      if (!previous || (previous.status !== 'synced' && entry.status === 'synced')) {
        byEmail.set(entry.email, entry);
      }
    });
    return Array.from(byEmail.values()).slice(0, MAX_ENTRIES);
  } catch {
    return [];
  }
}

export function writeCloudAccountLedger(entries: CloudAccountEntry[], storage?: StorageLike | null): CloudAccountEntry[] {
  const store = resolveStorage(storage);
  const clean = entries.slice(0, MAX_ENTRIES);
  if (!store) return clean;
  try {
    store.setItem(CLOUD_ACCOUNT_LEDGER_KEY, JSON.stringify(clean));
  } catch {
    // Quota ou mode privé : le registre en mémoire reste utilisable pour la session.
  }
  return clean;
}

/**
 * Crée les entrées manquantes et met à jour le nom des comptes déjà suivis.
 *
 * v64.0 — quand `signatures` est fourni (empreinte par e-mail), un compte dont
 * le contenu a changé repasse en « à sauvegarder », **même s’il était déjà
 * confirmé** : la sauvegarde Cloud devient continue pour chaque compte.
 */
export function upsertProfilesIntoLedger(
  entries: CloudAccountEntry[],
  profiles: UserProfile[],
  now: string = new Date().toISOString(),
  signatures?: Record<string, string>
): CloudAccountEntry[] {
  const byEmail = new Map(entries.map((entry) => [entry.email, entry]));
  profiles.forEach((profile) => {
    const email = normalizeAccountEmail(profile.email);
    if (!email) return;
    const signature = signatures?.[email];
    const previous = byEmail.get(email);
    if (previous) {
      const changed = Boolean(signature) && previous.signature !== signature;
      byEmail.set(email, {
        ...previous,
        name: profile.name || previous.name,
        localId: profile.id || previous.localId,
        ...(signature ? { signature } : {}),
        ...(changed
          ? { status: 'pending' as CloudAccountStatus, nextRetryAt: undefined }
          : {}),
      });
      return;
    }
    byEmail.set(email, {
      email,
      localId: profile.id,
      name: profile.name || email,
      status: 'pending',
      attempts: 0,
      createdAt: now,
      ...(signature ? { signature } : {}),
    });
  });
  return Array.from(byEmail.values()).slice(0, MAX_ENTRIES);
}

export function markAccountAttempt(entries: CloudAccountEntry[], email: string, now: string): CloudAccountEntry[] {
  const target = normalizeAccountEmail(email);
  return entries.map((entry) =>
    entry.email === target
      ? { ...entry, attempts: Math.min(MAX_ATTEMPTS_KEPT, entry.attempts + 1), lastAttemptAt: now, status: 'pending' as CloudAccountStatus }
      : entry
  );
}

export function markAccountSaved(
  entries: CloudAccountEntry[],
  email: string,
  cloudId: string | undefined,
  now: string
): CloudAccountEntry[] {
  const target = normalizeAccountEmail(email);
  return entries.map((entry) =>
    entry.email === target
      ? {
          ...entry,
          status: 'synced' as CloudAccountStatus,
          cloudId: cloudId ?? entry.cloudId,
          lastSavedAt: now,
          lastError: undefined,
          nextRetryAt: undefined,
          // v80.29 — une sauvegarde complète signifie que l'identité existe :
          // le marqueur « fiche seule » n'a plus lieu d'être.
          provisionedAt: undefined,
        }
      : entry
  );
}

export function markAccountFailure(
  entries: CloudAccountEntry[],
  email: string,
  error: string,
  now: string
): CloudAccountEntry[] {
  const target = normalizeAccountEmail(email);
  return entries.map((entry) => {
    if (entry.email !== target) return entry;
    const attempts = Math.min(MAX_ATTEMPTS_KEPT, entry.attempts + 1);
    return {
      ...entry,
      status: 'error' as CloudAccountStatus,
      attempts,
      lastAttemptAt: now,
      lastError: error.slice(0, 200),
      nextRetryAt: new Date(new Date(now).getTime() + computeRetryDelayMs(attempts)).toISOString(),
    };
  });
}

// ——— v80.27 — COPIE AUTOMATIQUE DES COMPTES DANS TURSO ———————————

function withTurso(
  entries: CloudAccountEntry[],
  email: string,
  update: (current: TursoAccountEntry) => TursoAccountEntry
): CloudAccountEntry[] {
  const target = normalizeAccountEmail(email);
  return entries.map((entry) => {
    if (entry.email !== target) return entry;
    const current: TursoAccountEntry = entry.turso ?? { status: 'pending', attempts: 0 };
    return { ...entry, turso: update(current) };
  });
}

export function markTursoAttempt(entries: CloudAccountEntry[], email: string, now: string): CloudAccountEntry[] {
  return withTurso(entries, email, (current) => ({
    ...current,
    status: 'pending',
    attempts: Math.min(MAX_ATTEMPTS_KEPT, current.attempts + 1),
    lastAttemptAt: now,
  }));
}

export function markTursoSaved(
  entries: CloudAccountEntry[],
  email: string,
  now: string,
  signature?: string
): CloudAccountEntry[] {
  return withTurso(entries, email, (current) => ({
    ...current,
    status: 'saved',
    lastSavedAt: now,
    lastAttemptAt: now,
    lastError: undefined,
    nextRetryAt: undefined,
    ...(signature ? { signature } : {}),
  }));
}

export function markTursoFailure(
  entries: CloudAccountEntry[],
  email: string,
  error: string,
  now: string
): CloudAccountEntry[] {
  return withTurso(entries, email, (current) => {
    const attempts = Math.min(MAX_ATTEMPTS_KEPT, current.attempts + 1);
    return {
      ...current,
      status: 'error',
      attempts,
      lastAttemptAt: now,
      lastError: error.slice(0, 200),
      nextRetryAt: new Date(new Date(now).getTime() + computeRetryDelayMs(attempts)).toISOString(),
    };
  });
}

/**
 * v80.29 — la fiche vient d'être écrite **sans session** dans Supabase.
 *
 * Le compte est donc réellement sauvegardé (il ne reste que l'identité Cloud,
 * créée à la première connexion de l'élève). On le marque `synced` pour que la
 * boucle de sauvegarde ne réessaie pas indéfiniment une écriture impossible
 * sans session, et on garde `provisionedAt` pour le dire honnêtement à l'écran.
 */
export function markAccountProvisioned(
  entries: CloudAccountEntry[],
  email: string,
  now: string,
  cloudId?: string
): CloudAccountEntry[] {
  const target = normalizeAccountEmail(email);
  return entries.map((entry) =>
    entry.email === target
      ? {
          ...entry,
          status: 'synced' as CloudAccountStatus,
          cloudId: cloudId ?? entry.cloudId,
          lastSavedAt: now,
          lastAttemptAt: now,
          lastError: undefined,
          nextRetryAt: undefined,
          provisionedAt: now,
        }
      : entry
  );
}

/** Vrai si la fiche a été écrite sans session (identité Cloud à créer). */
export function isProvisionedOnly(entry: CloudAccountEntry | undefined | null): boolean {
  return Boolean(entry && entry.provisionedAt && entry.status === 'synced');
}

/**
 * Comptes dont la copie Turso reste à faire : jamais écrite, contenu changé
 * (empreinte différente) ou dernier essai en échec et délai écoulé.
 * `force` ignore le délai d'attente.
 */
export function selectAccountsToMirrorToTurso(
  entries: CloudAccountEntry[],
  profiles: UserProfile[],
  now: string = new Date().toISOString(),
  force = false,
  signatures?: Record<string, string>
): CloudAccountEntry[] {
  const localEmails = new Set(
    profiles.map((p) => normalizeAccountEmail(p.email)).filter(Boolean)
  );
  const nowMs = new Date(now).getTime();
  return entries.filter((entry) => {
    if (!localEmails.has(entry.email)) return false;
    const signature = signatures?.[entry.email];
    const state = entry.turso;
    if (!state) return true;
    if (signature && signature !== state.signature) return true;
    if (state.status === 'saved') return false;
    if (force) return true;
    if (!state.nextRetryAt) return true;
    const retryMs = new Date(state.nextRetryAt).getTime();
    return Number.isNaN(retryMs) || retryMs <= nowMs;
  });
}

/**
 * Comptes à (re)envoyer maintenant : présents sur l’appareil, non confirmés dans le Cloud
 * et dont le délai de nouvelle tentative est écoulé (`force` ignore le délai).
 *
 * v64.0 — un compte déjà confirmé mais dont l’empreinte a changé est repassé en
 * « pending » par `upsertProfilesIntoLedger`, il est donc renvoyé ici : la
 * sauvegarde de chaque compte est continue, sans renvoi inutile.
 */
export function selectAccountsToSave(
  entries: CloudAccountEntry[],
  profiles: UserProfile[],
  now: string = new Date().toISOString(),
  force = false
): CloudAccountEntry[] {
  const localEmails = new Set(profiles.map((p) => normalizeAccountEmail(p.email)).filter(Boolean));
  const nowMs = new Date(now).getTime();
  return entries.filter((entry) => {
    if (!localEmails.has(entry.email)) return false;
    if (entry.status === 'synced') return false;
    if (force) return true;
    if (!entry.nextRetryAt) return true;
    const retryMs = new Date(entry.nextRetryAt).getTime();
    return Number.isNaN(retryMs) || retryMs <= nowMs;
  });
}

export function buildCloudAccountReport(
  entries: CloudAccountEntry[],
  profiles: UserProfile[]
): CloudAccountReport {
  const localEmails = new Set(profiles.map((p) => normalizeAccountEmail(p.email)).filter(Boolean));
  const scoped = entries.filter((entry) => localEmails.has(entry.email));
  const saved = scoped.filter((entry) => entry.status === 'synced');
  const failed = scoped.filter((entry) => entry.status === 'error');
  const pending = scoped.filter((entry) => entry.status === 'pending');
  const inTurso = scoped.filter((entry) => entry.turso?.status === 'saved');
  const provisionedOnly = scoped.filter((entry) => isProvisionedOnly(entry));
  const tursoPending = profiles.filter((profile) => {
    const email = normalizeAccountEmail(profile.email);
    if (!email) return false;
    const entry = scoped.find((item) => item.email === email);
    return entry?.turso?.status !== 'saved';
  });
  const lastSavedAt = saved
    .map((entry) => entry.lastSavedAt)
    .filter((value): value is string => Boolean(value))
    .sort()
    .pop();
  return {
    totalAccounts: profiles.length,
    savedInCloud: saved.length,
    pending: pending.length,
    failed: failed.length,
    savedInTurso: inTurso.length,
    tursoPending: tursoPending.length,
    provisionedOnly: provisionedOnly.length,
    lastSavedAt,
    entries: scoped,
  };
}

/** Fusionne les identifiants canoniques renvoyés par le Cloud dans les profils locaux. */
export function applyCanonicalIds(
  profiles: UserProfile[],
  entries: CloudAccountEntry[]
): { profiles: UserProfile[]; activeIdMap: Record<string, string> } {
  const byEmail = new Map(entries.map((entry) => [entry.email, entry]));
  const idMap: Record<string, string> = {};
  const next = profiles.map((profile) => {
    const entry = byEmail.get(normalizeAccountEmail(profile.email));
    if (entry?.cloudId && entry.cloudId !== profile.id) {
      idMap[profile.id] = entry.cloudId;
      return { ...profile, id: entry.cloudId };
    }
    return profile;
  });
  return { profiles: next, activeIdMap: idMap };
}
