/**
 * v80.11 — « Pourquoi l’espace des comptes est encore vide alors que tu devais
 * sauvegarder tous les anciens comptes sur le Cloud ? »
 *
 * Cause mesurée : l’écran Propriétaire lisait `user_profiles` avec la clé
 * publique. **Sans jeton de session**, la RLS renvoie zéro ligne *sans erreur* :
 * la table restait vide alors que la base contenait 11 fiches, et l’application
 * ne disait rien. La vue d’inventaire, elle, échouait carrément (`42501`) parce
 * qu’elle lisait `auth.users` avec les droits de l’appelant.
 *
 * La console Propriétaire (`public.owner_console`) vérifie donc l’identité par le
 * **mot de passe** — la même empreinte PBKDF2/bcrypt que la connexion — puis lit
 * et modifie les fiches côté serveur. Ce module contient les fonctions pures
 * (lecture du rapport, messages) ; `ownerConsoleRun.ts` fait l’appel réseau.
 */

export interface OwnerConsoleRow {
  id: string;
  email: string;
  name: string;
  role: string;
  plan: 'gratuit' | 'premium';
  streakDays: number;
  createdAt: string | null;
  updatedAt: string | null;
  /** Une empreinte de mot de passe existe (jamais la valeur). */
  hasPassword: boolean;
  /** Une identité `auth.users` existe pour cette adresse. */
  hasIdentity: boolean;
  /** Taille de l’état Cloud en caractères (0 = compte vide). */
  stateSize: number;
}

export interface OwnerConsoleResult {
  ok: boolean;
  error: string | null;
  action: string | null;
  rows: OwnerConsoleRow[];
  total: number;
  finishedAt: string | null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function num(value: unknown): number {
  const n = typeof value === 'string' ? Number(value) : (value as number);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
}

function bool(value: unknown): boolean {
  return value === true || value === 'true';
}

/** Une ligne serveur → objet typé, sans jamais inventer de valeur. */
export function parseOwnerConsoleRow(raw: unknown): OwnerConsoleRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  const email = text(source.email).trim();
  const id = text(source.id).trim();
  if (!email && !id) return null;
  const role = text(source.role) || 'user';
  return {
    id,
    email,
    name: text(source.name) || email || id,
    role,
    plan: text(source.plan) === 'premium' ? 'premium' : 'gratuit',
    streakDays: num(source.streak_days),
    createdAt: text(source.created_at) || null,
    updatedAt: text(source.updated_at) || null,
    hasPassword: bool(source.a_mot_de_passe),
    hasIdentity: bool(source.a_identite),
    stateSize: num(source.taille_etat),
  };
}

/** Lecture tolérante du JSON de `owner_console`. */
export function parseOwnerConsoleResult(raw: unknown): OwnerConsoleResult {
  const source: Record<string, unknown> =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const ok = source.ok === true;
  const list = Array.isArray(source.rows) ? source.rows : [];
  const rows = list.map(parseOwnerConsoleRow).filter((row): row is OwnerConsoleRow => row !== null);
  return {
    ok,
    error: ok ? null : text(source.error) || 'unknown',
    action: text(source.action) || null,
    rows,
    total: ok ? Math.max(rows.length, num(source.total)) : 0,
    finishedAt: text(source.termine_le) || null,
  };
}

/** Phrase exacte pour chaque refus serveur. */
export function describeOwnerConsoleError(code?: string | null): string {
  switch ((code ?? '').trim()) {
    case 'not_owner':
      return 'Le Cloud a refusé la lecture : ce compte n’est pas reconnu comme Propriétaire. Rien n’a été lu.';
    case 'session_required':
      return 'Ta session Cloud n’est pas ouverte. Reconnecte-toi une fois avec ton mot de passe habituel : la liste s’ouvrira ensuite toute seule, sans rien redemander.';
    case 'invalid_credentials':
      return 'Lecture refusée par le serveur. Rien n’a été lu ni modifié.';
    case 'owner_protected':
      return 'Le compte Fondateur est protégé : ni rétrogradé, ni dupliqué.';
    case 'target_required':
      return 'Aucun compte sélectionné pour cette action.';
    case 'target_not_found':
      return 'Ce compte n’existe plus dans le Cloud. Rafraîchis la liste.';
    case 'invalid_role':
      return 'Rôle proposé inconnu (candidat, enseignant, administrateur).';
    case 'invalid_plan':
      return 'Plan proposé inconnu (gratuit ou premium).';
    case 'timeout':
      return 'Le serveur n’a pas répondu à temps. Réessaie : la lecture est sans effet de bord.';
    case 'network':
      return 'Cloud injoignable pour le moment. Vérifie la connexion puis réessaie.';
    case 'not_installed':
      return 'La console serveur n’est pas encore installée sur ce projet Cloud.';
    case 'unknown':
      return 'Réponse serveur inexploitable : rien n’a été modifié.';
    default:
      return code ? `Lecture refusée par le serveur (${code}).` : '';
  }
}

/** Résumé de la liste affichée — construit uniquement sur les lignes reçues. */
export function summarizeOwnerConsole(rows: OwnerConsoleRow[]): string {
  if (rows.length === 0) return 'Aucun compte dans le Cloud.';
  const withoutIdentity = rows.filter((row) => !row.hasIdentity).length;
  const withoutPassword = rows.filter((row) => !row.hasPassword).length;
  const withData = rows.filter((row) => row.stateSize > 4).length;
  const parts = [
    `${rows.length} compte${rows.length > 1 ? 's' : ''} dans le Cloud`,
    `${withData} avec des données`,
  ];
  if (withoutIdentity > 0) parts.push(`${withoutIdentity} sans identifiant Cloud (conservés)`);
  if (withoutPassword > 0) parts.push(`${withoutPassword} sans mot de passe enregistré`);
  return `${parts.join(' · ')}.`;
}

/** Vrai quand la lecture automatique doit basculer sur la vérification par mot de passe. */
export function ownerConsoleNeedsUnlock(snapshot: { ok: boolean; users: unknown[]; errorMessage?: string }): boolean {
  return !snapshot.ok || snapshot.users.length === 0;
}
