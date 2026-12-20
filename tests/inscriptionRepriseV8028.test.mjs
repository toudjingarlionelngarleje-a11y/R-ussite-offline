/**
 * v80.28 — « Chaque nouveau compte doit être sauvegardé automatiquement sur
 * Supabase. » (suite de la v80.27, côté Supabase)
 *
 * Défaut mesuré : `createCloudAccount` — la création de l'identité Supabase,
 * sans laquelle la RLS (`user_profiles_own_insert`, `owner_uid = auth.uid()`)
 * refuse l'écriture de la fiche — n'était appelée qu'à l'instant de
 * l'inscription. Un compte créé hors connexion n'avait donc jamais d'identité :
 * la reprise automatique réessayait d'écrire la fiche, refusée à chaque fois,
 * et le compte ne partait **jamais** dans Supabase.
 *
 * La reprise rejoue maintenant la chaîne complète, avec le mot de passe gardé
 * **en mémoire vive** le temps de la confirmation.
 *
 * Ce que ces tests verrouillent :
 *
 * 1. le registre normalise l'adresse, met à jour au lieu de dupliquer ;
 * 2. il refuse une entrée sans adresse ou sans mot de passe ;
 * 3. il ne garde que les 8 inscriptions les plus récentes ;
 * 4. les essais et la dernière erreur sont tracés (diagnostic) ;
 * 5. une entrée disparaît dès que Supabase a confirmé le compte ;
 * 6. **rien n'est écrit sur le disque** : aucune API de stockage n'est utilisée ;
 * 7. un mot de passe définitivement refusé arrête les essais ;
 * 8. l'application rejoue réellement la chaîne complète (identité → fiche →
 *    vérification) et ne remplace pas la session d'un autre compte.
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
  const dir = mkdtempSync(join(tmpdir(), `v8028-${name}-`));
  const entry = join(dir, 'entry.ts');
  writeFileSync(entry, `export * from ${JSON.stringify(join(root, specifier))};\n`);
  const outfile = join(dir, 'bundle.mjs');
  execFileSync(
    join(root, 'node_modules/.bin/esbuild'),
    [entry, '--bundle', '--platform=node', '--format=esm', `--outfile=${outfile}`, '--log-level=error'],
    { cwd: root, stdio: 'pipe' }
  );
  return import(pathToFileURL(outfile).href);
}

const resume = await bundle('src/lib/registrationResume', 'resume');
const {
  MAX_PENDING_REGISTRATIONS,
  clearPendingRegistrations,
  countPendingRegistrations,
  forgetRegistration,
  getPendingRegistration,
  isUnrecoverableRegistrationError,
  listPendingRegistrations,
  noteRegistrationAttempt,
  rememberRegistration,
} = resume;

const AICHA = { email: ' Aicha@Exemple.td ', password: 'mot-de-passe-solide', profileId: 'p-1', name: 'Aïcha' };

test('le registre normalise l’adresse et met à jour au lieu de dupliquer', () => {
  clearPendingRegistrations();
  const first = rememberRegistration({ ...AICHA, now: '2026-11-22T09:00:00.000Z' });
  assert.equal(first.email, 'aicha@exemple.td');
  assert.equal(first.attempts, 0);
  assert.equal(first.profileId, 'p-1');

  noteRegistrationAttempt('aicha@exemple.td', 'réseau indisponible', '2026-11-22T09:01:00.000Z');
  const second = rememberRegistration({ ...AICHA, profileId: 'p-2', now: '2026-11-22T09:05:00.000Z' });
  assert.equal(countPendingRegistrations(), 1, 'une seule entrée par adresse');
  assert.equal(second.profileId, 'p-2', 'le profil le plus récent gagne');
  assert.equal(second.attempts, 1, 'les essais déjà faits sont conservés');
  assert.equal(second.createdAt, '2026-11-22T09:00:00.000Z', 'la date de création est conservée');
});

test('une entrée sans adresse ou sans mot de passe est refusée', () => {
  clearPendingRegistrations();
  assert.equal(rememberRegistration({ email: '', password: 'x', profileId: 'p' }), null);
  assert.equal(rememberRegistration({ email: 'pas-une-adresse', password: 'x', profileId: 'p' }), null);
  assert.equal(
    rememberRegistration({ email: 'sans@mdp.td', password: '', profileId: 'p' }),
    null,
    'sans mot de passe, l’identité Cloud ne peut pas être créée : inutile de retenir'
  );
  assert.equal(countPendingRegistrations(), 0);
});

test('seules les 8 inscriptions les plus récentes sont gardées', () => {
  clearPendingRegistrations();
  for (let index = 0; index < 10; index += 1) {
    rememberRegistration({
      email: `eleve${index}@exemple.td`,
      password: `secret-${index}`,
      profileId: `p-${index}`,
    });
  }
  assert.equal(countPendingRegistrations(), MAX_PENDING_REGISTRATIONS);
  assert.equal(getPendingRegistration('eleve0@exemple.td'), undefined, 'la plus ancienne est sortie');
  assert.ok(getPendingRegistration('eleve9@exemple.td'), 'la plus récente est gardée');
  const emails = listPendingRegistrations().map((entry) => entry.email);
  assert.deepEqual(emails.slice(-1), ['eleve9@exemple.td']);
});

test('les essais et la dernière erreur sont tracés, jamais au-delà de 200 caractères', () => {
  clearPendingRegistrations();
  rememberRegistration({ ...AICHA });
  noteRegistrationAttempt(AICHA.email, 'x'.repeat(400), '2026-11-22T09:10:00.000Z');
  const entry = getPendingRegistration(AICHA.email);
  assert.equal(entry.attempts, 1);
  assert.equal(entry.lastAttemptAt, '2026-11-22T09:10:00.000Z');
  assert.equal(entry.lastError.length, 200);
  noteRegistrationAttempt(AICHA.email);
  assert.equal(getPendingRegistration(AICHA.email).attempts, 2);
  assert.equal(getPendingRegistration(AICHA.email).lastError, undefined, 'une tentative sans erreur efface l’ancienne');
});

test('une entrée disparaît dès que Supabase a confirmé le compte', () => {
  clearPendingRegistrations();
  rememberRegistration({ ...AICHA });
  assert.equal(forgetRegistration(' AICHA@exemple.td '), true);
  assert.equal(forgetRegistration(AICHA.email), false, 'le second oubli ne fait rien');
  assert.equal(countPendingRegistrations(), 0);
});

test('aucune API de stockage : le mot de passe ne touche jamais le disque', () => {
  // Les commentaires expliquent ce qui n'est PAS utilisé : on les retire avant de chercher.
  const source = read('src/lib/registrationResume.ts')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  for (const api of ['localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'window.name']) {
    assert.ok(!source.includes(api), `registrationResume.ts ne doit pas utiliser ${api}`);
  }
  const context = read('src/context/AppContext.tsx');
  assert.match(
    context,
    /createCloudAccount\(registration\.email, registration\.password\)/,
    'le mot de passe retenu ne sert qu’à ouvrir l’identité Cloud'
  );
  context
    .split('\n')
    .filter((line) => line.includes('registration.password'))
    .forEach((line) => {
      assert.match(line, /createCloudAccount\(/, `usage inattendu du mot de passe retenu : ${line.trim()}`);
    });
});

test('un mot de passe définitivement refusé arrête les essais', () => {
  assert.equal(isUnrecoverableRegistrationError('User already registered'), true);
  assert.equal(isUnrecoverableRegistrationError('Invalid login credentials'), true);
  assert.equal(isUnrecoverableRegistrationError('Email not confirmed'), true);
  assert.equal(isUnrecoverableRegistrationError('Failed to fetch'), false);
  assert.equal(isUnrecoverableRegistrationError(''), false);
  assert.equal(isUnrecoverableRegistrationError(undefined), false);
});

test('l’application rejoue la chaîne complète, identité comprise', () => {
  const source = read('src/context/AppContext.tsx');
  const start = source.indexOf('const resumePendingRegistrations = useCallback');
  assert.ok(start > 0, 'resumePendingRegistrations introuvable');
  const block = source.slice(start, start + 8_000);
  assert.match(block, /createCloudAccount\(/, 'l’identité Cloud manquante est recréée');
  assert.match(block, /registerProfileToCloudWithRetry\(/, 'la fiche repart après l’identité');
  assert.match(block, /verifyProfileInCloud\(/, 'la relecture de vérification est conservée');
  assert.match(block, /markAccountSaved\(/, 'le registre est mis à jour');
  assert.match(block, /mirrorAccountsToTurso\(/, 'Turso suit (v80.27)');
  assert.match(block, /forgetRegistration\(/, 'le mot de passe est oublié après confirmation');
  assert.match(block, /sessionEmail !== registration\.email/, 'la session d’un autre compte n’est pas remplacée');
});

test('l’inscription retient le mot de passe puis le libère une fois confirmée', () => {
  const source = read('src/context/AppContext.tsx');
  const start = source.indexOf('const registerAccount = useCallback');
  const block = source.slice(start, start + 20_000);
  const remembered = block.indexOf('rememberRegistration(');
  const verified = block.indexOf('markAccountSaved(');
  const forgotten = block.indexOf('forgetRegistration(');
  assert.ok(remembered > 0, 'l’inscription doit retenir le mot de passe');
  assert.ok(forgotten > 0, 'et le libérer une fois Supabase confirmé');
  assert.ok(forgotten > verified, 'la libération suit la confirmation');
});

test('la reprise est déclenchée au démarrage, au retour du réseau et toutes les 30 s', () => {
  const source = read('src/context/AppContext.tsx');
  assert.match(source, /resumePendingRegistrationsRef\.current\(\{ silent: true \}\)/, 'reprise silencieuse branchée');
  assert.match(source, /30_000\)/, 'nouvelle tentative régulière');
  const online = source.indexOf('const handleOnline = () =>');
  const block = source.slice(online, online + 600);
  assert.match(block, /resumePendingRegistrationsRef\.current/, 'le retour du réseau reprend l’inscription');
});

test('l’écran de synchronisation dit combien d’inscriptions restent à confirmer', () => {
  const screen = read('src/screens/StorageSyncScreen.tsx');
  assert.match(screen, /pendingRegistrations/);
  assert.match(screen, /pending-registrations/);
  const context = read('src/context/AppContext.tsx');
  assert.match(context, /pendingRegistrations: number;/, 'le contexte expose le compteur');
});
