/**
 * v80.13 — « Utilise Turso comme base de données pour l’application. »
 *
 * Ce que ces tests verrouillent :
 *
 * 1. **Le jeton Turso ne fuit pas** : il n’apparaît que dans la fonction
 *    serveur (`api/data.mjs`), jamais dans `src/`.
 * 2. **L’accès est filtré côté serveur** : `owner_uid = ?` est ajouté par la
 *    route, jamais fourni par le client ; sans session Supabase valide, la
 *    route répond 401.
 * 3. **Aucune suppression** : uniquement `insert ... on conflict do update`.
 * 4. **La route se comporte correctement sans configuration** : `status` répond
 *    `{configured:false}` en nommant les variables manquantes, les autres
 *    actions répondent 503 `not_configured`.
 * 5. L’écran Propriétaire expose le panneau Turso et n’affiche jamais un
 *    chiffre inventé.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');

const dir = mkdtempSync(join(tmpdir(), 'turso-v8013-'));
const entry = join(dir, 'entry.ts');
writeFileSync(
  entry,
  `export * from '${join(ROOT, 'src/lib/tursoCore.ts')}';`
);
const bundle = join(dir, 'bundle.mjs');
execFileSync(join(ROOT, 'node_modules/.bin/esbuild'), [
  entry,
  '--bundle',
  '--platform=node',
  '--format=esm',
  '--log-level=error',
  '--outfile=' + bundle,
]);
const core = await import(bundle);
const {
  parseTursoStatus,
  describeTursoStatus,
  tursoCanServeProfiles,
  profileToTursoItem,
  tursoRowToProfile,
  countTursoProfiles,
  tursoEndpointAvailable,
  tursoEndpointUrl,
  TURSO_KINDS,
} = core;

const routeSource = read('api/data.mjs');
const route = (await import(join(ROOT, 'api/data.mjs'))).default;

/** Faux objets `req`/`res` pour appeler la fonction Vercel en mémoire. */
function fakeRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(key, value) {
      this.headers[key.toLowerCase()] = value;
    },
    end(chunk) {
      this.body = chunk ? JSON.parse(chunk) : null;
    },
  };
  return res;
}

const originalEnv = { ...process.env };
function clearTursoEnv() {
  delete process.env.TURSO_DATABASE_URL;
  delete process.env.TURSO_AUTH_TOKEN;
  delete process.env.SUPABASE_URL;
  delete process.env.VITE_SUPABASE_URL;
  delete process.env.SUPABASE_ANON_KEY;
  delete process.env.VITE_SUPABASE_ANON_KEY;
}

