/**
 * v77.0 — Réinsertion et sauvegarde Cloud des anciens comptes.
 *
 * Les fonctions testées décident **quels comptes sont retrouvés**, **comment
 * ils sont fusionnés** et **dans quel ordre ils sont envoyés au Cloud** : elles
 * sont pures, déterministes et sans réseau (le « push » est simulé).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';

const source = readFileSync(new URL('../src/lib/accountRestore.ts', import.meta.url), 'utf8');
const { code } = transformSync(source, { loader: 'ts', format: 'esm', target: 'es2022' });

const {
  ACCOUNT_RESTORE_VERSION,
  LEGACY_ACCOUNT_KEYS,
  extractProfileCandidates,
  looksLikeProfile,
  normalizeRestoreEmail,
  normalizeRestoredProfile,
  mergeRestorableProfiles,
  planAccountRestore,
  executeAccountRestore,
  collectLocalAccountSources,
  describeAccountRestorePlan,
  describeAccountRestoreResult,
} = await import('data:text/javascript,' + encodeURIComponent(code));

const HASH_A = 'pbkdf2$120000$abcdef0123456789$0123456789abcdef0123456789abcdef';
const HASH_B = 'pbkdf2$120000$fedcba9876543210$fedcba9876543210fedcba9876543210';

const baseProfile = (overrides = {}) => ({
  id: 'profile-1',
  name: 'Amina',
  email: 'amina@example.com',
  passwordHash: HASH_A,
  category: 'lyceen',
  country: 'Tchad',
  studyLevel: 'Terminale (Baccalauréat)',
  examId: 'bac-scientifique',
  selectedSubjectIds: ['maths'],
  examDate: '2027-06-01',
  currentLevel: 'intermediaire',
  dailyMinutes: 45,
  restDays: [0],
  targetScore: 70,
  plan: 'gratuit',
  createdAt: '2025-09-01T10:00:00.000Z',
  onboardingCompleted: true,
  ...overrides,
});

test('la version de réinsertion est identifiée', () => {
  assert.equal(ACCOUNT_RESTORE_VERSION, 'v77.0');
  assert.ok(LEGACY_ACCOUNT_KEYS.includes('reussite_offline_fallback_v1'));
});

test('extractProfileCandidates lit un état complet, un tableau et un état imbriqué', () => {
  const state = { profiles: [baseProfile()], sessions: [] };
  assert.equal(extractProfileCandidates(state).length, 1);
  assert.equal(extractProfileCandidates([baseProfile(), baseProfile({ email: 'b@c.td' })]).length, 2);
  assert.equal(extractProfileCandidates({ state }).length, 1);
  assert.equal(extractProfileCandidates({ data: { accounts: [baseProfile()] } }).length, 1);
});

test('extractProfileCandidates ignore tout ce qui n’est pas un profil', () => {
  assert.equal(extractProfileCandidates(null).length, 0);
  assert.equal(extractProfileCandidates('texte libre').length, 0);
  assert.equal(extractProfileCandidates({ profiles: [{ name: 'sans email' }, { email: 42 }] }).length, 0);
  assert.equal(looksLikeProfile({ email: 'ok@example.com' }), true);
  assert.equal(looksLikeProfile({ email: 'invalide' }), false);
});

test('normalizeRestoreEmail normalise la casse et les espaces', () => {
  assert.equal(normalizeRestoreEmail('  Amina@Example.COM '), 'amina@example.com');
  assert.equal(normalizeRestoreEmail(42), '');
});

test('normalizeRestoredProfile complète les champs manquants d’une ancienne fiche', () => {
  const raw = { email: 'AMINA@example.com', name: 'Amina', passwordHash: HASH_A };
  const normalized = normalizeRestoredProfile(raw);
  assert.ok(normalized);
  assert.equal(normalized.profile.email, 'amina@example.com');
  assert.equal(normalized.profile.category, 'lyceen');
  assert.equal(normalized.profile.plan, 'gratuit');
  assert.deepEqual(normalized.profile.selectedSubjectIds, ['maths', 'physique', 'svt']);
  assert.equal(normalized.profile.onboardingCompleted, true);
});

test('normalizeRestoredProfile écarte les comptes locaux historiques et les fiches sans identifiant', () => {
  assert.equal(normalizeRestoredProfile({ email: 'a@b.td', offlineOnly: true }), null);
  assert.equal(normalizeRestoredProfile({ email: 'a@b.td', passwordHash: '' }), null);
  assert.equal(normalizeRestoredProfile({ email: 'pas-un-email', passwordHash: HASH_A }), null);
});

test('normalizeRestoredProfile accepte un compte Google sans mot de passe', () => {
  const normalized = normalizeRestoredProfile({
    email: 'google@example.com',
    googleSub: 'google-123',
    authProvider: 'google',
  });
  assert.ok(normalized);
  assert.equal(normalized.profile.googleSub, 'google-123');
  assert.equal(normalized.profile.passwordHash, '');
});

test('mergeRestorableProfiles ne perd jamais un mot de passe et garde la fiche existante', () => {
  const existing = baseProfile({ passwordHash: '', name: 'Amina B.' });
  const legacy = baseProfile({ passwordHash: HASH_B, name: 'Ancien nom' });
  const merged = mergeRestorableProfiles(existing, legacy);
  assert.equal(merged.profile.passwordHash, HASH_B);
  assert.equal(merged.profile.name, 'Amina B.');
  assert.equal(merged.profile.email, 'amina@example.com');
});

test('mergeRestorableProfiles conserve la date de création la plus ancienne et signale les conflits', () => {
  const existing = baseProfile({ plan: 'premium', createdAt: '2025-10-01T00:00:00.000Z' });
  const legacy = baseProfile({ plan: 'gratuit', createdAt: '2025-01-01T00:00:00.000Z' });
  const merged = mergeRestorableProfiles(existing, legacy);
  assert.equal(merged.profile.createdAt, '2025-01-01T00:00:00.000Z');
  assert.equal(merged.profile.plan, 'premium');
  assert.ok(merged.conflicts.includes('plan'));
});

test('planAccountRestore classe insertion, mise à jour et comptes inchangés', () => {
  const sources = [
    {
      id: 'etat-actuel',
      label: 'État actuel',
      payload: { profiles: [baseProfile()] },
    },
    {
      id: 'local:reussite_offline_fallback_v1',
      label: 'Copie de secours',
      payload: {
        profiles: [
          baseProfile(),
          baseProfile({ id: 'p-2', email: 'issouf@example.com', name: 'Issouf' }),
        ],
      },
    },
  ];

  const plan = planAccountRestore({ existingProfiles: [baseProfile()], sources });
  assert.equal(plan.candidates, 3);
  assert.equal(plan.unique, 2);
  assert.equal(plan.toInsert.length, 1);
  assert.equal(plan.toInsert[0].profile.email, 'issouf@example.com');
  assert.equal(plan.toInsert[0].wasMissing, true);
  assert.equal(plan.unchanged.length, 1);
  assert.deepEqual(plan.unchanged[0].sources.sort(), ['etat-actuel', 'local:reussite_offline_fallback_v1']);
});

test('planAccountRestore détecte un compte qui a perdu son mot de passe', () => {
  const plan = planAccountRestore({
    existingProfiles: [baseProfile({ passwordHash: '' })],
    sources: [{ id: 'fallback', label: 'Secours', payload: { profiles: [baseProfile()] } }],
  });
  assert.equal(plan.toUpdate.length, 1);
  assert.equal(plan.toUpdate[0].profile.passwordHash, HASH_A);
  assert.equal(plan.toInsert.length, 0);
});

test('planAccountRestore normalise l’adresse et ne recrée pas un compte existant à casse différente', () => {
  const plan = planAccountRestore({
    existingProfiles: [baseProfile({ email: 'Amina@Example.com', passwordHash: '', plan: 'premium' })],
    sources: [
      {
        id: 'fallback',
        label: 'Secours',
        payload: { profiles: [baseProfile({ email: 'amina@example.com', plan: 'gratuit' })] },
      },
    ],
  });
  assert.equal(plan.toInsert.length, 0);
  assert.equal(plan.toUpdate.length, 1);
  assert.equal(plan.toUpdate[0].profile.email, 'amina@example.com');
  assert.equal(plan.toUpdate[0].profile.plan, 'premium');
  assert.equal(plan.toUpdate[0].profile.passwordHash, HASH_A);
});

test('planAccountRestore écarte les anciens comptes locaux et signale les fiches sans identifiant', () => {
  const plan = planAccountRestore({
    existingProfiles: [],
    sources: [
      {
        id: 'legacy',
        label: 'Ancienne sauvegarde',
        payload: {
          profiles: [
            { email: 'local@hors-ligne.local', name: 'Compte local', offlineOnly: true },
            { email: 'vide@example.com', name: 'Sans mot de passe' },
            baseProfile(),
          ],
        },
      },
    ],
  });
  assert.equal(plan.toInsert.length, 1);
  assert.equal(plan.skipped.length, 2);
  assert.deepEqual(
    plan.skipped.map((item) => item.reason).sort(),
    ['compte-local-historique', 'sans-identifiant']
  );
});

test('executeAccountRestore renvoie les comptes et réessaie une fois en cas d’échec', async () => {
  const plan = planAccountRestore({
    existingProfiles: [],
    sources: [
      {
        id: 'fallback',
        label: 'Secours',
        payload: {
          profiles: [baseProfile(), baseProfile({ id: 'p-2', email: 'second@example.com' })],
        },
      },
    ],
  });

  const calls = [];
  const result = await executeAccountRestore(plan, {
    sleep: async () => {},
    push: async (profile) => {
      calls.push(profile.email);
      if (profile.email === 'amina@example.com' && calls.filter((e) => e === profile.email).length === 1) {
        return { ok: false, error: 'réseau' };
      }
      if (profile.email === 'second@example.com') return { ok: false, error: 'quota' };
      return { ok: true };
    },
  });

  assert.equal(result.ok, false);
  assert.equal(result.inserted, 1);
  assert.equal(result.failed.length, 1);
  assert.equal(result.failed[0].email, 'second@example.com');
  assert.equal(calls.filter((e) => e === 'amina@example.com').length, 2);
  assert.equal(calls.filter((e) => e === 'second@example.com').length, 2);
});

test('executeAccountRestore compte les mises à jour séparément des insertions', async () => {
  const plan = planAccountRestore({
    existingProfiles: [baseProfile({ passwordHash: '' })],
    sources: [{ id: 'fallback', label: 'Secours', payload: { profiles: [baseProfile()] } }],
  });
  const result = await executeAccountRestore(plan, { push: async () => ({ ok: true }) });
  assert.equal(result.ok, true);
  assert.equal(result.inserted, 0);
  assert.equal(result.updated, 1);
  assert.equal(result.finishedAt.length > 0, true);
});

test('collectLocalAccountSources lit les clés connues et ignore le bruit', async () => {
  const store = new Map([
    ['reussite_offline_fallback_v1', JSON.stringify({ profiles: [baseProfile()] })],
    ['autre-cle', JSON.stringify({ profiles: [baseProfile({ email: 'bruit@example.com' })] })],
    ['reussite_theme', JSON.stringify({ theme: 'dark' })],
    ['reussite_corrompu', '{ pas du json'],
  ]);
  const storage = {
    get length() {
      return store.size;
    },
    key: (index) => Array.from(store.keys())[index] ?? null,
    getItem: (key) => store.get(key) ?? null,
  };

  const sources = await collectLocalAccountSources({ storage, currentState: { profiles: [baseProfile()] } });
  const ids = sources.map((item) => item.id);
  assert.ok(ids.includes('etat-actuel'));
  assert.ok(ids.includes('local:reussite_offline_fallback_v1'));
  assert.ok(!ids.includes('local:reussite_theme'));
  assert.ok(!ids.includes('local:reussite_corrompu'));
  assert.ok(!ids.includes('local:autre-cle'));
});

test('les descriptions de rapport restent lisibles', () => {
  const plan = planAccountRestore({
    existingProfiles: [],
    sources: [{ id: 'fallback', label: 'Secours', payload: { profiles: [baseProfile()] } }],
  });
  const text = describeAccountRestorePlan(plan);
  assert.ok(text.includes('1 compte(s) retrouvé(s)'));
  assert.ok(text.includes('1 à réinsérer'));

  const result = {
    ok: true,
    inserted: 1,
    updated: 0,
    unchanged: 0,
    failed: [],
    skipped: 0,
    totalLocalAccounts: 1,
    finishedAt: '2026-11-22T00:00:00.000Z',
  };
  assert.equal(describeAccountRestoreResult(result), '1 compte(s) réinséré(s) · 0 mis à jour · 0 déjà à jour');
});
