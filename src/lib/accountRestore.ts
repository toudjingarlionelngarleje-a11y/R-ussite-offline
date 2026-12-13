import type { UserProfile } from '../types';

/**
 * v77.0 — **Réinsertion des anciens comptes**.
 *
 * Les versions successives de l’application ont stocké les comptes à des
 * endroits différents (état principal chiffré, copie de secours
 * `reussite_offline_fallback_v1`, anciennes clés `localStorage`, anciennes
 * bases IndexedDB). Ce module :
 *
 *  1. **rassemble** tous les profils retrouvés sur l’appareil, quelle que soit
 *     la version qui les a écrits ;
 *  2. **fusionne** les doublons par adresse e-mail en gardant la fiche la plus
 *     complète et la plus récente, sans jamais inventer de mot de passe ni
 *     écraser une donnée par du vide ;
 *  3. **planifie** la réinsertion (comptes à créer, comptes à mettre à jour,
 *     comptes déjà à jour, comptes écartés) ;
 *  4. **exécute** l’envoi vers le Cloud — chaque écriture déclenche
 *     l’archivage automatique de la fiche dans `account_backups`, ce qui
 *     constitue la sauvegarde Cloud de la nouvelle version.
 *
 * Rien ne quitte l’appareil sans que le compte existe réellement ici : le
 * module ne lit jamais les comptes d’autres personnes.
 */

export const ACCOUNT_RESTORE_VERSION = 'v77.0';

/** Clés connues des versions précédentes (état, secours, exports locaux). */
export const LEGACY_ACCOUNT_KEYS = [
  'reussite_offline_fallback_v1',
  'reussite_offline_state_v1',
  'reussite_offline_state_v2',
  'reussite_offline_state_v3',
  'reussite_state_backup_v1',
  'reussite_state_backup_v2',
  'reussite_profiles_v1',
  'reussite-profiles-v1',
  'reussite_accounts_v1',
  'nova_profiles_v1',
  'nova-education-profiles',
  'main_state_v1',
] as const;

/** Une clé ressemblant à un état de l’application est explorée elle aussi. */
export const LEGACY_KEY_PATTERN = /(reussite|nova|education|\bedu\b|main_state|profiles|accounts)/i;

const MAX_VALUE_LENGTH = 4_000_000; // 4 Mo : au-delà, ce n’est pas un état de comptes.
const MAX_CANDIDATES = 2_000;

export interface LocalAccountSource {
  /** Identifiant technique : `state`, `fallback`, `local:<clé>`, `cloud:<e-mail>`… */
  id: string;
  /** Libellé lisible par l’élève. */
  label: string;
  /** Données brutes retrouvées (état complet ou tableau de profils). */
  payload: unknown;
}

export interface RestorableAccount {
  profile: UserProfile;
  /** Sources d’où provient la fiche (au moins une). */
  sources: string[];
  /** Champs sur lesquels deux fiches du même e-mail divergeaient. */
  conflicts: string[];
  /** Vrai si la fiche n’existait plus dans l’état courant de l’application. */
  wasMissing: boolean;
}

export type RestoreSkipReason = 'email-invalide' | 'compte-local-historique' | 'sans-identifiant' | 'doublon-vide';

export interface SkippedAccount {
  email: string;
  label: string;
  reason: RestoreSkipReason;
}

export interface AccountRestorePlan {
  scannedSources: { id: string; label: string; profiles: number }[];
  candidates: number;
  unique: number;
  toInsert: RestorableAccount[];
  toUpdate: RestorableAccount[];
  unchanged: RestorableAccount[];
  skipped: SkippedAccount[];
  warnings: string[];
}

export interface AccountRestoreResult {
  ok: boolean;
  inserted: number;
  updated: number;
  unchanged: number;
  failed: { email: string; error: string }[];
  skipped: number;
  totalLocalAccounts: number;
  finishedAt: string;
}

/* ————————————————————————— Extraction ————————————————————— */

const PROFILE_LIST_KEYS = [
  'profiles',
  'accounts',
  'users',
  'userProfiles',
  'localProfiles',
  'savedAccounts',
];

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Vrai si l’objet ressemble à un profil de compte (e-mail + nom au minimum). */
export function looksLikeProfile(value: unknown): boolean {
  const record = asRecord(value);
  if (!record) return false;
  const email = record.email;
  return typeof email === 'string' && email.includes('@') && email.length <= 180;
}

/**
 * Retrouve les profils dans un état d’application, quel que soit son schéma :
 * tableau direct, `profiles`, `accounts`, `state.profiles`, etc.
 */
