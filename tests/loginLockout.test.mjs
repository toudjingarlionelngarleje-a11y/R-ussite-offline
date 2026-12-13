/**
 * v80.4 — Un verrou local ne refuse jamais un mot de passe que le serveur
 * accepte.
 *
 * Défaut d'origine : `loginAccount` testait `lockoutUntil` **avant** toute
 * vérification. Cinq fautes de frappe suffisaient à bloquer cinq minutes un
 * élève qui saisissait ensuite le bon mot de passe — alors que le serveur
 * l'aurait accepté. C'est l'écran « 5 échecs détectés : compte temporairement
 * verrouillé » rapporté, sans autre issue que « attends ».
 *
 * Second défaut corrigé : un échec pendant un verrou actif écrivait
 * `lockoutUntil: null`, ce qui **levait** le verrou au lieu de le maintenir.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const dir = mkdtempSync(join(tmpdir(), 'login-lockout-'));
const entry = join(dir, 'entry.ts');
writeFileSync(entry, `export { evaluateLockout, nextLockoutUntil } from '${join(ROOT, 'src/lib/loginLockout.ts')}';\n`);
const bundle = join(dir, 'bundle.mjs');
execFileSync(join(ROOT, 'node_modules/.bin/esbuild'), [
  entry,
  '--bundle',
  '--platform=node',
  '--format=esm',
  '--outfile=' + bundle,
  '--log-level=warning',
]);
const { evaluateLockout, nextLockoutUntil } = await import(bundle);

const NOW = Date.parse('2026-11-22T12:00:00.000Z');
const inTwoMinutes = new Date(NOW + 2 * 60 * 1000).toISOString();

test('verrou actif + Cloud joignable : la tentative passe', () => {
  const decision = evaluateLockout({
    enabled: true,
    lockoutUntil: inTwoMinutes,
    cloudUsable: true,
    now: NOW,
  });
  assert.equal(decision.blocked, false, 'le serveur doit pouvoir accepter un bon mot de passe');
  assert.equal(decision.message, null);
});

test('verrou actif + hors connexion : refus explicite et chiffré', () => {
  const decision = evaluateLockout({
    enabled: true,
    lockoutUntil: inTwoMinutes,
    cloudUsable: false,
    now: NOW,
  });
  assert.equal(decision.blocked, true);
  assert.equal(decision.remainingMinutes, 2);
  assert.match(decision.message, /2 min restante/);
  assert.match(decision.message, /Internet/, 'le message dit quoi faire');
});

test('verrou expiré ou protection désactivée : rien ne bloque', () => {
  const expired = evaluateLockout({
    enabled: true,
    lockoutUntil: new Date(NOW - 1000).toISOString(),
    cloudUsable: false,
    now: NOW,
  });
  assert.equal(expired.blocked, false);

  const disabled = evaluateLockout({
    enabled: false,
    lockoutUntil: inTwoMinutes,
    cloudUsable: false,
    now: NOW,
  });
  assert.equal(disabled.blocked, false);

  const noLock = evaluateLockout({ enabled: true, lockoutUntil: null, cloudUsable: false, now: NOW });
  assert.equal(noLock.blocked, false);
});

test('une date de verrouillage illisible ne bloque personne', () => {
  const decision = evaluateLockout({
    enabled: true,
    lockoutUntil: 'pas-une-date',
    cloudUsable: false,
    now: NOW,
  });
  assert.equal(decision.blocked, false);
});

test('un échec pendant un verrou actif ne lève pas le verrou', () => {
  assert.equal(
    nextLockoutUntil({ triggerLock: false, lockUntil: null, current: inTwoMinutes, remainingMs: 5000 }),
    inTwoMinutes,
    'le verrou doit rester en place'
  );
  assert.equal(
    nextLockoutUntil({ triggerLock: false, lockUntil: null, current: null, remainingMs: 0 }),
    null,
    'hors verrou, aucun blocage à conserver'
  );
  const triggered = new Date(NOW + 5 * 60 * 1000).toISOString();
  assert.equal(
    nextLockoutUntil({ triggerLock: true, lockUntil: triggered, current: null, remainingMs: 0 }),
    triggered
  );
});

test('loginAccount utilise la décision et n’efface pas un verrou actif', () => {
  const source = readFileSync(join(ROOT, 'src/context/AppContext.tsx'), 'utf8');
  assert.match(source, /evaluateLockout\(\{/, 'la décision est centralisée');
  // v80.7 — la joignabilité ne dépend plus de `navigator.onLine` (qui peut mentir
  // derrière un VPN) : elle est décidée par `canReachCloud`.
  assert.match(source, /cloudUsable: canReachCloud/, 'le Cloud joignable est pris en compte');
  assert.match(source, /nextLockoutUntil\(\{/, 'le verrou n’est pas écrasé par un échec');
  assert.match(source, /Rien n’est bloqué/, 'le message ne promet plus un verrou');
  assert.match(source, /Impossible de joindre le serveur/, 'le message hors ligne explique quoi faire');
  assert.doesNotMatch(
    source,
    /if \(secCfg\.bruteForceProtection && sec\.lockoutUntil\) \{[\s\S]{0,200}return \{\s*ok: false/,
    'plus de refus avant vérification du mot de passe'
  );
});
