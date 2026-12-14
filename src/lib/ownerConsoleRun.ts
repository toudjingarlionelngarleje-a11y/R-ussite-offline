/**
 * v80.11 — Appel réseau de la console Propriétaire.
 *
 * Le mot de passe n’est utilisé que pour cet appel : il n’est ni journalisé, ni
 * stocké (l’écran le garde en mémoire le temps de la session d’affichage). Le
 * serveur vérifie lui-même l’empreinte PBKDF2/bcrypt et limite les tentatives.
 */
import { getSupabaseClient } from './supabaseSync';
import { reportCloudIncident } from './cloudReports';
import { parseOwnerConsoleResult, type OwnerConsoleResult } from './ownerConsole';

export interface OwnerConsoleClient {
  rpc: (
    name: string,
    args?: Record<string, unknown>
  ) => PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>;
}

export const OWNER_CONSOLE_TIMEOUT_MS = 30_000;

export type OwnerConsoleAction = 'list' | 'set_role' | 'set_plan';

function failed(error: string): OwnerConsoleResult {
  return parseOwnerConsoleResult({ ok: false, error });
}

/** Traduction PostgREST → code lisible. */
export function ownerConsoleErrorCode(error: { message?: string; code?: string } | null): string {
  if (!error) return 'unknown';
  const code = (error.code ?? '').trim();
  if (code === '42883' || code === 'PGRST202') return 'not_installed';
  if (code === 'PGRST301') return 'session';
  if (code === 'PGRST116') return 'unknown';
  const message = (error.message ?? '').toLowerCase();
  if (message.includes('fetch') || message.includes('network') || message.includes('timeout')) return 'network';
  return code || 'unknown';
}

/** Lit (ou modifie) la console. Ne lève jamais. */
export async function runOwnerConsole(
  params: {
    email: string;
    password: string;
    action?: OwnerConsoleAction;
    targetId?: string | null;
    role?: string | null;
    plan?: string | null;
  },
  options?: { client?: OwnerConsoleClient; timeoutMs?: number }
): Promise<OwnerConsoleResult> {
  const sb = options?.client ?? getSupabaseClient();
  if (!sb) return failed('not_installed');

  const action: OwnerConsoleAction = params.action ?? 'list';
  const timeoutMs = options?.timeoutMs ?? OWNER_CONSOLE_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<OwnerConsoleResult>((resolve) => {
    timer = setTimeout(() => resolve(failed('timeout')), timeoutMs);
  });

  const call = (async (): Promise<OwnerConsoleResult> => {
    try {
      const { data, error } = await sb.rpc('owner_console', {
        p_email: params.email,
        p_password: params.password,
        p_action: action,
        p_target_id: params.targetId ?? null,
        p_role: params.role ?? null,
        p_plan: params.plan ?? null,
      });
      if (error) {
        const code = ownerConsoleErrorCode(error);
        void reportCloudIncident({ stage: 'owner-console', code: `${code}: ${error.message ?? ''}`.slice(0, 180) });
        return failed(code);
      }
      return parseOwnerConsoleResult(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'network';
      void reportCloudIncident({ stage: 'owner-console', code: `network: ${message}`.slice(0, 180) });
      return failed('network');
    }
  })();

  try {
    return await Promise.race([call, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