export function extractProfileCandidates(payload: unknown, depth = 0): unknown[] {
  if (!payload || depth > 3) return [];
  if (Array.isArray(payload)) {
    return payload.filter((item) => looksLikeProfile(item));
  }
  const record = asRecord(payload);
  if (!record) return [];

  for (const key of PROFILE_LIST_KEYS) {
    const value = record[key];
    if (Array.isArray(value)) {
      const found = value.filter((item) => looksLikeProfile(item));
      if (found.length > 0) return found;
    }
  }
  if (looksLikeProfile(record)) return [record];

  // État encapsulé : on descend dans les objets enfants connus.
  for (const key of ['state', 'data', 'snapshot', 'backup', 'appState', 'payload']) {
    const child = record[key];
    if (child && typeof child === 'object') {
      const found = extractProfileCandidates(child, depth + 1);
      if (found.length > 0) return found;
    }
  }
  return [];
}

/* ————————————————————————— Normalisation ————————————————— */

const DEFAULT_EXAM_DATE = () =>
  new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeRestoreEmail(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toLowerCase();
}

function readString(record: Record<string, unknown>, key: string, fallback = ''): string {
  const value = record[key];
  return typeof value === 'string' && value.trim() ? value : fallback;
}

function readNumber(record: Record<string, unknown>, key: string, fallback: number): number {
  const value = Number(record[key]);
  return Number.isFinite(value) ? value : fallback;
}

function readStringArray(record: Record<string, unknown>, key: string, fallback: string[]): string[] {
  const value = record[key];
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
    ? (value as string[])
    : fallback;
}

function readNumberArray(record: Record<string, unknown>, key: string, fallback: number[]): number[] {
  const value = record[key];
  return Array.isArray(value) && value.every((item) => typeof item === 'number')
    ? (value as number[])
    : fallback;
}

/**
 * Un ancien compte peut avoir un hash d’un format plus court : tout hash non
 * vide et différent du marqueur de démonstration est conservé tel quel. Seule
 * l’absence totale de mot de passe est traitée comme « fiche incomplète ».
 */
function isUsableHash(hash: string): boolean {
  return hash.trim().length > 0 && hash !== 'demo_hashed_local';
}

/**
 * Transforme une fiche brute d’ancienne version en `UserProfile` complet.
 * Renvoie `null` si la fiche ne peut pas donner un compte utilisable.
 */
export function normalizeRestoredProfile(
  raw: unknown,
  options: { allowMissingPassword?: boolean } = {}
): { profile: UserProfile; reason?: RestoreSkipReason } | null {
  if (!looksLikeProfile(raw)) return null;
  const record = raw as Record<string, unknown>;

  // v54.0 — les anciens « comptes locaux » (prénom seul) restent neutralisés.
  if (record.offlineOnly === true) {
    return null;
  }

  const email = normalizeRestoreEmail(record.email);
  if (!EMAIL_PATTERN.test(email)) return null;

  const googleSub = readString(record, 'googleSub') || undefined;
  const passwordHash = readString(record, 'passwordHash');
  const hasPassword = isUsableHash(passwordHash);
  if (!hasPassword && !googleSub && !options.allowMissingPassword) {
    return null;
  }

  const name = readString(record, 'name', email.split('@')[0] || 'Étudiant').slice(0, 80);
  const createdAt = readString(record, 'createdAt', new Date().toISOString());

  const profile: UserProfile = {
    id: readString(record, 'id', `profile-${email}`),
    name,
    email,
    passwordHash: hasPassword ? passwordHash : '',
    authProvider: record.authProvider === 'google' ? 'google' : 'password',
    googleSub,
    role:
      record.role === 'owner' || record.role === 'admin' || record.role === 'teacher'
        ? record.role
        : 'user',
    twoFactor: (record.twoFactor as UserProfile['twoFactor']) ?? undefined,
    category:
      record.category === 'lyceen' ||
      record.category === 'etudiant' ||
      record.category === 'concours_admin' ||
      record.category === 'grandes_ecoles' ||
      record.category === 'certification_pro' ||
      record.category === 'reconversion' ||
      record.category === 'enseignant' ||
      record.category === 'etablissement'
        ? record.category
        : 'lyceen',
    country: readString(record, 'country', 'Tchad'),
    studyLevel: readString(record, 'studyLevel', 'Terminale (Baccalauréat)'),
    examId: readString(record, 'examId', 'bac-scientifique'),
    selectedSubjectIds: readStringArray(record, 'selectedSubjectIds', ['maths', 'physique', 'svt']),
    examDate: readString(record, 'examDate', DEFAULT_EXAM_DATE()),
    currentLevel:
      record.currentLevel === 'debutant' || record.currentLevel === 'avance'
        ? record.currentLevel
        : 'intermediaire',
    dailyMinutes: Math.min(480, Math.max(10, readNumber(record, 'dailyMinutes', 45))),
    restDays: readNumberArray(record, 'restDays', [0]),
    targetScore: Math.min(100, Math.max(0, readNumber(record, 'targetScore', 70))),
    plan: record.plan === 'premium' ? 'premium' : 'gratuit',
    premiumUntil: readString(record, 'premiumUntil') || undefined,
    premiumPlan: record.premiumPlan as UserProfile['premiumPlan'],
    premiumSince: readString(record, 'premiumSince') || undefined,
    createdAt,
    onboardingCompleted: record.onboardingCompleted !== false,
    consent: (record.consent as UserProfile['consent']) ?? undefined,
  };

  return { profile };
}

