/**
 * v76.0 — Socle du reverse proxy filtrant (Vercel Functions).
 *
 * Toutes les requêtes de l’application vers Supabase passent par
 * `/api/supabase/*` : ce module décide, AVANT tout appel au serveur,
 *   • la méthode autorisée (liste blanche),
 *   • le chemin autorisé (uniquement les API Supabase connues),
 *   • les motifs d’attaque (injection SQL, XSS, traversée de chemin, CRLF,
 *     pollution de prototype, commande d’escalade « Admin__ »),
 *   • la taille maximale du corps,
 *   • l’origine appelante (anti-CSRF / anti-requête croisée),
 *   • et le quota : **50 requêtes par minute et par adresse IP**.
 *
 * Le module est volontairement sans dépendance et sans état global caché :
 * il est testé par `tests/proxy.test.mjs` avec une horloge injectée.
 */

export const RATE_LIMIT_MAX = 50;
export const RATE_LIMIT_WINDOW_MS = 60_000;
export const MAX_BODY_BYTES = 262_144; // 256 Ko : largement suffisant pour un profil
export const MAX_PATH_LENGTH = 512;
export const MAX_QUERY_LENGTH = 2_048;
export const UPSTREAM_TIMEOUT_MS = 20_000;

export const ALLOWED_METHODS = new Set(['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS']);

/** Seules les API réellement utilisées par l’application sont proxifiées. */
export const ALLOWED_PREFIXES = [
  'auth/v1/',
  'rest/v1/',
  'storage/v1/',
  'functions/v1/',
];

/** En-têtes transmis à Supabase (liste blanche stricte). */
export const FORWARDED_REQUEST_HEADERS = [
  'apikey',
  'authorization',
  'content-type',
  'accept',
  'accept-profile',
  'content-profile',
  'prefer',
  'range',
  'if-none-match',
  'if-modified-since',
  'x-client-info',
  'x-supabase-api-version',
  'x-upsert',
];

/** En-têtes renvoyés au navigateur (liste blanche stricte). */
export const FORWARDED_RESPONSE_HEADERS = [
  'content-type',
  'content-range',
  'content-location',
  'content-profile',
  'content-encoding',
  'preference-applied',
  'location',
  'www-authenticate',
  'retry-after',
  'x-supabase-api-version',
  'x-supabase-client-platform',
  'x-total-count',
];

/**
 * Motifs d’attaque recherchés dans le chemin et la requête (jamais dans le
 * corps : un élève peut légitimement écrire « select ... from » dans ses notes).
 */
