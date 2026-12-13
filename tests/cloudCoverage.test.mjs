/**
 * v80.5 — Tous les anciens comptes doivent être dans le Cloud.
 *
 * Mesure du 13 décembre 2026 sur le projet `bfccjtyaoiubvlpflyee` :
 *   9 profils, 9 identités, **2 profils sans identité** (adresse invalide,
 *   compte d’appareil `@hors-ligne…`) et **2 identités sans profil**.
 *   → deux comptes ne pouvaient jamais ouvrir de session ; deux comptes
 *     connectés n’avaient aucune fiche.
 *
 * Ces tests verrouillent : la fonction serveur idempotente, la vue de contrôle,
 * le déclenchement côté application (une fois par jour, jamais bloquant) et la
 * phrase rendue au propriétaire.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const dir = mkdtempSync(join(tmpdir(), 'cloud-coverage-'));
const entry = join(dir, 'entry.ts');
writeFileSync(
  entry,
  `export {
    CLOUD_COVERAGE_INTERVAL_MS,
    CLOUD_COVERAGE_KEY,
    CLOUD_COVERAGE_RPC,
    coverageIsFresh,
    describeCoverage,
  } from '${join(ROOT, 'src/lib/cloudCoverage.ts')}';\n`
);
const bundle = join(dir, 'bundle.mjs');
execFileSync(join(ROOT, 'node_modules/.bin/esbuild'), [
  entry,
  '--bundle',
  '--platform=node',
  '--format=esm',
  '--outfile=' + bundle,
  '--log-level=warning',
  // `import.meta.env` n’existe pas sous node : on injecte des valeurs neutres.
  '--define:import.meta.env.VITE_SUPABASE_URL="https://example.supabase.co"',
  '--define:import.meta.env.VITE_SUPABASE_ANON_KEY="anon-key-placeholder"',
]);
const { CLOUD_COVERAGE_INTERVAL_MS, CLOUD_COVERAGE_RPC, coverageIsFresh, describeCoverage } = await import(
  bundle
);

const migration = readFileSync(
  join(ROOT, 'supabase/migrations/20261122180000_cloud_account_coverage.sql'),
  'utf8'
);

test('la migration crée une réparation idempotente', () => {
  assert.match(migration, /create or replace function public\.ensure_cloud_account_coverage\(\)/);
  assert.match(migration, /on conflict do nothing/, 'les profils manquants ne créent pas de doublon');
  assert.match(migration, /on conflict \(id\) do update/, 'les archives sont rejouables');
  assert.match(migration, /from auth\.users u/, 'les identités sans fiche sont traitées');
  assert.match(migration, /@hors-ligne\.reussite\.local/, 'les comptes d’appareil sont archivés');
  assert.match(migration, /email-invalide/, 'les adresses invalides sont archivées');
  assert.match(migration, /account_archives/, 'rien n’est supprimé : la fiche est conservée');
  assert.match(migration, /grant execute on function public\.ensure_cloud_account_coverage\(\) to authenticated/);
});

test('la migration expose une vue de contrôle sans données personnelles', () => {
  assert.match(migration, /create or replace view public\.cloud_account_coverage/);
  assert.match(migration, /profils_sans_identite/);
  assert.match(migration, /identites_sans_profil/);
  assert.doesNotMatch(migration, /select[^;]*\bemail\b[^;]*from public\.cloud_account_coverage/);
});

test('le contrôle est déclenché au plus une fois par jour', () => {
  assert.equal(CLOUD_COVERAGE_RPC, 'ensure_cloud_account_coverage');
  const now = Date.parse('2026-12-13T12:00:00.000Z');
  assert.equal(coverageIsFresh(new Date(now - 60_000).toISOString(), now), true);
  assert.equal(coverageIsFresh(new Date(now - CLOUD_COVERAGE_INTERVAL_MS + 60_000).toISOString(), now), true);
  assert.equal(coverageIsFresh(new Date(now - CLOUD_COVERAGE_INTERVAL_MS - 60_000).toISOString(), now), false);
  assert.equal(coverageIsFresh(null, now), false);
  assert.equal(coverageIsFresh('pas-une-date', now), false);
});

test('le propriétaire est prévenu seulement quand quelque chose a été réparé', () => {
  assert.equal(
    describeCoverage({ ok: true, profilesCreated: 0, archivesCreated: 0, skipped: false }),
    null
  );
  assert.equal(
    describeCoverage({ ok: false, profilesCreated: 3, archivesCreated: 1, skipped: false, error: 'réseau' }),
    null,
    'un échec réseau ne doit pas produire un message de succès'
  );
  const phrase = describeCoverage({ ok: true, profilesCreated: 2, archivesCreated: 1, skipped: false });
  assert.match(phrase, /Couverture Cloud réparée/);
  assert.match(phrase, /2 compte\(s\) connecté\(s\) sans fiche/);
  assert.match(phrase, /1 ancien\(s\) compte\(s\) impossible\(s\) à connecter/);
});

test('l’application appelle la réparation sans bloquer l’élève', () => {
  const context = readFileSync(join(ROOT, 'src/context/AppContext.tsx'), 'utf8');
  assert.match(context, /ensureCloudAccountCoverage\(\)/, 'la réparation est déclenchée');
  assert.match(context, /describeCoverage\(result\)/, 'le résultat est expliqué');
  assert.match(
    context,
    /void ensureCloudAccountCoverage\(\)\.then/,
    'l’appel est asynchrone : aucune attente imposée à l’élève'
  );
});
