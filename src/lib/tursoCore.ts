/**
 * v80.13 — Turso (libSQL/SQLite) comme base de données des données Cloud.
 *
 * Décisions de conception (aucune n’est cosmétique) :
 *
 *   • **Le jeton Turso ne part jamais dans l’application.** Tout passe par
 *     `POST /api/data`, une fonction serveur qui détient `TURSO_AUTH_TOKEN` ;
 *     un jeton dans le bundle serait lisible par n’importe qui et donnerait la
 *     base entière.
 *   • **L’identité vient de la session Supabase** (la connexion reste sur
 *     Supabase, comme demandé) : le serveur vérifie le jeton auprès de Supabase,
 *     puis `is_owner()` pour les lectures globales.
 *   • **Le filtre `owner_uid` est ajouté côté serveur** : même en trafiquant la
 *     requête, un élève ne lit que ses lignes.
 *   • **Aucune suppression** : uniquement des upserts.
 *
 * Ce module ne contient que des fonctions pures (testables sans réseau) ; les
 * appels sont dans `tursoData.ts`.
 */

/** Types de données acceptés côté serveur (doit rester synchronisé avec l’API). */
export const TURSO_KINDS = [
  'profile',
  'session',
  'note',
  'flashcard_review',
  'teacher_content',
  'owner_settings',
  'archive',
  'security_log',
  'error_report',
  'method_session',
] as const;

export type TursoKind = (typeof TURSO_KINDS)[number];

export interface TursoStatus {
  ok: boolean;
  /** Vrai quand `TURSO_DATABASE_URL` et `TURSO_AUTH_TOKEN` sont présents. */
  configured: boolean;
  /** Vrai quand les tables existent réellement dans la base. */
  installed: boolean;
  /** Variables d’environnement manquantes, nommées exactement. */
  missing: string[];
  /** L’adresse de la base est-elle enregistrée ? (lue par le serveur seul.) */
  hasUrl: boolean;
  /** Le jeton est-il enregistré ? */
  hasToken: boolean;
  /** Hôte de la base, sans jeton : sert à vérifier qu’on vise la bonne base. */
  urlHost: string;
  counts: Record<string, number>;
  kinds: string[];
  schemaVersion: string | null;
  owner: boolean;
  error: string | null;
}

export interface TursoItem {
  kind: TursoKind;
  id: string;
  email?: string | null;
  owner_uid?: string | null;
  payload: Record<string, unknown>;
  updated_at: string;
}

