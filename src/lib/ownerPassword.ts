/**
 * v80.21 — « Ajoutes une option permettant de modifier le mot de passe du Cloud
 * en cas d'oubli pour le compte propriétaire. »
 *
 * Deux chemins, tous deux côté serveur (aucune vérification dans le navigateur) :
 *
 *   • **session ouverte** — `owner_set_cloud_password` réécrit bcrypt (GoTrue)
 *     et PBKDF2 (`user_profiles`), donc les deux connexions restent d’accord ;
 *   • **oubli total** — une **clé de secours** créée à l’avance, affichée une
 *     seule fois et stockée uniquement sous forme d’empreinte PBKDF2 salée, est
 *     échangée contre un nouveau mot de passe (`owner_recover_password`).
 *
 * Le compte visé reste celui de `public.app_owners` : le serveur refuse toute
 * autre adresse sans révéler si elle existe. La 2FA n’est jamais contournée.
 */
import { getSupabaseClient } from './supabaseSync';
import { hashPasswordPBKDF2 } from './securityFirewall';
import { emailSchema, newPasswordSchema, validate } from './validation';

export type OwnerPasswordFailure =
  | 'not-configured'
  | 'session-required'
  | 'not-owner'
  | 'invalid'
  | 'rpc-missing'
  | 'bad-key'
  | 'locked'
  | 'network'
  | 'unknown';

export interface OwnerPasswordState {
  ok: boolean;
  email?: string;
  recoveryConfigured?: boolean;
  recoveryCreatedAt?: string | null;
  failure?: OwnerPasswordFailure;
}

export interface OwnerPasswordResult {
  ok: boolean;
  failure?: OwnerPasswordFailure;
  message?: string;
}

/** Alphabet sans caractères ambigus (ni I, O, ni 0, 1) : 32 signes, 5 bits chacun. */
export const OWNER_RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const OWNER_RECOVERY_GROUPS = 6;
export const OWNER_RECOVERY_GROUP_SIZE = 4;
/** 6 × 4 = 24 caractères → 120 bits d’entropie. */
export const OWNER_RECOVERY_LENGTH = OWNER_RECOVERY_GROUPS * OWNER_RECOVERY_GROUP_SIZE;

const KEY_SHAPE = new RegExp(`^[${OWNER_RECOVERY_ALPHABET}]{${OWNER_RECOVERY_LENGTH}}$`);

/** Message affichable pour chaque refus serveur. */
export function ownerPasswordFailureMessage(failure?: OwnerPasswordFailure): string {
  switch (failure) {
    case 'not-configured':
      return 'Le Cloud n’est pas configuré sur cette installation.';
    case 'session-required':
      return 'Ouvre d’abord ta session Cloud : sans session, utilise la clé de secours.';
    case 'not-owner':
      return 'Cette opération est réservée au compte propriétaire.';
    case 'invalid':
      return 'Le nouveau mot de passe doit contenir au moins 8 caractères et être assez varié.';
    case 'bad-key':
      return 'Clé de secours incorrecte.';
    case 'locked':
      return 'Trop d’essais : réessaie dans 15 minutes.';
    case 'rpc-missing':
      return 'La fonction Cloud n’est pas encore installée sur ce déploiement.';
    case 'network':
      return 'Le Cloud est injoignable pour le moment.';
    default:
      return 'Changement impossible pour le moment.';
  }
}

/**
 * Fabrique une clé de secours lisible : `7K2M-9QX4-…` (6 groupes de 4).
 * Utilise `crypto.getRandomValues` (repli `Math.random` seulement si absent,
 * ce qui n’arrive pas dans un navigateur ni dans la WebView).
 */
export function generateOwnerRecoveryKey(random?: (max: number) => number): string {
  const draw =
    random ??
    ((max: number) => {
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        const buffer = new Uint32Array(1);
        // Rejet des valeurs hors multiple pour éviter un biais modulo.
        const limit = Math.floor(0x100000000 / max) * max;
        let value = 0;
        do {
          crypto.getRandomValues(buffer);
          value = buffer[0];
        } while (value >= limit);
        return value % max;
      }
      return Math.floor(Math.random() * max);
    });

  const chars: string[] = [];
  for (let i = 0; i < OWNER_RECOVERY_LENGTH; i += 1) {
    chars.push(OWNER_RECOVERY_ALPHABET[draw(OWNER_RECOVERY_ALPHABET.length)]);
  }
  const groups: string[] = [];
  for (let i = 0; i < chars.length; i += OWNER_RECOVERY_GROUP_SIZE) {
    groups.push(chars.slice(i, i + OWNER_RECOVERY_GROUP_SIZE).join(''));
  }
  return groups.join('-');
}

