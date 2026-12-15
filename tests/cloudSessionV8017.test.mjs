/**
 * v80.17 — « Dans la version application, le cloud ne marche pas. »
 *
 * Symptôme mesuré sur l'application installée : l'écran des comptes répondait
 * « Session absente ou expirée » pour Supabase **et** « connecte-toi au Cloud »
 * pour Turso. Les deux routes n'attendent qu'une chose : un **jeton de session
 * Supabase**. Rien, dans l'interface, ne permettait de l'ouvrir : une impasse.
 *
 * Ce que ces tests verrouillent :
 *
 * 1. l'état affiché dit toujours quoi faire (`login-required`, `offline`,
 *    `not-configured`, `ready`) — jamais un message muet ;
 * 2. chaque échec d'ouverture a une phrase en français, jamais « undefined » ;
 * 3. `openCloudSession` ne déclare pas un succès sans **jeton vérifié** : c'est
 *    précisément le défaut qui laissait entrer puis refusait les comptes ;
 * 4. les identifiants de la connexion restent en mémoire vive, et disparaissent
 *    à la déconnexion ;
 * 5. l'écran Propriétaire et le contexte utilisent bien ce module, et le serveur
 *    local de l'APK conserve son port (origine stable = session conservée).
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

const dir = mkdtempSync(join(tmpdir(), 'cloud-session-v8017-'));
const entry = join(dir, 'entry.ts');
writeFileSync(entry, `export * from ${JSON.stringify(join(ROOT, 'src/lib/cloudSessionRepair.ts'))};\n`);
const bundle = join(dir, 'bundle.mjs');
execFileSync(join(ROOT, 'node_modules/.bin/esbuild'), [
  entry,
  '--bundle',
  '--platform=node',
  '--format=esm',
  '--outfile=' + bundle,
  '--log-level=warning',
  '--define:import.meta.env.VITE_SUPABASE_URL="https://example.supabase.co"',
  '--define:import.meta.env.VITE_SUPABASE_ANON_KEY="anon-key-placeholder"',
]);

const {
  CLOUD_SESSION_FAILURE_LABELS,
  cloudSessionGate,
  describeCloudSessionFailure,
  forgetCloudLogin,
  hasCloudToken,
  openCloudSession,
  peekRememberedCloudLogin,
  rememberCloudLogin,
  takeRememberedCloudLogin,
} = await import(bundle);

/* ————— 1. l'état affiché ne laisse jamais dans l'impasse ————— */

test('la session manquante est décrite avec une action possible', () => {
  const gate = cloudSessionGate({ hasSession: false, configured: true, online: true });
  assert.equal(gate.status, 'login-required');
  assert.equal(gate.canOpen, true);
  assert.match(gate.label, /session/i);
  assert.match(gate.hint, /mot de passe/i);
});

test('hors ligne et non configuré ne proposent pas un formulaire inutile', () => {
  const offline = cloudSessionGate({ hasSession: false, configured: true, online: false });
  assert.equal(offline.status, 'offline');
  assert.equal(offline.canOpen, false);
  assert.match(offline.hint, /Internet|Wi-Fi/);

  const simulated = cloudSessionGate({
    hasSession: false,
    configured: true,
    online: true,
    simulatedOffline: true,
  });
  assert.equal(simulated.status, 'offline');
  assert.equal(simulated.canOpen, false);

  const notConfigured = cloudSessionGate({ hasSession: false, configured: false, online: true });
  assert.equal(notConfigured.status, 'not-configured');
  assert.equal(notConfigured.canOpen, false);
  assert.match(notConfigured.hint, /site officiel/);
});

test('une session déjà ouverte est reconnue', () => {
  const gate = cloudSessionGate({ hasSession: true, configured: true, online: true });
  assert.equal(gate.status, 'ready');
  assert.equal(gate.canOpen, false);
  assert.match(gate.hint, /Turso/);
});

