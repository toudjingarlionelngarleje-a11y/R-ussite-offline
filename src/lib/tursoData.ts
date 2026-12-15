/**
 * v80.13 — Accès réseau à la base Turso, via la fonction serveur `/api/data`.
 *
 * Pourquoi un relais : le jeton Turso (`TURSO_AUTH_TOKEN`) donne un accès total
 * à la base. Le placer dans le bundle de l’application (site ou APK) le
 * publierait à tout le monde. Il reste donc côté serveur, et l’application
 * s’authentifie avec **son jeton de session Supabase**.
 *
 * Sur l’APK, l’application est servie depuis `127.0.0.1` : la route n’existe pas
 * sur cet hôte. Depuis la v80.14, `tursoEndpointUrl()` vise alors l’**origine
 * publique** de l’application (`https://reussite-offline.vercel.app/api/data`),
 * et la route autorise les appels de l’APK. Turso fonctionne donc aussi sur le
 * téléphone.
 */
import { getSupabaseClient } from './supabaseSync';
import {
  countTursoProfiles,
  parseTursoStatus,
  tursoEndpointAvailable,
  tursoEndpointUrl,
  type TursoItem,
  type TursoRow,
  type TursoStatus,
} from './tursoCore';

export { tursoEndpointAvailable } from './tursoCore';

export const TURSO_ENDPOINT = '/api/data';
export { tursoEndpointUrl };
export const TURSO_TIMEOUT_MS = 15_000;

function unavailableStatus(): TursoStatus {
  return parseTursoStatus({ ok: false, error: 'not_available', missing: [] });
}

async function accessToken(): Promise<string | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  try {
    const { data } = await sb.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

async function callTurso(
  action: string,
  body: Record<string, unknown> = {},
  options?: { timeoutMs?: number }
): Promise<Record<string, unknown>> {
  if (!tursoEndpointAvailable()) return { ok: false, error: 'not_available' };
  const token = await accessToken();
  if (!token) return { ok: false, error: 'unauthorized' };

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => controller.abort(), options?.timeoutMs ?? TURSO_TIMEOUT_MS)
    : null;
  try {
    const response = await fetch(tursoEndpointUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, ...body }),
      signal: controller?.signal,
    });
    const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok && !payload.error) return { ok: false, error: 'turso_error' };
    return payload;
  } catch {
    return { ok: false, error: 'timeout' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Diagnostic : configuration, schéma, compteurs. Ne lève jamais. */
export async function fetchTursoStatus(options?: { timeoutMs?: number }): Promise<TursoStatus> {
  if (!tursoEndpointAvailable()) return unavailableStatus();
  const raw = await callTurso('status', {}, options);
  return parseTursoStatus(raw);
}

/**
 * v80.15 — Diagnostic **public** : configuration Turso lue sans session.
 *
 * `GET /api/data` ne demande aucun jeton et ne renvoie aucune donnée d’élève :
 * seulement « l’URL est-elle en place, le jeton est-il en place, quelle base ? ».
 * Le panneau Propriétaire s’en sert pour rester informatif même quand la
 * session Cloud n’est pas encore ouverte — au lieu d’afficher « vérification… »
 * puis des boutons inertes.
 */
export async function fetchTursoPublicStatus(options?: { timeoutMs?: number }): Promise<TursoStatus> {
  if (!tursoEndpointAvailable()) return unavailableStatus();
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => controller.abort(), options?.timeoutMs ?? TURSO_TIMEOUT_MS)
    : null;
  try {
    const response = await fetch(tursoEndpointUrl(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller?.signal,
    });
    const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    return parseTursoStatus(payload);
  } catch {
    return parseTursoStatus({ ok: false, error: 'timeout' });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Crée le schéma (Propriétaire uniquement). */
export async function initTursoSchema(): Promise<TursoStatus> {
  const raw = await callTurso('init');
  if (raw.ok !== true) return parseTursoStatus(raw);
  return fetchTursoStatus();
}

/** Écrit un lot de documents (upserts). */
export async function pushTursoItems(items: TursoItem[]): Promise<{ ok: boolean; written: number; error?: string }> {
  if (items.length === 0) return { ok: true, written: 0 };
  const raw = await callTurso('put_many', { items });
  const written = typeof raw.written === 'number' ? raw.written : 0;
  if (raw.ok !== true) {
    return { ok: false, written: 0, error: typeof raw.error === 'string' ? raw.error : 'turso_error' };
  }
  return { ok: true, written };
}

/** Lit les documents d’un type (filtrés par le serveur selon l’identité). */
export async function listTursoRows(kind?: string): Promise<{ ok: boolean; rows: TursoRow[]; error?: string }> {
  const raw = await callTurso('list', kind ? { kind } : {});
  if (raw.ok !== true) {
    return { ok: false, rows: [], error: typeof raw.error === 'string' ? raw.error : 'turso_error' };
  }
  const rows = Array.isArray(raw.rows) ? (raw.rows as TursoRow[]) : [];
  return { ok: true, rows };
}

/** Copie les fiches (comptes) vers Turso ; renvoie le nombre réellement écrit. */
export async function pushProfilesToTurso(items: TursoItem[]): Promise<{
  ok: boolean;
  written: number;
  profiles: number;
  error?: string;
}> {
  const result = await pushTursoItems(items);
  return {
    ok: result.ok,
    written: result.written,
    profiles: countTursoProfiles(
      items.map((item) => ({
        owner_uid: item.owner_uid ?? '',
        kind: item.kind,
        id: item.id,
        email: item.email ?? null,
        payload: JSON.stringify(item.payload),
        updated_at: item.updated_at,
      }))
    ),
    error: result.error,
  };
}
