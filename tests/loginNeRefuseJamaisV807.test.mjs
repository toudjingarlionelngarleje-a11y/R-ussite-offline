/**
 * v80.7 — « Un mot de passe correct ne doit jamais être refusé. »
 *
 * Mesure du 13 décembre 2026 : la base a enregistré **deux authentifications
 * réussies** du compte propriétaire (19 h 07 et 19 h 08), et l’écran de
 * connexion affichait pourtant un verrouillage. Trois défauts cumulés :
 *
 *   1. le compteur local était testé **avant** toute vérification ;
 *   2. un serveur muet au bout de 7 s était compté comme un mauvais mot de
 *      passe (5 fois → verrou de 5 minutes) ;
 *   3. `navigator.onLine` servait de preuve : un ordinateur derrière un VPN ou
 *      un Wi-Fi captif était déclaré « hors ligne », donc jamais interrogé ;
 *   4. côté base, `login_or_provision` renvoyait `rate_limited` au-delà de
 *      8 échecs **avant** de comparer le mot de passe.
 *
 * Ce test vérifie les quatre corrections, plus la sortie de secours quand un
 * navigateur sert encore une ancienne version.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');

const dir = mkdtempSync(join(tmpdir(), 'login-v807-'));
const entry = join(dir, 'entry.ts');
writeFileSync(
  entry,
  `export { evaluateLockout, lockVersionStale } from '${join(ROOT, 'src/lib/loginLockout.ts')}';\n`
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
const { evaluateLockout, lockVersionStale } = await import(bundle);

const NOW = Date.parse('2026-11-22T12:00:00.000Z');
const inTwoMinutes = new Date(NOW + 2 * 60 * 1000).toISOString();

test('un verrou écrit par une ancienne version ne bloque plus', () => {
  assert.equal(lockVersionStale('80.6', '80.7'), true);
  const decision = evaluateLockout({
    enabled: true,
    lockoutUntil: inTwoMinutes,
    cloudUsable: false,
    now: NOW,
    lockVersion: '80.6',
    currentVersion: '80.7',
  });
  assert.equal(decision.blocked, false, 'une mise à jour rend la main à l’élève');
  assert.equal(decision.message, null);
});

test('le verrou de la version courante reste décrit, jamais appliqué avant vérification', () => {
  const decision = evaluateLockout({
    enabled: true,
    lockoutUntil: inTwoMinutes,
    cloudUsable: false,
    now: NOW,
    lockVersion: '80.7',
    currentVersion: '80.7',
  });
  assert.equal(decision.blocked, true);
  assert.match(decision.message, /Reconnecte-toi à Internet/);
});

test('la connexion ne refuse plus avant d’avoir vérifié le mot de passe', () => {
  const source = read('src/context/AppContext.tsx');
  assert.doesNotMatch(
    source,
    /if \(lockout\.blocked\) \{\s*return \{ ok: false, error: lockout\.message/,
    'aucun retour anticipé sur le verrou local'
  );
  assert.match(source, /const canReachCloud = isSupabaseConfigured && !Boolean\(state\.simulatedOffline\)/);
  assert.match(source, /networkIssue: true/, 'un serveur muet est annoncé comme tel');
  assert.match(source, /setTimeout\(\(\) => resolve\(null\), 20000\)/, 'délai porté à 20 s');
});

test('la base vérifie le mot de passe avant la limite de débit', () => {
  const migration = read('supabase/migrations/20261122200000_login_verified_first.sql');
  const verifyIndex = migration.indexOf('v_verified := public.verify_password_hash(p_password, v_profile_hash)');
  const limitIndex = migration.indexOf("'rate_limited'");
  assert.ok(verifyIndex > 0, 'la vérification existe');
  assert.ok(limitIndex > verifyIndex, 'rate_limited ne peut survenir qu’après la vérification');
  assert.match(migration, /v_failures >= 20/, 'seuil protecteur relevé, appliqué aux échecs');
});

test('un onglet resté ouvert reprend la version publiée', () => {
  const main = read('src/main.tsx');
  assert.match(main, /controllerchange/, 'rechargement à la prise de contrôle');
  assert.match(main, /registration\.update\(\)/, 'vérification de mise à jour à l’ouverture');
  const refresh = read('src/lib/forceRefresh.ts');
  assert.match(refresh, /unregister\(\)/);
  assert.match(refresh, /caches\.delete/);
  assert.doesNotMatch(refresh, /localStorage\.clear|indexedDB\.deleteDatabase/, 'aucune donnée d’élève effacée');
});

test('l’écran de connexion montre la version qui tourne et l’état réel du Cloud', () => {
  const screen = read('src/screens/AuthScreen.tsx');
  assert.match(screen, /data-testid="auth-build"/);
  assert.match(screen, /Version \{APP_VERSION\} · \{cloudAccess\.label\}/);
  assert.match(screen, /Forcer la mise à jour/);
  assert.match(screen, /data-testid="auth-network-issue"/);
  assert.ok(existsSync(join(ROOT, 'src/lib/forceRefresh.ts')));
});
