import type { UserProfile } from '../types';
import type { AccountRestorePlan, LocalAccountSource, RestoreSkipReason } from './accountRestore';
import { EMAIL_PATTERN, extractProfileCandidates, normalizeRestoreEmail } from './accountRestore';

/**
 * v79.8 — **Archivage Cloud des comptes que la réinsertion écartait**.
 *
 * La réinsertion (v77.0) ramène au Cloud tout compte qui peut ouvrir une
 * session : une adresse e-mail valide et un identifiant (mot de passe ou
 * compte Google). Elle **écarte** volontairement le reste — c’est voulu, parce
 * qu’un compte sans identité ne doit pas réapparaître dans la liste de
 * connexion. Mais « écarté de la connexion » ne doit pas dire « perdu » :
 * ces fiches (compte d’appareil `@hors-ligne.reussite.local`, adresse
 * incomplète, fiche sans mot de passe) sont les plus fragiles, car elles
 * n’existent que sur un téléphone.
 *
 * Ce module les transforme en **archives** : une copie lisible, sans secret,
 * rangée dans `account_archives` côté Cloud et attribuée au propriétaire. Rien
 * n’est réinjecté dans l’état de l’application, aucune connexion n’est rouverte :
 * la donnée est **conservée**, pas ressuscitée.
 *
 * Tout est pur et testable : la construction des archives ne fait aucune I/O.
 */

export const ACCOUNT_ARCHIVE_VERSION = 'v79.8';

/** Clé locale de la file d’archives en attente d’envoi. */
export const ARCHIVE_QUEUE_KEY = 'reussite-offline-archive-queue-v1';

/** Motif des comptes créés sur l’appareil, sans boîte aux lettres réelle. */
export const DEVICE_ACCOUNT_PATTERN = /@hors-ligne\.reussite\.local$/i;

export type ArchiveReason = RestoreSkipReason | 'appareil-hors-ligne' | 'deja-dans-le-cloud';

export interface ArchiveCandidate {
  /** Identifiant stable : `archive-<empreinte>`, ce qui rend l’envoi idempotent. */
  id: string;
  email: string;
  name: string;
  reason: ArchiveReason;
  label: string;
  /** Copie sans aucun secret (jamais de `passwordHash`, jamais de jeton). */
  payload: Record<string, unknown>;
  /** Empreinte du contenu : deux archives identiques ne sont envoyées qu’une fois. */
  fingerprint: string;
}

export interface ArchiveReport {
  found: number;
  saved: number;
  alreadyThere: number;
  failed: number;
  pending: number;
  entries: { email: string; name: string; reason: ArchiveReason; status: 'cloud' | 'deja' | 'attente' | 'echec' }[];
  finishedAt: string;
}