test('le jeton Turso reste côté serveur', () => {
  assert.match(routeSource, /TOKEN_KEYS = \[\s*'TURSO_AUTH_TOKEN'/);
  assert.match(routeSource, /URL_KEYS = \['TURSO_DATABASE_URL'/);
  assert.match(routeSource, /tursoConfig\(env = process\.env\)/);
  for (const file of ['src/lib/tursoCore.ts', 'src/lib/tursoData.ts', 'src/screens/OwnerHubScreen.tsx']) {
    const content = read(file);
    assert.equal(
      /process\.env\.TURSO_AUTH_TOKEN|TURSO_AUTH_TOKEN/.test(content) && /process\.env/.test(content) && /TURSO_AUTH_TOKEN/.test(content),
      false,
      `${file} ne doit jamais lire le jeton Turso`
    );
  }
  // Le client n’appelle que la route serveur.
  assert.match(read('src/lib/tursoData.ts'), /TURSO_ENDPOINT = '\/api\/data'/);
});

test('la route filtre par identité et ne supprime jamais', () => {
  assert.match(routeSource, /owner_uid = \?/);
  assert.match(routeSource, /if \(!caller\.owner\)/);
  assert.match(routeSource, /Authorization: `Bearer \$\{token\}`/);
  assert.match(routeSource, /rest\/v1\/rpc\/is_owner/);
  assert.equal(/delete\s+from/i.test(routeSource), false);
  assert.equal(/drop\s+table/i.test(routeSource), false);
  assert.match(routeSource, /on conflict \(kind, id\) do update/);
  // Aucun `kind` hors liste.
  assert.match(routeSource, /function badKind\(kind\)/);
  for (const kind of ['profile', 'session', 'note', 'flashcard_review', 'teacher_content']) {
    assert.ok(TURSO_KINDS.includes(kind), `kind manquant : ${kind}`);
    assert.match(routeSource, new RegExp(`'${kind}'`));
  }
});

test('les noms de variables Turso sont tolérants (cas réel « TursoBase »)', async () => {
  const { tursoConfig } = await import(join(ROOT, 'api/data.mjs'));
  const alias = tursoConfig({
    TursoBase: 'libsql://demo-toudjingar.turso.io',
    VITE_SUPABASE_URL: 'https://bfccjtyaoiubvlpflyee.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'eyJ2IjoieCJ9',
  });
  assert.equal(alias.url, 'libsql://demo-toudjingar.turso.io', 'TursoBase doit être reconnue comme l’URL');
  assert.equal(alias.token, '', 'le jeton ne doit pas être déduit d’une variable Supabase');

  const named = tursoConfig({ TURSO_DATABASE_URL: 'libsql://a.turso.io', TURSO_AUTH_TOKEN: 'eyJhbGciOiJIUzI1NiJ9.abc' });
  assert.equal(named.url, 'libsql://a.turso.io');
  assert.equal(named.token, 'eyJhbGciOiJIUzI1NiJ9.abc');

  // Un jeton posé dans une variable au nom approchant est reconnu par sa forme.
  const shaped = tursoConfig({ TursoToken: 'eyJhbGciOiJIUzI1NiJ9.xyz', VITE_SUPABASE_ANON_KEY: 'eyJ2IjoieCJ9' });
  assert.equal(shaped.token, 'eyJhbGciOiJIUzI1NiJ9.xyz');

  assert.deepEqual(tursoConfig({}).url, '');
});

test('une seule variable peut porter l’URL et le jeton (v80.13.2)', async () => {
  const { tursoConfig, tursoHost } = await import(join(ROOT, 'api/data.mjs'));
  const jwt = 'eyJhbGciOiJFZERTQSJ9.eyJhIjoiYiJ9.signature-longue';

  for (const joined of [`libsql://demo-toudjingar.turso.io\n${jwt}`, `libsql://demo-toudjingar.turso.io, ${jwt}`]) {
    const config = tursoConfig({ TursoBase: joined });
    assert.equal(config.url, 'libsql://demo-toudjingar.turso.io', 'l’URL ne doit pas avaler le jeton');
    assert.equal(config.token, jwt);
    assert.equal(tursoHost(config.url), 'demo-toudjingar.turso.io');
  }
  // v80.13.3 : jeton collé « brut » (guillemets, « Bearer ») — nettoyé, jamais altéré.
  for (const raw of [`"${jwt}"`, `Bearer ${jwt}`, `  ${jwt}  `]) {
    assert.equal(tursoConfig({ TURSO_AUTH_TOKEN: raw }).token, jwt);
  }
  assert.equal(tursoConfig({ TursoBase: `libsql://demo-toudjingar.turso.io\n"${jwt}"` }).token, jwt);

  // Jeton collé au bout de l’URL, comme le propose Turso.
  const inline = tursoConfig({ TursoBase: `libsql://demo-toudjingar.turso.io?authToken=${jwt}` });
  assert.equal(inline.token, jwt);
  // URL sans schéma : gardée, complétée à la connexion ; l’hôte reste lisible.
  assert.equal(tursoConfig({ TursoBase: 'demo-toudjingar.turso.io' }).url, 'demo-toudjingar.turso.io');
  assert.equal(tursoHost('demo-toudjingar.turso.io'), 'demo-toudjingar.turso.io');
  // v80.13.4 : jeton d’un format non-JWT (long, opaque) accepté lui aussi.
  const opaque = 'k9Xq2LmZ7TbV4nHs8RcW1GfD6JpY3NuE5AoQ0ItKxBySd';
  assert.equal(tursoConfig({ TursoBase: `libsql://demo-toudjingar.turso.io\n${opaque}` }).token, opaque);

  // Radiographie : longueurs et classes, jamais les caractères du secret.
  const { tursoShape } = await import(join(ROOT, 'api/data.mjs'));
  const shape = tursoShape({ TursoBase: `libsql://demo-toudjingar.turso.io\n${jwt}` });
  assert.equal(shape.length, 1);
  assert.deepEqual(
    shape[0].parts.map((part) => part.kind),
    ['url', 'token']
  );
  const seen = JSON.stringify(shape);
  assert.equal(seen.includes(jwt), false, 'la radiographie ne doit jamais recopier le jeton');

  // Rien d’inventé quand il n’y a rien.
  const empty = tursoConfig({});
  assert.deepEqual([empty.url, empty.token], ['', '']);
});

test('sans configuration, la route le dit au lieu d’échouer', async () => {
  clearTursoEnv();
  try {
    const res = fakeRes();
    await route({ method: 'POST', headers: {}, body: { action: 'status' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.configured, false);
    assert.deepEqual(res.body.missing.sort(), ['TURSO_AUTH_TOKEN', 'TURSO_DATABASE_URL']);

    const refused = fakeRes();
    await route({ method: 'POST', headers: {}, body: { action: 'init' } }, refused);
    assert.equal(refused.statusCode, 503);
    assert.equal(refused.body.error, 'not_configured');

    // v80.13.2 : un GET sert de diagnostic public (aucune donnée, aucun secret).
    const diagnostic = fakeRes();
    await route({ method: 'GET', headers: {}, url: '/api/data' }, diagnostic);
    assert.equal(diagnostic.statusCode, 200);
    assert.equal(diagnostic.body.ok, true);
    assert.equal(diagnostic.body.configured, false);
    assert.equal(diagnostic.body.has_url, false);
    assert.equal(diagnostic.body.has_token, false);
    assert.deepEqual(diagnostic.body.missing.sort(), ['TURSO_AUTH_TOKEN', 'TURSO_DATABASE_URL']);
    assert.equal(diagnostic.body.probe, null, 'la sonde ne part que sur ?probe=1');

    const otherMethod = fakeRes();
    await route({ method: 'PUT', headers: {} }, otherMethod);
    assert.equal(otherMethod.statusCode, 405);
    assert.equal(otherMethod.body.error, 'method_not_allowed');
  } finally {
    process.env = { ...originalEnv };
  }
});

test('sans session Supabase, la route refuse (401)', async () => {
  clearTursoEnv();
  process.env.TURSO_DATABASE_URL = 'https://exemple.turso.io';
  process.env.TURSO_AUTH_TOKEN = 'jeton-de-test';
  try {
    const res = fakeRes();
    await route({ method: 'POST', headers: {}, body: { action: 'list' } }, res);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.error, 'unauthorized');

    const withBadToken = fakeRes();
    await route(
      { method: 'POST', headers: { authorization: 'Bearer pas-un-jeton' }, body: { action: 'put', item: {} } },
      withBadToken
    );
    assert.equal(withBadToken.statusCode, 401);
  } finally {
    process.env = { ...originalEnv };
  }
});

test('le diagnostic se lit sans inventer de valeur', () => {
  const missing = parseTursoStatus({ ok: true, configured: false, missing: ['TURSO_AUTH_TOKEN'] });
  assert.equal(missing.configured, false);
  assert.match(describeTursoStatus(missing), /TURSO_AUTH_TOKEN/);
  assert.equal(tursoCanServeProfiles(missing), false);

  // v80.13.2 : dire *lequel* des deux manque, et sur quelle base on pointe.
  const noToken = parseTursoStatus({
    ok: true,
    configured: false,
    has_url: true,
    has_token: false,
    url_host: 'demo-toudjingar.turso.io',
    missing: ['TURSO_AUTH_TOKEN'],
  });
  const noTokenText = describeTursoStatus(noToken);
  assert.match(noTokenText, /jeton Turso manque/);
  assert.match(noTokenText, /demo-toudjingar\.turso\.io/);

  const noUrl = parseTursoStatus({ ok: true, configured: false, has_url: false, has_token: true });
  assert.match(describeTursoStatus(noUrl), /adresse de la base manque/);

  const ready = parseTursoStatus({
    ok: true,
    configured: true,
    installed: true,
    counts: { profile: 11, session: 4, note: 3 },
    schema_version: '1',
  });
  assert.match(describeTursoStatus(ready), /11 profils, 18 données/);
  assert.equal(tursoCanServeProfiles(ready), true);

  const empty = parseTursoStatus({ ok: true, configured: true, installed: true, counts: {} });
  assert.equal(tursoCanServeProfiles(empty), false, 'une base vide ne remplace pas Supabase');

  const notInstalled = parseTursoStatus({ ok: true, configured: true, installed: false });
  assert.match(describeTursoStatus(notInstalled), /Initialiser la base Turso/);

  const offline = parseTursoStatus({ ok: false, error: 'not_available' });
  assert.match(describeTursoStatus(offline), /hors ligne/);

  const junk = parseTursoStatus({ ok: 'peut-être', counts: 'aucun' });
  assert.equal(junk.ok, false);
  assert.deepEqual(junk.counts, {});
});

test('un profil fait un aller-retour fidèle vers un document Turso', () => {
  const item = profileToTursoItem({
    id: 'profile-1',
    email: 'eleve@exemple.td',
    name: 'Élève',
    role: 'teacher',
    plan: 'premium',
    streakDays: 5,
    updatedAt: '2026-12-14T10:00:00.000Z',
  });
  assert.equal(item.kind, 'profile');
  assert.equal(item.id, 'profile-1');
  assert.equal(item.payload.plan, 'premium');

  const row = {
    owner_uid: 'uid-1',
    kind: item.kind,
    id: item.id,
    email: item.email ?? null,
    payload: JSON.stringify(item.payload),
    updated_at: item.updated_at,
  };
  const back = tursoRowToProfile(row);
  assert.equal(back.email, 'eleve@exemple.td');
  assert.equal(back.role, 'teacher');
  assert.equal(back.plan, 'premium');
  assert.equal(back.streakDays, 5);

  // Charge illisible : on garde l’identité de la ligne, sans inventer.
  const broken = tursoRowToProfile({ ...row, payload: 'pas du json' });
  assert.equal(broken.id, 'profile-1');
  assert.equal(broken.name, 'eleve@exemple.td', 'à défaut de nom, l’adresse de la ligne sert d’identité');
  assert.equal(countTursoProfiles([row, { ...row, kind: 'note', id: 'n1' }]), 1);
});

test('v80.14 — l’APK joint Turso par l’origine publique', () => {
  // Sur le site, la route est relative.
  assert.equal(tursoEndpointUrl({ protocol: 'https:', hostname: 'reussite-offline.vercel.app' }), '/api/data');
  // Sur l’APK (copie locale), on vise l’origine publique : c’est elle qui porte
  // la fonction serveur. Avant la v80.14, le téléphone recevait « Turso n’est
  // pas joignable » — c’est le refus qui a été signalé.
  for (const host of ['127.0.0.1', 'localhost', '0.0.0.0']) {
    assert.equal(
      tursoEndpointUrl({ protocol: 'http:', hostname: host }),
      'https://reussite-offline.vercel.app/api/data'
    );
    assert.equal(tursoEndpointAvailable({ protocol: 'http:', hostname: host }), true);
  }
  assert.equal(
    tursoEndpointUrl({ protocol: 'file:', hostname: '' }),
    'https://reussite-offline.vercel.app/api/data'
  );
});

test('v80.14 — la route accepte l’appel de l’APK (CORS + pré-vol)', async () => {
  const preflight = fakeRes();
  await route({ method: 'OPTIONS', headers: {}, url: '/api/data' }, preflight);
  assert.equal(preflight.statusCode, 204);
  assert.equal(preflight.headers['access-control-allow-origin'], '*');
  assert.match(String(preflight.headers['access-control-allow-headers']), /Authorization/i);
  assert.match(String(preflight.headers['access-control-allow-methods']), /POST/);

  const read = fakeRes();
  await route({ method: 'GET', headers: {}, url: '/api/data' }, read);
  assert.equal(read.headers['access-control-allow-origin'], '*');
  assert.equal(read.headers['access-control-allow-methods'], 'GET, POST, OPTIONS');
  assert.equal(routeSource.includes("'Access-Control-Allow-Credentials'"), false);
});

test('l’écran Propriétaire expose le panneau Turso', () => {
  const screen = read('src/screens/OwnerHubScreen.tsx');
  assert.match(screen, /data-testid="turso-panel"/);
  assert.match(screen, /data-testid="turso-status"/);
  assert.match(screen, /data-testid="turso-init"/);
  assert.match(screen, /data-testid="turso-copy"/);
  assert.match(screen, /describeTursoStatus/);
  assert.match(read('db/turso-schema.sql'), /create table if not exists app_data/);
});

test('version, cache et APK restent cohérents (aucun numéro figé)', () => {
  // v80.14 — ce test ne fige plus de version : il vérifie que les quatre
  // sources d’un même numéro s’accordent, sinon chaque livraison cassait la
  // suite pour une simple raison de numérotation.
  const version = read('src/lib/appVersion.ts');
  const name = /APP_VERSION = '([0-9.]+)'/.exec(version)?.[1];
  const code = /APP_VERSION_CODE = (\d+)/.exec(version)?.[1];
  const releaseId = /APP_RELEASE_ID = '(v[0-9.]+)'/.exec(version)?.[1];
  assert.ok(name && code && releaseId, 'appVersion.ts doit déclarer version, code et releaseId');
  assert.equal(releaseId, `v${name}`);
  assert.match(read('public/sw.js'), new RegExp(`reussite-offline-secure-v${code}-1`));
  assert.match(read('scripts/build-android-apk.sh'), new RegExp(`VERSION_CODE=${code}`));
  assert.match(read('scripts/build-android-apk.sh'), new RegExp(`VERSION_NAME="${name.replace(/\./g, '\\.')}"`));
  const manifest = JSON.parse(read('app-release.json'));
  assert.equal(manifest.version, name);
  assert.equal(manifest.code, Number(code));
  assert.ok(Number(code) >= 122, 'le code de version ne recule jamais');
});
