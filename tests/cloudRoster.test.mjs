/**
 * v80.6 — « Tous les anciens comptes, même le compte propriétaire, doivent
 * revenir et être enregistrés dans le Cloud. »
 *
 * Défaut d’origine : l’écran « Comptes sauvegardés dans le Cloud » comptait les
 * profils **présents sur l’appareil** — sur un téléphone neuf il affichait
 * « 0 / 0 » alors que le Cloud contenait 11 fiches, dont celle du propriétaire.
 *
 * Ces tests verrouillent : la vue serveur (filtrée par RLS, sans hash), le
 * résumé (comptes connectables / conservés / archivés, présence du propriétaire),
 * la vérification d’empreinte tolérante (PBKDF2 **et** bcrypt) et le câblage de
 * l’écran.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const dir = mkdtempSync(join(tmpdir(), 'cloud-roster-'));
const entry = join(dir, 'entry.ts');
writeFileSync(
  entry,
  `export { describeRoster, summarizeRoster } from '${join(ROOT, 'src/lib/cloudRoster.ts')}';\n`
);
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
const { describeRoster, summarizeRoster } = await import(bundle);

const migration = readFileSync(
  join(ROOT, 'supabase/migrations/20261122190000_cloud_roster_v80_6.sql'),
  'utf8'
);

const row = (over) => ({
  id: 'x',
  email: 'eleve@example.com',
  name: 'Élève',
  role: 'user',
  createdAt: '2026-12-01T00:00:00Z',
  hasIdentity: true,
  hasPassword: true,
  stateSize: 1024,
  ...over,
});

test('la vue serveur expose un inventaire filtré par RLS, sans aucun hash', () => {
  assert.match(migration, /create or replace view public\.cloud_account_roster/);
  assert.match(migration, /security_invoker = true/, 'les politiques RLS existantes s’appliquent');
  assert.match(migration, /\(p\.password_hash is not null\) as a_mot_de_passe/, 'seulement un booléen');
  // Le hash brut ne doit jamais sortir : seule la comparaison booléenne est permise.
  assert.doesNotMatch(migration, /p\.password_hash(?!\s+is (not )?null)/);
  assert.match(migration, /exists \(\s*select 1 from auth\.users u/, 'l’identité est vérifiée');
  assert.match(migration, /grant select on public\.cloud_account_roster to authenticated/);
  assert.match(migration, /revoke all on public\.cloud_account_roster from anon/);
});

test('la vérification d’empreinte accepte PBKDF2 et bcrypt', () => {
  assert.match(migration, /create or replace function public\.verify_password_hash/);
  assert.match(migration, /p_hash like 'pbkdf2\$%'/, 'format de l’application');
  assert.match(migration, /\$2a\$|\$2b\$|\$2y\$/, 'format de GoTrue');
  assert.match(migration, /crypt\(p_password, p_hash\) = p_hash/, 'comparaison bcrypt');
  assert.match(migration, /update public\.user_profiles p[\s\S]*password_hash = u\.encrypted_password/, 'les fiches sans empreinte sont complétées');
});

test('le résumé distingue connectables, conservés et archivés', () => {
  const summary = summarizeRoster(
    [
      row({ role: 'owner', stateSize: 10559 }),
      row({ email: 'a@x.com' }),
      row({ email: 'b@x.com', hasIdentity: false }),
      row({ email: 'c@x.com', hasPassword: false }),
      row({ email: 'd@x.com', stateSize: 2 }),
    ],
    [{ id: 'arch-1', email: 'fortuna...@com', name: 'Fortuna', reason: 'email-invalide', capturedAt: '' }]
  );
  assert.equal(summary.total, 5);
  assert.equal(summary.connectable, 3, 'identité + mot de passe');
  assert.equal(summary.withoutIdentity, 1);
  assert.equal(summary.withoutPassword, 1);
  assert.equal(summary.withData, 4, 'un état de 2 caractères = compte vide');
  assert.equal(summary.hasOwner, true);
  assert.equal(summary.archived, 1);
});

test('le compte propriétaire manquant est signalé', () => {
  const summary = summarizeRoster([row(), row({ email: 'a@x.com' })]);
  assert.equal(summary.hasOwner, false);
  const phrase = describeRoster(summary);
  assert.match(phrase, /compte propriétaire absent/);
});

test('la phrase est factuelle et vide quand il n’y a rien', () => {
  assert.equal(describeRoster(summarizeRoster([])), null);
  const phrase = describeRoster(
    summarizeRoster([row({ role: 'owner' }), row({ email: 'b@x.com', hasIdentity: false })], [
      { id: 'a', email: '', name: '', reason: '', capturedAt: '' },
    ])
  );
  assert.match(phrase, /2 compte\(s\) enregistré\(s\) dans le Cloud/);
  assert.match(phrase, /1 avec identifiant et mot de passe/);
  assert.match(phrase, /1 conservé\(s\) mais non connectable\(s\)/);
  assert.match(phrase, /1 archivé\(s\)/);
});

test('l’écran des comptes affiche l’inventaire du Cloud', () => {
  const screen = readFileSync(join(ROOT, 'src/screens/StorageSyncScreen.tsx'), 'utf8');
  assert.match(screen, /fetchCloudRoster\(/, 'l’inventaire est chargé');
  assert.match(screen, /data-testid="cloud-roster"/, 'la carte existe');
  assert.match(screen, /data-testid="cloud-roster-summary"/);
  assert.match(screen, /propriétaire/, 'le compte propriétaire est identifié');
  assert.match(screen, /Conservés mais non connectables/, 'les archives restent visibles');
});
