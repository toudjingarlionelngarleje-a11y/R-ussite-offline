/**
 * v80.29 — « Même les comptes créés hors ligne doivent être sauvegardés sur
 * Supabase. »
 *
 * Ce qui restait cassé après la v80.28 : la reprise avait besoin du mot de
 * passe **en mémoire vive**. Si le téléphone était fermé avant le retour du
 * réseau, le compte ne partait jamais — et `user_profiles` refuse l'insertion
 * sans session (`with check (owner_uid = auth.uid())`).
 *
 * La v80.29 écrit la fiche **sans session**, à partir de l'empreinte PBKDF2
 * déjà stockée sur l'appareil : aucun mot de passe n'est redemandé, et la
 * reprise fonctionne même des jours plus tard, après redémarrage.
 *
 * Ce que ces tests verrouillent :
 *
 * 1. seule une empreinte PBKDF2 au bon format est provisionnable ;
 * 2. les comptes d'appareil (`@hors-ligne…`) et les adresses invalides sont
 *    écartés ;
 * 3. la charge utile envoyée au serveur ne contient **jamais** rôle, plan,
 *    privilèges ni propriétaire ;
 * 4. sans Supabase configuré, l'appel échoue proprement et pourra être rejoué ;
 * 5. le registre marque la fiche comme écrite, sans identité, et une vraie
 *    sauvegarde efface ce marqueur ;
 * 6. la migration serveur porte ses garde-fous (insertion seule, privilèges
 *    forcés, propriétaire NULL, débit limité, ouverture à `anon`) ;
 * 7. l'application provisionne **avant** de calculer les comptes à envoyer, et
 *    la reprise d'identité n'est pas annulée par la fiche seule.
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
  const dir = mkdtempSync(join(tmpdir(), `v8029-${name}-`));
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

const provision = await bundle('src/lib/cloudProvision', 'provision');
const ledger = await bundle('src/lib/cloudAccountLedger', 'ledger');

const {
  buildProvisionPayload,
  describeProvisionError,
  isPbkdf2Hash,
  isProvisionableProfile,
  provisionLocalProfile,
} = provision;

const {
  buildCloudAccountReport,
  isProvisionedOnly,
  markAccountFailure,
  markAccountProvisioned,
  markAccountSaved,
  upsertProfilesIntoLedger,
} = ledger;

const HASH = 'pbkdf2$120000$0a1b2c3d4e5f6071$aabbccddeeff00112233445566778899';

const PROFILE = {
  id: 'local-9',
  name: 'Mariam',
  email: 'Mariam@Exemple.td',
  passwordHash: HASH,
  category: 'eleve',
  country: 'Tchad',
  studyLevel: 'Terminale',
  examId: 'bac-scientifique',
  selectedSubjectIds: ['maths', 'physique'],
  examDate: '2027-06-10',
  currentLevel: 'intermediaire',
  dailyMinutes: 45,
  restDays: [0],
  targetScore: 70,
  plan: 'gratuit',
  role: 'user',
  createdAt: '2026-11-21T07:00:00.000Z',
  onboardingCompleted: true,
};

const NOW = '2026-11-22T12:00:00.000Z';

test('seule une empreinte PBKDF2 au bon format est provisionnable', () => {
  assert.equal(isPbkdf2Hash(HASH), true);
  assert.equal(isPbkdf2Hash('pbkdf2$120000$salt'), false, 'quatre parties exigées');
  assert.equal(isPbkdf2Hash('sha256$abc'), false);
  assert.equal(isPbkdf2Hash(''), false);
  assert.equal(isPbkdf2Hash(undefined), false);
  assert.equal(isPbkdf2Hash(null), false);
});

test('les comptes d’appareil et les adresses invalides sont écartés', () => {
  assert.equal(isProvisionableProfile(PROFILE), true);
  assert.equal(
    isProvisionableProfile({ ...PROFILE, email: 'eleve@hors-ligne.reussite.local' }),
    false,
    'ancien compte d’appareil : aucune adresse réelle'
  );
  assert.equal(isProvisionableProfile({ ...PROFILE, email: 'pas-une-adresse' }), false);
  assert.equal(isProvisionableProfile({ ...PROFILE, email: '' }), false);
  assert.equal(isProvisionableProfile({ ...PROFILE, passwordHash: 'sha256$abc' }), false);
  assert.equal(isProvisionableProfile({ ...PROFILE, passwordHash: '' }), false);
});

test('la charge utile ne transmet jamais rôle, plan ni propriétaire', () => {
  const payload = buildProvisionPayload({ ...PROFILE, plan: 'premium', role: 'owner' });
  for (const forbidden of ['role', 'plan', 'owner', 'premium', 'password_hash', 'owner_uid', 'permissions']) {
    assert.ok(!(forbidden in payload), `« ${forbidden} » ne doit pas être envoyé au serveur`);
  }
  assert.equal(payload.id, 'local-9');
  assert.equal(payload.name, 'Mariam');
  assert.deepEqual(payload.selected_subject_ids, ['maths', 'physique']);
  assert.deepEqual(payload.rest_days, [0]);
  assert.equal(payload.study_level, 'Terminale');
});

test('sans Supabase configuré, l’appel échoue proprement et pourra être rejoué', async () => {
  const result = await provisionLocalProfile(PROFILE);
  assert.equal(result.ok, false);
  assert.ok(['unavailable', 'retry'].includes(result.state), `état inattendu : ${result.state}`);
  assert.ok(result.error);
  const refused = await provisionLocalProfile({ ...PROFILE, passwordHash: '' });
  assert.equal(refused.state, 'rejected');
});

test('les erreurs techniques deviennent des phrases lisibles', () => {
  assert.match(describeProvisionError('rate_limited'), /trop d’essais/);
  assert.match(describeProvisionError('invalid_hash'), /empreinte/);
  assert.match(describeProvisionError('fonction absente'), /mise à jour du serveur/);
  assert.match(describeProvisionError(''), /Supabase ne répond pas/);
});

test('le registre distingue « fiche écrite » et « sauvegarde complète »', () => {
  let entries = upsertProfilesIntoLedger([], [PROFILE], NOW);
  assert.equal(isProvisionedOnly(entries[0]), false);

  entries = markAccountProvisioned(entries, PROFILE.email, NOW, 'cloud-9');
  assert.equal(entries[0].status, 'synced');
  assert.equal(entries[0].provisionedAt, NOW);
  assert.equal(entries[0].cloudId, 'cloud-9');
  assert.equal(isProvisionedOnly(entries[0]), true);

  const report = buildCloudAccountReport(entries, [PROFILE]);
  assert.equal(report.provisionedOnly, 1);
  assert.equal(report.savedInCloud, 1);

  entries = markAccountSaved(entries, PROFILE.email, 'cloud-9', '2026-11-22T13:00:00.000Z');
  assert.equal(entries[0].provisionedAt, undefined, 'une sauvegarde complète efface le marqueur');
  assert.equal(isProvisionedOnly(entries[0]), false);
  assert.equal(buildCloudAccountReport(entries, [PROFILE]).provisionedOnly, 0);

  const failed = markAccountFailure(entries, PROFILE.email, 'réseau', NOW);
  assert.equal(isProvisionedOnly(failed[0]), false, 'un échec ne ressemble jamais à une fiche écrite');
});

test('la migration serveur porte ses garde-fous', () => {
  const sql = read('supabase/migrations/20261122260000_provision_hors_ligne_v80_29.sql');
  assert.match(sql, /function public\.provision_local_profile/);
  assert.match(sql, /security definer/);
  assert.match(sql, /'identity_exists'/, 'une identité existante interdit la création');
  assert.match(sql, /'profile_exists'/, 'une fiche existante interdit la création');
  assert.match(sql, /'user', 'gratuit', null/, 'rôle, plan et propriétaire forcés côté serveur');
  assert.match(sql, /'rate_limited'/, 'débit limité');
  assert.match(sql, /offline_provision_attempts/, 'compteur séparé des tentatives de connexion');
  assert.match(sql, /grant execute on function public\.provision_local_profile\(text, text, jsonb\) to anon, authenticated/);
  assert.match(sql, /pg_column_size\(v_profile\) > 32768/, 'charge utile bornée');
  assert.match(sql, /pbkdf2\$%/, 'format d’empreinte contrôlé');
  assert.ok(!/owner_uid\s*:\s*auth\.uid\(\)/.test(sql), 'la fiche provisionnée ne prend jamais l’appelant pour propriétaire');
});

test('l’application provisionne avant de calculer les comptes à envoyer', () => {
  const source = read('src/context/AppContext.tsx');
  const start = source.indexOf('const saveAllAccountsToCloud = useCallback');
  const block = source.slice(start, start + 16_000);
  const provisioning = block.indexOf('await provisionPendingAccounts(cloudProfiles)');
  const due = block.indexOf('selectAccountsToSave(');
  assert.ok(provisioning > 0, 'la provision doit être appelée');
  assert.ok(due > provisioning, 'elle précède la sélection des comptes à envoyer');
  assert.match(source, /const provisionPendingAccounts = useCallback/, 'fonction dédiée');
  assert.match(block, /currentCloudSession\(\)/, 'la fiche est complétée quand la session du compte existe');
});

test('la fiche seule n’annule pas la reprise de l’identité Cloud', () => {
  const source = read('src/context/AppContext.tsx');
  const start = source.indexOf('const resumePendingRegistrations = useCallback');
  const block = source.slice(start, start + 8_000);
  assert.match(
    block,
    /entry\?\.status === 'synced' && !entry\.provisionedAt/,
    'la reprise continue quand seule la fiche est écrite'
  );
});

test('l’écran de synchronisation distingue la fiche seule', () => {
  const screen = read('src/screens/StorageSyncScreen.tsx');
  assert.match(screen, /isProvisionedOnly/);
  assert.match(screen, /identité Cloud à la première connexion/);
  assert.match(screen, /provisioned-only/);
});
