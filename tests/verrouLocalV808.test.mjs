/**
 * v80.8 — « Ça ne marche toujours pas » : les protections **locales** héritées.
 *
 * Après la v80.7 (le serveur ne refuse plus un bon mot de passe), deux verrous
 * purement locaux pouvaient encore barrer l’entrée — sans que la base en sache
 * rien :
 *
 *   1. **Bannissement d’identité** : une saisie contenant la séquence « Admin__ »
 *      (copier-coller, gestionnaire de mots de passe) bannissait l’adresse
 *      **définitivement**. L’écran répondait « identité bannie » à chaque essai,
 *      alors que le serveur acceptait le mot de passe. Le Propriétaire lui-même
 *      ne pouvait plus entrer.
 *   2. **Écran ACCÈS BLOQUÉ** : sa levée vérifiait le mot de passe **uniquement
 *      en local**. Sur un navigateur dont l’empreinte est ancienne (ou sans
 *      profil local du Propriétaire), le déblocage était impossible même avec le
 *      bon mot de passe.
 *
 * Correctifs : bannissement borné à 24 h (purgé automatiquement), déblocage
 * Propriétaire vérifié **aussi par le serveur**, et bouton « Réinitialiser la
 * protection locale » qui ne touche jamais aux comptes ni aux progrès.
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

const dir = mkdtempSync(join(tmpdir(), 'guard-v808-'));
const entry = join(dir, 'entry.ts');
writeFileSync(
  entry,
  `export { isIdentityBanned, adminBanRemainingMs, ADMIN_BAN_DURATION_MINUTES } from '${join(
    ROOT,
    'src/lib/adminGuard.ts'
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
const { isIdentityBanned, adminBanRemainingMs, ADMIN_BAN_DURATION_MINUTES } = await import(bundle);

const NOW = Date.parse('2026-11-22T12:00:00.000Z');
const banUntil = (ms) => new Date(NOW + ms).toISOString();
const banned = {
  adminBlockedIdentities: ['toudjingarlionelngarleje@gmail.com'],
  adminBanUntil: banUntil(60 * 60 * 1000),
};

test('un bannissement actif écarte l’identité', () => {
  assert.equal(ADMIN_BAN_DURATION_MINUTES, 24 * 60);
  assert.equal(isIdentityBanned(banned, 'toudjingarlionelngarleje@gmail.com', NOW), true);
  assert.equal(adminBanRemainingMs(banned, NOW), 60 * 60 * 1000);
});

test('un bannissement expiré ne bloque plus, même si la liste n’est pas purgée', () => {
  const expired = { ...banned, adminBanUntil: banUntil(-1000) };
  assert.equal(isIdentityBanned(expired, 'toudjingarlionelngarleje@gmail.com', NOW), false);
  assert.equal(adminBanRemainingMs(expired, NOW), 0);
});

test('une date de bannissement illisible ne bloque personne', () => {
  const broken = { adminBlockedIdentities: ['x@y.z'], adminBanUntil: 'pas-une-date' };
  assert.equal(isIdentityBanned(broken, 'x@y.z', NOW), false);
});

test('le déblocage Propriétaire est vérifié aussi par le serveur', () => {
  const source = read('src/context/AppContext.tsx');
  const unlock = source.slice(source.indexOf('const releaseAdminLockdown = useCallback('));
  const end = unlock.indexOf('const resetLocalSecurityGuard');
  const block = unlock.slice(0, end > 0 ? end : 6000);
  assert.match(block, /establishCloudSession\(emailKey, password\)/, 'le serveur tranche en cas d’empreinte locale absente');
  assert.match(block, /serverAccepted && ownerIdentity/, 'seule une identité Propriétaire vérifiée débloque');
  assert.match(block, /adminBlockedIdentities: \[\]/, 'le Propriétaire vérifié repart d’une ardoise nette');
  assert.match(block, /adminBanUntil: null/);
});

test('la protection locale est bornée et purgeable au démarrage', () => {
  const source = read('src/context/AppContext.tsx');
  assert.match(source, /adminBanUntil: new Date\(now \+ ADMIN_BAN_DURATION_MINUTES \* 60_000\)/);
  assert.match(source, /adminBlockedIdentities: \[\], adminBanUntil: null/, 'purge automatique à échéance');
  assert.match(source, /resetLocalSecurityGuard/);
});

test('la sortie de secours ne touche jamais aux comptes ni aux progrès', () => {
  const source = read('src/context/AppContext.tsx');
  const start = source.indexOf('const resetLocalSecurityGuard = useCallback(');
  const block = source.slice(start, start + 700);
  assert.match(block, /security: createInitialSecurityState\(\)/);
  assert.doesNotMatch(block, /profiles: \[\]|sessions: \[\]|notes: \[\]/, 'aucune donnée d’élève effacée');
});

test('l’écran bloqué affiche la version et la sortie de secours', () => {
  const screen = read('src/screens/AdminLockScreen.tsx');
  assert.match(screen, /Version \{APP_VERSION\}/);
  assert.match(screen, /data-testid="admin-lock-reset-guard"/);
  assert.match(screen, /réinitialise la <b>protection locale<\/b>|Réinitialiser la protection locale/);
  assert.match(screen, /formatAdminDuration\(ADMIN_BAN_DURATION_MINUTES\)/, 'le bannissement n’est plus « définitif »');
});
