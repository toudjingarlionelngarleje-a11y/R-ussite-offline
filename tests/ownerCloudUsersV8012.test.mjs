/**
 * v80.12 — « Enlève le truc de mot de passe pour accéder à la liste des comptes. »
 *
 * Mesure qui a déclenché cette version (`client_cloud_reports`, appareil du
 * Propriétaire, v80.11) :
 *
 *   owner-users     TypeError: Failed to fetch
 *   owner-console   network: TypeError: Failed to fetch
 *
 * Le réseau, pas la RLS : le Cloud passait d’abord par le proxy `/api/supabase`.
 * Depuis la v80.12 le client part **en direct** et ne se rabat sur le proxy
 * qu’en cas d’échec réseau. La liste se lit avec la **session courante**
 * (`owner_cloud_users()`), sans aucune saisie de mot de passe.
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

const dir = mkdtempSync(join(tmpdir(), 'owner-users-v8012-'));
writeFileSync(
  join(dir, 'entry.ts'),
  `export {
     parseOwnerConsoleResult,
     describeOwnerConsoleError,
     summarizeOwnerConsole,
     ownerConsoleNeedsUnlock,
   } from '${join(ROOT, 'src/lib/ownerConsole.ts')}';
   export { proxyFallbackUrl, resolveSupabaseProxyBase, directFallbackUrl } from '${join(
     ROOT,
     'src/lib/proxyEndpoint.ts'
   )}';\n`
);
const bundle = join(dir, 'bundle.mjs');
execFileSync(join(ROOT, 'node_modules/.bin/esbuild'), [
  join(dir, 'entry.ts'),
  '--bundle',
  '--platform=node',
  '--format=esm',
  '--log-level=error',
  '--outfile=' + bundle,
]);
const mod = await import(bundle);
const { parseOwnerConsoleResult, describeOwnerConsoleError, summarizeOwnerConsole, ownerConsoleNeedsUnlock } = mod;
const { proxyFallbackUrl, resolveSupabaseProxyBase, directFallbackUrl } = mod;

const MIGRATION_DIR = join(ROOT, 'supabase/migrations');
const migrationName = readdirSync(MIGRATION_DIR).find((name) => name.includes('owner_cloud_users_v80_12'));
const migration = migrationName ? readFileSync(join(MIGRATION_DIR, migrationName), 'utf8') : '';

test('la migration v80.12 existe et ne demande aucun mot de passe', () => {
  assert.ok(migrationName, 'migration owner_cloud_users_v80_12 absente');
  assert.match(migration, /create or replace function public\.owner_cloud_users\(\)/);
  assert.match(migration, /create or replace function public\.owner_update_user\(/);
  for (const line of migration.split('\n').filter((l) => l.includes('p_password'))) {
    assert.fail(`la migration ne doit plus manipuler de mot de passe : ${line.trim()}`);
  }
  assert.match(migration, /drop function if exists public\.owner_console/);
});

test('les deux RPC sont réservées à la session du Propriétaire', () => {
  const gates = migration.match(/if not public\.is_owner\(\) then/g) ?? [];
  assert.equal(gates.length, 2, 'les deux fonctions doivent vérifier is_owner()');
  assert.match(migration, /'session_required'/);
  assert.match(migration, /security definer/i);
  assert.match(migration, /revoke all on function public\.owner_cloud_users\(\) from public/i);
  assert.match(migration, /grant execute on function public\.owner_cloud_users\(\) to authenticated/i);
  assert.match(migration, /grant execute on function public\.owner_update_user\(text, text, text\) to authenticated/i);
});

test('le compte Fondateur reste protégé et le journal ne contient aucun secret', () => {
  assert.match(migration, /'owner_protected'/);
  assert.match(migration, /toudjingarlionelngarleje@gmail\.com/);
  const events = migration.split('\n').filter((l) => l.includes('owner_console_events'));
  assert.ok(events.length >= 2);
  for (const line of events) assert.equal(/password|p_password/i.test(line), false);
});

test('le Cloud part en direct et le proxy n’est qu’un secours', () => {
  const sync = read('src/lib/supabaseSync.ts');
  assert.match(sync, /export function getSupabaseRequestBase\(\): string \| null \{\s*return getSupabaseUrl\(\);/);
  assert.match(sync, /fetchWithProxyFallback/);
  assert.match(sync, /proxyFallbackUrl\(url, proxyBase, direct\)/);
  assert.equal(/const proxyBase[^\n]*=\s*[^;]*\n[\s\S]{0,200}?return proxyBase \?\? direct;/.test(sync), false);

  const supabaseUrl = 'https://bfccjtyaoiubvlpflyee.supabase.co';
  const proxyBase = `${'https://reussite-offline.vercel.app'}/api/supabase`;
  assert.equal(
    proxyFallbackUrl(`${supabaseUrl}/rest/v1/user_profiles?select=id`, proxyBase, supabaseUrl),
    `${proxyBase}/rest/v1/user_profiles?select=id`
  );
  assert.equal(proxyFallbackUrl('https://autre.example/x', proxyBase, supabaseUrl), null);
  assert.equal(proxyFallbackUrl(`${supabaseUrl}/auth/v1/token`, null, supabaseUrl), null);
  assert.equal(
    directFallbackUrl(`${proxyBase}/rest/v1/user_profiles`, proxyBase, supabaseUrl),
    `${supabaseUrl}/rest/v1/user_profiles`
  );
  // Le résolveur historique reste inchangé (proxy de prod pour l’APK en 127.0.0.1).
  assert.equal(
    resolveSupabaseProxyBase({ protocol: 'http:', hostname: '127.0.0.1', origin: 'http://127.0.0.1:8123' }),
    `${'https://reussite-offline.vercel.app'}/api/supabase`
  );
});

test('l’écran ne demande plus aucun mot de passe pour voir la liste', () => {
  const screen = read('src/screens/OwnerHubScreen.tsx');
  assert.equal(/owner-console-password/.test(screen), false, 'le champ mot de passe doit disparaître');
  assert.equal(/type="password"/.test(screen), false, 'aucun champ mot de passe dans cet écran');
  assert.match(screen, /data-testid="owner-users-notice"/);
  assert.match(screen, /data-testid="owner-users-retry"/);
  assert.match(screen, /runOwnerCloudUsers/);
  assert.match(screen, /refreshOwnerUsers/);
  assert.equal(/runOwnerConsole\b/.test(screen), false);
});

test('le message de session parle de reconnexion, pas de mot de passe à ressaisir', () => {
  const message = describeOwnerConsoleError('session_required');
  assert.match(message, /Reconnecte-toi une fois/);
  assert.match(message, /sans rien redemander/);
  const parsed = parseOwnerConsoleResult({ ok: false, error: 'session_required' });
  assert.equal(parsed.ok, false);
  assert.equal(parsed.rows.length, 0);
});

test('la liste affichée reste mesurée, jamais inventée', () => {
  const payload = {
    ok: true,
    action: 'list',
    rows: [
      { id: 'p1', email: 'a@x.td', role: 'owner', plan: 'premium', a_identite: true, a_mot_de_passe: true, taille_etat: 9000 },
      { id: 'p2', email: 'b@x.td', role: 'user', plan: 'gratuit', a_identite: false, a_mot_de_passe: true, taille_etat: 2 },
    ],
    total: 2,
  };
  const result = parseOwnerConsoleResult(payload);
  assert.equal(result.rows.length, 2);
  const summary = summarizeOwnerConsole(result.rows);
  assert.match(summary, /2 comptes dans le Cloud/);
  assert.match(summary, /1 sans identifiant Cloud/);
  assert.equal(ownerConsoleNeedsUnlock({ ok: true, users: [] }), true);
  assert.equal(ownerConsoleNeedsUnlock({ ok: true, users: result.rows }), false);
});

test('version, cache et build APK restent cohérents (règle née en v80.12)', () => {
  const version = read('src/lib/appVersion.ts');
  const code = Number(version.match(/APP_VERSION_CODE = (\d+)/)?.[1]);
  const name = version.match(/APP_VERSION = '([\d.]+)'/)?.[1];
  const release = JSON.parse(read('app-release.json'));
  assert.ok(code >= 120, 'le versionCode ne doit jamais reculer');
  assert.equal(release.code, code);
  assert.equal(release.version, name);
  assert.match(read('public/sw.js'), new RegExp(`reussite-offline-secure-v${code}-1`));
  assert.match(read('scripts/build-android-apk.sh'), new RegExp(`VERSION_CODE=${code}`));
});