export interface TursoRow {
  owner_uid: string;
  kind: string;
  id: string;
  email: string | null;
  payload: string;
  updated_at: string;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function num(value: unknown): number {
  const n = typeof value === 'string' ? Number(value) : (value as number);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
}

/** Lecture tolérante du diagnostic renvoyé par `/api/data`. */
export function parseTursoStatus(raw: unknown): TursoStatus {
  const source: Record<string, unknown> =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const counts: Record<string, number> = {};
  const rawCounts = source.counts;
  if (rawCounts && typeof rawCounts === 'object' && !Array.isArray(rawCounts)) {
    for (const [key, value] of Object.entries(rawCounts as Record<string, unknown>)) {
      counts[key] = num(value);
    }
  }
  const missing = Array.isArray(source.missing) ? source.missing.map(text).filter(Boolean) : [];
  const kinds = Array.isArray(source.kinds) ? source.kinds.map(text).filter(Boolean) : [];
  return {
    ok: source.ok === true,
    configured: source.configured === true,
    installed: source.installed === true,
    missing,
    hasUrl: source.has_url === true,
    hasToken: source.has_token === true,
    urlHost: text(source.url_host),
    counts,
    kinds,
    schemaVersion: text(source.schema_version) || null,
    owner: source.owner === true,
    error: source.ok === true ? null : text(source.error) || 'unknown',
  };
}

/** Phrase exacte pour chaque état / refus. */
export function describeTursoStatus(status: TursoStatus): string {
  if (!status.ok) {
    switch (status.error) {
      case 'not_available':
        return 'Turso n’est pas joignable depuis cette version installée (application hors ligne) : la base reste Supabase sur cet appareil.';
      case 'unauthorized':
        return 'Turso refuse l’accès : la session Cloud doit être ouverte (reconnecte-toi une fois).';
      case 'owner_only':
        return 'Cette action Turso est réservée au compte Propriétaire.';
      case 'turso_error':
        return 'Turso a renvoyé une erreur. Réessaie : aucune donnée n’a été supprimée.';
      case 'timeout':
        return 'Turso n’a pas répondu à temps. Réessaie : les écritures sont des upserts, rien n’est perdu.';
      default:
        return 'La base Turso n’a pas pu être interrogée. Rien n’a été modifié.';
    }
  }
  if (!status.configured) {
    const where = status.urlHost ? ` (adresse enregistrée : ${status.urlHost})` : '';
    if (status.hasUrl && !status.hasToken) {
      return `L’adresse de la base est bien enregistrée${where}, mais le jeton Turso manque : ajoute TURSO_AUTH_TOKEN dans les variables d’environnement Vercel, puis redéploie.`;
    }
    if (!status.hasUrl && status.hasToken) {
      return 'Le jeton Turso est enregistré, mais l’adresse de la base manque : ajoute l’URL libsql://… dans les variables d’environnement Vercel, puis redéploie.';
    }
    return status.missing.length > 0
      ? `Turso n’est pas encore configuré : il manque ${status.missing.join(' et ')} dans les variables d’environnement Vercel.`
      : 'Turso n’est pas encore configuré dans les variables d’environnement Vercel.';
  }
  if (!status.installed) {
    return 'Turso est configuré, mais le schéma n’est pas encore créé : lance « Initialiser la base Turso ».';
  }
  const total = Object.values(status.counts).reduce((sum, value) => sum + value, 0);
  const profiles = status.counts.profile ?? 0;
  const details = Object.entries(status.counts)
    .filter(([kind]) => kind !== 'profile')
    .sort((a, b) => b[1] - a[1])
    .map(([kind, value]) => `${kind} : ${value}`);
  const parts = [
    `Turso est connectée (schéma ${status.schemaVersion ?? '—'}) : ${profiles} profil${profiles > 1 ? 's' : ''}, ${total} donnée${total > 1 ? 's' : ''} au total.`,
  ];
  if (details.length > 0) parts.push(details.join(' · ') + '.');
  return parts.join(' ');
}

/** Vrai si la base Turso peut servir la liste des comptes à la place de Supabase. */
export function tursoCanServeProfiles(status: TursoStatus): boolean {
  return status.ok && status.configured && status.installed && (status.counts.profile ?? 0) > 0;
}

/** Fiche Cloud (profil) → document Turso. */
export function profileToTursoItem(profile: {
  id: string;
  email: string;
  name?: string;
  role?: string;
  plan?: string;
  streakDays?: number;
  createdAt?: string | null;
  updatedAt?: string | null;
  ownerUid?: string | null;
  extra?: Record<string, unknown>;
}): TursoItem {
  return {
    kind: 'profile',
    id: profile.id,
    email: profile.email,
    owner_uid: profile.ownerUid ?? null,
    updated_at: profile.updatedAt || new Date().toISOString(),
    payload: {
      id: profile.id,
      email: profile.email,
      name: profile.name ?? '',
      role: profile.role ?? 'user',
      plan: profile.plan === 'premium' ? 'premium' : 'gratuit',
      streak_days: profile.streakDays ?? 0,
      created_at: profile.createdAt ?? null,
      updated_at: profile.updatedAt ?? null,
      ...(profile.extra ?? {}),
    },
  };
}

/** Document Turso → ligne affichable (jamais de valeur inventée). */
export function tursoRowToProfile(row: TursoRow): {
  id: string;
  email: string;
  name: string;
  role: string;
  plan: 'gratuit' | 'premium';
  streakDays: number;
  updatedAt: string | null;
} | null {
  let payload: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(row.payload);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) payload = parsed;
  } catch {
    payload = {};
  }
  const email = text(payload.email) || row.email || '';
  const id = text(payload.id) || row.id;
  if (!id && !email) return null;
  return {
    id,
    email,
    name: text(payload.name) || email || id,
    role: text(payload.role) || 'user',
    plan: text(payload.plan) === 'premium' ? 'premium' : 'gratuit',
    streakDays: num(payload.streak_days),
    updatedAt: text(payload.updated_at) || row.updated_at || null,
  };
}

/** Compte les profils réellement présents dans les documents Turso. */
export function countTursoProfiles(rows: TursoRow[]): number {
  return rows.filter((row) => row.kind === 'profile').length;
}

/**
 * v80.14 — Adresse réelle de la route Turso, y compris depuis l’APK.
 *
 * L’APK sert l’application depuis `http://127.0.0.1:<port>` : cette origine
 * n’héberge aucune fonction serveur. Jusqu’à la v80.13 on répondait donc
 * « Turso n’est pas joignable » — c’est exactement ce que voyait le téléphone.
 * Désormais, une origine locale (ou `file:`) vise **l’origine publique** de
 * l’application, où la route existe ; le site, lui, reste en relatif.
 *
 * La route accepte les appels de l’APK (CORS + `Authorization: Bearer`), et le
 * jeton Turso reste côté serveur.
 */
export const TURSO_ENDPOINT_PATH = '/api/data';
export const TURSO_REMOTE_ORIGIN = 'https://reussite-offline.vercel.app';

const LOCAL_HOSTS = ['127.0.0.1', 'localhost', '0.0.0.0', '::1', '[::1]'];

export function tursoEndpointUrl(locationLike?: { protocol?: string; hostname?: string }): string {
  const target = locationLike ?? (typeof window !== 'undefined' ? window.location : undefined);
  if (!target) return TURSO_ENDPOINT_PATH;
  const protocol = String(target.protocol ?? '');
  const host = String(target.hostname ?? '').toLowerCase();
  if (protocol === 'file:' || protocol === '') return `${TURSO_REMOTE_ORIGIN}${TURSO_ENDPOINT_PATH}`;
  if (host === '' || LOCAL_HOSTS.includes(host)) return `${TURSO_REMOTE_ORIGIN}${TURSO_ENDPOINT_PATH}`;
  return TURSO_ENDPOINT_PATH;
}

/** Vrai dès qu’une adresse existe (site ou origine publique de secours). */
export function tursoEndpointAvailable(locationLike?: { protocol?: string; hostname?: string }): boolean {
  return tursoEndpointUrl(locationLike) !== '';
}
