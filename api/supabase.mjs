/**
 * v76.0 — Reverse proxy filtrant devant Supabase.
 *
 * L’application (site, PWA et APK) n’appelle plus `*.supabase.co` directement :
 * elle appelle `/api/supabase/<chemin>`. Chaque requête passe par ici et est :
 *   1. limitée à **50 requêtes par minute et par adresse IP** ;
 *   2. filtrée (méthode, chemin d’API, motifs d’attaque, taille, origine) ;
 *   3. transmise à Supabase avec une liste blanche d’en-têtes ;
 *   4. renvoyée au client avec des en-têtes de sécurité.
 *
 * Rien n’est journalisé du contenu (ni jeton, ni corps de requête).
 */

import {
  FORWARDED_REQUEST_HEADERS,
  FORWARDED_RESPONSE_HEADERS,
  MAX_BODY_BYTES,
  UPSTREAM_TIMEOUT_MS,
  clientIp,
  corsHeaders,
  inspectRequest,
  rateLimiter,
  RATE_LIMIT_MAX,
  RATE_LIMIT_WINDOW_MS,
} from './_lib/security.mjs';
import {
  apikeySchema,
  contentLengthSchema,
  contentTypeSchema,
  methodSchema,
  originSchema,
  parseWith,
  proxyPathSchema,
} from './_lib/validation.mjs';

const DEFAULT_UPSTREAM = 'https://bfccjtyaoiubvlpflyee.supabase.co';

function upstreamBase() {
  const configured = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_UPSTREAM;
  return String(configured).replace(/\/+$/, '');
}

/**
 * Compteur partagé (global) : activé seulement si la clé de service est
 * présente côté serveur Vercel. Sans elle, la limite reste appliquée par
 * instance (50 req/min), ce qui suffit à couper un flood.
 */