/* ————————————————————————— Fusion ————————————————————— */

const MUTABLE_FIELDS: (keyof UserProfile)[] = [
  'name',
  'category',
  'country',
  'studyLevel',
  'examId',
  'examDate',
  'currentLevel',
  'dailyMinutes',
  'restDays',
  'targetScore',
  'plan',
  'premiumUntil',
  'premiumPlan',
  'premiumSince',
  'onboardingCompleted',
  'selectedSubjectIds',
];

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/**
 * Fusionne deux fiches du même e-mail. `primary` (état courant de l’app) a la
 * priorité ; `secondary` ne complète que les champs vides ou manquants.
 */
export function mergeRestorableProfiles(
  primary: UserProfile,
  secondary: UserProfile
): { profile: UserProfile; conflicts: string[] } {
  const conflicts: string[] = [];
  const merged: UserProfile = { ...primary };

  // Un mot de passe utilisable ne se perd jamais ; un hash absent est complété.
  if (!isUsableHash(merged.passwordHash) && isUsableHash(secondary.passwordHash)) {
    merged.passwordHash = secondary.passwordHash;
  } else if (
    isUsableHash(primary.passwordHash) &&
    isUsableHash(secondary.passwordHash) &&
    primary.passwordHash !== secondary.passwordHash
  ) {
    conflicts.push('mot de passe');
  }

  if (!merged.googleSub && secondary.googleSub) merged.googleSub = secondary.googleSub;
  if (!merged.twoFactor && secondary.twoFactor) merged.twoFactor = secondary.twoFactor;
  if (!merged.consent && secondary.consent) merged.consent = secondary.consent;

  // La date de création la plus ancienne est la vraie.
  if (secondary.createdAt && (!merged.createdAt || secondary.createdAt < merged.createdAt)) {
    merged.createdAt = secondary.createdAt;
  }

  for (const field of MUTABLE_FIELDS) {
    const current = merged[field];
    const other = secondary[field];
    const isEmpty =
      current === undefined ||
      current === null ||
      current === '' ||
      (Array.isArray(current) && current.length === 0);
    if (isEmpty && other !== undefined && other !== null) {
      // `Object.assign` typé : la clé provient de `keyof UserProfile`.
      Object.assign(merged, { [field]: other });
      continue;
    }
    if (!isEmpty && other !== undefined && !sameValue(current, other)) {
      conflicts.push(String(field));
    }
  }

  return { profile: merged, conflicts };
}

/* ————————————————————————— Planification ————————————————— */

