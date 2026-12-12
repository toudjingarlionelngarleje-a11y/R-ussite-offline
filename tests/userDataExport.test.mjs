/**
 * v78.1 — export « Mes données » : aucun secret ne doit sortir.
 *
 * Ces tests verrouillent le contrat `user-export-1`. Si quelqu’un réintroduit
 * `passwordHash`, les empreintes 2FA ou l’identifiant Google dans l’export, la
 * suite échoue — c’est exactement le défaut corrigé en v78.1.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildSync } from 'esbuild';

const result = buildSync({
  entryPoints: [new URL('../src/lib/userDataExport.ts', import.meta.url).pathname],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
});

const { buildUserDataExport, buildUserDataExportFileName, redactProfile, USER_EXPORT_SCHEMA, PROFILE_EXPORT_FIELDS } =
  await import('data:text/javascript,' + encodeURIComponent(result.outputFiles[0].text));

const PASSWORD_HASH = 'pbkdf2$120000$aabbccddeeff0011$0123456789abcdef0123456789abcdef';
const PIN_HASH = 'pbkdf2$120000$9988776655443322$fedcba9876543210fedcba9876543210';

const profile = {
  id: 'profile-1',
  name: 'Amina',
  email: 'amina@example.com',
  passwordHash: PASSWORD_HASH,
  googleSub: 'google-sub-123',
  twoFactor: { enabled: true, pinHash: PIN_HASH, recoveryCodes: ['AAAA-BBBB', 'CCCC-DDDD'] },
  category: 'lyceen',
  country: 'Tchad',
  studyLevel: 'Terminale',
  examId: 'bac-scientifique',
  selectedSubjectIds: ['maths'],
  examDate: '2027-06-01',
  currentLevel: 'intermediaire',
  dailyMinutes: 45,
  restDays: [0],
  targetScore: 80,
  plan: 'premium',
  createdAt: '2025-01-01T00:00:00.000Z',
  onboardingCompleted: true,
  consent: { policyVersion: '2026-11-22', acceptedAt: '2026-11-22T10:00:00.000Z', measurement: true, communications: false },
  adminNotes: 'champ interne qui ne doit jamais sortir',
};

test('le profil exporté ne contient aucun secret', () => {
  const redacted = redactProfile(profile);
  const serialized = JSON.stringify(redacted);

  assert.equal(redacted.passwordPresent, true);
  assert.equal(redacted.twoFactorEnabled, true);
  assert.equal(serialized.includes(PASSWORD_HASH), false);
  assert.equal(serialized.includes(PIN_HASH), false);
  assert.equal(serialized.includes('AAAA-BBBB'), false);
  assert.equal(serialized.includes('google-sub-123'), false);
  assert.equal('passwordHash' in redacted, false);
  assert.equal('twoFactor' in redacted, false);
  assert.equal('googleSub' in redacted, false);
});

test('le profil exporté est en liste blanche (fail-closed)', () => {
  const redacted = redactProfile(profile);
  assert.equal('adminNotes' in redacted, false);
  assert.equal(redacted.name, 'Amina');
  assert.equal(redacted.plan, 'premium');
  assert.deepEqual(redacted.selectedSubjectIds, ['maths']);
  for (const key of Object.keys(redacted)) {
    assert.ok(
      PROFILE_EXPORT_FIELDS.includes(key) || key === 'passwordPresent' || key === 'twoFactorEnabled',
      `champ inattendu dans l’export : ${key}`
    );
  }
});

test('un profil sans mot de passe le dit sans le fabriquer', () => {
  const redacted = redactProfile({ id: 'p2', name: 'Issouf', email: 'issouf@example.com' });
  assert.equal(redacted.passwordPresent, false);
  assert.equal(redacted.twoFactorEnabled, false);
});

test('le document complet est daté, versionné et sans secret', () => {
  const document = buildUserDataExport({
    profile,
    sessions: [{ id: 's1' }, { id: 's2' }],
    notes: [{ id: 'n1' }],
    highlights: [{ id: 'h1' }, { id: 'h2' }, { id: 'h3' }],
    favorites: { courses: ['c1'] },
    flashcardProgress: { f1: { ease: 2.5 } },
    studyPlan: [{ id: 'p1' }],
    now: '2026-11-22T12:00:00.000Z',
  });

  const serialized = JSON.stringify(document);

  assert.equal(document.schemaVersion, USER_EXPORT_SCHEMA);
  assert.equal(document.exportedAt, '2026-11-22T12:00:00.000Z');
  assert.equal(document.containsSecrets, false);
  assert.equal(serialized.includes(PASSWORD_HASH), false);
  assert.equal(serialized.includes(PIN_HASH), false);
  assert.equal(serialized.includes('google-sub-123'), false);
  assert.equal(serialized.includes('Bearer'), false);
  assert.deepEqual(document.stats, { sessions: 2, notes: 1, highlights: 3, studyPlanItems: 1 });
  // La version suit celle de l’application : on la lit à la source pour que ce
  // test ne casse pas à chaque nouvelle version (il doit vérifier la présence du
  // champ, pas un numéro figé).
  const appVersion = fs
    .readFileSync(new URL('../src/lib/appVersion.ts', import.meta.url).pathname, 'utf8')
    .match(/APP_VERSION\s*=\s*'([^']+)'/)[1];
  assert.equal(document.appVersion, appVersion, 'l’export doit porter la version courante');
});

test('les champs absents ne cassent pas l’export', () => {
  const document = buildUserDataExport({ profile: null, now: '2026-11-22T00:00:00.000Z' });
  assert.deepEqual(document.sessions, []);
  assert.deepEqual(document.notes, []);
  assert.deepEqual(document.favorites, {});
  assert.equal(document.profile.passwordPresent, false);
});

test('le nom de fichier est stable et lisible', () => {
  assert.equal(buildUserDataExportFileName('2026-11-22T12:34:56.000Z'), 'nova-education-donnees-2026-11-22.json');
  assert.match(buildUserDataExportFileName(''), /^nova-education-donnees-\d{4}-\d{2}-\d{2}\.json$/);
});
