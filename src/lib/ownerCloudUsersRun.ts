/**
 * v80.12 — « Enlève le truc de mot de passe pour accéder à la liste des comptes. »
 *
 * La liste est lue par `owner_cloud_users()` : une RPC `security definer` qui
 * vérifie **la session courante** (`is_owner()`) et renvoie toutes les fiches en
 * une seule requête. Aucun mot de passe à ressaisir, aucune lecture possible
 * pour un autre compte.
 *
 * Cause mesurée du blocage précédent (`client_cloud_reports`, v80.11) :
 * `TypeError: Failed to fetch` — le client passait par le proxy `/api/supabase`.
 * Depuis la v80.12, le Cloud part **en direct** et le proxy n’est qu’un secours.
 */
import { getSupabaseClient } from './supabaseSync';
import { reportCloudIncident } from './cloudReports';
import { parseOwnerConsoleResult, type OwnerConsoleResult } from './ownerConsole';

export interface OwnerUsersClient {
  rpc: (
    name: string,
    args?: Record<string, unknown>
  ) => PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>;
}

export const OWNER_USERS_TIMEOUT_MS = 20_000;

function failed(error: string): OwnerConsoleResult {
  return parseOwnerConsoleResult({ ok: false, error });
}

/** Traduction PostgREST → code lisible par l’écran. */
export function ownerUsersErrorCode(error: { message?: string; code?: string } | null): string {
  if (!error) return 'unknown';
  const code = (error.code ?? '').trim();
  if (code === '42883' || code === 'PGRST202') return 'not_installed';
  if (code === 'PGRST301' || code === 'PGRST302') return 'session_required';
  if (code === '42501') return 'not_owner';
  const message = (error.message ?? '').toLowerCase();
  if (message.includes('jwt') || message.includes('session')) return 'session_required';
  if (message.includes('permission denied') || message.includes('row-level security')) return 'not_owner';
  if (message.includes('fetch') || message.includes('network') || message.includes('timeout')) return 'network';
  return code || 'unknown';
}

async function callRpc(
  name: string,
  args: Record<string, unknown>,
  timeoutMs: number
): Promise<OwnerConsoleResult> {
  const sb = getSupabaseClient();
  if (!sb) return failed('not_installed');

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<OwnerConsoleResult>((resolve) => {
    timer = setTimeout(() => resolve(failed('timeout')), timeoutMs);
  });

  const call = (async (): Promise<OwnerConsoleResult> => {
    try {
      // v80.14 — même cause que pour la lecture des fiches : au démarrage la
      // session est encore en cours de restauration, la RPC part alors en
      // anonyme. On attend la session, et on rejoue une fois après
      // rafraîchissement si le serveur répond « pas autorisé ».
      await sb.auth.getSession().catch(() => null);
      let { data, error } = await sb.rpc(name, args);
      if (error && (error.code === '42501' || /permission denied|row-level security/i.test(error.message ?? ''))) {
        await sb.auth.refreshSession().catch(() => null);
        ({ data, error } = await sb.rpc(name, args));
      }
      if (error) {
        const code = ownerUsersErrorCode(error);
        void reportCloudIncident({ stage: 'owner-users', code: `${code}: ${error.message ?? ''}`.slice(0, 180) });
        return failed(code);
      }
      return parseOwnerConsoleResult(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'network';
      void reportCloudIncident({ stage: 'owner-users', code: `network: ${message}`.slice(0, 180) });
      return failed('network');
    }
  })();

  try {
    return await Promise.race([call, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Liste des comptes Cloud du Propriétaire authentifié. Ne lève jamais. */
export function runOwnerCloudUsers(options?: { timeoutMs?: number }): Promise<OwnerConsoleResult> {
  return callRpc('owner_cloud_users', {}, options?.timeoutMs ?? OWNER_USERS_TIMEOUT_MS);
}

/** Change le rôle ou le plan d’une fiche (session Propriétaire requise). */
export function runOwnerUpdateUser(
  targetId: string,
  patch: { role?: string | null; plan?: 'gratuit' | 'premium' | null },
  options?: { timeoutMs?: number }
): Promise<OwnerConsoleResult> {
  return callRpc(
    'owner_update_user',
    { p_target_id: targetId, p_role: patch.role ?? null, p_plan: patch.plan ?? null },
    options?.timeoutMs ?? OWNER_USERS_TIMEOUT_MS
  );
}
