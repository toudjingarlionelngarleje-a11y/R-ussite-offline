/**
 * v79.8 — Archivage Cloud des comptes que la réinsertion écarte.
 *
 * Ces tests portent sur la partie qui décide **ce qui est conservé** : un
 * compte d’appareil, une adresse incomplète ou une fiche sans mot de passe ne
 * peuvent pas ouvrir de session ; ils doivent malgré tout laisser une trace
 * dans le Cloud, sans aucun secret.
 *
 * Le module est empaqueté avec esbuild (comme les autres tests de `src/`) car il
 * importe `src/lib/accountRestore.ts`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = new URL('..', import.meta.url).pathname;

const outFile = join(mkdtempSync(join(tmpdir(), 'nova-archive-')), 'accountArchive.mjs');
buildSync({
  entryPoints: [join(ROOT, 'src/lib/accountArchive.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'es2022',
  outfile: outFile,
  logLevel: 'silent',
});

const {
  ACCOUNT_ARCHIVE_VERSION,
  ARCHIVE_QUEUE_KEY,
  DEVICE_ACCOUNT_PATTERN,
  archiveFingerprint,
  archiveReasonLabel,
  buildAccountArchives,
  buildArchivePayload,
  describeArchiveReport,
} = await import(pathToFileURL(outFile).href);

/* ————— fiches de test ————— */

const DEVICE_EMAIL = 'local-file-local-1796234662653@hors-ligne.reussite.local';

const legacyState = {
  profiles: [
    {
      id: 'p-device',
      name: 'Aïcha (appareil)',
      email: DEVICE_EMAIL,
      passwordHash: 'pbkdf2$310000$abc$def',
      role: 'user',
      category: 'lyceen',
      createdAt: '2026-01-04T09:00:00.000Z',
      onboardingCompleted: true,
      offlineOnly: true,
      twoFactor: { enabled: true, method: 'totp', secret: 'A_TRESOR_NE_PAS_ARCHIVER' },
    },
    {
      id: 'p-invalide',
      name: 'Noudjimadji fortuna',
      email: 'fortuna...@com',
      passwordHash: 'pbkdf2$310000$abc$ghi',
      role: 'user',
      createdAt: '2026-01-05T09:00:00.000Z',
    },
    {
      id: 'p-sans-mdp',
      name: 'Sans mot de passe',
      email: 'sansmdp@example.com',
      role: 'user',
      createdAt: '2026-01-06T09:00:00.000Z',
    },
    {
      id: 'p-ok',
      name: 'Compte normal',
      email: 'eleve@example.com',
      passwordHash: 'pbkdf2$310000$abc$jkl',
      role: 'user',
      createdAt: '2026-01-07T09:00:00.000Z',
    },
  ],
};

const plan = {
  scannedSources: [{ id: 'local:reussite_offline_fallback_v1', label: 'Copie de secours', profiles: 4 }],
  candidates: 4,
  unique: 1,
  toInsert: [
    {
      profile: { ...legacyState.profiles[3], id: 'p-ok' },
      sources: ['local:reussite_offline_fallback_v1'],
      conflicts: [],
      wasMissing: true,
    },
  ],
  toUpdate: [],
  unchanged: [],
  skipped: [
    { email: DEVICE_EMAIL, label: 'Copie de secours', reason: 'compte-local-historique' },
    { email: 'fortuna...@com', label: 'Copie de secours', reason: 'email-invalide' },
    { email: 'sansmdp@example.com', label: 'Copie de secours', reason: 'sans-identifiant' },
  ],
  warnings: [],
};

const sources = [
  {
    id: 'local:reussite_offline_fallback_v1',
    label: 'Copie de secours',
    payload: legacyState,
  },
];

/* ————— tests ————— */

test('les comptes hors connexion deviennent des archives, les autres non', () => {
  const archives = buildAccountArchives({ plan, sources, capturedAt: '2026-11-22T10:00:00.000Z' });

  assert.equal(archives.length, 3);
  const emails = archives.map((entry) => entry.email).sort();
  assert.deepEqual(emails, ['fortuna...@com', DEVICE_EMAIL, 'sansmdp@example.com']);
  // Le compte normal part par la réinsertion : il n’est pas archivé deux fois.
  assert.ok(!emails.includes('eleve@example.com'));

  const device = archives.find((entry) => entry.email === DEVICE_EMAIL);
  assert.equal(device.reason, 'appareil-hors-ligne');
  assert.equal(device.name, 'Aïcha (appareil)');
  assert.equal(device.id.startsWith('archive-'), true);
});

test('une archive ne contient aucun secret', () => {
  const archives = buildAccountArchives({ plan, sources, capturedAt: '2026-11-22T10:00:00.000Z' });
  const serialized = JSON.stringify(archives);
  assert.ok(!serialized.includes('passwordHash'), 'aucun hash de mot de passe ne doit sortir');
  assert.ok(!serialized.includes('pbkdf2$'), 'aucune empreinte de mot de passe');
  assert.ok(!serialized.includes('A_TRESOR_NE_PAS_ARCHIVER'), 'aucun secret 2FA');

  const device = archives.find((entry) => entry.email === DEVICE_EMAIL);
  // Le compte d’appareil a bien un mot de passe : le hash reste sur l’appareil,
  // l’archive note seulement que la fiche en possédait un.
  assert.equal(device.payload.withoutPassword, false);
  const noPassword = archives.find((entry) => entry.email === 'sansmdp@example.com');
  assert.equal(noPassword.payload.withoutPassword, true);
  assert.equal(device.payload.profile.email, DEVICE_EMAIL);
  assert.equal(device.payload.version, ACCOUNT_ARCHIVE_VERSION);
});

