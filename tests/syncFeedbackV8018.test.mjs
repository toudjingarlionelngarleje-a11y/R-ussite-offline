/**
 * v80.18 — « Ce genre de message ne doit pas être là en cas d'erreur. »
 *
 * Capture du 12 décembre 2026 (écran d'accueil de l'application Android) : deux
 * bandeaux rouges empilés, identiques —
 * « Erreur de synchronisation Supabase : Erreur réseau Supabase. Tes données
 * restent sauvegardées sur cet appareil. »
 *
 * Ce que ces tests verrouillent :
 *
 * 1. une synchronisation **automatique** ne produit aucun message (c'est la
 *    répétition qui empilait les bandeaux) ;
 * 2. une synchronisation **demandée** répond une phrase calme, sans nom de
 *    service ni erreur brute — jamais « Supabase », « Failed to fetch », etc. ;
 * 3. la reprise est espacée (30 s → 10 min) au lieu de boucler toutes les 1,5 s ;
 * 4. un texte technique ne peut pas atteindre l'écran, même par erreur ;
 * 5. le contexte applique bien tout cela (déclencheur `auto`, anti-doublon).
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');

const dir = mkdtempSync(join(tmpdir(), 'sync-feedback-v8018-'));
const entry = join(dir, 'entry.ts');
writeFileSync(entry, `export * from ${JSON.stringify(join(ROOT, 'src/lib/syncFeedback.ts'))};\n`);
const bundle = join(dir, 'bundle.mjs');
execFileSync(join(ROOT, 'node_modules/.bin/esbuild'), [
  entry,
  '--bundle',
  '--platform=node',
  '--format=esm',
  '--outfile=' + bundle,
  '--log-level=warning',
]);

const {
  SYNC_BACKOFF_MS,
  SYNC_FAILURE_MESSAGE,
  SYNC_OFFLINE_MESSAGE,
  SYNC_SUCCESS_MESSAGE,
  canAttemptSync,
  containsTechnicalDetail,
  nextSyncDelayMs,
  safeSyncMessage,
  syncOutcomeMessage,
} = await import(bundle);

/* ————— 1. une synchronisation automatique est muette ————— */

test('une synchronisation automatique ne parle jamais, ni en échec ni en succès', () => {
  assert.equal(syncOutcomeMessage({ trigger: 'auto', ok: false }), null);
  assert.equal(syncOutcomeMessage({ trigger: 'auto', ok: true }), null);
  assert.equal(syncOutcomeMessage({ trigger: 'auto', ok: false, offline: true }), null);
});

/* ————— 2. le message demandé est calme et sans jargon ————— */

test('l’échec demandé rassure sans nommer de service ni d’erreur brute', () => {
  const text = syncOutcomeMessage({ trigger: 'manual', ok: false });
  assert.equal(text, SYNC_FAILURE_MESSAGE);
  assert.match(text, /enregistrées sur cet appareil/);
  assert.match(text, /nouvel essai/i);
  assert.doesNotMatch(text, /supabase/i);
  assert.doesNotMatch(text, /erreur réseau|failed to fetch|typeerror|jwt|rls/i);
  // La phrase tient en un bandeau lisible.
  assert.ok(text.length < 190, `message trop long (${text.length})`);
});

test('le succès demandé est court, et le hors-ligne explique la reprise', () => {
  assert.equal(syncOutcomeMessage({ trigger: 'manual', ok: true }), SYNC_SUCCESS_MESSAGE);
  assert.doesNotMatch(SYNC_SUCCESS_MESSAGE, /supabase|zero-trust|sessions|notes/i);
  const offline = syncOutcomeMessage({ trigger: 'manual', ok: false, offline: true });
  assert.equal(offline, SYNC_OFFLINE_MESSAGE);
  assert.match(offline, /connexion/i);
  assert.doesNotMatch(offline, /supabase/i);
});

/* ————— 3. la reprise est espacée, jamais en boucle ————— */

test('les tentatives automatiques s’espacent au lieu de boucler', () => {
  assert.deepEqual([...SYNC_BACKOFF_MS], [30_000, 60_000, 120_000, 300_000, 600_000]);
  assert.equal(nextSyncDelayMs(1), 30_000);
  assert.equal(nextSyncDelayMs(2), 60_000);
  assert.equal(nextSyncDelayMs(5), 600_000);
  assert.equal(nextSyncDelayMs(42), 600_000, 'plafond à 10 minutes');
  assert.equal(nextSyncDelayMs(0), 30_000);
  for (let i = 1; i < 8; i += 1) {
    assert.ok(nextSyncDelayMs(i + 1) >= nextSyncDelayMs(i), 'délai jamais décroissant');
  }
});

