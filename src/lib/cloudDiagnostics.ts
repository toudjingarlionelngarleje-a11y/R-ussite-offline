/**
 * v80.9 — « Le Cloud ne marche pas » : mesurer au lieu de supposer.
 *
 * Jusqu’ici, l’application disait seulement « inventaire indisponible » ou
 * « impossible de joindre le serveur ». Impossible de distinguer, depuis
 * l’écran, quatre causes très différentes :
 *
 *   1. l’installation n’a pas les identifiants Cloud (build sans variables) ;
 *   2. le proxy `/api/supabase` répond mal (quota de 50 req/min, panne de
 *      fonction) alors que Supabase va bien ;
 *   3. Supabase est injoignable depuis cet appareil (réseau, DNS, filtrage) ;
 *   4. le réseau est bon mais aucune session n’est ouverte (RLS : les données
 *      personnelles sont refusées, ce qui est normal sans jeton).
 *
 * `runCloudSelfTest` exécute les quatre vérifications dans l’ordre, sans jamais
 * exposer de secret, et renvoie des phrases factuelles : code HTTP, latence,
 * hôte. Le diagnostic est réutilisable dans les tests (fetch injectable).
 */
import { getSupabaseUrl, getSupabaseProxyBase, getSupabaseClient, isSupabaseConfigured } from './supabaseSync';
import { PROXY_HEADER } from './proxyEndpoint';
import { reportCloudIncident } from './cloudReports';

export interface CloudProbeStep {
  key: 'config' | 'proxy' | 'direct' | 'session';
  label: string;
  ok: boolean;
  /** Phrase factuelle : « HTTP 200 en 240 ms », « injoignable (TypeError) »… */
  detail: string;
}

export interface CloudSelfTestResult {
  /** Le Cloud est-il utilisable ? (configuration + au moins un chemin qui répond) */
  ok: boolean;
  steps: CloudProbeStep[];
  /** Phrase prête à afficher, sans jargon. */
  summary: string;
}

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

function errorLabel(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === 'AbortError' || error.name === 'TimeoutError') return 'délai dépassé';
    return error.message || error.name || 'erreur réseau';
  }
  return 'erreur réseau';
}

async function probe(
  key: CloudProbeStep['key'],
  label: string,
  url: string,
  init: RequestInit,
  fetchImpl: Fetcher,
  timeoutMs = 8000
): Promise<CloudProbeStep> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, { ...init, signal: controller.signal });
    const ms = Date.now() - started;
    const isProxy = Boolean((response.headers.get(PROXY_HEADER) ?? '').startsWith('nova-waf'));
    const ok = response.ok;
    return {
      key,
      label,
      ok,
      detail: ok
        ? `HTTP ${response.status} en ${ms} ms${isProxy ? ' (via le proxy)' : ''}`
        : `HTTP ${response.status} en ${ms} ms${isProxy ? ' (refus du proxy)' : ''}`,
    };
  } catch (error) {
    return { key, label, ok: false, detail: `${errorLabel(error)} en ${Date.now() - started} ms` };
  } finally {
    clearTimeout(timer);
  }
}

/** Adresse publique de santé de GoTrue : ne demande aucun jeton ni donnée personnelle. */
export const CLOUD_HEALTH_PATH = '/auth/v1/health';

export async function runCloudSelfTest(
  options: { fetchImpl?: Fetcher; sessionExists?: () => Promise<boolean>; now?: number } = {}
): Promise<CloudSelfTestResult> {
  const fetchImpl: Fetcher =
    options.fetchImpl ?? ((input, init) => fetch(input, init));
  const configured = isSupabaseConfigured;
  const direct = getSupabaseUrl();
  const proxy = getSupabaseProxyBase();
  const steps: CloudProbeStep[] = [];

  steps.push({
    key: 'config',
    label: 'Identifiants Cloud de cette installation',
    ok: configured,
    detail: configured
      ? `projet ${direct ?? 'inconnu'}`
      : 'aucune variable VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY dans ce build',
  });

  const init: RequestInit = { method: 'GET', headers: { accept: 'application/json' } };

  if (proxy) {
    steps.push(await probe('proxy', `Proxy ${proxy}`, `${proxy}${CLOUD_HEALTH_PATH}`, init, fetchImpl));
  } else {
    steps.push({
      key: 'proxy',
      label: 'Proxy /api/supabase',
      ok: false,
      detail: 'non utilisé sur cette installation (appel direct)',
    });
  }

  if (direct) {
    steps.push(await probe('direct', `Projet Supabase ${direct}`, `${direct}${CLOUD_HEALTH_PATH}`, init, fetchImpl));
  } else {
    steps.push({ key: 'direct', label: 'Projet Supabase', ok: false, detail: 'adresse absente du build' });
  }

  let sessionOk = false;
  try {
    if (options.sessionExists) sessionOk = await options.sessionExists();
    else {
      const client = getSupabaseClient();
      const { data } = client ? await client.auth.getSession() : { data: { session: null } };
      sessionOk = Boolean(data.session?.user?.id);
    }
  } catch {
    sessionOk = false;
  }
  steps.push({
    key: 'session',
    label: 'Session Cloud (jeton)',
    ok: sessionOk,
    detail: sessionOk
      ? 'ouverte : les données personnelles peuvent être lues'
      : 'aucune session : la base refuse les données personnelles (RLS), c’est normal avant connexion',
  });

  const reachable = steps.some((step) => (step.key === 'proxy' || step.key === 'direct') && step.ok);
  const ok = configured && reachable;

  let summary: string;
  if (!configured) {
    summary = 'Cette installation ne contient pas les identifiants Cloud : le Cloud ne peut pas être joint depuis ce build.';
  } else if (!reachable) {
    summary = 'Aucun chemin vers Supabase ne répond depuis cet appareil : le réseau (ou un filtrage) bloque les deux adresses.';
  } else if (!sessionOk) {
    summary = 'Le Cloud répond, mais aucune session n’est ouverte : connecte-toi pour lire tes données.';
  } else {
    summary = 'Cloud joignable et session ouverte : tout est en place.';
  }

  return { ok, steps, summary };
}

/**
 * Diagnostic + remontée d’incident, sans jamais bloquer l’interface.
 * L’identifiant d’incident est affiché à l’élève pour qu’il puisse le citer.
 */
export async function diagnoseAndReportCloud(
  stage: string
): Promise<CloudSelfTestResult & { incidentId: string | null }> {
  const result = await runCloudSelfTest();
  if (result.ok) return { ...result, incidentId: null };
  const failing = result.steps.filter((step) => !step.ok);
  const incidentId = await reportCloudIncident({
    stage,
    code: failing.map((step) => `${step.key}:${step.detail}`).join(' | ').slice(0, 400),
    detail: { steps: result.steps, summary: result.summary },
  });
  return { ...result, incidentId };
}
