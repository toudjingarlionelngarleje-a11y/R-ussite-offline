/**
 * v75.0 — Authentification Cloud côté serveur.
 *
 * Avant la v75.0, l’application vérifiait les mots de passe **dans le
 * navigateur** : la table `user_profiles` était lisible avec la seule clé
 * publique (anon), donc n’importe qui pouvait télécharger les empreintes de
 * tous les comptes. La v75.0 ferme la table (RLS par `auth.uid()`) et confie
 * la vérification à deux mécanismes serveur :
 *
 *   1. Supabase Auth (GoTrue) : mot de passe haché en bcrypt côté serveur,
 *      jeton JWT signé, session renouvelée automatiquement ;
 *   2. la fonction SQL `login_or_provision` : pour les comptes créés avant
 *      la v75.0, elle vérifie l’empreinte PBKDF2 **dans la base** (la fonction
 *      n’est jamais lisible par le client) puis crée l’identité GoTrue.
 *
 * Le client ne voit donc plus aucune empreinte et ne peut plus lire les
 * données d’un autre compte. En cas de panne réseau, l’application continue
 * de fonctionner hors ligne : seule la synchronisation Cloud est suspendue.
 */

import { getSupabaseClient, isSupabaseConfigured } from './supabaseSync';

export type CloudSessionFailure =
  | 'no-client'
  | 'no-account'
  | 'invalid'
  | 'rate-limited'
  | 'requires-recovery'
  /** v80.0 — le serveur a accepté le mot de passe, mais aucun jeton n’a pu être
   * obtenu : la connexion reste possible, la synchronisation attendra. */
  | 'session-not-opened'
  | 'error';

import {
  emailSchema,
  isValid,
  loginInputSchema,
  newPasswordSchema,
  passwordResetCompleteSchema,
  passwordResetRequestSchema,
  validate,
} from './validation';

export interface CloudSessionResult {
  ok: boolean;
  userId?: string;
  failure?: CloudSessionFailure;
  message?: string;
  /**
   * v80.0 — fiche renvoyée par `login_or_provision` **après vérification du mot
   * de passe côté serveur**, sans hash. Elle permet d’entrer même si la session
   * GoTrue n’a pas pu s’ouvrir.
   */
  serverProfile?: Record<string, unknown>;
  cloudState?: Record<string, unknown> | null;
}

const CAMEL_FIELDS: Record<string, string> = {
  study_level: 'studyLevel',
  exam_id: 'examId',
  exam_date: 'examDate',
  selected_subject_ids: 'selectedSubjectIds',
  current_level: 'currentLevel',
  daily_minutes: 'dailyMinutes',
  rest_days: 'restDays',
  target_score: 'targetScore',
  premium_until: 'premiumUntil',
  premium_plan: 'premiumPlan',
  premium_since: 'premiumSince',
  onboarding_completed: 'onboardingCompleted',
  auth_provider: 'authProvider',
  created_at: 'createdAt',
  owner_uid: 'ownerUid',
};

/** Garde de forme : la progression renvoyée par le serveur est-elle exploitable ? */
export function looksLikeCloudAccountData(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return Array.isArray(record.sessions) && Array.isArray(record.notes);
}

/**
 * v80.0 — Convertit la ligne `user_profiles` renvoyée par le serveur (colonnes
 * en `snake_case`, sans aucun hash) en profil utilisable par l’application.
 * Pure, donc testable : aucune I/O, aucune valeur inventée.
 */
export function profileFromServerRow(row: unknown): Record<string, unknown> | null {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const source = row as Record<string, unknown>;
  if (typeof source.email !== 'string' || !source.email.includes('@')) return null;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    if (value === null || value === undefined) continue;
    out[CAMEL_FIELDS[key] ?? key] = value;
  }
  // Une fiche sans mot de passe local reste utilisable : l’application réécrit
  // l’empreinte avec le mot de passe que l’élève vient de saisir.
  out.passwordHash = '';
  return out;
}

