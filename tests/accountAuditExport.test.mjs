/**
 * v77.1 — contrat d’export de la sauvegarde des comptes.
 *
 * Ce fichier JSON est relu par l’outil Elixir `tools/account_audit` : sa forme
 * ne doit donc pas bouger sans que les deux côtés changent ensemble. Les tests
 * vérifient la structure, l’absence totale de secret et la cohérence de version
 * avec `app-release.json`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSync } from 'esbuild';

const result = buildSync({
  entryPoints: [new URL('../src/lib/accountAuditExport.ts', import.meta.url).pathname],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
});

const { buildAccountAuditExport, accountAuditExportFileName, ACCOUNT_AUDIT_SCHEMA } = await import(
  'data:text/javascript,' + encodeURIComponent(result.outputFiles[0].text)
);

const HASH = 'pbkdf2$120000$abcdef0123456789$0123456789abcdef0123456789abcdef';

const profile = (overrides = {}) => ({
  id: 'profile-1',
  name: 'Amina',
  email: 'Amina@Example.com',
  passwordHash: HASH,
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

const report = (entries, savedInCloud) => ({
  totalAccounts: entries.length,
  savedInCloud,
  pending: entries.filter((e) => e.status === 'pending').length,
  failed: entries.filter((e) => e.status === 'error').length,
  lastSavedAt: entries.find((e) => e.lastSavedAt)?.lastSavedAt ?? null,
  entries,
});

test('l’export respecte le contrat account-audit-1', () => {
  const payload = buildAccountAuditExport({
    profiles: [profile()],
    cloudAccounts: report(
      [
        {
          email: 'amina@example.com',
          status: 'synced',
          attempts: 1,
          lastAttemptAt: '2026-11-22T08:00:00.000Z',
          lastSavedAt: '2026-11-22T08:00:01.000Z',
        },
      ],
      1
    ),
    exportedAt: '2026-11-22T09:00:00.000Z',
  });

  assert.equal(payload.application, 'Reussite Offline');
  assert.equal(payload.kind, 'sauvegarde-comptes');
  assert.equal(payload.schemaVersion, ACCOUNT_AUDIT_SCHEMA);
  assert.equal(payload.exportedAt, '2026-11-22T09:00:00.000Z');
  assert.equal(payload.totalAccounts, 1);
  assert.equal(payload.cloudConfirmed, 1);
  assert.equal(payload.accounts.length, 1);
  assert.equal(payload.audit.tool, 'tools/account_audit');
});

test('l’adresse est normalisée et le statut Cloud repris du registre', () => {
  const payload = buildAccountAuditExport({
    profiles: [profile(), profile({ id: 'p-2', email: 'issouf@example.com', name: 'Issouf' })],
    cloudAccounts: report(
      [
        {
          email: 'amina@example.com',
          status: 'synced',
          attempts: 2,
          lastAttemptAt: '2026-11-22T08:00:00.000Z',
          lastSavedAt: '2026-11-22T08:00:01.000Z',
        },
        {
          email: 'issouf@example.com',
          status: 'pending',
          attempts: 1,
          lastAttemptAt: '2026-11-22T08:00:00.000Z',
          lastSavedAt: null,
        },
      ],
      1
    ),
    exportedAt: '2026-11-22T09:00:00.000Z',
  });

  const [amina, issouf] = payload.accounts;
  assert.equal(amina.email, 'amina@example.com');
  assert.equal(amina.cloudStatus, 'synced');
  assert.equal(amina.cloudSavedAt, '2026-11-22T08:00:01.000Z');
  assert.equal(issouf.cloudStatus, 'pending');
  assert.equal(issouf.cloudSavedAt, null);
});

test('un compte Google est identifié sans mot de passe', () => {
  const payload = buildAccountAuditExport({
    profiles: [profile({ email: 'google@example.com', passwordHash: '', authProvider: 'google' })],
    cloudAccounts: report([], 0),
    exportedAt: '2026-11-22T09:00:00.000Z',
  });

  assert.equal(payload.accounts[0].authProvider, 'google');
});

test('aucun secret n’est présent dans l’export', () => {
  const payload = buildAccountAuditExport({
    profiles: [profile()],
    cloudAccounts: report([], 0),
    exportedAt: '2026-11-22T09:00:00.000Z',
  });
  const encoded = JSON.stringify(payload);

  assert.equal(encoded.includes('passwordHash'), false);
  assert.equal(encoded.includes('password_hash'), false);
  assert.equal(encoded.includes(HASH), false);
  assert.equal(encoded.includes('pbkdf2'), false);
  assert.ok(encoded.includes('amina@example.com'));
});

test('le nom du fichier reprend la date d’export', () => {
  assert.equal(
    accountAuditExportFileName('2026-11-22T09:00:00.000Z'),
    'sauvegarde-comptes-2026-11-22.json'
  );
});

test('la version de l’application est cohérente avec app-release.json', () => {
  const release = JSON.parse(readFileSync(new URL('../app-release.json', import.meta.url), 'utf8'));
  const source = readFileSync(new URL('../src/lib/appVersion.ts', import.meta.url), 'utf8');

  const version = source.match(/APP_VERSION = '([^']+)'/)?.[1];
  const code = Number(source.match(/APP_VERSION_CODE = (\d+)/)?.[1]);
  const releaseId = source.match(/APP_RELEASE_ID = '([^']+)'/)?.[1];

  assert.equal(release.version, version);
  assert.equal(release.code, code);
  assert.equal(release.releaseId, releaseId);
  assert.equal(release.apk.versionCode, code);
  assert.equal(release.apk.version, version);
});

test('l’export reste sérialisable et relisible (aller-retour JSON)', () => {
  const payload = buildAccountAuditExport({
    profiles: [profile()],
    cloudAccounts: report([], 0),
    exportedAt: '2026-11-22T09:00:00.000Z',
  });
  const roundTrip = JSON.parse(JSON.stringify(payload));
  assert.deepEqual(roundTrip, payload);
  assert.equal(roundTrip.accounts[0].onboardingCompleted, true);
});