async function remoteRateLimitHit(key, limit, windowSeconds) {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return null;
  try {
    const response = await fetch(`${upstreamBase()}/rest/v1/rpc/hit_rate_limit`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        authorization: `Bearer ${serviceKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ p_key: key, p_limit: limit, p_window_seconds: windowSeconds }),
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return null;
    const payload = await response.json();
    if (!payload || typeof payload.allowed !== 'boolean') return null;
    return {
      allowed: payload.allowed,
      hits: Number(payload.hits ?? 0),
      remaining: Number(payload.remaining ?? 0),
      retryAfterSec: Number(payload.retry_after_sec ?? 0),
      resetAt: Date.now() + Number(payload.retry_after_sec ?? 0) * 1000,
    };
  } catch {
    return null;
  }
}

function pickHeaders(source, names) {
  const result = {};
  for (const name of names) {
    const value = source[name];
    if (value !== undefined && value !== null) result[name] = Array.isArray(value) ? value.join(', ') : value;
  }
  return result;
}

async function readBody(req, limit) {
  if (!req || typeof req[Symbol.asyncIterator] !== 'function') return { body: undefined, tooLarge: false };
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) return { body: undefined, tooLarge: true };
    chunks.push(chunk);
  }
  return { body: chunks.length ? Buffer.concat(chunks) : undefined, tooLarge: false };
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  for (const [key, value] of Object.entries(extraHeaders)) res.setHeader(key, value);
  res.end(body);
}

/**
 * Paramètre interne posé par la règle de réécriture Vercel :
 * `/api/supabase/(.*)` → `/api/supabase?__waf_path=$1`.
 * (Vercel n’implémente pas de route attrape-tout pour le dossier `api/`
 * en dehors de Next.js : le fichier est monté à son chemin littéral.)
 */
export const INTERNAL_PATH_PARAM = '__waf_path';

/** Chemin Supabase demandé, quel que soit le mode d’appel. */
export function resolveUpstreamPath(req) {
  const candidates = [req?.query?.[INTERNAL_PATH_PARAM], req?.query?.path];
  for (const value of candidates) {
    if (Array.isArray(value) && value.length) return value.filter(Boolean).join('/');
    if (typeof value === 'string' && value) return value;
  }

  const url = String(req?.url || '');
  const withoutQuery = url.split('?')[0];
  for (const prefix of ['/api/supabase/', '/api/supabase?']) {
    if (withoutQuery.startsWith(prefix)) return withoutQuery.slice(prefix.length);
  }
  return '';
}

/** Chaîne de requête transmise à Supabase, sans les paramètres internes. */
export function stripInternalQuery(search) {
  const clean = String(search || '')
    .split('&')
    .filter((pair) => {
      if (!pair) return false;
      const key = decodeURIComponent(pair.split('=')[0] || '');
      return key !== INTERNAL_PATH_PARAM && key !== 'path';
    })
    .join('&');
  return clean;
}

export default async function handler(req, res) {
  const origin = req.headers?.origin;
  const cors = corsHeaders(origin);

  for (const [key, value] of Object.entries(cors)) res.setHeader(key, value);
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('x-supabase-proxy', 'nova-waf-v1');

  // Pré-vérification CORS : aucune requête n’est transmise.
  if (String(req.method).toUpperCase() === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('cache-control', 'no-store');
    res.end();
    return;
  }

  /* 1. Quota : 50 requêtes / minute / IP ------------------------------- */
  const ip = clientIp(req.headers);
  const quota = await rateLimiter.hit(ip);
  res.setHeader('x-ratelimit-limit', String(RATE_LIMIT_MAX));
  res.setHeader('x-ratelimit-window', String(Math.round(RATE_LIMIT_WINDOW_MS / 1000)));
  res.setHeader('x-ratelimit-remaining', String(Math.max(0, quota.remaining)));
  if (!quota.allowed) {
    sendJson(
      res,
      429,
      {
        error: 'rate_limited',
        message: `Trop de requêtes : ${RATE_LIMIT_MAX} par minute maximum. Réessaie dans ${quota.retryAfterSec || 60} s.`,
        retryAfterSec: quota.retryAfterSec || 60,
      },
      { 'retry-after': String(quota.retryAfterSec || 60) }
    );
    return;
  }

  /* 2. Forme de la requête (zod) : structure avant tout traitement ----- */
  const methodShape = parseWith(methodSchema, String(req.method || '').toUpperCase(), {
    status: 405,
    code: 'WAF-METHOD',
  });
  if (!methodShape.ok) {
    sendJson(res, methodShape.status, {
      error: 'blocked_by_proxy',
      rule: methodShape.code,
      message: methodShape.message,
    });
    return;
  }

  // Le chemin est contrôlé **après décodage** : `%22`, `%5C` ou `%00` ne
  // contournent donc pas la règle de forme.
  const rawPath = resolveUpstreamPath(req);
  let decodedPath = rawPath;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch {
    sendJson(res, 400, {
      error: 'blocked_by_proxy',
      rule: 'WAF-ENCODING',
      message: 'Encodage d’URL invalide.',
    });
    return;
  }

  const pathShape = parseWith(proxyPathSchema, decodedPath, {
    status: 400,
    code: 'WAF-PATH-SHAPE',
  });
  if (!pathShape.ok) {
    sendJson(res, pathShape.status, {
      error: 'blocked_by_proxy',
      rule: pathShape.code,
      message: pathShape.message,
    });
    return;
  }

  const originHeader = req.headers?.origin;
  if (originHeader !== undefined && originHeader !== '') {
    const originShape = parseWith(
      originSchema,
      Array.isArray(originHeader) ? originHeader.join(', ') : String(originHeader),
      { status: 400, code: 'WAF-ORIGIN-SHAPE' }
    );
    if (!originShape.ok) {
      sendJson(res, originShape.status, {
        error: 'blocked_by_proxy',
        rule: originShape.code,
        message: originShape.message,
      });
      return;
    }
  }

  const apikeyHeader = req.headers?.apikey;
  if (apikeyHeader !== undefined && apikeyHeader !== '') {
    const keyShape = parseWith(
      apikeySchema,
      Array.isArray(apikeyHeader) ? String(apikeyHeader[0]) : String(apikeyHeader),
      { status: 401, code: 'WAF-APIKEY' }
    );
    if (!keyShape.ok) {
      sendJson(res, keyShape.status, {
        error: 'blocked_by_proxy',
        rule: keyShape.code,
        message: keyShape.message,
      });
      return;
    }
  }

  const verb = String(req.method || '').toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(verb)) {
    const contentType = req.headers?.['content-type'];
    if (contentType !== undefined && contentType !== '') {
      const typeShape = parseWith(
        contentTypeSchema,
        Array.isArray(contentType) ? String(contentType[0]) : String(contentType),
        { status: 415, code: 'WAF-CONTENT-TYPE' }
      );
      if (!typeShape.ok) {
        sendJson(res, typeShape.status, {
          error: 'blocked_by_proxy',
          rule: typeShape.code,
          message: typeShape.message,
        });
        return;
      }
    }
    const declaredLength = req.headers?.['content-length'];
    if (declaredLength !== undefined && declaredLength !== '') {
      const lengthShape = parseWith(contentLengthSchema, String(declaredLength), {
        status: 400,
        code: 'WAF-CONTENT-LENGTH',
      });
      if (!lengthShape.ok) {
        sendJson(res, lengthShape.status, {
          error: 'blocked_by_proxy',
          rule: lengthShape.code,
          message: lengthShape.message,
        });
        return;
      }
      if (lengthShape.data > MAX_BODY_BYTES) {
        sendJson(res, 413, {
          error: 'payload_too_large',
          message: `Corps de requête limité à ${Math.round(MAX_BODY_BYTES / 1024)} Ko.`,
        });
        return;
      }
    }
  }

  /* 3. Filtrage (chemin, motifs, origine, apikey) ---------------------- */
  const path = resolveUpstreamPath(req);
  const pathname = `/${path}`;
  const search = stripInternalQuery(String(req.url || '').split('?')[1] || '');
  const decision = inspectRequest({
    method: req.method,
    url: search ? `${pathname}?${search}` : pathname,
    headers: req.headers || {},
  });

  if (!decision.ok) {
    sendJson(res, decision.status ?? 403, {
      error: 'blocked_by_proxy',
      rule: decision.code,
      message: decision.reason ?? 'Requête refusée par le pare-feu.',
    });
    return;
  }

  /* 4. Corps borné (256 Ko) -------------------------------------------- */
  let body;
  if (!['GET', 'HEAD', 'DELETE'].includes(String(req.method).toUpperCase())) {
    const read = await readBody(req, MAX_BODY_BYTES);
    if (read.tooLarge) {
      sendJson(res, 413, {
        error: 'payload_too_large',
        message: `Corps de requête limité à ${Math.round(MAX_BODY_BYTES / 1024)} Ko.`,
      });
      return;
    }
    body = read.body;
  }

  /* 5. Transmission à Supabase ----------------------------------------- */
  const upstreamQuery = stripInternalQuery(decision.query);
  const target = `${upstreamBase()}/${decision.path}${upstreamQuery ? `?${upstreamQuery}` : ''}`;
  const headers = pickHeaders(req.headers || {}, FORWARDED_REQUEST_HEADERS);
  headers.host = new URL(upstreamBase()).host;

  const timeout = AbortSignal.timeout ? AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) : undefined;
  let upstream;
  try {
    upstream = await fetch(target, {
      method: req.method,
      headers,
      body: body && body.length ? body : undefined,
      redirect: 'manual',
      signal: timeout,
    });
  } catch (error) {
    const aborted = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    sendJson(res, aborted ? 504 : 502, {
      error: aborted ? 'upstream_timeout' : 'upstream_unreachable',
      message: aborted
        ? 'Le serveur Cloud ne répond pas dans le délai imparti.'
        : 'Le serveur Cloud est momentanément injoignable.',
    });
    return;
  }

  /* 5. Réponse filtrée -------------------------------------------------- */
  res.statusCode = upstream.status;
  const responseHeaders = pickHeaders(
    Object.fromEntries(upstream.headers.entries()),
    FORWARDED_RESPONSE_HEADERS
  );
  for (const [key, value] of Object.entries(responseHeaders)) res.setHeader(key, value);
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-ratelimit-remaining', String(Math.max(0, quota.remaining)));

  if (req.method === 'HEAD' || upstream.status === 204 || upstream.status === 304) {
    res.end();
    return;
  }

  const buffer = Buffer.from(await upstream.arrayBuffer());
  res.setHeader('content-length', String(buffer.length));
  res.end(buffer);
}
