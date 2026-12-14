/**
 * v80.9 — Remontée d’incident Cloud, côté client.
 *
 * But : ne plus jamais déboguer à l’aveugle. Quand le Cloud échoue, le client
 * envoie **un** rapport minimal (étape, code, version, agent) à la fonction
 * `report_cloud_incident`. Aucun mot de passe, aucun jeton, aucune donnée
 * pédagogique ne sont transmis : seulement des diagnostics techniques.
 *
 * Le rapport part par le proxy puis, s’il échoue, en direct. Il ne bloque
 * jamais l’interface et ne lève jamais d’exception ; il est limité à un envoi
 * toutes les 10 minutes par étape pour ne pas peser sur le quota.
 */
import { getSupabaseUrl, getSupabaseProxyBase } from './supabaseSync';
import { APP_VERSION } from './appVersion';

const THROTTLE_KEY = 'reussite_cloud_report_v1';
const THROTTLE_MS = 10 * 60 * 1000;

export interface CloudIncidentDraft {
  stage: string;
  code: string;
  detail?: unknown;
}

function alreadySent(stage: string, now: number): boolean {
  try {
    const raw = localStorage.getItem(THROTTLE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    const last = Number(map[stage] ?? 0);
    return Number.isFinite(last) && now - last < THROTTLE_MS;
  } catch {
    return false;
  }
}

function rememberSent(stage: string, now: number): void {
  try {
    const raw = localStorage.getItem(THROTTLE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    map[stage] = now;
    localStorage.setItem(THROTTLE_KEY, JSON.stringify(map));
  } catch {
    /* stockage refusé : le rapport partira quand même */
  }
}

/** Envoie un rapport ; renvoie un identifiant court à citer, ou `null`. */
export async function reportCloudIncident(
  draft: CloudIncidentDraft,
  deps: { fetchImpl?: typeof fetch; now?: number } = {}
): Promise<string | null> {
  const now = deps.now ?? Date.now();
  if (alreadySent(draft.stage, now)) return null;

  const direct = getSupabaseUrl();
  const proxy = getSupabaseProxyBase();
  const fetchImpl = deps.fetchImpl ?? fetch;
  if (!direct) return null;

  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';
  if (anonKey.length < 20) return null;

  const incidentId = `inc-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const body = JSON.stringify({
    p_incident_id: incidentId,
    p_stage: draft.stage.slice(0, 40),
    p_code: draft.code.slice(0, 400),
    p_detail: draft.detail ?? null,
    p_app_version: APP_VERSION,
    p_user_agent: (typeof navigator !== 'undefined' ? String(navigator.userAgent) : '').slice(0, 180),
  });

  const headers = {
    apikey: anonKey,
    authorization: `Bearer ${anonKey}`,
    'content-type': 'application/json',
  } as Record<string, string>;

  const targets = [proxy ? `${proxy}/rest/v1/rpc/report_cloud_incident` : null, `${direct}/rest/v1/rpc/report_cloud_incident`].filter(
    (value): value is string => Boolean(value)
  );

  for (const url of targets) {
    try {
      const response = await fetchImpl(url, { method: 'POST', headers, body });
      // 404 = la fonction n’est pas encore déployée : inutile d’insister.
      if (response.ok || response.status === 204) {
        rememberSent(draft.stage, now);
        return incidentId;
      }
      if (response.status === 404) return null;
    } catch {
      /* on tente le chemin suivant */
    }
  }
  return null;
}
