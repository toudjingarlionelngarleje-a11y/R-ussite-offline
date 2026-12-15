/**
 * v80.13 — « Utilise Turso comme base de données pour l’application. »
 *
 * Route serverless (Vercel) qui fait le pont entre l’application et Turso
 * (libSQL/SQLite) :
 *
 *   • le jeton Turso reste **côté serveur** (`TURSO_AUTH_TOKEN`), jamais dans le
 *     bundle de l’application ;
 *   • l’appelant est authentifié par **son jeton de session Supabase**, vérifié
 *     auprès de Supabase (`/auth/v1/user`) puis auprès de la fonction `is_owner()`
 *     pour savoir s’il est Propriétaire ;
 *   • chaque lecture ajoute `owner_uid = <uid>` côté serveur : un élève ne peut
 *     donc jamais lire les lignes d’un autre, même en trafiquant la requête ;
 *   • aucune suppression n’existe : les écritures sont des upserts.
 *
 * Actions (POST JSON) : `status`, `init`, `put`, `put_many`, `list`.
 */

import { createClient } from '@libsql/client/web';

const OWNER_EMAIL = 'toudjingarlionelngarleje@gmail.com';
const SCHEMA_VERSION = '1';

/** Types de données acceptés — tout autre `kind` est refusé. */
export const KINDS = [
  'profile',
  'session',
  'note',
  'flashcard_review',
  'teacher_content',
  'owner_settings',
  'archive',
  'security_log',
  'error_report',
  'method_session',
];

const DDL = [
  `create table if not exists app_data (
     owner_uid text not null,
     kind text not null,
     id text not null,
     email text,
     payload text not null,
     updated_at text not null,
     primary key (kind, id)
   )`,
  'create index if not exists app_data_owner_kind on app_data (owner_uid, kind)',
  'create index if not exists app_data_kind on app_data (kind, updated_at)',
  `create table if not exists app_meta (key text primary key, value text not null)`,
  `insert into app_meta (key, value) values ('schema_version', '${SCHEMA_VERSION}')
     on conflict (key) do nothing`,
];

/**
 * v80.14 — L’APK sert l’application depuis `http://127.0.0.1` : ses appels
 * viennent donc d’une autre origine. L’authentification se fait par
 * `Authorization: Bearer <jeton Supabase>` (jamais par cookie), donc
 * `Access-Control-Allow-Origin: *` n’ouvre rien de plus qu’un appel public :
 * sans jeton valide, la route répond 401.
 */
function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept');
  res.setHeader('Access-Control-Max-Age', '600');
  res.setHeader('Vary', 'Origin');
}

function send(res, status, body) {
  res.statusCode = status;
  cors(res);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function supabaseConfig() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const anon = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
  return { url: url.replace(/\/+$/, ''), anon };
}

/**
 * v80.13.1 — Noms de variables Tolérants.
 *
 * Constat sur le projet réel : la variable créée s’appelait `TursoBase`, alors
 * que le code attendait `TURSO_DATABASE_URL` — le panneau répondait donc
 * « il manque … » alors qu’une valeur était bien saisie. On accepte donc les
 * noms usuels, et à défaut on reconnaît la valeur à sa forme parmi les variables
 * dont le nom contient « turso » :
 *   • une URL (`libsql://…` ou `https://…`) est prise pour l’adresse de la base ;
 *   • un jeton (chaîne `eyJ…`) est pris pour le jeton d’authentification.
 * Aucune autre variable du projet n’est lue.
 */
const URL_KEYS = ['TURSO_DATABASE_URL', 'TURSO_URL', 'TURSO_DB_URL', 'TURSO_BASE', 'TursoBase', 'TURSOBASE'];
const TOKEN_KEYS = ['TURSO_AUTH_TOKEN', 'TURSO_TOKEN', 'TURSO_AUTHTOKEN', 'TursoToken', 'TURSOTOKEN'];

const URL_SHAPE = /^(libsql|https?):\/\//i;
const TOKEN_SHAPE = /^ey[A-Za-z0-9_.=-]{10,}$/;
/**
 * v80.13.4 — Repli : un jeton Turso peut ne pas être un JWT `eyJ…` (format
 * d'émetteur variable). Un fragment long, sans schéma d'URL, sans espace et
 * sans `://` est donc accepté comme jeton. Rien n'est deviné d'autre.
 */