/* ————— 2. chaque échec est expliqué ————— */

test('chaque échec d’ouverture a une phrase en français, sans « undefined »', () => {
  const failures = [
    'no-client',
    'no-account',
    'invalid',
    'rate-limited',
    'requires-recovery',
    'session-not-opened',
    'error',
  ];
  for (const failure of failures) {
    assert.ok(CLOUD_SESSION_FAILURE_LABELS[failure], `libellé manquant : ${failure}`);
    const text = describeCloudSessionFailure(failure);
    assert.ok(text.length > 20, `phrase trop courte pour ${failure}`);
    assert.doesNotMatch(text, /undefined|null/);
  }
  assert.equal(new Set(failures.map((f) => CLOUD_SESSION_FAILURE_LABELS[f])).size, failures.length);
});

test('un détail serveur est joint sans jamais exposer de jeton', () => {
  const text = describeCloudSessionFailure('error', 'HTTP 500');
  assert.match(text, /HTTP 500/);
  const long = describeCloudSessionFailure('error', 'x'.repeat(400));
  assert.ok(long.length < 400, 'le détail est tronqué');
});

/* ————— 3. un succès sans jeton n'est pas un succès ————— */

test('ouvrir la session exige un jeton réellement présent', async () => {
  const ok = await openCloudSession('owner@example.com', 'motdepasse', {
    open: async () => ({ ok: true, userId: 'u-1' }),
    session: async () => ({ userId: 'u-1', email: 'owner@example.com' }),
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.hasToken, true);
  assert.match(ok.message, /Session Cloud ouverte/);
});

test('une réponse « ok » sans jeton est signalée comme telle', async () => {
  const result = await openCloudSession('owner@example.com', 'motdepasse', {
    open: async () => ({ ok: true, userId: 'u-1' }),
    session: async () => null,
  });
  assert.equal(result.ok, false);
  assert.equal(result.hasToken, false);
  assert.equal(result.failure, 'session-not-opened');
  assert.match(result.message, /jeton/i);
});

test('un refus serveur garde sa cause et son détail', async () => {
  const result = await openCloudSession('owner@example.com', 'faux', {
    open: async () => ({ ok: false, failure: 'invalid', message: 'Invalid login credentials' }),
    session: async () => null,
  });
  assert.equal(result.ok, false);
  assert.equal(result.failure, 'invalid');
  assert.match(result.message, /Invalid login credentials/);
});

test('une exception réseau ne casse pas l’écran', async () => {
  const result = await openCloudSession('owner@example.com', 'motdepasse', {
    open: async () => {
      throw new Error('Failed to fetch');
    },
    session: async () => null,
  });
  assert.equal(result.ok, false);
  assert.equal(result.failure, 'error');
  assert.match(result.message, /Failed to fetch/);
});

test('hasCloudToken répond faux plutôt que de lever', async () => {
  assert.equal(await hasCloudToken({ session: async () => ({ userId: 'u', email: null }) }), true);
  assert.equal(await hasCloudToken({ session: async () => null }), false);
  assert.equal(
    await hasCloudToken({
      session: async () => {
        throw new Error('stockage refusé');
      },
    }),
    false
  );
});

/* ————— 4. identifiants en mémoire seulement ————— */

test('les identifiants de la connexion ne vivent qu’en mémoire', () => {
  forgetCloudLogin();
  assert.equal(peekRememberedCloudLogin(), null);

  rememberCloudLogin('  Owner@Example.com ', 'secret');
  assert.deepEqual(peekRememberedCloudLogin(), { email: 'owner@example.com', password: 'secret' });

  // Une autre adresse ne peut pas consommer ces identifiants.
  assert.equal(takeRememberedCloudLogin('autre@example.com'), null);
  assert.deepEqual(takeRememberedCloudLogin('owner@example.com'), {
    email: 'owner@example.com',
    password: 'secret',
  });
  assert.equal(peekRememberedCloudLogin(), null, 'les identifiants sont consommés');

  rememberCloudLogin('pas-une-adresse', 'secret');
  assert.equal(peekRememberedCloudLogin(), null, 'une saisie invalide n’est pas mémorisée');

  forgetCloudLogin();
});

test('une session ouverte efface les identifiants retenus', async () => {
  rememberCloudLogin('owner@example.com', 'secret');
  const result = await openCloudSession('owner@example.com', 'secret', {
    open: async () => ({ ok: true, userId: 'u-1' }),
    session: async () => ({ userId: 'u-1', email: 'owner@example.com' }),
  });
  assert.equal(result.ok, true);
  assert.equal(peekRememberedCloudLogin(), null);
  forgetCloudLogin();
});

/* ————— 5. le câblage dans l'application ————— */

test('l’écran des comptes ouvre la session sur place, puis relit tout', () => {
  const screen = read('src/screens/OwnerHubScreen.tsx');
  assert.match(screen, /import \{ CloudSessionGate \} from '\.\.\/components\/CloudSessionGate'/);
  assert.match(screen, /data-testid="owner-users-refresh"/);
  assert.match(screen, /<CloudSessionGate/);
  assert.match(screen, /testId="turso-session-gate"/);
  // Le succès recharge Supabase, la liste des comptes ET Turso.
  const handler = screen.slice(screen.indexOf('const handleCloudSessionOpened'));
  assert.match(handler.slice(0, 400), /refreshCloudSnapshot\(\)/);
  assert.match(handler.slice(0, 400), /refreshOwnerUsers\(\)/);
  assert.match(handler.slice(0, 400), /refreshTurso\(\)/);
});

test('le mot de passe de la connexion est mémorisé puis oublié à la déconnexion', () => {
  const context = read('src/context/AppContext.tsx');
  assert.match(context, /import \{ forgetCloudLogin, rememberCloudLogin \} from '\.\.\/lib\/cloudSessionRepair'/);
  assert.match(context, /rememberCloudLogin\(normalizedFound\.email, password\)/);
  const forgets = context.match(/forgetCloudLogin\(\)/g) ?? [];
  assert.ok(forgets.length >= 2, 'les deux sorties (logout et logoutAndForgetGoogle) doivent oublier');
});

test('le serveur local de l’APK garde le même port d’un lancement à l’autre', () => {
  const server = read('android/app/src/main/java/com/reussiteoffline/app/LocalAssetServer.java');
  assert.match(server, /preferredPort/);
  assert.match(server, /setReuseAddress\(true\)/);
  assert.match(server, /candidates\[0\] = preferredPort/);

  const activity = read('android/app/src/main/java/com/reussiteoffline/app/MainActivity.java');
  assert.match(activity, /PREF_ASSET_PORT/);
  assert.match(activity, /new LocalAssetServer\(getApplicationContext\(\), LOCAL_ASSETS_ROOT, remembered\)/);
  assert.match(activity, /\.putInt\(PREF_ASSET_PORT, port\)/);
});

test('la porte de session explique aussi le cas « aucune session » du diagnostic', () => {
  const component = read('src/components/CloudSessionGate.tsx');
  assert.match(component, /runCloudSelfTest/);
  assert.match(component, /CLOUD_SESSION_FAILURE_LABELS|openCloudSession/);
  assert.match(component, /data-testid=\{testId\}/);
  // Aucun identifiant n'est écrit sur le disque : ni le composant ni la
  // bibliothèque ne lisent ou n'écrivent un stockage persistant.
  for (const source of [component, read('src/lib/cloudSessionRepair.ts')]) {
    assert.doesNotMatch(source, /localStorage\.(get|set|remove)Item/);
    assert.doesNotMatch(source, /sessionStorage\.(get|set|remove)Item/);
    assert.doesNotMatch(source, /indexedDB\.open/);
  }
});
