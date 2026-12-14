/**
 * v76.0 — Adresse d’appel du Cloud : le reverse proxy filtrant.
 *
 * Toutes les requêtes vers Supabase passent par `/api/supabase/...` (fonction
 * Vercel) : quota de 50 requêtes/minute, filtrage WAF, en-têtes bornés.
 *
 * Trois cas :
 *   • site / PWA (origine `https://…`) → proxy de la **même origine** ;
 *   • application Android servie depuis `http://127.0.0.1:<port>` → proxy
 *     **public** de production (CORS autorisé pour 127.0.0.1) ;
 *   • `VITE_SUPABASE_PROXY_URL` fourni → cette adresse (tests, préproduction).
 *
 * Retourne `null` si aucun proxy n’est utilisable (l’appelant retombe alors
 * sur l’adresse directe du projet Supabase).
 */

export const SUPABASE_PROXY_PATH = '/api/supabase';
export const PRODUCTION_ORIGIN = 'https://reussite-offline.vercel.app';

export interface ProxyResolutionInput {
  protocol?: string;
  hostname?: string;
  origin?: string;
  envProxy?: string | null;
}

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '0.0.0.0', '::1', '']);

export function resolveSupabaseProxyBase(input: ProxyResolutionInput): string | null {
  const envProxy = (input.envProxy ?? '').trim();
  if (envProxy) return envProxy.replace(/\/+$/, '');

  const protocol = input.protocol;
  if (protocol !== 'http:' && protocol !== 'https:') return null;

  const hostname = (input.hostname ?? '').toLowerCase();
  const origin = (input.origin ?? '').replace(/\/+$/, '');

  if (!LOCAL_HOSTS.has(hostname) && origin) {
    return `${origin}${SUPABASE_PROXY_PATH}`;
  }

  // APK : fichiers servis depuis 127.0.0.1 → le proxy public reste joignable.
  return `${PRODUCTION_ORIGIN}${SUPABASE_PROXY_PATH}`;
}

/**
 * v80.9 — Une réponse du proxy n’est pas forcément une réponse de Supabase.
 *
 * Défaut mesuré : le proxy `/api/supabase` est le **seul** chemin du Cloud sur le
 * site. Quand il répond 429 (quota de 50 requêtes/minute dépassé) ou 5xx, la
 * requête échouait alors que le projet Supabase, lui, répondait parfaitement —
 * l’élève voyait « le Cloud ne marche pas » sans aucune issue.
 *
 * Règle : une réponse **proxy** en 429 ou 5xx (reconnaissable à l’en-tête
 * `x-supabase-proxy`) est rejouée une fois **en direct**. Les refus de sécurité
 * du proxy (400/401/403) ne sont jamais contournés.
 */
export const PROXY_HEADER = 'x-supabase-proxy';
export const PROXY_HEADER_VALUE = 'nova-waf-v1';

export function isProxyResponse(headers: { get(name: string): string | null } | undefined | null): boolean {
  try {
    return Boolean(headers && (headers.get(PROXY_HEADER) ?? '').startsWith('nova-waf'));
  } catch {
    return false;
  }
}

/** Faut-il rejouer cette réponse en direct (panne du proxy, pas refus de sécurité) ? */
export function shouldBypassProxy(
  status: number,
  headers: { get(name: string): string | null } | undefined | null
): boolean {
  if (!isProxyResponse(headers)) return false;
  return status === 429 || status >= 500;
}

/**
 * v80.12 — Le chemin **direct** est devenu le principal.
 *
 * Défaut mesuré (journal `client_cloud_reports`, v80.11) : sur l’appareil du
 * Propriétaire, **toutes** les requêtes Cloud échouaient en
 * `TypeError: Failed to fetch` — le proxy `/api/supabase` était le premier
 * chemin et son échec réseau n’était pas rattrapé. Le client parle désormais au
 * projet Supabase en direct, et n’utilise le proxy qu’en **secours** : ce
 * fichier fournit l’URL de secours correspondante.
 */
export function proxyFallbackUrl(
  url: string,
  proxyBase: string | null,
  supabaseUrl: string | null
): string | null {
  if (!proxyBase || !supabaseUrl) return null;
  const direct = supabaseUrl.replace(/\/+$/, '');
  if (!url.startsWith(direct)) return null;
  return `${proxyBase}${url.slice(direct.length)}`;
}

/** Remplace une URL de proxy par l’URL directe du projet (secours réseau). */
export function directFallbackUrl(url: string, proxyBase: string | null, supabaseUrl: string | null): string | null {
  if (!proxyBase || !supabaseUrl) return null;
  if (!url.startsWith(proxyBase)) return null;
  return `${supabaseUrl.replace(/\/+$/, '')}${url.slice(proxyBase.length)}`;
}