test('la reprise n’est autorisée qu’après le délai prévu', () => {
  const now = 1_000_000_000_000;
  assert.equal(canAttemptSync({ failures: 0, lastFailureAt: now, now }), true);
  assert.equal(canAttemptSync({ failures: 1, lastFailureAt: now, now }), false);
  assert.equal(canAttemptSync({ failures: 1, lastFailureAt: now, now: now + 29_999 }), false);
  assert.equal(canAttemptSync({ failures: 1, lastFailureAt: now, now: now + 30_000 }), true);
  assert.equal(canAttemptSync({ failures: 3, lastFailureAt: now, now: now + 30_000 }), false);
  assert.equal(canAttemptSync({ failures: 3, lastFailureAt: now, now: now + 120_000 }), true);
  assert.equal(canAttemptSync({ failures: 2, lastFailureAt: null, now }), true);
});

/* ————— 4. aucun texte technique ne peut atteindre l'écran ————— */

test('l’ancien message est reconnu comme technique et remplacé', () => {
  const ancien =
    'Erreur de synchronisation Supabase : Erreur réseau Supabase. Tes données restent sauvegardées sur cet appareil.';
  assert.equal(containsTechnicalDetail(ancien), true);
  assert.equal(safeSyncMessage(ancien), SYNC_FAILURE_MESSAGE);
  assert.equal(safeSyncMessage(SYNC_FAILURE_MESSAGE), SYNC_FAILURE_MESSAGE);
  assert.equal(safeSyncMessage(null), null);
  for (const leak of [
    'Failed to fetch',
    'TypeError: Load failed',
    'PostgREST 401',
    'JWT expired',
    'permission denied (RLS)',
  ]) {
    assert.equal(safeSyncMessage(leak), SYNC_FAILURE_MESSAGE, `fuite : ${leak}`);
  }
});

/* ————— 5. le contexte applique ces règles ————— */

const stripComments = (source) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const context = read('src/context/AppContext.tsx');
const contextCode = stripComments(context);

test('le contexte n’affiche plus le message technique de synchronisation', () => {
  // Le défaut ne survit pas hors commentaire (le commentaire documente la capture).
  assert.doesNotMatch(contextCode, /Erreur de synchronisation Supabase/);
  assert.doesNotMatch(contextCode, /Erreur réseau Supabase/);
  assert.match(context, /syncOutcomeMessage\(\{ trigger, ok: false \}\)/);
  assert.match(context, /safeSyncMessage\(text\)/);
});

test('la reprise automatique est silencieuse et espacée', () => {
  assert.match(context, /syncNow\(\{ trigger: 'auto' \}\)/);
  assert.match(context, /canAttemptSync\(\{ failures, lastFailureAt, now \}\)/);
  assert.match(context, /nextSyncDelayMs\(failures\)/);
  assert.match(context, /syncAttemptsRef\.current = \{\s*failures: syncAttemptsRef\.current\.failures \+ 1/);
  // Remise à zéro après un succès.
  assert.match(context, /syncAttemptsRef\.current = \{ failures: 0, lastFailureAt: null \}/);
});

test('deux bandeaux identiques ne peuvent plus s’empiler', () => {
  assert.match(context, /lastToastRef/);
  // v80.33 — la comparaison passe par une forme normalisée : deux textes qui ne
  // diffèrent que par la casse, les accents, les espaces ou la ponctuation
  // finale sont reconnus comme le même bandeau.
  assert.match(context, /const key = toastDedupeKey\(safeText\)/);
  assert.match(context, /lastToastRef\.current\.text === key && now - lastToastRef\.current\.at < 8000/);
});

test('aucun écran ne réaffiche un message de synchronisation technique', () => {
  const files = [];
  const walk = (path) => {
    for (const name of readdirSync(path)) {
      if (name === 'node_modules' || name.startsWith('.')) continue;
      const full = join(path, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(name)) files.push(full);
    }
  };
  walk(join(ROOT, 'src'));
  const offenders = files.filter((file) => {
    const source = stripComments(readFileSync(file, 'utf8'));
    return /notify\([^)]*Erreur de synchronisation/i.test(source);
  });
  assert.deepEqual(offenders, [], `message technique réintroduit : ${offenders.join(', ')}`);
});

test('la pastille de synchronisation ne parle plus d’erreur', () => {
  const badge = read('src/components/SyncBadge.tsx');
  assert.doesNotMatch(badge, /label: 'Erreur de synchronisation'/);
  assert.doesNotMatch(badge, /shortLabel: 'Erreur sync'/);
  assert.match(badge, /label: 'Synchronisation en attente'/);
  assert.match(badge, /enregistrées sur cet appareil/);
});

test('le bouton de synchronisation manuelle reste actionnable', () => {
  const screen = read('src/screens/StorageSyncScreen.tsx');
  assert.match(screen, /onClick=\{\(\) => void syncNow\(\)\}/);
  assert.match(screen, /data-testid="sync-now"/);
});
