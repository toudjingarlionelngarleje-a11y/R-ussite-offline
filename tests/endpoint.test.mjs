/**
 * v76.0 — Choix de l’adresse d’appel du Cloud (proxy filtrant).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { transformSync } from 'esbuild';

// Le module source est en TypeScript : on le transpile à la volée (esbuild est
// déjà une dépendance du projet), sans dupliquer la logique dans le test.
const source = readFileSync(new URL('../src/lib/proxyEndpoint.ts', import.meta.url), 'utf8');
const { code } = transformSync(source, { loader: 'ts', format: 'esm' });

const { resolveSupabaseProxyBase, directFallbackUrl, SUPABASE_PROXY_PATH, PRODUCTION_ORIGIN } = await import(
  'data:text/javascript,' + encodeURIComponent(code)
);

test('le site utilise le proxy de sa propre origine', () => {
  const base = resolveSupabaseProxyBase({
    protocol: 'https:',
    hostname: 'reussite-offline.vercel.app',
    origin: 'https://reussite-offline.vercel.app',
  });
  assert.equal(base, `https://reussite-offline.vercel.app${SUPABASE_PROXY_PATH}`);
});

test('un aperçu Vercel garde son propre proxy', () => {
  const base = resolveSupabaseProxyBase({
    protocol: 'https:',
    hostname: 'reussite-offline-git-essai.vercel.app',
    origin: 'https://reussite-offline-git-essai.vercel.app',
  });
  assert.match(base, /^https:\/\/reussite-offline-git-essai\.vercel\.app\/api\/supabase$/);
});

test('l’application Android (127.0.0.1) utilise le proxy public', () => {
  const base = resolveSupabaseProxyBase({
    protocol: 'http:',
    hostname: '127.0.0.1',
    origin: 'http://127.0.0.1:47821',
  });
  assert.equal(base, `${PRODUCTION_ORIGIN}${SUPABASE_PROXY_PATH}`);
});

test('un port local différent ne change rien', () => {
  const base = resolveSupabaseProxyBase({
    protocol: 'http:',
    hostname: 'localhost',
    origin: 'http://localhost:5173',
  });
  assert.equal(base, `${PRODUCTION_ORIGIN}${SUPABASE_PROXY_PATH}`);
});

test('VITE_SUPABASE_PROXY_URL force l’adresse', () => {
  const base = resolveSupabaseProxyBase({
    protocol: 'https:',
    hostname: 'exemple.test',
    origin: 'https://exemple.test',
    envProxy: 'https://proxy.exemple.test/api/supabase/',
  });
  assert.equal(base, 'https://proxy.exemple.test/api/supabase');
});

test('hors navigateur (file://) aucun proxy n’est utilisé', () => {
  assert.equal(resolveSupabaseProxyBase({ protocol: 'file:', hostname: '' }), null);
});

test('le repli direct ne s’applique qu’aux URL du proxy', () => {
  const proxy = 'https://reussite-offline.vercel.app/api/supabase';
  const direct = 'https://bfccjtyaoiubvlpflyee.supabase.co';
  assert.equal(
    directFallbackUrl(`${proxy}/rest/v1/user_profiles`, proxy, direct),
    `${direct}/rest/v1/user_profiles`
  );
  assert.equal(directFallbackUrl('https://autre.test/rest/v1/x', proxy, direct), null);
  assert.equal(directFallbackUrl(`${proxy}/rest/v1/x`, null, direct), null);
});
