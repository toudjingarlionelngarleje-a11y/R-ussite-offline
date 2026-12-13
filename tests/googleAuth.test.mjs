/**
 * v79.3 — Tests de la connexion Google.
 *
 * On teste ce qui décide du succès ou de l’échec :
 *   • la lecture du retour OAuth (web et lien profond Android), y compris les
 *     refus de Google (`error=access_denied`) qui étaient ignorés avant v79.3 ;
 *   • le passage par le **domaine direct** du projet pour l’URL d’autorisation,
 *     parce que la navigation OAuth n’envoie pas d’en-tête `apikey` et que le
 *     proxy filtrant la refuse (401 `WAF-APIKEY`) ;
 *   • les phrases d’erreur montrées à l’élève ;
 *   • l’identité Google relue côté serveur.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** Supabase et `import.meta.env` ne s’importent pas tels quels dans node --test. */
const dir = mkdtempSync(join(tmpdir(), 'google-auth-'));
const entry = join(dir, 'entry.ts');
writeFileSync(
  entry,
  `export {
    buildWebCallbackUrl,
    describeAuthError,
    directAuthorizeUrl,
    googleIdentityFromUser,
    googleProviderCallbackUrl,
    isGoogleCallbackUrl,
    isTrustedWebHost,
    parseAuthCallback,
    prefersFullPageNavigation,
  } from '${join(ROOT, 'src/lib/googleAuth.ts')}';\n`
);
const bundle = join(dir, 'bundle.mjs');
// `import.meta.env` n’existe pas sous node : on injecte les valeurs du `.env`
// du dépôt, comme le fait Vite au build.
function readEnv() {
  const fallback = {
    VITE_SUPABASE_URL: 'https://bfccjtyaoiubvlpflyee.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'anon-key-placeholder-0000000000',
  };
  try {
    return {
      ...fallback,
      ...Object.fromEntries(
        readFileSync(join(ROOT, '.env'), 'utf8')
          .split('\n')
          .map((line) => line.trim())
          .filter((line) => line && !line.startsWith('#'))
          .map((line) => {
            const at = line.indexOf('=');
            return [line.slice(0, at), line.slice(at + 1)];
          })
      ),
    };
  } catch {
    // `.env` n’est pas versionné : la CI construit avec les valeurs publiques.
    return fallback;
  }
}
const env = readEnv();
execFileSync(
  join(ROOT, 'node_modules/.bin/esbuild'),
  [
    entry,
    '--bundle',
    '--platform=node',
    '--format=esm',
    '--log-level=error',
    `--define:import.meta.env=${JSON.stringify(env)}`,
    `--outfile=${bundle}`,
  ],
  { cwd: ROOT }
);
const g = await import(bundle);

/* ------------------------------------------------------------------ */
/* 1. Retour OAuth : web et lien profond                              */
/* ------------------------------------------------------------------ */

test('le retour web est reconnu avec son code PKCE', () => {
  const payload = g.parseAuthCallback('https://reussite-offline.vercel.app/?auth=google&code=abc123');
  assert.equal(payload?.code, 'abc123');
  assert.equal(payload?.error, null);
});

test('un refus de Google est reconnu, et pas seulement un succès', () => {
  const payload = g.parseAuthCallback(
    'https://reussite-offline.vercel.app/?auth=google&error=access_denied&error_description=User+denied'
  );
  assert.equal(payload?.code, null);
  assert.equal(payload?.error, 'access_denied');
  assert.match(g.describeAuthError(payload?.error, payload?.errorDescription), /annulée/);
});

test('le lien profond Android est reconnu', () => {
  const payload = g.parseAuthCallback('reussiteoffline://auth-callback?code=xyz');
  assert.equal(payload?.code, 'xyz');
});

test('les jetons arrivés dans le fragment sont lus', () => {
  const payload = g.parseAuthCallback(
    'reussiteoffline://auth-callback#access_token=at&refresh_token=rt&expires_in=3600'
  );
  assert.equal(payload?.accessToken, 'at');
  assert.equal(payload?.refreshToken, 'rt');
});

test('une origine étrangère est refusée', () => {
  assert.equal(g.parseAuthCallback('https://evil.example.com/?auth=google&code=abc'), null);
  assert.equal(g.parseAuthCallback('reussiteoffline://evil?code=abc'), null);
  assert.equal(g.parseAuthCallback('https://reussite-offline.vercel.app/?code=abc'), null);
  assert.equal(g.parseAuthCallback('pas une url'), null);
});

test('seuls les hôtes connus sont de confiance', () => {
  assert.equal(g.isTrustedWebHost('reussite-offline.vercel.app'), true);
  assert.equal(g.isTrustedWebHost('reussite-offline-git-main-x.vercel.app'), true);
  assert.equal(g.isTrustedWebHost('127.0.0.1'), true);
  assert.equal(g.isTrustedWebHost('evil.example.com'), false);
  assert.equal(g.buildWebCallbackUrl('https://reussite-offline.vercel.app/'), 'https://reussite-offline.vercel.app/?auth=google');
});

test('isGoogleCallbackUrl distingue un retour d’une simple visite', () => {
  assert.equal(g.isGoogleCallbackUrl('https://reussite-offline.vercel.app/?auth=google&code=1'), true);
  assert.equal(g.isGoogleCallbackUrl('https://reussite-offline.vercel.app/'), false);
});