/** v76.1 — validation stricte centralisée (zod) : voir `src/lib/validation.ts`. */
export function isValidAccountEmail(value: string): boolean {
  return isValid(emailSchema, value);
}

/** Session Cloud active (jeton JWT) pour une adresse donnée, si elle existe. */
export async function currentCloudSession(
  email?: string
): Promise<{ userId: string; email: string | null } | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data } = await client.auth.getSession();
    const session = data.session;
    if (!session?.user?.id) return null;
    const sessionEmail = (session.user.email ?? '').toLowerCase();
    if (email && sessionEmail && sessionEmail !== email.trim().toLowerCase()) return null;
    return { userId: session.user.id, email: sessionEmail || null };
  } catch {
    return null;
  }
}

export async function hasCloudSession(email?: string): Promise<boolean> {
  return Boolean(await currentCloudSession(email));
}

function mapRpcFailure(code?: string): CloudSessionFailure {
  switch (code) {
    case 'no_cloud_account':
      return 'no-account';
    case 'requires_recovery':
      return 'requires-recovery';
    case 'rate_limited':
      return 'rate-limited';
    case 'invalid_credentials':
      return 'invalid';
    default:
      return 'error';
  }
}

/**
 * Ouvre une session Cloud pour un compte existant.
 *
 * 1. session déjà valide → réutilisée ;
 * 2. connexion GoTrue classique (bcrypt serveur) ;
 * 3. comptes antérieurs à la v75.0 : `login_or_provision` vérifie l’empreinte
 *    PBKDF2 dans la base, crée l’identité si besoin puis on se connecte.
 */
export async function establishCloudSession(
  email: string,
  password: string
): Promise<CloudSessionResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, failure: 'no-client' };

  const credentials = validate(loginInputSchema, { email, password });
  if (!credentials.ok) return { ok: false, failure: 'invalid', message: credentials.message };
  const mail = credentials.data.email;
  password = credentials.data.password;

  const existing = await currentCloudSession(mail);
  if (existing) return { ok: true, userId: existing.userId };

  try {
    const { data, error } = await client.auth.signInWithPassword({ email: mail, password });
    if (!error && data.session?.user?.id) return { ok: true, userId: data.session.user.id };
  } catch {
    /* on passe à la vérification serveur */
  }

  try {
    const { data, error } = await client.rpc('login_or_provision', {
      p_email: mail,
      p_password: password,
    });
    if (error) return { ok: false, failure: 'error', message: error.message };
    const result = (data ?? {}) as {
      ok?: boolean;
      error?: string;
      uid?: string;
      profile?: Record<string, unknown>;
      cloud_state?: Record<string, unknown> | null;
    };
    if (!result.ok) return { ok: false, failure: mapRpcFailure(result.error) };

    const retry = await client.auth.signInWithPassword({ email: mail, password });
    if (!retry.error && retry.data.session?.user?.id) {
      return {
        ok: true,
        userId: retry.data.session.user.id,
        serverProfile: result.profile,
        cloudState: result.cloud_state ?? null,
      };
    }
    // v80.0 — le mot de passe est vérifié (PBKDF2 en base) mais GoTrue n’a pas
    // rendu de jeton : on ne traite plus cela comme un échec de connexion. La
    // fiche renvoyée par le serveur permet d’entrer ; la synchronisation
    // reprendra dès qu’une session s’ouvrira.
    return {
      ok: false,
      failure: 'session-not-opened',
      userId: result.uid,
      serverProfile: result.profile,
      cloudState: result.cloud_state ?? null,
      message: retry.error?.message,
    };
  } catch (error) {
    return { ok: false, failure: 'error', message: (error as Error).message };
  }
}

/**
 * Crée l’identité Cloud d’un **nouveau** compte.
 *
 * L’inscription n’est tentée que si la base répond « aucun compte Cloud pour
 * cette adresse » : impossible de « squatter » l’adresse d’un compte existant
 * en créant une identité avec un autre mot de passe.
 */
