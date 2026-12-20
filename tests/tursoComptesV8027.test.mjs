/**
 * v80.27 — « Chaque nouveau compte doit être sauvegardé automatiquement sur
 * Supabase **et** Turso. »
 *
 * Constat avant cette version : l'inscription écrivait le profil dans Supabase
 * (identité, fiche, relecture de vérification, reprise en file) mais **jamais**
 * dans Turso — Turso ne recevait un compte que par le bouton « Copier vers
 * Turso » du panneau Propriétaire. Un compte créé par un élève restait donc
 * absent de la seconde base.
 *
 * Ce que ces tests verrouillent :
 *
 * 1. le document Turso d'un compte est complet et sans valeur inventée ;
 * 2. l'empreinte ne change que si le compte change (écriture idempotente) ;
 * 3. un profil sans identifiant ou sans adresse n'est jamais envoyé ;
 * 4. sans session Cloud, l'envoi échoue proprement — jamais de plantage ;
 * 5. le registre mémorise l'état Turso compte par compte, le conserve au
 *    redémarrage, et sélectionne les reprises (délai et `force`) ;
 * 6. l'inscription, la sauvegarde de tous les comptes et l'écran de
 *    synchronisation appellent réellement ce miroir — sans action manuelle.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8');

async function bundle(specifier, name) {
  const dir = mkdtempSync(join(tmpdir(), `v8027-${name}-`));
  const entry = join(dir, 'entry.ts');
  writeFileSync(entry, `export * from ${JSON.stringify(join(root, specifier))};\n`);
  const outfile = join(dir, 'bundle.mjs');
  execFileSync(
    join(root, 'node_modules/.bin/esbuild'),
    [
      entry,
      '--bundle',
      '--platform=node',
      '--format=esm',
      '--define:import.meta.env={"VITE_SUPABASE_URL":"","VITE_SUPABASE_ANON_KEY":""}',
      `--outfile=${outfile}`,
      '--log-level=error',
    ],
    { cwd: root, stdio: 'pipe' }
  );
  return import(pathToFileURL(outfile).href);
}

const tursoAccounts = await bundle('src/lib/tursoAccounts', 'turso');
const ledger = await bundle('src/lib/cloudAccountLedger', 'ledger');

const {
  TURSO_MIRROR_BATCH,
  buildTursoAccountItems,
  describeTursoMirrorError,
  isMirrorableProfile,
  mirrorProfilesToTurso,
  profileToTursoAccountItem,
  profileTursoSignature,
} = tursoAccounts;

const {
  buildCloudAccountReport,
  markTursoAttempt,
  markTursoFailure,
  markTursoSaved,
  readCloudAccountLedger,
  selectAccountsToMirrorToTurso,
  upsertProfilesIntoLedger,
  writeCloudAccountLedger,
} = ledger;

const PROFILE = {
  id: 'local-1',
  name: 'Aïcha',
  email: 'Aicha@Exemple.td',
  passwordHash: 'x',
  category: 'eleve',
  country: 'Tchad',
  studyLevel: 'Terminale',
  examId: 'bac-scientifique',
  selectedSubjectIds: ['maths'],
  examDate: '2027-06-10',
  currentLevel: 'intermediaire',
  dailyMinutes: 45,
  restDays: [0],
  targetScore: 70,
  plan: 'gratuit',
  role: 'user',
  createdAt: '2026-11-20T08:00:00.000Z',
  onboardingCompleted: true,
};

const NOW = '2026-11-22T10:00:00.000Z';

function fakeStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => {
      map.set(key, value);
    },
    size: () => map.size,
  };
}

test('le document Turso d’un compte contient la fiche, sans valeur inventée', () => {
  const item = profileToTursoAccountItem(PROFILE, 4);
  assert.equal(item.kind, 'profile');
  assert.equal(item.id, 'local-1');
  assert.equal(item.email, 'Aicha@Exemple.td');
  assert.equal(item.owner_uid, null, 'aucun propriétaire inventé : le serveur décide');
  assert.match(item.updated_at, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(Object.keys(item.payload).sort(), [
    'created_at',
    'email',
    'id',
    'name',
    'plan',
    'role',
    'streak_days',
    'updated_at',
  ]);
  assert.equal(item.payload.name, 'Aïcha');
  assert.equal(item.payload.plan, 'gratuit');
  assert.equal(item.payload.streak_days, 4);
  assert.equal(item.payload.created_at, PROFILE.createdAt);
});

test('le plan et le rôle sont conservés tels quels, sans promotion implicite', () => {
  const premium = profileToTursoAccountItem({ ...PROFILE, plan: 'premium', role: 'owner' }, 0);
  assert.equal(premium.payload.plan, 'premium');
  assert.equal(premium.payload.role, 'owner');
  const inconnu = profileToTursoAccountItem({ ...PROFILE, plan: 'autre' }, 0);
  assert.equal(inconnu.payload.plan, 'gratuit', 'toute valeur inconnue retombe sur gratuit');
});

test('l’empreinte est stable et ne change que si le compte change', () => {
  const base = profileTursoSignature(PROFILE, 4);
  assert.equal(base, profileTursoSignature({ ...PROFILE }, 4));
  assert.notEqual(base, profileTursoSignature({ ...PROFILE, name: 'Aïcha B.' }, 4));
  assert.notEqual(base, profileTursoSignature({ ...PROFILE, plan: 'premium' }, 4));
  assert.notEqual(base, profileTursoSignature({ ...PROFILE, role: 'owner' }, 4));
  assert.notEqual(base, profileTursoSignature(PROFILE, 5));
});

test('un profil sans identifiant ou sans adresse n’est jamais envoyé', () => {
  assert.equal(isMirrorableProfile(PROFILE), true);
  assert.equal(isMirrorableProfile({ ...PROFILE, email: '   ' }), false);
  assert.equal(isMirrorableProfile({ ...PROFILE, id: '' }), false);
  const items = buildTursoAccountItems([
    PROFILE,
    { ...PROFILE, id: 'local-2', email: '' },
    { ...PROFILE, id: 'local-3', email: 'b@c.td' },
  ]);
  assert.deepEqual(
    items.map((item) => item.id),
    ['local-1', 'local-3']
  );
});

test('sans session Cloud, l’envoi échoue proprement et n’écrit rien', async () => {
  const result = await mirrorProfilesToTurso([PROFILE]);
  assert.equal(result.ok, false);
  assert.equal(result.saved, 0);
  assert.ok(result.error, 'la cause est rapportée, pas masquée');
  const empty = await mirrorProfilesToTurso([]);
  assert.deepEqual(empty, { ok: true, saved: 0, failed: 0 });
});

test('les lots ne dépassent jamais la limite acceptée par le serveur', () => {
  assert.equal(TURSO_MIRROR_BATCH, 200);
  assert.ok(TURSO_MIRROR_BATCH < 2000, 'le serveur refuse plus de 2000 documents par appel');
});

test('un message lisible remplace le code technique', () => {
  assert.match(describeTursoMirrorError('unauthorized'), /session Cloud/i);
  assert.match(describeTursoMirrorError('not_configured'), /Turso n’est pas encore configuré/);
  assert.match(describeTursoMirrorError(''), /Turso ne répond pas/);
});

test('un compte jamais copié est sélectionné, puis plus rien après succès', () => {
  const profiles = [PROFILE];
  let entries = upsertProfilesIntoLedger([], profiles, NOW);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].turso, undefined, 'aucun état Turso inventé à la création');

  const firstDue = selectAccountsToMirrorToTurso(entries, profiles, NOW);
  assert.deepEqual(firstDue.map((e) => e.email), ['aicha@exemple.td']);

  const signature = profileTursoSignature(PROFILE, 4);
  entries = markTursoAttempt(entries, PROFILE.email, NOW);
  assert.equal(entries[0].turso.status, 'pending');
  assert.equal(entries[0].turso.attempts, 1);

  entries = markTursoSaved(entries, PROFILE.email, NOW, signature);
  assert.equal(entries[0].turso.status, 'saved');
  assert.equal(entries[0].turso.lastSavedAt, NOW);
  assert.deepEqual(selectAccountsToMirrorToTurso(entries, profiles, NOW, false, {
    'aicha@exemple.td': signature,
  }), []);
});

test('un compte modifié repart vers Turso (empreinte différente)', () => {
  const profiles = [PROFILE];
  const signature = profileTursoSignature(PROFILE, 4);
  let entries = upsertProfilesIntoLedger([], profiles, NOW);
  entries = markTursoSaved(entries, PROFILE.email, NOW, signature);

  const changed = { 'aicha@exemple.td': profileTursoSignature({ ...PROFILE, plan: 'premium' }, 4) };
  const due = selectAccountsToMirrorToTurso(entries, profiles, NOW, false, changed);
  assert.deepEqual(due.map((e) => e.email), ['aicha@exemple.td']);
});

test('un échec différé n’est pas rejoué avant l’heure, sauf demande explicite', () => {
  const profiles = [PROFILE];
  let entries = upsertProfilesIntoLedger([], profiles, NOW);
  entries = markTursoFailure(entries, PROFILE.email, 'réseau indisponible', NOW);
  assert.equal(entries[0].turso.status, 'error');
  assert.ok(entries[0].turso.nextRetryAt);
  assert.deepEqual(selectAccountsToMirrorToTurso(entries, profiles, NOW), [], 'pas d’acharnement');
  assert.equal(selectAccountsToMirrorToTurso(entries, profiles, NOW, true).length, 1, 'force ignore le délai');
  const later = '2030-01-01T00:00:00.000Z';
  assert.equal(selectAccountsToMirrorToTurso(entries, profiles, later).length, 1);
});

test('l’état Turso survit au redémarrage de l’application', () => {
  const storage = fakeStorage();
  let entries = upsertProfilesIntoLedger([], [PROFILE], NOW);
  entries = markTursoSaved(entries, PROFILE.email, NOW, profileTursoSignature(PROFILE, 2));
  writeCloudAccountLedger(entries, storage);
  const reloaded = readCloudAccountLedger(storage);
  assert.equal(reloaded.length, 1);
  assert.equal(reloaded[0].turso.status, 'saved');
  assert.equal(reloaded[0].turso.signature, profileTursoSignature(PROFILE, 2));
  assert.equal(reloaded[0].turso.lastSavedAt, NOW);
});

test('le rapport compte les copies Turso à côté du Cloud', () => {
  const second = { ...PROFILE, id: 'local-2', email: 'second@exemple.td', name: 'Moussa' };
  let entries = upsertProfilesIntoLedger([], [PROFILE, second], NOW);
  entries = markTursoSaved(entries, PROFILE.email, NOW, profileTursoSignature(PROFILE, 0));
  const report = buildCloudAccountReport(entries, [PROFILE, second]);
  assert.equal(report.totalAccounts, 2);
  assert.equal(report.savedInTurso, 1);
  assert.equal(report.tursoPending, 1);
});

test('l’inscription écrit dans Turso après confirmation Supabase', () => {
  const source = read('src/context/AppContext.tsx');
  const start = source.indexOf('const registerAccount = useCallback');
  assert.ok(start > 0, 'registerAccount introuvable');
  const block = source.slice(start, start + 20_000);
  const verified = block.indexOf('markAccountSaved(');
  const mirrored = block.indexOf('mirrorAccountsToTurso(');
  assert.ok(verified > 0, 'la confirmation Supabase doit rester présente');
  assert.ok(mirrored > 0, 'l’inscription doit appeler le miroir Turso');
  assert.ok(mirrored > verified, 'Turso est écrit après la confirmation Supabase');
  assert.match(block, /force: true/, 'le compte neuf force son envoi, sans attendre un délai');
  assert.ok(!/handleCopyAccountsToTurso|OwnerHub/.test(block), 'aucune dépendance au panneau Propriétaire');
});

test('la sauvegarde de tous les comptes alimente aussi Turso', () => {
  const source = read('src/context/AppContext.tsx');
  const start = source.indexOf('const saveAllAccountsToCloud = useCallback');
  const block = source.slice(start, start + 12_000);
  const calls = block.match(/mirrorAccountsToTurso\(/g) ?? [];
  assert.ok(calls.length >= 2, 'appel aussi quand Supabase est déjà à jour');
  assert.match(block, /Turso/, 'le message de sauvegarde mentionne la seconde base');
});

test('la reprise automatique considère un compte absent de Turso', () => {
  const source = read('src/context/AppContext.tsx');
  assert.match(source, /entry\.status !== 'synced' \|\| entry\.turso\?\.status !== 'saved'/);
});

test('l’écran de synchronisation montre la copie Turso', () => {
  const source = read('src/screens/StorageSyncScreen.tsx');
  assert.match(source, /turso-mirror-badge/);
  assert.match(source, /turso-account-status/);
  assert.match(source, /Turso : \{cloudAccounts\.savedInTurso\}/);
});
