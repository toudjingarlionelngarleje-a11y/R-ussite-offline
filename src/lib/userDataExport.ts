/**
 * v78.1 — export « Mes données », sans aucun secret.
 *
 * Avant cette version, l’export reprenait le profil **tel quel** : il contenait
 * donc `passwordHash` (empreinte PBKDF2), les empreintes 2FA (`mfa_pin_hash`,
 * codes de secours) et l’identifiant Google. Or ce fichier est fait pour être
 * conservé, imprimé ou envoyé — c’est exactement l’inverse de ce qu’il faut
 * faire d’une empreinte de mot de passe.
 *
 * Le contrat ci-dessous est **en liste blanche** : seuls les champs listés dans
 * `PROFILE_EXPORT_FIELDS` sortent. Tout champ ajouté plus tard à `UserProfile`
 * est donc exclu par défaut (fail-closed), et les tests échouent si un secret
 * réapparaît.
 */
import { APP_VERSION } from './appVersion';

export const USER_EXPORT_SCHEMA = 'user-export-1';

/** Champs du profil réellement exportés : aucun n’est un secret. */
export const PROFILE_EXPORT_FIELDS = [
  'id',
  'name',
  'email',
  'authProvider',
  'role',
  'category',
  'country',
  'studyLevel',
  'examId',
  'selectedSubjectIds',
  'examDate',
  'currentLevel',
  'dailyMinutes',
  'restDays',
  'targetScore',
  'plan',
  'premiumUntil',
  'premiumPlan',
  'premiumSince',
  'createdAt',
  'onboardingCompleted',
  'consent',
] as const;

type AnyProfile = Record<string, unknown>;

export interface RedactedProfile extends Record<string, unknown> {
  passwordPresent: boolean;
  twoFactorEnabled: boolean;
}

/**
 * Projette un profil sur la liste blanche, en remplaçant les secrets par deux
 * booléens utiles au diagnostic (`passwordPresent`, `twoFactorEnabled`).
 */
export function redactProfile(profile: unknown): RedactedProfile {
  const source: AnyProfile = profile && typeof profile === 'object' ? (profile as AnyProfile) : {};
  const out: Record<string, unknown> = {};

  for (const field of PROFILE_EXPORT_FIELDS) {
    if (field in source && source[field] !== undefined) {
      out[field] = source[field];
    }
  }

  out.passwordPresent = typeof source.passwordHash === 'string' && source.passwordHash.length > 0;
  out.twoFactorEnabled = Boolean(source.twoFactor && (source.twoFactor as AnyProfile).enabled);
  return out as RedactedProfile;
}

export interface BuildUserDataExportInput {
  profile: unknown;
  sessions?: unknown[];
  notes?: unknown[];
  highlights?: unknown[];
  favorites?: unknown;
  flashcardProgress?: unknown;
  studyPlan?: unknown[];
  now?: string;
}

/**
 * Construit le document exporté. Fonction pure : aucune lecture de stockage,
 * aucune horloge implicite (la date est injectable pour les tests).
 */
export function buildUserDataExport(input: BuildUserDataExportInput): Record<string, unknown> {
  const sessionList = Array.isArray(input.sessions) ? input.sessions : [];
  const noteList = Array.isArray(input.notes) ? input.notes : [];
  const highlightList = Array.isArray(input.highlights) ? input.highlights : [];
  const planList = Array.isArray(input.studyPlan) ? input.studyPlan : [];

  return {
    schemaVersion: USER_EXPORT_SCHEMA,
    application: 'Nova Éducation',
    appVersion: APP_VERSION,
    exportedAt: input.now ?? new Date().toISOString(),
    containsSecrets: false,
    note:
      'Ce fichier ne contient ni mot de passe, ni empreinte, ni code de secours, ni jeton. ' +
      'Il est destiné à l’élève (portabilité) et peut être conservé ou partagé sans risque de ' +
      'compromettre un compte.',
    profile: redactProfile(input.profile),
    sessions: sessionList,
    notes: noteList,
    highlights: highlightList,
    favorites: input.favorites ?? {},
    flashcardProgress: input.flashcardProgress ?? {},
    studyPlan: planList,
    stats: {
      sessions: sessionList.length,
      notes: noteList.length,
      highlights: highlightList.length,
      studyPlanItems: planList.length,
    },
  };
}

/** Nom de fichier stable et lisible (2026-11-22 → `nova-education-donnees-2026-11-22.json`). */
export function buildUserDataExportFileName(isoDate: string): string {
  const day = String(isoDate || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
  return `nova-education-donnees-${day}.json`;
}