export async function createCloudAccount(
  email: string,
  password: string
): Promise<CloudSessionResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, failure: 'no-client' };

  const mailCheck = validate(emailSchema, email);
  if (!mailCheck.ok) return { ok: false, failure: 'invalid', message: mailCheck.message };
  const passwordCheck = validate(newPasswordSchema, password);
  if (!passwordCheck.ok) return { ok: false, failure: 'invalid', message: passwordCheck.message };
  const mail = mailCheck.data;
  password = passwordCheck.data;

  const prepared = await establishCloudSession(mail, password);
  if (prepared.ok) return prepared;
  if (prepared.failure !== 'no-account') return prepared;

  try {
    const { data, error } = await client.auth.signUp({ email: mail, password });
    if (error) return { ok: false, failure: 'error', message: error.message };
    if (data.session?.user?.id) return { ok: true, userId: data.session.user.id };
    return establishCloudSession(mail, password);
  } catch (error) {
    return { ok: false, failure: 'error', message: (error as Error).message };
  }
}

/**
 * Change le mot de passe Cloud (bcrypt recalculé côté serveur). Si aucune
 * session n’est ouverte, on en ouvre une avec l’ancien mot de passe.
 */
export async function updateCloudPassword(
  email: string,
  newPassword: string
): Promise<CloudSessionResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, failure: 'no-client' };
  const passwordCheck = validate(newPasswordSchema, newPassword);
  if (!passwordCheck.ok) return { ok: false, failure: 'invalid', message: passwordCheck.message };
  newPassword = passwordCheck.data;

  const session = await currentCloudSession(email);
  if (!session) return { ok: false, failure: 'no-account' };

  try {
    const { data, error } = await client.auth.updateUser({ password: newPassword });
    if (error) return { ok: false, failure: 'error', message: error.message };
    return { ok: true, userId: data.user?.id ?? session.userId };
  } catch (error) {
    return { ok: false, failure: 'error', message: (error as Error).message };
  }
}

export async function signOutCloud(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.auth.signOut();
  } catch {
    /* déconnexion locale déjà faite */
  }
}

/**
 * Envoie un lien de réinitialisation à durée limitée (1 heure, usage unique).
 * Aucune information n’est renvoyée sur l’existence du compte.
 */
export async function sendCloudPasswordReset(email: string): Promise<{ ok: boolean; message?: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, message: 'Cloud non configuré sur cette installation.' };
  const mailCheck = validate(passwordResetRequestSchema, { email });
  if (!mailCheck.ok) return { ok: false, message: mailCheck.message };
  const mail = mailCheck.data.email;

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://reussite-offline.vercel.app';
  try {
    const { error } = await client.auth.resetPasswordForEmail(mail, {
      redirectTo: `${origin}/?reset=1`,
    });
    if (error) return { ok: false, message: error.message };
    return { ok: true };
  } catch (error) {
    return { ok: false, message: (error as Error).message };
  }
}

/** Finalise une réinitialisation : le lien reçu contient un jeton à usage unique. */
export async function completeCloudPasswordReset(newPassword: string): Promise<CloudSessionResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, failure: 'no-client' };
  const passwordCheck = validate(passwordResetCompleteSchema, { password: newPassword });
  if (!passwordCheck.ok) return { ok: false, failure: 'invalid', message: passwordCheck.message };
  newPassword = passwordCheck.data.password;
  try {
    const { data, error } = await client.auth.updateUser({ password: newPassword });
    if (error) return { ok: false, failure: 'error', message: error.message };
    return { ok: true, userId: data.user?.id };
  } catch (error) {
    return { ok: false, failure: 'error', message: (error as Error).message };
  }
}

/** Vrai si l’adresse de réinitialisation est présente dans l’URL de retour. */
export function hasPasswordResetParams(search: string): boolean {
  const params = new URLSearchParams(search);
  return params.has('reset') || params.has('type') || params.has('code') || params.has('access_token');
}

export const cloudAuthAvailable = isSupabaseConfigured;
