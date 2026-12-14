/**
 * v80.9 — « Le Cloud ne marche pas » : mesurer au lieu de supposer.
 *
 * Défaut de conception corrigé ici : le proxy `/api/supabase` était le **seul**
 * chemin du Cloud sur le site. Une réponse 429 (quota de 50 requêtes/minute) ou
 * 5xx de ce proxy faisait échouer la requête alors que le projet Supabase
 * répondait — et l’application n’avait aucun repli, aucun message utile, aucune
 * trace côté serveur. « Le Cloud ne marche pas » était donc indébogable.
 *
 * Correctifs vérifiés : repli automatique en direct sur 429/5xx du proxy (jamais
 * sur un refus de sécurité), diagnostic en quatre points, et remontée
 * d’incident horodatée lisible côté serveur.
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

const dir = mkdtempSync(join(tmpdir(), 'cloud-v809-'));
const entry = join(dir, 'entry.ts');
writeFileSync(
  entry,
  `export { shouldBypassProxy, isProxyResponse, directFallbackUrl } from '${join(
    ROOT,
    'src/lib/proxyEndpoint.ts'
  )}';\n`
);
const bundle = join(dir, 'bundle.mjs');
execFileSync(join(ROOT, 'node_modules/.bin/esbuild'), [
  entry,
  '--bundle',
  '--platform=node',
  '--format=esm',
  '--outfile=' + bundle,
  '--log-level=warning',
]);
const { shouldBypassProxy, isProxyResponse, directFallbackUrl } = await import(bundle);

const headersOf = (value) => ({ get: (name) => (name.toLowerCase() === 'x-supabase-proxy' ? value : null) });

test('un 429 ou un 5xx du proxy est rejoué en direct', () => {
  assert.equal(isProxyResponse(headersOf('nova-waf-v1')), true);
  assert.equal(shouldBypassProxy(429, headersOf('nova-waf-v1')), true);
  assert.equal(shouldBypassProxy(503, headersOf('nova-waf-v1')), true);
  assert.equal(shouldBypassProxy(502, headersOf('nova-waf-v1')), true);
});

test('un refus de sécurité du proxy n’est jamais contourné', () => {
  assert.equal(shouldBypassProxy(403, headersOf('nova-waf-v1')), false);
  assert.equal(shouldBypassProxy(401, headersOf('nova-waf-v1')), false);
  assert.equal(shouldBypassProxy(400, headersOf('nova-waf-v1')), false);
});

test('une réponse qui vient de Supabase n’est pas rejouée', () => {
  assert.equal(isProxyResponse(headersOf(null)), false);
  assert.equal(shouldBypassProxy(429, headersOf(null)), false);
  assert.equal(shouldBypassProxy(500, undefined), false);
});

test('le repli reconstruit bien l’adresse directe du projet', () => {
  const url = directFallbackUrl(
    'https://reussite-offline.vercel.app/api/supabase/auth/v1/health',
    'https://reussite-offline.vercel.app/api/supabase',
    'https://bfccjtyaoiubvlpflyee.supabase.co'
  );
  assert.equal(url, 'https://bfccjtyaoiubvlpflyee.supabase.co/auth/v1/health');
});

test('le client Cloud utilise le repli, pas seulement sur erreur réseau', () => {
  const source = read('src/lib/supabaseSync.ts');
  assert.match(source, /shouldBypassProxy\(response\.status, response\.headers\)/);
  assert.match(source, /return await fetch\(fallback, init\)/);
});

test('le diagnostic couvre les quatre causes possibles', () => {
  const source = read('src/lib/cloudDiagnostics.ts');
  for (const key of ['config', 'proxy', 'direct', 'session']) {
    assert.match(source, new RegExp(`key: '${key}'`), `étape ${key} présente`);
  }
  assert.match(source, /auth\/v1\/health/, 'sonde publique, sans donnée personnelle');
  assert.match(source, /export async function runCloudSelfTest/);
  assert.match(source, /incidentId/);
});

test('l’incident est journalisé côté serveur, sans secret', () => {
  const migration = read('supabase/migrations/20261122210000_client_cloud_reports.sql');
  assert.match(migration, /create table if not exists public\.client_cloud_reports/);
  assert.match(migration, /enable row level security/);
  assert.match(migration, /revoke all on public\.client_cloud_reports from anon, authenticated/);
  assert.match(migration, /create or replace function public\.report_cloud_incident/);
  assert.match(migration, /grant execute on function public\.report_cloud_incident/);
  assert.doesNotMatch(migration, /password|mot de passe|token/i, 'aucun secret dans le journal');

  const client = read('src/lib/cloudReports.ts');
  assert.doesNotMatch(client, /password|passwordHash|access_token/i);
  assert.match(client, /THROTTLE_MS/, 'un envoi toutes les 10 minutes par étape');
});

test('l’écran de stockage et l’écran de connexion offrent le diagnostic', () => {
  const storage = read('src/screens/StorageSyncScreen.tsx');
  assert.match(storage, /data-testid="cloud-selftest"/);
  assert.match(storage, /data-testid="cloud-selftest-run"/);
  assert.match(storage, /data-testid="cloud-selftest-summary"/);

  const auth = read('src/screens/AuthScreen.tsx');
  assert.match(auth, /data-testid="auth-cloud-selftest"/);
  assert.match(auth, /data-testid="auth-cloud-selftest-result"/);
});