export function planAccountRestore(params: {
  existingProfiles: UserProfile[];
  sources: LocalAccountSource[];
}): AccountRestorePlan {
  const { existingProfiles, sources } = params;
  const warnings: string[] = [];
  const skipped: SkippedAccount[] = [];
  const scannedSources: AccountRestorePlan['scannedSources'] = [];

  const byEmail = new Map<string, RestorableAccount>();
  const existingByEmail = new Map<string, UserProfile>();
  for (const profile of existingProfiles) {
    const email = normalizeRestoreEmail(profile.email);
    if (email) existingByEmail.set(email, profile);
  }

  let candidates = 0;

  for (const source of sources) {
    const rawProfiles = extractProfileCandidates(source.payload).slice(0, MAX_CANDIDATES);
    scannedSources.push({ id: source.id, label: source.label, profiles: rawProfiles.length });

    for (const raw of rawProfiles) {
      candidates += 1;
      const normalized = normalizeRestoredProfile(raw, { allowMissingPassword: true });
      if (!normalized) {
        const record = asRecord(raw);
        const email = normalizeRestoreEmail(record?.email);
        if (record?.offlineOnly === true) {
          skipped.push({
            email,
            label: source.label,
            reason: 'compte-local-historique',
          });
        } else if (!EMAIL_PATTERN.test(email)) {
          skipped.push({ email: email || '(sans e-mail)', label: source.label, reason: 'email-invalide' });
        } else {
          skipped.push({ email, label: source.label, reason: 'sans-identifiant' });
        }
        continue;
      }

      const { profile } = normalized;
      const email = profile.email;

      // Une fiche sans mot de passe ni identifiant Google ne peut pas ouvrir de
      // session : elle est signalée, jamais injectée dans l’état.
      if (!isUsableHash(profile.passwordHash) && !profile.googleSub) {
        skipped.push({ email, label: source.label, reason: 'sans-identifiant' });
        continue;
      }
      const already = byEmail.get(email);
      const existing = existingByEmail.get(email);

      if (!already) {
        const merged = existing ? mergeRestorableProfiles(existing, profile) : null;
        const base = merged ? merged.profile : profile;
        byEmail.set(email, {
          // L’adresse est toujours normalisée : le Cloud compare les e-mails en
          // minuscules, une casse différente créerait un doublon.
          profile: { ...base, email },
          sources: [source.id],
          conflicts: merged ? merged.conflicts : [],
          wasMissing: !existing,
        });
        continue;
      }

      // Deux fiches du même e-mail : on fusionne et on garde la provenance.
      const merged = mergeRestorableProfiles(already.profile, profile);
      byEmail.set(email, {
        profile: { ...merged.profile, email },
        sources: Array.from(new Set([...already.sources, source.id])),
        conflicts: Array.from(new Set([...already.conflicts, ...merged.conflicts])),
        wasMissing: already.wasMissing,
      });
    }
  }

  const toInsert: RestorableAccount[] = [];
  const toUpdate: RestorableAccount[] = [];
  const unchanged: RestorableAccount[] = [];

  for (const account of byEmail.values()) {
    const existing = existingByEmail.get(normalizeRestoreEmail(account.profile.email));
    if (!existing) {
      toInsert.push(account);
      continue;
    }
    const changed =
      !isUsableHash(existing.passwordHash) && isUsableHash(account.profile.passwordHash)
        ? true
        : MUTABLE_FIELDS.some((field) => !sameValue(existing[field], account.profile[field])) ||
          (!existing.googleSub && Boolean(account.profile.googleSub)) ||
          (!existing.twoFactor && Boolean(account.profile.twoFactor));
    if (changed) toUpdate.push(account);
    else unchanged.push(account);
  }

  // Un compte restauré depuis une autre source n’est pas « écarté » : on ne
  // signale que les fiches réellement abandonnées, sans doublon.
  const seenSkips = new Set<string>();
  const finalSkips = skipped.filter((item) => {
    if (byEmail.has(item.email)) return false;
    const key = `${item.email}|${item.reason}`;
    if (seenSkips.has(key)) return false;
    seenSkips.add(key);
    return true;
  });

  if (byEmail.size === 0 && candidates > 0) {
    warnings.push(
      'Les fiches retrouvées ne contiennent ni mot de passe ni identifiant Google : elles ne peuvent pas être réinsérées telles quelles.'
    );
  }

  return {
    scannedSources,
    candidates,
    unique: byEmail.size,
    toInsert,
    toUpdate,
    unchanged,
    skipped: finalSkips,
    warnings,
  };
}

/* ————————————————————————— Exécution ————————————————————— */

