/**
 * v74.0 — Consentement explicite avant toute collecte.
 *
 * L’application ne dépose que le **stockage strictement nécessaire** à son
 * fonctionnement (session, contenu, progression). Tout le reste — mesure
 * d’usage, communications — attend un accord explicite, donné dans la
 * bannière, dans la page de politique ou à la création du compte.
 *
 * Le consentement est horodaté, versionné et conservé sur l’appareil ; il est
 * aussi joint au profil pour être sauvegardé dans le Cloud.
 */

export const CONSENT_STORAGE_KEY = 'reussite_consent_v1';

/** Version de la politique : la changer redemande le consentement. */
export const POLICY_VERSION = '2026-11-22';
export const POLICY_UPDATED_AT = '22 novembre 2026';

export const POLICY_CONTACT_EMAIL = 'toudjingarlionelngarleje@gmail.com';

export type ConsentCategoryId = 'necessary' | 'measurement' | 'communications';

export interface ConsentChoices {
  /** Toujours vrai : sans ce stockage, l’application ne peut pas fonctionner. */
  necessary: true;
  /** Mesure d’usage interne (aucun cookie publicitaire, aucun revendeur). */
  measurement: boolean;
  /** Communications : conseils de révision, nouveautés, rappels d’examen. */
  communications: boolean;
}

export interface ConsentRecord {
  policyVersion: string;
  decidedAt: string;
  choices: ConsentChoices;
  source: 'banner' | 'policy' | 'registration' | 'settings';
}

export interface ConsentCategoryMeta {
  id: ConsentCategoryId;
  label: string;
  description: string;
  required: boolean;
  tools: string[];
}

export const CONSENT_CATEGORIES: ConsentCategoryMeta[] = [
  {
    id: 'necessary',
    label: 'Strictement nécessaire',
    description:
      'Connexion et session, contenu des matières, téléchargements, progression, notes, favoris, réglages et sécurité. Sans ce stockage, l’application ne peut pas s’ouvrir ni garder ton travail.',
    required: true,
    tools: ['Stockage local du navigateur (localStorage / IndexedDB)', 'Service Worker (cache de l’application)'],
  },
  {
    id: 'measurement',
    label: 'Mesure d’usage',
    description:
      'Compteurs internes agrégés (écrans ouverts, sessions terminées, matières téléchargées) pour améliorer l’application. Aucun cookie publicitaire, aucun revendeur de données, aucun profilage publicitaire.',
    required: false,
    tools: ['Statistiques internes de l’application', 'Journal technique de l’hébergeur (Vercel)'],
  },
  {
    id: 'communications',
    label: 'Communications',
    description:
      'Messages de suivi : rappels d’examen, nouveautés du catalogue, conseils de révision. Désinscription possible à tout moment depuis cette page.',
    required: false,
    tools: ['Notifications de l’application', 'E-mail (si tu en as renseigné une)'],
  },
];

export const DEFAULT_CHOICES: ConsentChoices = {
  necessary: true,
  measurement: false,
  communications: false,
};

type Listener = (record: ConsentRecord | null) => void;
const listeners = new Set<Listener>();

function storage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

function sanitize(raw: unknown): ConsentRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.policyVersion !== 'string' || typeof value.decidedAt !== 'string') return null;
  const choicesRaw = (value.choices ?? {}) as Record<string, unknown>;
  const source = value.source;
  return {
    policyVersion: value.policyVersion,
    decidedAt: value.decidedAt,
    source:
      source === 'banner' || source === 'policy' || source === 'registration' || source === 'settings'
        ? source
        : 'banner',
    choices: {
      necessary: true,
      measurement: Boolean(choicesRaw.measurement),
      communications: Boolean(choicesRaw.communications),
    },
  };
}

export function readConsent(): ConsentRecord | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    return sanitize(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeConsent(
  record: Omit<ConsentRecord, 'policyVersion' | 'decidedAt'> & { decidedAt?: string }
): ConsentRecord {
  const full: ConsentRecord = {
    policyVersion: POLICY_VERSION,
    decidedAt: record.decidedAt ?? new Date().toISOString(),
    choices: { necessary: true, measurement: record.choices.measurement, communications: record.choices.communications },
    source: record.source,
  };
  const store = storage();
  try {
    store?.setItem(CONSENT_STORAGE_KEY, JSON.stringify(full));
  } catch {
    // stockage plein : le consentement reste valable pour la session
  }
  listeners.forEach((listener) => listener(full));
  return full;
}

export function clearConsent(): void {
  try {
    storage()?.removeItem(CONSENT_STORAGE_KEY);
  } catch {
    // ignore
  }
  listeners.forEach((listener) => listener(null));
}

/** Consentement donné pour la version courante de la politique ? */
export function hasValidConsent(): boolean {
  const record = readConsent();
  return Boolean(record && record.policyVersion === POLICY_VERSION);
}

export function subscribeConsent(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Résumé lisible d’un consentement (pour l’affichage et le Cloud). */
export function describeConsent(record: ConsentRecord | null): string {
  if (!record) return 'Aucun choix enregistré';
  const parts = ['nécessaire'];
  parts.push(record.choices.measurement ? 'mesure d’usage acceptée' : 'mesure d’usage refusée');
  parts.push(record.choices.communications ? 'communications acceptées' : 'communications refusées');
  return parts.join(' · ');
}