/**
 * Retire tirets, espaces et majuscules superflues : la clé peut être recopiée
 * telle qu’elle a été notée. Les signes hors alphabet (I, O, 0, 1) sont
 * écartés — la clé n’en contient jamais.
 */
export function normalizeOwnerRecoveryKey(input: string): string {
  const alphabet = new RegExp(`[^${OWNER_RECOVERY_ALPHABET}]`, 'g');
  return (input ?? '').toUpperCase().replace(alphabet, '');
}

/** Vrai si la clé a exactement la forme attendue (24 signes de l’alphabet). */
export function isOwnerRecoveryKeyShaped(input: string): boolean {
  return KEY_SHAPE.test(normalizeOwnerRecoveryKey(input));
}

/** Empreinte PBKDF2 de la clé : c’est elle, et elle seule, qui part au serveur. */
export async function hashOwnerRecoveryKey(key: string): Promise<string> {
  return hashPasswordPBKDF2(`cle-de-secours-proprietaire::${normalizeOwnerRecoveryKey(key)}`);
}

interface RpcOutcome {
  ok: boolean;
  data?: Record<string, unknown> | null;
  errorCode?: string;
  errorMessage?: string;
  network?: boolean;
}

const RPC_TIMEOUT_MS = 20_000;

async function callOwnerRpc(
  name: string,
  args: Record<string, unknown>,
  timeoutMs = RPC_TIMEOUT_MS
): Promise<RpcOutcome> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, errorCode: 'not-configured' };

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<RpcOutcome>((resolve) => {
    timer = setTimeout(() => resolve({ ok: false, network: true }), timeoutMs);
  });

  const call = (async (): Promise<RpcOutcome> => {
    try {
      await client.auth.getSession().catch(() => null);
      const { data, error } = await client.rpc(name, args);
      if (error) {
        return {
          ok: false,
          errorCode: error.code ?? '',
          errorMessage: error.message ?? '',
        };
      }
      return { ok: true, data: (data ?? null) as Record<string, unknown> | null };
    } catch (error) {
      return { ok: false, network: true, errorMessage: (error as Error).message };
    }
  })();

  try {
    return await Promise.race([call, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Traduit un refus RPC (code PostgREST, message serveur) en code lisible. */
export function mapOwnerPasswordError(outcome: RpcOutcome): OwnerPasswordFailure {
  if (outcome.network) return 'network';
  const code = (outcome.errorCode ?? '').trim();
  const message = (outcome.errorMessage ?? '').toLowerCase();
  if (code === '42883' || code === 'PGRST202' || message.includes('could not find the function')) {
    return 'rpc-missing';
  }
  if (code === '42501' || message.includes('permission denied') || message.includes('row-level security')) {
    return 'not-owner';
  }
  if (message.includes('jwt') || message.includes('session')) return 'session-required';
  if (code === 'PGRST301' || code === 'PGRST302') return 'session-required';
  return 'unknown';
}

function serverErrorCode(data: Record<string, unknown> | null | undefined): OwnerPasswordFailure {
  const raw = typeof data?.error === 'string' ? data.error : '';
  switch (raw) {
    case 'non_connecte':
      return 'session-required';
    case 'pas_proprietaire':
      return 'not-owner';
    case 'mot_de_passe_court':
    case 'empreinte_invalide':
    case 'demande_invalide':
    case 'invalide':
      return 'invalid';
    case 'cle_invalide':
      return 'bad-key';
    case 'trop_d_essais':
      return 'locked';
    default:
      return 'unknown';
  }
}

/** État : session propriétaire ouverte ? clé de secours configurée ? */
export async function fetchOwnerPasswordState(): Promise<OwnerPasswordState> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, failure: 'not-configured' };
  try {
    const session = await client.auth.getSession().catch(() => null);
    if (!session?.data?.session) return { ok: false, failure: 'session-required' };
  } catch {
    return { ok: false, failure: 'session-required' };
  }

  const outcome = await callOwnerRpc('owner_password_state', {});
  if (!outcome.ok) return { ok: false, failure: mapOwnerPasswordError(outcome) };
  const data = outcome.data ?? {};
  if (data.ok === false) return { ok: false, failure: serverErrorCode(data) };
  return {
    ok: true,
    email: typeof data.email === 'string' ? data.email : undefined,
    recoveryConfigured: data.recovery_configured === true,
    recoveryCreatedAt:
      typeof data.recovery_created_at === 'string' ? data.recovery_created_at : null,
  };
}

/**
 * Change le mot de passe Cloud du propriétaire depuis une session ouverte.
 * Si la fonction serveur n’est pas installée, on se rabat sur GoTrue seul :
 * la connexion Cloud fonctionne, seule la copie PBKDF2 reste en arrière.
 */
export async function setOwnerCloudPassword(newPassword: string): Promise<OwnerPasswordResult> {
  const checked = validate(newPasswordSchema, newPassword);
  if (!checked.ok) return { ok: false, failure: 'invalid', message: checked.message };

  const outcome = await callOwnerRpc('owner_set_cloud_password', {
    p_new_password: checked.data,
  });

  if (outcome.ok) {
    const data = outcome.data ?? {};
    if (data.ok === false) {
      const failure = serverErrorCode(data);
      return { ok: false, failure, message: ownerPasswordFailureMessage(failure) };
    }
    return { ok: true };
  }

  const failure = mapOwnerPasswordError(outcome);
  if (failure === 'rpc-missing') {
    const client = getSupabaseClient();
    if (!client) return { ok: false, failure: 'not-configured' };
    try {
      const { error } = await client.auth.updateUser({ password: checked.data });
      if (error) return { ok: false, failure: 'unknown', message: error.message };
      return { ok: true };
    } catch (error) {
      return { ok: false, failure: 'unknown', message: (error as Error).message };
    }
  }
  return { ok: false, failure, message: ownerPasswordFailureMessage(failure) };
}

/** Crée une clé de secours : renvoie la clé en clair **une seule fois**. */
export async function registerOwnerRecoveryKey(): Promise<{
  ok: boolean;
  key?: string;
  failure?: OwnerPasswordFailure;
  message?: string;
}> {
  const key = generateOwnerRecoveryKey();
  const keyHash = await hashOwnerRecoveryKey(key);
  const outcome = await callOwnerRpc('owner_set_recovery_key', { p_key_hash: keyHash });
  if (!outcome.ok) {
    const failure = mapOwnerPasswordError(outcome);
    return { ok: false, failure, message: ownerPasswordFailureMessage(failure) };
  }
  const data = outcome.data ?? {};
  if (data.ok === false) {
    const failure = serverErrorCode(data);
    return { ok: false, failure, message: ownerPasswordFailureMessage(failure) };
  }
  return { ok: true, key };
}

/** Supprime la clé de secours enregistrée. */
export async function clearOwnerRecoveryKey(): Promise<OwnerPasswordResult> {
  const outcome = await callOwnerRpc('owner_clear_recovery_key', {});
  if (!outcome.ok) {
    const failure = mapOwnerPasswordError(outcome);
    return { ok: false, failure, message: ownerPasswordFailureMessage(failure) };
  }
  const data = outcome.data ?? {};
  if (data.ok === false) {
    const failure = serverErrorCode(data);
    return { ok: false, failure, message: ownerPasswordFailureMessage(failure) };
  }
  return { ok: true };
}

export interface OwnerRecoveryInput {
  email: string;
  key: string;
  newPassword: string;
}

/**
 * Oubli total : la clé de secours est échangée contre un nouveau mot de passe.
 * Aucune session n’est nécessaire ; le serveur ne dit jamais si l’adresse existe.
 */
export async function recoverOwnerCloudPassword(
  input: OwnerRecoveryInput
): Promise<OwnerPasswordResult> {
  const mailCheck = validate(emailSchema, input.email);
  if (!mailCheck.ok) return { ok: false, failure: 'invalid', message: mailCheck.message };
  if (!isOwnerRecoveryKeyShaped(input.key)) {
    return {
      ok: false,
      failure: 'bad-key',
      message: 'La clé de secours compte 24 caractères, en 6 groupes de 4.',
    };
  }
  const passwordCheck = validate(newPasswordSchema, input.newPassword);
  if (!passwordCheck.ok) return { ok: false, failure: 'invalid', message: passwordCheck.message };

  const keyHash = await hashOwnerRecoveryKey(input.key);
  const outcome = await callOwnerRpc('owner_recover_password', {
    p_email: mailCheck.data,
    p_key_hash: keyHash,
    p_new_password: passwordCheck.data,
  });

  if (!outcome.ok) {
    const failure = mapOwnerPasswordError(outcome);
    return { ok: false, failure, message: ownerPasswordFailureMessage(failure) };
  }
  const data = outcome.data ?? {};
  if (data.ok === false) {
    const failure = serverErrorCode(data);
    return { ok: false, failure, message: ownerPasswordFailureMessage(failure) };
  }
  return { ok: true };
}