export interface RestoreDeps {
  push: (
    profile: UserProfile
  ) => Promise<{ ok: boolean; canonicalId?: string; error?: string }>;
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Envoie les comptes planifiés vers le Cloud. Chaque envoi réussi déclenche
 * l’archivage automatique côté base (`account_backups`) : le compte est donc
 * **réinséré et sauvegardé** dans le Cloud de la nouvelle version.
 */
export async function executeAccountRestore(
  plan: AccountRestorePlan,
  deps: RestoreDeps
): Promise<AccountRestoreResult> {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const failed: { email: string; error: string }[] = [];
  let inserted = 0;
  let updated = 0;

  const queue: RestorableAccount[] = [...plan.toInsert, ...plan.toUpdate].slice(0, MAX_CANDIDATES);

  for (const account of queue) {
    let lastError: string | undefined;
    let ok = false;
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        const result = await deps.push(account.profile);
        if (result.ok) {
          ok = true;
          break;
        }
        lastError = result.error ?? 'Échec Cloud inconnu.';
      } catch (error) {
        lastError = error instanceof Error ? error.message : 'Erreur réseau Cloud.';
      }
      if (attempt < 2) await sleep(400);
    }
    if (!ok) {
      failed.push({ email: account.profile.email, error: lastError ?? 'Échec Cloud inconnu.' });
      continue;
    }
    if (account.wasMissing) inserted += 1;
    else updated += 1;
  }

  return {
    ok: failed.length === 0,
    inserted,
    updated,
    unchanged: plan.unchanged.length,
    failed,
    skipped: plan.skipped.length,
    totalLocalAccounts: plan.unique,
    finishedAt: new Date().toISOString(),
  };
}

/* ————————————————————————— Lecture de l’appareil ————————————— */

type StorageLike = Pick<Storage, 'getItem' | 'length' | 'key'>;

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage) return storage;
  if (typeof localStorage !== 'undefined') return localStorage as unknown as StorageLike;
  return null;
}

function parsePayload(raw: string): unknown {
  if (!raw) return null;
  if (raw.length > MAX_VALUE_LENGTH) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

async function decryptVault(raw: string): Promise<string | null> {
  // Import paresseux : la logique de réinsertion reste utilisable (et testable)
  // sans charger le module de sécurité chiffré.
  try {
    const { decryptVaultString } = await import('./securityFirewall');
    return await decryptVaultString(raw);
  } catch {
    return null;
  }
}

async function parseMaybeEncrypted(raw: string): Promise<unknown> {
  const direct = parsePayload(raw);
  if (direct) return direct;
  if (typeof raw === 'string' && raw.startsWith('AES256GCM$')) {
    const decrypted = await decryptVault(raw);
    if (decrypted) return parsePayload(decrypted);
  }
  return null;
}

/** Lit les anciennes clés `localStorage` susceptibles de contenir des comptes. */
export async function collectLocalAccountSources(
  options: { storage?: StorageLike | null; currentState?: unknown } = {}
): Promise<LocalAccountSource[]> {
  const sources: LocalAccountSource[] = [];
  if (options.currentState) {
    sources.push({
      id: 'etat-actuel',
      label: 'État actuel de l’application',
      payload: options.currentState,
    });
  }

  const storage = resolveStorage(options.storage);
  if (!storage) return sources;

  const keys: string[] = [];
  try {
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (!key) continue;
      if ((LEGACY_ACCOUNT_KEYS as readonly string[]).includes(key) || LEGACY_KEY_PATTERN.test(key)) {
        keys.push(key);
      }
    }
  } catch {
    return sources;
  }

  for (const key of keys) {
    let raw: string | null = null;
    try {
      raw = storage.getItem(key);
    } catch {
      continue;
    }
    if (!raw) continue;
    const payload = await parseMaybeEncrypted(raw);
    if (!payload) continue;
    const candidates = extractProfileCandidates(payload);
    if (candidates.length === 0 && !(LEGACY_ACCOUNT_KEYS as readonly string[]).includes(key)) continue;
    sources.push({
      id: `local:${key}`,
      label:
        key === 'reussite_offline_fallback_v1'
          ? 'Copie de secours de l’appareil'
          : `Ancienne sauvegarde (${key})`,
      payload,
    });
  }

  return sources;
}

/* ————————————————————————— Rapport lisible ————————————————— */

export function describeAccountRestorePlan(plan: AccountRestorePlan): string {
  const parts = [
    `${plan.unique} compte(s) retrouvé(s)`,
    `${plan.toInsert.length} à réinsérer`,
    `${plan.toUpdate.length} à mettre à jour`,
    `${plan.unchanged.length} déjà à jour`,
  ];
  if (plan.skipped.length > 0) parts.push(`${plan.skipped.length} écarté(s)`);
  return parts.join(' · ');
}

export function describeAccountRestoreResult(result: AccountRestoreResult): string {
  const parts = [
    `${result.inserted} compte(s) réinséré(s)`,
    `${result.updated} mis à jour`,
    `${result.unchanged} déjà à jour`,
  ];
  if (result.skipped > 0) parts.push(`${result.skipped} écarté(s)`);
  if (result.failed.length > 0) parts.push(`${result.failed.length} en échec`);
  return parts.join(' · ');
}