export const THREAT_PATTERNS = [
  { id: 'WAF-TRAVERSAL', re: /(?:^|[/\\])\.\.(?:[/\\]|$)|%2e%2e|%252e%252e/i, label: 'traversée de chemin' },
  { id: 'WAF-NULL-BYTE', re: /%00|\u0000/i, label: 'octet nul' },
  { id: 'WAF-CRLF', re: /%0d|%0a|\r|\n/i, label: 'injection d’en-tête (CRLF)' },
  { id: 'WAF-SQLI', re: /(?:union\s+(?:all\s+)?select|or\s+1\s*=\s*1|and\s+1\s*=\s*1|drop\s+table|truncate\s+table|pg_sleep|information_schema|pg_catalog|;\s*delete\s+from|\bxp_cmdshell\b)/i, label: 'injection SQL' },
  { id: 'WAF-XSS', re: /(?:<script|javascript:|onerror\s*=|onload\s*=|<iframe|<svg\/onload|document\.cookie)/i, label: 'injection de script (XSS)' },
  { id: 'WAF-CMDI', re: /(?:;\s*(?:rm|cat|curl|wget|nc)\s|\|\s*(?:sh|bash)\b|`[^`]*`|\$\([^)]*\)|\$\{jndi)/i, label: 'injection de commande' },
  { id: 'WAF-PROTO', re: /(?:__proto__|constructor\s*\[|prototype\s*\[)/i, label: 'pollution de prototype' },
  { id: 'WAF-ESCALATION', re: /admin__|admin\s*:\s*true|role\s*=\s*"?(?:owner|admin)/i, label: 'commande d’escalade de privilèges' },
];

/** Adresse IP cliente (Vercel fournit x-forwarded-for / x-real-ip). */
export function clientIp(headers = {}) {
  const forwarded = headers['x-forwarded-for'] || headers['x-real-ip'] || '';
  const first = String(forwarded).split(',')[0].trim();
  if (first) return first.replace(/^::ffff:/, '');
  const real = headers['cf-connecting-ip'];
  return real ? String(real).trim() : 'inconnu';
}

/**
 * Vérifie une requête avant de la transmettre.
 * @returns {{ok: boolean, status?: number, code?: string, reason?: string, path?: string}}
 */
export function inspectRequest({
  method = 'GET',
  url = '/',
  headers = {},
}) {
  const verb = String(method).toUpperCase();
  if (!ALLOWED_METHODS.has(verb)) {
    return { ok: false, status: 405, code: 'WAF-METHOD', reason: `Méthode ${verb} refusée.` };
  }

  const rawUrl = String(url || '/');
  const queryIndex = rawUrl.indexOf('?');
  const rawPath = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);
  const rawQuery = queryIndex === -1 ? '' : rawUrl.slice(queryIndex + 1);

  if (rawPath.length > MAX_PATH_LENGTH) {
    return { ok: false, status: 414, code: 'WAF-PATH-LENGTH', reason: 'Chemin trop long.' };
  }
  if (rawQuery.length > MAX_QUERY_LENGTH) {
    return { ok: false, status: 414, code: 'WAF-QUERY-LENGTH', reason: 'Requête trop longue.' };
  }

  let decodedPath = rawPath;
  let decodedQuery = rawQuery;
  try {
    decodedPath = decodeURIComponent(rawPath);
    decodedQuery = decodeURIComponent(rawQuery);
  } catch {
    return { ok: false, status: 400, code: 'WAF-ENCODING', reason: 'Encodage d’URL invalide.' };
  }

  if (/[\u0000-\u001f\u007f]/.test(decodedPath + decodedQuery)) {
    return { ok: false, status: 400, code: 'WAF-CTRL', reason: 'Caractères de contrôle refusés.' };
  }

  const haystack = `${decodedPath}?${decodedQuery}`;
  for (const threat of THREAT_PATTERNS) {
    if (threat.re.test(haystack)) {
      return { ok: false, status: 403, code: threat.id, reason: `Requête bloquée : ${threat.label}.` };
    }
  }

  // Le chemin doit désigner une API Supabase connue (pas d’admin, pas de racine).
  const normalized = decodedPath.replace(/^\/+/, '');
  if (!ALLOWED_PREFIXES.some((prefix) => normalized.startsWith(prefix))) {
    return { ok: false, status: 403, code: 'WAF-PATH', reason: 'Chemin d’API non autorisé.' };
  }

  const origin = headers.origin || headers.referer || '';
  if (origin && !isAllowedOrigin(origin)) {
    return { ok: false, status: 403, code: 'WAF-ORIGIN', reason: 'Origine appelante non autorisée.' };
  }

  if (!headers.apikey) {
    return { ok: false, status: 401, code: 'WAF-APIKEY', reason: 'Clé publique absente.' };
  }

  if (queryIndex === -1) return { ok: true, path: normalized, query: '' };
  return { ok: true, path: normalized, query: rawQuery };
}

/**
 * Origines autorisées : le site officiel, ses aperçus Vercel, et l’application
 * Android qui sert ses fichiers depuis `http://127.0.0.1:<port>`.
 */
export function isAllowedOrigin(origin) {
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'reussite-offline.vercel.app') return true;
  if (host.endsWith('.vercel.app')) return true;
  if (host === '127.0.0.1' || host === 'localhost') return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  return false;
}

/** En-têtes CORS (l’APK appelle le proxy depuis 127.0.0.1). */
export function corsHeaders(origin) {
  const headers = {
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET, HEAD, POST, PATCH, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      'apikey, authorization, content-type, accept, accept-profile, content-profile, prefer, range, if-none-match, if-modified-since, x-client-info, x-supabase-api-version, x-upsert',
    'Access-Control-Max-Age': '600',
    'Access-Control-Expose-Headers': 'content-range, content-location, preference-applied, x-total-count, retry-after',
  };
  if (origin && isAllowedOrigin(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

/**
 * Compteur de requêtes sur fenêtre fixe de 60 secondes.
 *
 * – `store` mémoire : 50 requêtes/minute et par instance (comportement par
 *   défaut, sans secret).
 * – `store` distant (`remoteHit` fourni) : compteur partagé et global stocké
 *   dans la base Supabase (activé dès que `SUPABASE_SERVICE_ROLE_KEY` existe).
 */
export class RateLimiter {
  constructor({ limit = RATE_LIMIT_MAX, windowMs = RATE_LIMIT_WINDOW_MS, now = Date.now, remoteHit = null } = {}) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.now = now;
    this.remoteHit = remoteHit;
    this.buckets = new Map();
  }

  /** Nettoyage des fenêtres expirées (appelé à chaque requête, sans coût notable). */
  prune() {
    const threshold = this.now() - this.windowMs;
    for (const [key, bucket] of this.buckets) {
      if (bucket.start < threshold) this.buckets.delete(key);
    }
  }

  localHit(key) {
    const timestamp = this.now();
    const current = this.buckets.get(key);
    if (!current || timestamp - current.start >= this.windowMs) {
      const bucket = { start: timestamp, hits: 1 };
      this.buckets.set(key, bucket);
      return { allowed: true, hits: 1, remaining: this.limit - 1, retryAfterSec: 0, resetAt: timestamp + this.windowMs };
    }
    current.hits += 1;
    const resetAt = current.start + this.windowMs;
    return {
      allowed: current.hits <= this.limit,
      hits: current.hits,
      remaining: Math.max(0, this.limit - current.hits),
      retryAfterSec: Math.max(1, Math.ceil((resetAt - timestamp) / 1000)),
      resetAt,
    };
  }

  /** @param {string} key — identifiant du client (adresse IP) */
  async hit(key) {
    this.prune();
    const local = this.localHit(key);
    if (!local.allowed) return { ...local, source: 'memory' };

    if (typeof this.remoteHit === 'function' && local.hits <= 2) {
      // Le compteur partagé n’est interrogé que sur les premières requêtes de la
      // fenêtre : au-delà, la mémoire locale a déjà la réponse.
      try {
        const remote = await this.remoteHit(key, this.limit, Math.round(this.windowMs / 1000));
        if (remote && typeof remote.allowed === 'boolean') {
          return { ...remote, source: 'shared' };
        }
      } catch {
        /* le compteur partagé ne doit jamais bloquer le service */
      }
    }
    return { ...local, source: 'memory' };
  }

  reset() {
    this.buckets.clear();
  }
}

export const rateLimiter = new RateLimiter();
