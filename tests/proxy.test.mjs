/**
 * v76.0 — Tests réels du reverse proxy filtrant.
 *
 * On démarre (1) un faux serveur Supabase et (2) un serveur local qui exécute
 * la vraie fonction Vercel `api/supabase.mjs`. Le serveur local reproduit la
 * règle de réécriture de `vercel.json` :
 *   /api/supabase/(.*)  →  /api/supabase?__waf_path=$1
 * (Vercel ne monte pas de route attrape-tout pour le dossier `api/`.)
 * Les requêtes sont de véritables requêtes HTTP : seul l’amont est simulé.
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

process.env.SUPABASE_URL = 'http://127.0.0.1:0'; // remplacé après démarrage de l’amont

const { rateLimiter, RATE_LIMIT_MAX } = await import('../api/_lib/security.mjs');

let upstream;
let proxy;
let handler;

const upstreamUrl = () => `http://127.0.0.1:${upstream.address().port}`;
const proxyUrl = () => `http://127.0.0.1:${proxy.address().port}`;

function startUpstream() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        res.setHeader('content-type', 'application/json');
        res.setHeader('content-range', '0-0/1');
        res.end(
          JSON.stringify({
            receivedPath: req.url,
            method: req.method,
            apikey: req.headers.apikey ?? null,
            authorization: req.headers.authorization ?? null,
            bodyLength: body.length,
            bodyPreview: body.slice(0, 120),
          })
        );
      });
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

function startProxy() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      // Réécriture identique à vercel.json : /api/supabase/(.*) → ?__waf_path=$1
      // La chaîne de requête d’origine est conservée telle quelle.
      const raw = req.url || '/';
      const qIndex = raw.indexOf('?');
      const rawPath = qIndex === -1 ? raw : raw.slice(0, qIndex);
      const rawQuery = qIndex === -1 ? '' : raw.slice(qIndex + 1);
      const rest = rawPath.replace(/^\/api\/supabase\/?/, '');
      const merged = [rawQuery, rest ? `__waf_path=${rest}` : ''].filter(Boolean).join('&');
      req.query = { ...Object.fromEntries(new URLSearchParams(rawQuery)), __waf_path: rest };
      req.url = `/api/supabase${merged ? `?${merged}` : ''}`;
      handler(req, res).catch((error) => {
        res.statusCode = 500;
        res.end(`handler error: ${error}`);
      });
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

const OK_HEADERS = {
  apikey: 'anon-test',
  origin: 'https://reussite-offline.vercel.app',
  'x-forwarded-for': '203.0.113.10',
};

before(async () => {
  upstream = await startUpstream();
  process.env.SUPABASE_URL = upstreamUrl();
  ({ default: handler } = await import('../api/supabase.mjs'));
  proxy = await startProxy();
});

after(async () => {
  await new Promise((r) => proxy.close(r));
  await new Promise((r) => upstream.close(r));
});

let ipCounter = 10;
/** Chaque test utilise une IP distincte pour ne pas se marcher dessus. */
function freshIp() {
  ipCounter += 1;
  return `203.0.113.${ipCounter}`;
}