/** Empreinte 64 bits (FNV-1a) : déterministe, courte, suffisante pour une clé. */
export function archiveFingerprint(value: string): string {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  const text = String(value ?? '');
  for (let index = 0; index < text.length; index += 1) {
    hash ^= BigInt(text.charCodeAt(index));
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

/** Champs conservés : de quoi retrouver quelqu’un et reprendre son dossier. */
const ARCHIVED_PROFILE_FIELDS = [
  'id',
  'name',
  'email',
  'role',
  'category',
  'country',
  'studyLevel',
  'examId',
  'examDate',
  'currentLevel',
  'dailyMinutes',
  'targetScore',
  'plan',
  'premiumUntil',
  'premiumSince',
  'createdAt',
  'onboardingCompleted',
  'authProvider',
] as const;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * Copie sûre d’une fiche : liste blanche de champs, jamais de mot de passe, ni
 * de secret 2FA, ni de jeton. Un hash n’a aucune valeur d’archive et reste sur
 * l’appareil.
 */
export function buildArchivePayload(
  raw: unknown,
  options: { label?: string; source?: string; capturedAt?: string } = {}
): Record<string, unknown> | null {
  const record = asRecord(raw);
  if (!record) return null;

  const profile: Record<string, unknown> = {};
  for (const field of ARCHIVED_PROFILE_FIELDS) {
    const value = record[field];
    if (value === undefined || value === null || value === '') continue;
    if (typeof value === 'object') continue; // listes et objets imbriqués : hors archive
    profile[field] = typeof value === 'string' ? value.slice(0, 400) : value;
  }

  const email = normalizeRestoreEmail(record.email);
  const name =
    typeof record.name === 'string' && record.name.trim()
      ? record.name.trim().slice(0, 80)
      : email.split('@')[0] || 'Compte sans nom';

  const capturedAt = options.capturedAt ?? new Date().toISOString();

  return {
    version: ACCOUNT_ARCHIVE_VERSION,
    name,
    email,
    label: options.label ?? '',
    source: options.source ?? '',
    capturedAt,
    profile,
    // Ce qui rendait la fiche non connectable, dit explicitement.
    withoutPassword: !(typeof record.passwordHash === 'string' && record.passwordHash.trim()),
    hadGoogleId: Boolean(record.googleSub),
  };
}

/** Toutes les fiches brutes des sources, indexées par adresse normalisée. */
function indexRawProfiles(sources: LocalAccountSource[]): Map<string, unknown> {
  const index = new Map<string, unknown>();
  for (const source of sources) {
    for (const raw of extractProfileCandidates(source.payload)) {
      const record = asRecord(raw);
      if (!record) continue;
      const email = normalizeRestoreEmail(record.email);
      if (!email || index.has(email)) continue;
      index.set(email, raw);
    }
  }
  return index;
}

/**
 * Construit les archives des comptes trouvés sur l’appareil mais **hors
 * réinsertion** : ceux que `planAccountRestore` a écartés, plus ceux qu’un
 * compte d’appareil laissé dans l’état courant représente encore.
 *
 * Aucun doublon : une même adresse ne produit qu’une archive, avec la raison
 * la plus précise (appareil hors ligne > adresse invalide > sans identifiant).
 */
export function buildAccountArchives(params: {
  plan: AccountRestorePlan;
  sources: LocalAccountSource[];
  existingProfiles?: UserProfile[];
  capturedAt?: string;
}): ArchiveCandidate[] {
  const { plan, sources, existingProfiles = [] } = params;
  const rawByEmail = indexRawProfiles(sources);
  const capturedAt = params.capturedAt ?? new Date().toISOString();

  const priority: Record<ArchiveReason, number> = {
    'appareil-hors-ligne': 4,
    'email-invalide': 3,
    'sans-identifiant': 2,
    'compte-local-historique': 1,
    'doublon-vide': 0,
    'deja-dans-le-cloud': 0,
  };

  const chosen = new Map<string, { reason: ArchiveReason; label: string; raw?: unknown; profile?: UserProfile }>();

  const consider = (entry: {
    email: string;
    reason: ArchiveReason;
    label: string;
    raw?: unknown;
    profile?: UserProfile;
  }) => {
    const email = normalizeRestoreEmail(entry.email);
    if (!email) return;
    const current = chosen.get(email);
    if (current && priority[current.reason] >= priority[entry.reason]) return;
    chosen.set(email, { reason: entry.reason, label: entry.label, raw: entry.raw, profile: entry.profile });
  };

  for (const skipped of plan.skipped) {
    const email = normalizeRestoreEmail(skipped.email);
    const reason: ArchiveReason =
      skipped.reason === 'compte-local-historique' && DEVICE_ACCOUNT_PATTERN.test(email)
        ? 'appareil-hors-ligne'
        : skipped.reason;
    consider({
      email,
      reason,
      label: skipped.label,
      raw: rawByEmail.get(email),
    });
  }

  // Comptes d’appareil encore présents dans l’état courant : ni adresse
  // réelle, ni identité Cloud, mais un vrai dossier d’élève à conserver.
  for (const profile of existingProfiles) {
    const email = normalizeRestoreEmail(profile.email);
    if (!email) continue;
    if (DEVICE_ACCOUNT_PATTERN.test(email)) {
      consider({ email, reason: 'appareil-hors-ligne', label: 'Compte de cet appareil', profile });
    } else if (!EMAIL_PATTERN.test(email)) {
      consider({ email, reason: 'email-invalide', label: 'Adresse incomplète', profile });
    }
  }

  const archives: ArchiveCandidate[] = [];
  for (const [email, entry] of chosen) {
    const payload = buildArchivePayload(entry.profile ?? entry.raw ?? { email, name: entry.label }, {
      label: entry.label,
      source: entry.raw ? 'source-locale' : 'etat-courant',
      capturedAt,
    });
    if (!payload) continue;
    const name = String(payload.name ?? email.split('@')[0] ?? 'Compte');
    const fingerprint = archiveFingerprint(
      [email, name, entry.reason, JSON.stringify(payload.profile)].join('|')
    );
    archives.push({
      id: `archive-${fingerprint}`,
      email,
      name,
      reason: entry.reason,
      label: entry.label,
      payload,
      fingerprint,
    });
  }

  return archives.sort((a, b) => a.email.localeCompare(b.email));
}

/** Phrase courte, chiffrée, pour l’écran. */
export function describeArchiveReport(report: ArchiveReport): string {
  const parts = [`${report.found} fiche(s) hors connexion retrouvée(s)`];
  if (report.saved > 0) parts.push(`${report.saved} archivée(s) dans le Cloud`);
  if (report.alreadyThere > 0) parts.push(`${report.alreadyThere} déjà préservée(s)`);
  if (report.pending > 0) parts.push(`${report.pending} en attente d’envoi`);
  if (report.failed > 0) parts.push(`${report.failed} en échec`);
  if (report.found === 0) return 'Aucun compte hors connexion à archiver : tout ce que cet appareil contient peut se connecter.';
  return parts.join(' · ');
}

/** Libellé lisible d’une raison d’archivage. */
export function archiveReasonLabel(reason: ArchiveReason): string {
  switch (reason) {
    case 'appareil-hors-ligne':
      return 'Compte de cet appareil (sans adresse e-mail réelle)';
    case 'email-invalide':
      return 'Adresse incomplète — à corriger';
    case 'sans-identifiant':
      return 'Fiche sans mot de passe ni compte Google';
    case 'compte-local-historique':
      return 'Ancien compte local (prénom seul)';
    case 'doublon-vide':
      return 'Doublon vide';
    default:
      return 'Déjà préservée dans le Cloud';
  }
}
