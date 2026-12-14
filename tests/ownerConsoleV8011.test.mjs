/**
 * v80.11 — « Pourquoi l’espace des comptes est encore vide alors que tu devais
 * sauvegarder tous les anciens comptes sur le Cloud ? »
 *
 * Deux défauts mesurés sont verrouillés ici :
 *
 * 1. **La vue d’inventaire lisait `auth.users` avec les droits de l’appelant.**
 *    `anon` et `authenticated` n’y ont aucun privilège : `42501 permission
 *    denied for table users`. La migration recrée donc la vue avec un prédicat
 *    explicite (`is_owner()` ou sa propre fiche) et sans `security_invoker`.
 * 2. **La RLS renvoie zéro ligne sans erreur** quand il n’y a pas de jeton de
 *    session : la table « Gestionnaire des Comptes & Rôles » restait vide alors
 *    que 11 fiches existaient. La console `owner_console()` vérifie donc le
 *    Propriétaire **par son mot de passe** et lit côté serveur.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');

const dir = mkdtempSync(join(tmpdir(), 'owner-console-v8011-'));
const entry = join(dir, 'entry.ts');
writeFileSync(
  entry,
  `export {
     parseOwnerConsoleRow,
     parseOwnerConsoleResult,
     describeOwnerConsoleError,
     summarizeOwnerConsole,
     ownerConsoleNeedsUnlock,
   } from '${join(ROOT, 'src/lib/ownerConsole.ts')}';\n`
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
const mod = await import(bundle);
const {
  parseOwnerConsoleRow,
  parseOwnerConsoleResult,
  describeOwnerConsoleError,
  summarizeOwnerConsole,
  ownerConsoleNeedsUnlock,
} = mod;

const MIGRATION_DIR = join(ROOT, 'supabase/migrations');
const migrationName = readdirSync(MIGRATION_DIR).find((name) => name.includes('owner_console_v80_11'));
const migration = migrationName ? readFileSync(join(MIGRATION_DIR, migrationName), 'utf8') : '';

const row = (over = {}) => ({
  id: 'profile-1795361028411',
  email: 'eleve@exemple.td',
  name: 'Élève',
  role: 'user',
  plan: 'gratuit',
  streak_days: 3,
  created_at: '2026-11-01T10:00:00+00:00',
  updated_at: '2026-12-14T18:13:34+00:00',
  a_mot_de_passe: true,
  a_identite: true,
  taille_etat: 5742,
  ...over,
});

test('la migration de la console existe et reste en security definer', () => {
  assert.ok(migrationName, 'migration 20261122230000_owner_console_v80_11.sql absente');
  assert.match(migration, /create or replace function public\.owner_console/);
  assert.match(migration, /security definer/i);
  assert.match(migration, /verify_password_hash/);
  assert.match(migration, /revoke all on function public\.owner_console\(text, text, text, text, text, text\) from public/i);
  assert.match(migration, /grant execute on function public\.owner_console\(text, text, text, text, text, text\) to anon, authenticated/i);
});

test('aucun mot de passe n’est journalisé', () => {
  const journals = migration
    .split('\n')
    .filter((line) => line.includes('owner_console_events'))
    .filter((line) => line.includes('insert into'));
  assert.ok(journals.length >= 2, 'les appels de la console doivent être journalisés');
  for (const line of journals) {
    assert.equal(/p_password/.test(line), false, 'le mot de passe ne doit jamais entrer dans le journal');
  }
  assert.match(migration, /insert into public\.auth_attempts \(email, succeeded\) values \(v_email, false\)/);
  assert.match(migration, /if v_failures >= 10 then/);
});

test('le compte Fondateur reste protégé', () => {
  assert.match(migration, /'owner_protected'/);
  assert.match(migration, /toudjingarlionelngarleje@gmail\.com/);
});

test('la vue d’inventaire ne dépend plus d’un privilège inexistant', () => {
  assert.match(migration, /drop view if exists public\.cloud_account_roster/);
  assert.match(migration, /where public\.is_owner\(\) or p\.owner_uid = auth\.uid\(\)/);
  const executable = migration
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');
  assert.equal(/security_invoker\s*=\s*true/i.test(executable), false, 'la vue ne doit pas tourner avec les droits de l’appelant');
  assert.match(migration, /grant select on public\.cloud_account_roster to authenticated/);
});

test('le rapport serveur se lit sans inventer de chiffre', () => {
  const payload = {
    ok: true,
    action: 'list',
    rows: [row(), row({ id: 'p2', email: 'b@x.td', a_identite: false, a_mot_de_passe: false, taille_etat: 2 })],
    total: 2,
    termine_le: '2026-12-14T19:20:00+00:00',
  };
  const result = parseOwnerConsoleResult(payload);
  assert.equal(result.ok, true);
  assert.equal(result.action, 'list');
  assert.equal(result.rows.length, 2);
  assert.equal(result.total, 2);
  assert.equal(result.rows[1].hasIdentity, false);
  assert.equal(result.rows[1].plan, 'gratuit');

  const empty = parseOwnerConsoleResult({ ok: true, rows: [] });
  assert.equal(empty.ok, true);
  assert.equal(empty.rows.length, 0);

  const broken = parseOwnerConsoleResult({ ok: 'oui', rows: 'aucune' });
  assert.equal(broken.ok, false);
  assert.equal(broken.error, 'unknown');
  assert.deepEqual(broken.rows, []);

  assert.equal(parseOwnerConsoleResult(null).ok, false);
});

test('une ligne incomplète est écartée, une ligne valide garde ses booléens', () => {
  assert.equal(parseOwnerConsoleRow({}), null);
  assert.equal(parseOwnerConsoleRow({ id: '', email: '' }), null);
  const parsed = parseOwnerConsoleRow({ id: 'x', email: 'a@b.td', a_identite: 'true', a_mot_de_passe: true });
  assert.equal(parsed.name, 'a@b.td');
  assert.equal(parsed.role, 'user');
  assert.equal(parsed.hasIdentity, true);
  assert.equal(parsed.stateSize, 0);
});

test('les refus disent exactement ce qui s’est passé', () => {
  assert.match(describeOwnerConsoleError('invalid_credentials'), /Rien n’a été lu ni modifié/);
  assert.match(describeOwnerConsoleError('not_owner'), /console reste fermée/);
  assert.match(describeOwnerConsoleError('rate_limited'), /10 minutes/);
  assert.match(describeOwnerConsoleError('owner_protected'), /protégé/);
  assert.match(describeOwnerConsoleError('timeout'), /sans effet de bord/);
  assert.match(describeOwnerConsoleError('42501'), /42501/);
});

test('le résumé compte les comptes réellement reçus', () => {
  const text = summarizeOwnerConsole(
    [
      row(),
      row({ id: 'p2', email: 'b@x.td', a_identite: false }),
      row({ id: 'p3', email: 'c@x.td', a_mot_de_passe: false, taille_etat: 2 }),
    ].map((raw) => parseOwnerConsoleRow(raw))
  );
  assert.match(text, /3 comptes dans le Cloud/);
  assert.match(text, /1 sans identifiant Cloud/);
  assert.match(text, /1 sans mot de passe enregistré/);
  assert.equal(summarizeOwnerConsole([]), 'Aucun compte dans le Cloud.');
});

test('la vérification par mot de passe s’active dès que la lecture automatique est vide ou en échec', () => {
  assert.equal(ownerConsoleNeedsUnlock({ ok: true, users: [] }), true);
  assert.equal(ownerConsoleNeedsUnlock({ ok: false, users: [], errorMessage: 'permission denied' }), true);
  assert.equal(ownerConsoleNeedsUnlock({ ok: true, users: [row()] }), false);
});

test('l’écran Propriétaire expose la console et n’affiche plus une table vide muette', () => {
  const screen = read('src/screens/OwnerHubScreen.tsx');
  assert.match(screen, /data-testid="owner-console-unlock"/);
  assert.match(screen, /data-testid="owner-console-unlock-run"/);
  assert.match(screen, /data-testid="owner-console-password"/);
  assert.match(screen, /runOwnerConsole/);
  assert.match(screen, /\{managedUsers\.map\(/);
  const sync = read('src/lib/supabaseSync.ts');
  assert.match(sync, /const usersError = usersRes\.error\?\.message\?\.trim\(\)/);
  assert.match(sync, /ok: !usersError/);
});

test('la version publiée est 80.11 / 119 et le cache change', () => {
  const version = read('src/lib/appVersion.ts');
  assert.match(version, /APP_VERSION = '80\.11'/);
  assert.match(version, /APP_VERSION_CODE = 119/);
  assert.match(version, /APP_RELEASE_ID = 'v80\.11'/);
  assert.match(read('public/sw.js'), /reussite-offline-secure-v119-1/);
  assert.match(read('scripts/build-android-apk.sh'), /VERSION_CODE=119/);
  assert.match(read('scripts/build-android-apk.sh'), /VERSION_NAME="80\.11"/);
});