/* ------------------------------------------------------------------ */
/* 2. L’URL d’autorisation ne doit pas passer par le proxy            */
/* ------------------------------------------------------------------ */

test('l’URL d’autorisation est ramenée sur le domaine direct du projet', () => {
  const proxied =
    'https://reussite-offline.vercel.app/api/supabase/auth/v1/authorize?provider=google&redirect_to=https%3A%2F%2Freussite-offline.vercel.app%2F%3Fauth%3Dgoogle';
  const direct = g.directAuthorizeUrl(proxied);
  assert.ok(direct.startsWith('https://bfccjtyaoiubvlpflyee.supabase.co/auth/v1/authorize?'), direct);
  assert.ok(direct.includes('provider=google'));
  // Aucun proxy dans l’URL finale : c’est la condition pour atteindre Google.
  assert.equal(direct.includes('/api/supabase'), false);
});

test('une URL déjà directe n’est pas modifiée', () => {
  const url = 'https://bfccjtyaoiubvlpflyee.supabase.co/auth/v1/authorize?provider=google';
  assert.equal(g.directAuthorizeUrl(url), url);
});

test('l’adresse de retour attendue côté Google est celle de Supabase', () => {
  assert.equal(g.googleProviderCallbackUrl(), 'https://bfccjtyaoiubvlpflyee.supabase.co/auth/v1/callback');
});

test('le pare-feu refuse bien la navigation OAuth, d’où le contournement', async () => {
  const { inspectRequest } = await import(join(ROOT, 'api/_lib/security.mjs'));
  // Telle que `signInWithOAuth` la construit : sans en-tête `apikey`.
  const decision = inspectRequest({
    method: 'GET',
    url: '/auth/v1/authorize?provider=google&redirect_to=https%3A%2F%2Freussite-offline.vercel.app%2F%3Fauth%3Dgoogle&scopes=email%20profile&code_challenge=abc&code_challenge_method=s256',
    headers: { origin: 'https://reussite-offline.vercel.app' },
  });
  assert.equal(decision.ok, false);
  assert.equal(decision.code, 'WAF-APIKEY', 'le proxy doit refuser faute de clé, sinon ce test ne prouve rien');

  // Avec la clé, la même requête passe : le chemin et la requête sont acceptés.
  const withKey = inspectRequest({
    method: 'GET',
    url: '/auth/v1/authorize?provider=google&redirect_to=https%3A%2F%2Freussite-offline.vercel.app%2F%3Fauth%3Dgoogle',
    headers: { origin: 'https://reussite-offline.vercel.app', apikey: 'x'.repeat(40) },
  });
  assert.equal(withKey.ok, true);
  assert.equal(withKey.path, 'auth/v1/authorize');
});

/* ------------------------------------------------------------------ */
/* 3. Messages d’erreur                                               */
/* ------------------------------------------------------------------ */

test('chaque refus connu a une phrase utile', () => {
  assert.match(g.describeAuthError('provider is not enabled', null), /pas encore activée/);
  assert.match(g.describeAuthError('redirect_uri_mismatch', null), /adresse de retour à ajouter/);
  assert.match(g.describeAuthError('invalid flow state, no valid flow state found', null), /Relance/);
  assert.match(g.describeAuthError('code verifier not found', null), /Relance/);
  assert.match(g.describeAuthError('rate limit exceeded', null), /Trop de tentatives/);
  assert.match(g.describeAuthError('autre chose', null), /a échoué/);
});

/* ------------------------------------------------------------------ */
/* 4. Identité Google                                                 */
/* ------------------------------------------------------------------ */

test('une identité Google est lue avec son identifiant stable', () => {
  const identity = g.googleIdentityFromUser({
    email: 'Amina@Example.com',
    email_confirmed_at: '2026-11-22T10:00:00Z',
    app_metadata: { provider: 'google', providers: ['google'] },
    user_metadata: { full_name: 'Amina T.', picture: 'https://lh3.googleusercontent.com/a/x', sub: '1098' },
  });
  assert.deepEqual(identity, {
    email: 'amina@example.com',
    name: 'Amina T.',
    picture: 'https://lh3.googleusercontent.com/a/x',
    sub: '1098',
    emailVerified: true,
    provider: 'google',
  });
});

test('un compte e-mail n’est pas pris pour un compte Google', () => {
  assert.equal(
    g.googleIdentityFromUser({ email: 'a@b.c', app_metadata: { provider: 'email', providers: ['email'] } }),
    null
  );
  assert.equal(g.googleIdentityFromUser(null), null);
  assert.equal(
    g.googleIdentityFromUser({ email: 'sans-arobase', app_metadata: { providers: ['google'] } }),
    null
  );
});

test('la navigation pleine page est préférée sur mobile', () => {
  assert.equal(typeof g.prefersFullPageNavigation(), 'boolean');
  const before = globalThis.window;
  globalThis.window = { matchMedia: () => ({ matches: true }), innerWidth: 400 };
  assert.equal(g.prefersFullPageNavigation(), true);
  globalThis.window = { matchMedia: () => ({ matches: false }), innerWidth: 1440 };
  assert.equal(g.prefersFullPageNavigation(), false);
  if (before === undefined) delete globalThis.window;
  else globalThis.window = before;
});