test('les archives sont idempotentes : même fiche ⇒ même identifiant', () => {
  const first = buildAccountArchives({ plan, sources, capturedAt: '2026-11-22T10:00:00.000Z' });
  const second = buildAccountArchives({ plan, sources, capturedAt: '2026-11-23T18:00:00.000Z' });
  // `capturedAt` ne change pas l’identifiant : renvoyer la même fiche ne crée
  // pas de doublon dans le Cloud.
  assert.deepEqual(
    first.map((entry) => entry.id),
    second.map((entry) => entry.id)
  );

  const changed = buildAccountArchives({
    plan,
    sources: [
      {
        id: 'local:reussite_offline_fallback_v1',
        label: 'Copie de secours',
        payload: {
          profiles: [
            { ...legacyState.profiles[0], name: 'Aïcha B.' },
            legacyState.profiles[1],
            legacyState.profiles[2],
            legacyState.profiles[3],
          ],
        },
      },
    ],
    capturedAt: '2026-11-22T10:00:00.000Z',
  });
  const before = first.find((entry) => entry.email === DEVICE_EMAIL);
  const after = changed.find((entry) => entry.email === DEVICE_EMAIL);
  assert.notEqual(before.id, after.id, 'un nom changé produit une nouvelle archive');
});

test('un compte d’appareil encore dans l’état courant est archivé aussi', () => {
  const archives = buildAccountArchives({
    plan: { ...plan, skipped: [] },
    sources: [],
    existingProfiles: [
      { id: 'p-device', name: 'Aïcha', email: DEVICE_EMAIL, passwordHash: '', plan: 'gratuit' },
      { id: 'p-ok', name: 'Compte normal', email: 'eleve@example.com', passwordHash: 'x' },
    ],
    capturedAt: '2026-11-22T10:00:00.000Z',
  });
  assert.equal(archives.length, 1);
  assert.equal(archives[0].reason, 'appareil-hors-ligne');
  assert.equal(archives[0].email, DEVICE_EMAIL);
});

test('l’empreinte est stable, courte et distincte', () => {
  assert.match(archiveFingerprint('abc'), /^[0-9a-f]{16}$/);
  assert.equal(archiveFingerprint('abc'), archiveFingerprint('abc'));
  assert.notEqual(archiveFingerprint('abc'), archiveFingerprint('abd'));
  assert.match(DEVICE_ACCOUNT_PATTERN.source, /hors-ligne/);
});

test('le rapport dit les chiffres, pas des promesses', () => {
  const base = {
    found: 3,
    saved: 0,
    alreadyThere: 0,
    failed: 0,
    pending: 0,
    entries: [],
    finishedAt: '2026-11-22T10:00:00.000Z',
  };
  assert.equal(
    describeArchiveReport({ ...base, saved: 2, alreadyThere: 1 }),
    '3 fiche(s) hors connexion retrouvée(s) · 2 archivée(s) dans le Cloud · 1 déjà préservée(s)'
  );
  assert.match(describeArchiveReport({ ...base, pending: 3 }), /3 en attente d’envoi/);
  assert.match(describeArchiveReport({ ...base, failed: 1 }), /1 en échec/);
  assert.equal(
    describeArchiveReport({ ...base, found: 0 }),
    'Aucun compte hors connexion à archiver : tout ce que cet appareil contient peut se connecter.'
  );
});

test('chaque raison d’archivage a un libellé lisible', () => {
  for (const reason of [
    'appareil-hors-ligne',
    'email-invalide',
    'sans-identifiant',
    'compte-local-historique',
    'doublon-vide',
    'deja-dans-le-cloud',
  ]) {
    const label = archiveReasonLabel(reason);
    assert.ok(label.length > 10, `libellé trop court pour ${reason}`);
    assert.ok(!label.includes('undefined'));
  }
  assert.equal(ARCHIVE_QUEUE_KEY, 'reussite-offline-archive-queue-v1');
});

test('une copie brute ne retient que les champs utiles', () => {
  const payload = buildArchivePayload(
    {
      ...legacyState.profiles[0],
      selectedSubjectIds: ['maths'],
      mfa_secret_encrypted: 'SECRET',
    },
    { label: 'Copie de secours', source: 'test', capturedAt: '2026-11-22T10:00:00.000Z' }
  );
  assert.ok(payload);
  assert.equal(payload.profile.id, 'p-device');
  assert.equal(payload.profile.name, 'Aïcha (appareil)');
  // Les champs imbriqués et les secrets ne passent pas.
  assert.equal(payload.profile.twoFactor, undefined);
  assert.equal(payload.profile.selectedSubjectIds, undefined);
  assert.equal(payload.profile.mfa_secret_encrypted, undefined);
  assert.equal(buildArchivePayload(null), null);
});

test('le module tourne aussi dans le bundle de production', () => {
  // Garde-fou : l’archivage est branché dans l’application, pas seulement testé.
  const context = readFileSync(join(ROOT, 'src/context/AppContext.tsx'), 'utf8');
  assert.match(context, /archiveOldAccounts/);
  assert.match(context, /ACCOUNT_ARCHIVE|ARCHIVE_QUEUE_KEY/);
  const screen = readFileSync(join(ROOT, 'src/screens/StorageSyncScreen.tsx'), 'utf8');
  assert.match(screen, /archive-old-accounts-button/);
  assert.match(screen, /Sauvegarder tous les anciens comptes/);
});