async function call(path, options = {}) {
  const headers = {
    ...OK_HEADERS,
    'x-forwarded-for': options.ip ?? freshIp(),
    ...(options.headers ?? {}),
  };
  for (const [key, value] of Object.entries(headers)) {
    if (value === null) delete headers[key];
  }
  const response = await fetch(`${proxyUrl()}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body,
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* réponse non JSON */
  }
  return { status: response.status, headers: response.headers, text, json };
}

test('une requête légitime est transmise à Supabase', async () => {
  const res = await call('/api/supabase/rest/v1/user_profiles?select=id,name&limit=1');
  assert.equal(res.status, 200);
  assert.equal(res.json.receivedPath, '/rest/v1/user_profiles?select=id,name&limit=1');
  assert.equal(res.json.apikey, 'anon-test');
  assert.equal(res.headers.get('x-supabase-proxy'), 'nova-waf-v1');
  assert.equal(res.headers.get('rate-limit' in {} ? '' : 'x-ratelimit-limit'), String(RATE_LIMIT_MAX));
});

test('le jeton d’autorisation traverse le proxy', async () => {
  const res = await call('/api/supabase/rest/v1/user_profiles?select=id', {
    headers: { authorization: 'Bearer jeton-de-test' },
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.authorization, 'Bearer jeton-de-test');
});

test('les pré-vols CORS sont acceptés sans appel amont', async () => {
  const res = await call('/api/supabase/rest/v1/user_profiles', {
    method: 'OPTIONS',
    headers: { origin: 'http://127.0.0.1:47821' },
  });
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('access-control-allow-origin'), 'http://127.0.0.1:47821');
  assert.match(res.headers.get('access-control-allow-methods'), /GET/);
});

test('une origine inconnue est refusée', async () => {
  const res = await call('/api/supabase/rest/v1/user_profiles', {
    headers: { origin: 'https://pirate.example.com' },
  });
  assert.equal(res.status, 403);
  assert.equal(res.json.rule, 'WAF-ORIGIN');
});

test('une tentative d’injection SQL est bloquée', async () => {
  const res = await call('/api/supabase/rest/v1/user_profiles?select=*%20union%20select%20password_hash');
  assert.equal(res.status, 403);
  assert.equal(res.json.rule, 'WAF-SQLI');
});

test('une tentative de XSS est bloquée', async () => {
  const res = await call('/api/supabase/rest/v1/user_profiles?name=eq.%3Cscript%3Ealert(1)%3C/script%3E');
  assert.equal(res.status, 403);
  assert.equal(res.json.rule, 'WAF-XSS');
});

test('une traversée de chemin est bloquée', async () => {
  const res = await call('/api/supabase/rest/v1/..%2f..%2fsecret');
  assert.equal(res.status, 403);
  assert.ok(['WAF-TRAVERSAL', 'WAF-PATH'].includes(res.json.rule));
});

test('une commande d’escalade Admin__ est bloquée', async () => {
  const res = await call('/api/supabase/rest/v1/user_profiles?name=eq.Admin__root');
  assert.equal(res.status, 403);
  assert.equal(res.json.rule, 'WAF-ESCALATION');
});

test('les chemins hors API Supabase sont refusés', async () => {
  for (const path of ['/api/supabase/admin/users', '/api/supabase/pg/meta']) {
    const res = await call(path);
    assert.equal(res.status, 403, path);
    assert.equal(res.json.rule, 'WAF-PATH', path);
  }
});

test('un chemin vide est refusé dès la validation de forme', async () => {
  for (const path of ['/api/supabase', '/api/supabase/']) {
    const res = await call(path);
    assert.equal(res.status, 400, path);
    assert.equal(res.json.rule, 'WAF-PATH-SHAPE', path);
  }
});

test('un chemin contenant guillemet ou antislash est refusé', async () => {
  // Le chemin est contrôlé après décodage : l’encodage ne contourne pas la règle.
  for (const path of ['/api/supabase/rest/v1/a%22b', '/api/supabase/rest/v1/a%5Cb', '/api/supabase/rest/v1/a%3Cb']) {
    const res = await call(path);
    assert.equal(res.status, 400, path);
    assert.equal(res.json.rule, 'WAF-PATH-SHAPE', path);
  }
});

test('un type de contenu non MIME est refusé sur un corps', async () => {
  const res = await call('/api/supabase/rest/v1/user_profiles', {
    method: 'POST',
    headers: { 'content-type': 'application/json<script>' },
    body: '{"a":1}',
  });
  assert.equal(res.status, 415);
  assert.equal(res.json.rule, 'WAF-CONTENT-TYPE');
});

test('une méthode non autorisée est refusée', async () => {
  const status = await new Promise((resolve, reject) => {
    const req = http.request(
      `${proxyUrl()}/api/supabase/rest/v1/user_profiles`,
      { method: 'TRACE', headers: { ...OK_HEADERS, 'x-forwarded-for': freshIp() } },
      (res) => {
        res.resume();
        resolve(res.statusCode);
      }
    );
    req.on('error', reject);
    req.end();
  });
  assert.equal(status, 405);
});

test('une requête sans clé publique est refusée', async () => {
  const res = await call('/api/supabase/rest/v1/user_profiles', { headers: { apikey: null } });
  assert.equal(res.status, 401);
  assert.equal(res.json.rule, 'WAF-APIKEY');
});

test('un corps de plus de 256 Ko est refusé', async () => {
  const big = 'x'.repeat(300 * 1024);
  const res = await call('/api/supabase/rest/v1/user_profiles', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ note: big }),
  });
  assert.equal(res.status, 413);
  assert.equal(res.json.error, 'payload_too_large');
});

test('un petit corps JSON est transmis intact', async () => {
  const payload = JSON.stringify({ name: 'Koubia', note: 'révision du chapitre 3' });
  const res = await call('/api/supabase/rest/v1/user_profiles', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: payload,
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.bodyLength, payload.length);
  assert.match(res.json.bodyPreview, /Koubia/);
});

test('la 51e requête de la même IP est bloquée (50/minute)', async () => {
  rateLimiter.reset();
  const ip = '198.51.100.77';
  const statuses = [];
  for (let i = 0; i < RATE_LIMIT_MAX; i += 1) {
    const res = await call('/api/supabase/rest/v1/catalog_releases?select=version', { ip });
    statuses.push(res.status);
  }
  assert.deepEqual([...new Set(statuses)], [200], 'les 50 premières doivent passer');

  const blocked = await call('/api/supabase/rest/v1/catalog_releases?select=version', { ip });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.json.error, 'rate_limited');
  assert.equal(blocked.headers.get('retry-after'), '60');
  assert.equal(blocked.headers.get('x-ratelimit-remaining'), '0');

  // Une autre adresse IP n’est pas affectée par ce quota.
  const other = await call('/api/supabase/rest/v1/catalog_releases?select=version', { ip: '198.51.100.78' });
  assert.equal(other.status, 200);
});

test('un amont injoignable renvoie 502 sans fuite', async () => {
  const saved = process.env.SUPABASE_URL;
  process.env.SUPABASE_URL = 'http://127.0.0.1:1';
  try {
    const res = await call('/api/supabase/rest/v1/user_profiles?select=id');
    assert.equal(res.status, 502);
    assert.equal(res.json.error, 'upstream_unreachable');
    assert.equal(res.text.includes('127.0.0.1'), false);
  } finally {
    process.env.SUPABASE_URL = saved;
  }
});

test('la réécriture interne ne fuite jamais vers Supabase', async () => {
  const res = await call('/api/supabase/rest/v1/catalog_releases?select=version&limit=1');
  assert.equal(res.status, 200);
  assert.equal(res.json.receivedPath, '/rest/v1/catalog_releases?select=version&limit=1');
  assert.doesNotMatch(res.json.receivedPath, /__waf_path/);
});

test('sans chemin Supabase, la requête est refusée', async () => {
  const res = await call('/api/supabase');
  assert.equal(res.status, 400);
  assert.equal(res.json.error, 'blocked_by_proxy');
  assert.equal(res.json.rule, 'WAF-PATH-SHAPE');
});