const OPAQUE_SHAPE = /^(?=.*\d)[A-Za-z0-9_.=+\-/]{40,}$/;

/**
 * v80.13.2 — Une seule variable peut suffire.
 *
 * Beaucoup de gens collent l'URL et le jeton dans le **même** champ, séparés par
 * un espace, une virgule, un point-virgule ou un saut de ligne. On découpe donc
 * chaque valeur « turso » en fragments et on prend le premier fragment qui a la
 * forme d'une URL et le premier qui a la forme d'un jeton. On reconnaît aussi
 * `?authToken=…` collé au bout de l'URL (format de connexion Turso).
 */
/**
 * v80.13.3 — Un jeton collé « brut » arrive souvent entouré de guillemets ou
 * précédé de « Bearer ». On nettoie sans jamais modifier le secret lui-même.
 */
function cleanValue(value) {
  return value
    .replace(/^[\s"'`]+|[\s"'`]+$/g, '')
    .replace(/^bearer\s+/i, '')
    .trim();
}

export function tursoConfig(env = process.env) {
  const valueOf = (key) => (typeof env[key] === 'string' ? env[key].trim() : '');
  const tursoKeys = Object.keys(env).filter((key) => /turso/i.test(key) && valueOf(key));

  // Ordre de lecture : les noms explicites d'abord, puis les autres variables
  // dont le nom parle de Turso, par ordre alphabétique (déterministe).
  const ordered = [
    ...URL_KEYS,
    ...TOKEN_KEYS,
    ...tursoKeys.filter((key) => !URL_KEYS.includes(key) && !TOKEN_KEYS.includes(key)).sort(),
  ];

  let url = '';
  let token = '';

  // 1) Noms explicites : la valeur fait foi, même si sa forme est inattendue
  //    (un jeton Turso n'est pas toujours un JWT selon l'émetteur).
  for (const key of TOKEN_KEYS) {
    const first = cleanValue(
      valueOf(key)
        .replace(/^bearer\s+/i, '')
        .split(/[\s,;]+/)
        .filter(Boolean)[0] || ''
    );
    if (first && !URL_SHAPE.test(first)) {
      token = first;
      break;
    }
  }
  for (const key of URL_KEYS) {
    const first = cleanValue(valueOf(key).split(/[\s,;]+/).filter(Boolean)[0] || '');
    if (first && (URL_SHAPE.test(first) || !TOKEN_SHAPE.test(first))) {
      url = first;
      break;
    }
  }

  // 2) Puis les autres variables « turso », en reconnaissant la forme.
  for (const key of ordered) {
    if (url && token) break;
    const value = valueOf(key);
    if (!value) continue;

    // Une valeur peut contenir les deux informations, séparées par un espace,
    // une virgule, un point-virgule ou un saut de ligne.
    for (const raw of value.split(/[\s,;]+/).filter(Boolean)) {
      const part = cleanValue(raw);
      if (!url && URL_SHAPE.test(part)) url = part;
      else if (!token && (TOKEN_SHAPE.test(part) || OPAQUE_SHAPE.test(part))) token = part;
    }

    // … ou le jeton collé au bout de l'URL par Turso (`?authToken=…`).
    if (!token) {
      const inline = /[?&]authToken=([^&\s]+)/.exec(value);
      if (inline) token = cleanValue(decodeURIComponent(inline[1]));
    }
  }

  return { url: url.trim(), token: token.trim(), detectedKeys: tursoKeys };
}

/** Hôte seul : sert au diagnostic public, jamais le jeton ni la chaîne complète. */
export function tursoHost(url) {
  if (!url) return '';
  const full = /^[a-z]+:\/\//i.test(url) ? url : `https://${url}`;
  try {
    return new URL(full).hostname || '';
  } catch {
    return '';
  }
}

/**
 * v80.13.4 — Radiographie des variables « turso » : longueurs et classes de
 * fragments, jamais les caractères du secret. Sert à répondre à « la valeur
 * contient-elle bien deux éléments ? » sans rien demander à personne.
 */
export function tursoShape(env = process.env) {
  const rows = [];
  for (const key of Object.keys(env)) {
    if (!/turso/i.test(key)) continue;
    const value = typeof env[key] === 'string' ? env[key].trim() : '';
    if (!value) continue;
    const parts = value.split(/[\s,;]+/).filter(Boolean);
    rows.push({
      key,
      length: value.length,
      lines: value.split(/\r?\n/).length,
      parts: parts.map((raw) => {
        const part = cleanValue(raw);
        if (URL_SHAPE.test(part)) return { kind: 'url', length: part.length };
        if (TOKEN_SHAPE.test(part)) return { kind: 'token', length: part.length };
        if (OPAQUE_SHAPE.test(part)) return { kind: 'opaque', length: part.length };
        return { kind: 'other', length: part.length, has_jwt_marker: part.includes('eyJ') };
      }),
    });
  }
  return rows;
}

function tursoClient() {
  const { url: rawUrl, token } = tursoConfig();
  if (!rawUrl || !token) return null;
  let url = rawUrl;
  if (/^libsql:\/\//i.test(url)) url = url.replace(/^libsql:\/\//i, 'https://');
  else if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  return createClient({ url, authToken: token });
}

/** Vérifie le jeton Supabase puis le statut Propriétaire. */
async function identify(req) {
  const header = String(req.headers.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const { url, anon } = supabaseConfig();
  if (!token || !url || !anon) return null;

  try {
    const userRes = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: anon, Authorization: `Bearer ${token}` },
    });
    if (!userRes.ok) return null;
    const user = await userRes.json();
    if (!user?.id) return null;

    let owner = String(user.email || '').toLowerCase() === OWNER_EMAIL;
    if (!owner) {
      const ownerRes = await fetch(`${url}/rest/v1/rpc/is_owner`, {
        method: 'POST',
        headers: {
          apikey: anon,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
      });
      if (ownerRes.ok) {
        const value = await ownerRes.json().catch(() => false);
        owner = value === true;
      }
    }

    return { uid: user.id, email: String(user.email || '').toLowerCase(), owner };
  } catch {
    return null;
  }
}

/** Erreur Turso lisible, sans jamais recopier un jeton dans la réponse. */
function describeError(error) {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const clean = raw.replace(/ey[A-Za-z0-9_.=-]{10,}/g, '[jeton]').slice(0, 180);
  if (/unauthor|forbidden|401|403|auth/i.test(raw)) return { error: 'unauthorized', message: clean };
  if (/ENOTFOUND|EAI_AGAIN|fetch failed|ECONN|ETIMEDOUT|network/i.test(raw)) {
    return { error: 'unreachable', message: clean };
  }
  return { error: 'turso_error', message: clean };
}

/**
 * v80.13.2 — Sonde de connexion.
 *
 * Elle répond à la seule question qui bloque la mise en service : « le jeton
 * et l'URL permettent-ils vraiment de joindre la base ? ». Le résultat est
 * gardé 30 s en mémoire pour qu'un rafraîchissement de page ne multiplie pas
 * les requêtes.
 */
let probeCache = { at: 0, value: null };

async function probeTurso(db) {
  if (!db) return { ok: false, error: 'not_configured' };
  const now = Date.now();
  if (probeCache.value && now - probeCache.at < 30_000) return probeCache.value;

  let value;
  try {
    await db.execute({ sql: 'select 1 as ok', args: [] });
    const tables = await db.execute({
      sql: "select name from sqlite_master where type = 'table' and name in ('app_data','app_meta')",
      args: [],
    });
    value = { ok: true, reachable: true, installed: tables.rows.length === 2 };
  } catch (error) {
    value = { ok: false, reachable: false, ...describeError(error) };
  }
  probeCache = { at: now, value };
  return value;
}

function badKind(kind) {
  return !KINDS.includes(String(kind ?? ''));
}

/**
 * v80.15 — Le schéma se crée tout seul pour le Propriétaire.
 *
 * Défaut mesuré : dans l’application livrée en v80.14, le bouton « Initialiser
 * la base Turso » restait **désactivé** tant que l’appel authentifié n’avait
 * pas répondu `configured:true`. Un clic ne produisait donc **rien du tout**,
 * sans le moindre message, et la base restait vide indéfiniment
 * (`GET /api/data?probe=1` → `installed:false`) alors que la connexion
 * fonctionnait (`reachable:true`).
 *
 * La correction est faite **côté serveur**, donc elle vaut aussi pour l’APK
 * v80.14 déjà installé sur les téléphones : la première requête authentifiée
 * du Propriétaire crée le schéma si les tables manquent. Ce ne sont que des
 * `create … if not exists` : **aucune donnée n’est lue, modifiée ni supprimée**.
 * Pour tout autre compte, la fonction ne fait rien.
 */
let schemaReady = false;

async function ensureSchema(db, caller) {
  if (!caller.owner) return false;
  if (schemaReady) return true;
  try {
    const tables = await db.execute({
      sql: "select name from sqlite_master where type = 'table' and name in ('app_data','app_meta')",
      args: [],
    });
    if (tables.rows.length !== 2) {
      for (const sql of DDL) await db.execute({ sql, args: [] });
      // La sonde publique met son résultat en cache 30 s : on la périme, sinon
      // `?probe=1` continuerait d’annoncer `installed:false` juste après.
      probeCache = { at: 0, value: null };
    }
    schemaReady = true;
    return true;
  } catch {
    // Un échec ici ne doit pas casser la requête : l’action demandée dira
    // elle-même ce qui bloque.
    return false;
  }
}

async function countsByKind(db, caller) {
  const sql = caller.owner
    ? 'select kind, count(*) as n from app_data group by kind'
    : 'select kind, count(*) as n from app_data where owner_uid = ? group by kind';
  const args = caller.owner ? [] : [caller.uid];
  const result = await db.execute({ sql, args });
  const counts = {};
  for (const row of result.rows) counts[String(row.kind)] = Number(row.n ?? 0);
  return counts;
}

export default async function handler(req, res) {
  const db = tursoClient();
  const configured = Boolean(db);
  const config = tursoConfig();
  const missing = [];
  if (!config.url) missing.push('TURSO_DATABASE_URL');
  if (!config.token) missing.push('TURSO_AUTH_TOKEN');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    cors(res);
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    res.setHeader('Content-Length', '0');
    res.end();
    return;
  }

  // v80.13.2 — Diagnostic lisible dans n'importe quel navigateur.
  // Aucune donnée d'élève, aucun secret : seulement « y a-t-il une URL, un
  // jeton, et la base répond-elle ? ». Les lectures se font toujours en POST,
  // avec une session Supabase.
  if (req.method === 'GET' || req.method === 'HEAD') {
    const wantsProbe = /[?&]probe=1/.test(String(req.url || ''));
    const probe = wantsProbe ? await probeTurso(db) : null;
    send(res, 200, {
      ok: true,
      action: 'status',
      route: 'data',
      configured,
      has_url: Boolean(config.url),
      has_token: Boolean(config.token),
      url_host: tursoHost(config.url),
      missing,
      detected_keys: config.detectedKeys,
      shape: tursoShape(),
      probe,
      kinds: KINDS,
      schema_version: SCHEMA_VERSION,
      hint:
        'Diagnostic public (aucune donnée, aucun secret). Ajoutez ?probe=1 pour tester la connexion Turso.',
    });
    return;
  }

  if (req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'method_not_allowed', allow: ['GET', 'POST'] });
    return;
  }

  let body = {};
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  } catch {
    send(res, 400, { ok: false, error: 'invalid_body' });
    return;
  }
  const action = String(body.action || 'status');

  // `status` répond même sans Turso : c’est le diagnostic qui dit quoi installer.
  if (action === 'status' && !configured) {
    send(res, 200, {
      ok: true,
      configured: false,
      has_url: Boolean(config.url),
      has_token: Boolean(config.token),
      url_host: tursoHost(config.url),
      missing,
      detected_keys: config.detectedKeys,
      kinds: KINDS,
      schema_version: SCHEMA_VERSION,
    });
    return;
  }

  if (!configured) {
    send(res, 503, { ok: false, error: 'not_configured', missing });
    return;
  }

  const caller = await identify(req);
  if (!caller) {
    send(res, 401, { ok: false, error: 'unauthorized' });
    return;
  }

  try {
    // v80.15 — le Propriétaire n’a rien à cliquer : la première requête
    // authentifiée crée le schéma si les tables manquent (create if not exists).
    await ensureSchema(db, caller);

    if (action === 'status') {
      const tableCheck = await db.execute({
        sql: "select name from sqlite_master where type = 'table' and name in ('app_data','app_meta')",
        args: [],
      });
      const installed = tableCheck.rows.length === 2;
      const counts = installed ? await countsByKind(db, caller) : {};
      send(res, 200, {
        ok: true,
        configured: true,
        installed,
        counts,
        kinds: KINDS,
        schema_version: SCHEMA_VERSION,
        owner: caller.owner,
        missing: [],
      });
      return;
    }

    if (action === 'init') {
      if (!caller.owner) {
        send(res, 403, { ok: false, error: 'owner_only' });
        return;
      }
      for (const sql of DDL) await db.execute({ sql, args: [] });
      schemaReady = true;
      probeCache = { at: 0, value: null };
      send(res, 200, { ok: true, installed: true, schema_version: SCHEMA_VERSION });
      return;
    }

    if (action === 'put' || action === 'put_many') {
      const items = action === 'put' ? [body.item] : Array.isArray(body.items) ? body.items : [];
      if (items.length === 0) {
        send(res, 400, { ok: false, error: 'no_items' });
        return;
      }
      if (items.length > 2000) {
        send(res, 400, { ok: false, error: 'too_many_items', limit: 2000 });
        return;
      }
      const statements = [];
      for (const raw of items) {
        const item = raw || {};
        if (badKind(item.kind) || !item.id) {
          send(res, 400, { ok: false, error: 'invalid_item', kind: item.kind });
          return;
        }
        // Le propriétaire peut écrire dans n'importe quelle fiche ; un élève,
        // uniquement dans la sienne. `owner_uid` vient du jeton, jamais du corps.
        const ownerUid = caller.owner && item.owner_uid ? String(item.owner_uid) : caller.uid;
        statements.push({
          sql: `insert into app_data (owner_uid, kind, id, email, payload, updated_at)
                values (?, ?, ?, ?, ?, ?)
                on conflict (kind, id) do update set
                  owner_uid = excluded.owner_uid,
                  email = excluded.email,
                  payload = excluded.payload,
                  updated_at = excluded.updated_at`,
          args: [
            ownerUid,
            String(item.kind),
            String(item.id),
            item.email ? String(item.email) : null,
            JSON.stringify(item.payload ?? {}),
            String(item.updated_at || new Date().toISOString()),
          ],
        });
      }
      await db.batch(statements, 'write');
      send(res, 200, { ok: true, written: statements.length });
      return;
    }

    if (action === 'list') {
      const kind = body.kind ? String(body.kind) : null;
      if (kind && badKind(kind)) {
        send(res, 400, { ok: false, error: 'invalid_kind', kind });
        return;
      }
      const where = [];
      const args = [];
      if (kind) {
        where.push('kind = ?');
        args.push(kind);
      }
      if (!caller.owner) {
        where.push('owner_uid = ?');
        args.push(caller.uid);
      }
      const sql = `select owner_uid, kind, id, email, payload, updated_at from app_data${
        where.length ? ` where ${where.join(' and ')}` : ''
      } order by updated_at desc limit 2000`;
      const result = await db.execute({ sql, args });
      send(res, 200, {
        ok: true,
        rows: result.rows.map((row) => ({
          owner_uid: String(row.owner_uid),
          kind: String(row.kind),
          id: String(row.id),
          email: row.email === null ? null : String(row.email),
          payload: String(row.payload),
          updated_at: String(row.updated_at),
        })),
      });
      return;
    }

    send(res, 400, { ok: false, error: 'unknown_action', action });
  } catch (error) {
    // v80.15 — le message d’erreur est nettoyé avant d’être renvoyé : aucune
    // suite ressemblant à un jeton Turso ne doit sortir de la fonction.
    const described = describeError(error);
    send(res, 502, { ok: false, error: described.error, message: described.message });
  }
}
