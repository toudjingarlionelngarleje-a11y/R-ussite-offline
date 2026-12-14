/**
 * v80.10 — appel réel de `public.format_and_reinsert_cloud()` (réservée au
 * Propriétaire par `is_owner()` côté serveur, donc côté client on ne fait que
 * demander et lire).
 *
 * Le formatage est **rejouable** : la fonction photographie avant d’écrire et
 * n’efface rien. Un délai maximal évite qu’un écran reste bloqué si le proxy
 * Cloud est lent ; en cas de dépassement on prévient que le serveur a peut-être
 * continué, et qu’il suffit de relancer.
 */
import { getSupabaseClient } from './supabaseSync';
import { reportCloudIncident } from './cloudReports';
import { parseCloudFormatReport, type CloudFormatReport } from './cloudFormat';

/** Client minimal attendu — injectable dans les tests. */
export interface CloudFormatClient {
  rpc: (
    name: string,
    args?: Record<string, unknown>
  ) => PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>;
}

export const CLOUD_FORMAT_TIMEOUT_MS = 45_000;

function failed(error: string): CloudFormatReport {
  return parseCloudFormatReport({ ok: false, error });
}

/** Traduit l’erreur PostgREST en code lisible (`not_installed`, `network`…). */
export function cloudFormatErrorCode(error: { message?: string; code?: string } | null): string {
  if (!error) return 'unknown';
  const code = (error.code ?? '').trim();
  if (code === '42883' || code === 'PGRST202') return 'not_installed';
  const message = (error.message ?? '').toLowerCase();
  if (code === 'PGRST301' || message.includes('jwt')) return 'session';
  if (code === '42501' || message.includes('row-level security') || message.includes('permission denied')) {
    return 'owner_only';
  }
  if (message.includes('fetch') || message.includes('network') || message.includes('timeout')) return 'network';
  return code || 'unknown';
}

/**
 * Lance le formatage. **Ne lève jamais** : renvoie toujours un rapport, avec un
 * code d’erreur explicite. Le résultat n’est jamais inventé : si le serveur ne
 * répond pas, `ok` reste faux.
 */
export async function runCloudFormatRepair(options?: {
  client?: CloudFormatClient;
  timeoutMs?: number;
}): Promise<CloudFormatReport> {
  const sb = options?.client ?? getSupabaseClient();
  if (!sb) return failed('not_installed');

  const timeoutMs = options?.timeoutMs ?? CLOUD_FORMAT_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<CloudFormatReport>((resolve) => {
    timer = setTimeout(() => resolve(failed('timeout')), timeoutMs);
  });

  const call = (async (): Promise<CloudFormatReport> => {
    try {
      const { data, error } = await sb.rpc('format_and_reinsert_cloud');
      if (error) {
        const code = cloudFormatErrorCode(error);
        void reportCloudIncident({ stage: 'format', code: `${code}: ${error.message ?? ''}`.slice(0, 180) });
        return failed(code);
      }
      return parseCloudFormatReport(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'network';
      void reportCloudIncident({ stage: 'format', code: `network: ${message}`.slice(0, 180) });
      return failed('network');
    }
  })();

  try {
    return await Promise.race([call, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
