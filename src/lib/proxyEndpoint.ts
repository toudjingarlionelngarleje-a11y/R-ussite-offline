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

/** Remplace une URL de proxy par l’URL directe du projet (secours réseau). */
export function directFallbackUrl(url: string, proxyBase: string | null, supabaseUrl: string | null): string | null {
  if (!proxyBase || !supabaseUrl) return null;
  if (!url.startsWith(proxyBase)) return null;
  return `${supabaseUrl.replace(/\/+$/, '')}${url.slice(proxyBase.length)}`;
}
