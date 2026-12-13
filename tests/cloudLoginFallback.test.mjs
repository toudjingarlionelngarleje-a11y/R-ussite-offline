/**
 * v80.0 — Se connecter quand même : le serveur a vérifié le mot de passe,
 * GoTrue n’a pas rendu de jeton.
 *
 * Mesure qui a motivé ce correctif (13 décembre 2026) : `auth_attempts`
 * enregistrait des connexions **réussies** pour le compte Propriétaire, alors
 * que l’application affichait « 5 échecs détectés : compte verrouillé ». Le
 * serveur acceptait le mot de passe, la session ne s’ouvrait pas, l’application
 * lisait un Cloud vide et comptait un échec — cinq fois.
 *
 * Ces tests verrouillent les deux moitiés de la réparation :
 *   1. le serveur resynchronise l’empreinte bcrypt de GoTrue (fichier de migration) ;
 *   2. le client sait entrer avec la fiche renvoyée par le RPC, sans jeton.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = new URL('..', import.meta.url).pathname;

const outFile = join(mkdtempSync(join(tmpdir(), 'nova-clouauth-')), 'cloudAuth.mjs');
buildSync({
  entryPoints: [join(ROOT, 'src/lib/cloudAuth.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'es2022',
  define: { 'import.meta.env': '{}' },
  outfile: outFile,
  logLevel: 'silent',
});

const { profileFromServerRow, looksLikeCloudAccountData } = await import(
  pathToFileURL(outFile).href
);

/* ————— ligne `user_profiles` telle que la renvoie le serveur ————— */

const serverRow = {
  id: 'profile-owner',
  email: 'toudjingarlionelngarleje@gmail.com',
  name: 'Toudjingar Lionel',
  role: 'owner',
  category: 'lyceen',
  country: 'Tchad',
  study_level: 'Terminale (Baccalauréat)',
  exam_id: 'bac-scientifique',
  current_level: 'avance',
  daily_minutes: 60,
  target_score: 85,
  plan: 'premium',
  premium_until: '2027-01-01T00:00:00.000Z',
  onboarding_completed: true,
  auth_provider: 'password',
  created_at: '2026-11-22T09:00:00.000Z',
  owner_uid: '00000000-0000-0000-0000-000000000001',
  selected_subject_ids: ['maths', 'physique'],
  mfa_secret_encrypted: 'NE_DOIT_PAS_SORTIR',
};

test('la fiche du serveur devient un profil utilisable', () => {
  const profile = profileFromServerRow(serverRow);
  assert.ok(profile);
  assert.equal(profile.id, 'profile-owner');
  assert.equal(profile.email, serverRow.email);
  assert.equal(profile.name, 'Toudjingar Lionel');
  assert.equal(profile.role, 'owner');
  // Colonnes snake_case converties une fois, sans invention.
  assert.equal(profile.studyLevel, 'Terminale (Baccalauréat)');
  assert.equal(profile.examId, 'bac-scientifique');
  assert.equal(profile.currentLevel, 'avance');
  assert.equal(profile.dailyMinutes, 60);
  assert.equal(profile.targetScore, 85);
  assert.equal(profile.premiumUntil, '2027-01-01T00:00:00.000Z');
  assert.equal(profile.onboardingCompleted, true);
  assert.equal(profile.authProvider, 'password');
  assert.deepEqual(profile.selectedSubjectIds, ['maths', 'physique']);
  // Pas de mot de passe : il sera réécrit avec celui que l’élève vient de saisir.
  assert.equal(profile.passwordHash, '');
});

test('une ligne vide ou sans adresse ne fabrique pas de compte', () => {
  assert.equal(profileFromServerRow(null), null);
  assert.equal(profileFromServerRow('texte'), null);
  assert.equal(profileFromServerRow([]), null);
  assert.equal(profileFromServerRow({ name: 'Sans adresse' }), null);
  assert.equal(profileFromServerRow({ email: 'pas-une-adresse' }), null);
});

test('la progression renvoyée est reconnue seulement si elle est exploitable', () => {
  assert.equal(looksLikeCloudAccountData({ sessions: [], notes: [] }), true);
  assert.equal(looksLikeCloudAccountData({ sessions: 'x', notes: [] }), false);
  assert.equal(looksLikeCloudAccountData({ notes: [] }), false);
  assert.equal(looksLikeCloudAccountData(null), false);
  assert.equal(looksLikeCloudAccountData([]), false);
});

test('la migration serveur resynchronise l’empreinte GoTrue', () => {
  const dir = join(ROOT, 'supabase/migrations');
  const migrations = readdirSync(dir)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => ({ name, sql: readFileSync(join(dir, name), 'utf8') }));

  // Dernière migration qui définit `login_or_provision` : c’est elle qui fait foi.
  const defining = migrations.filter((entry) => entry.sql.includes('function public.login_or_provision'));
  assert.ok(defining.length > 0);
  const latest = defining[defining.length - 1];
  // v80.7 — la dernière définition fait foi : elle vérifie le mot de passe avant
  // toute limite de débit (voir tests/loginNeRefuseJamaisV807.test.mjs).
  assert.equal(latest.name, '20261122200000_login_verified_first.sql');

  assert.match(latest.sql, /update auth\.users/);
  assert.match(latest.sql, /encrypted_password = crypt\(p_password, gen_salt\('bf'\)\)/);
  // La fiche et la progression reviennent dans la même réponse que la vérification.
  assert.match(latest.sql, /'profile', to_jsonb\(v_profile\) - 'password_hash'/);
  assert.match(latest.sql, /'cloud_state', v_profile\.cloud_state_json/);
  // La vérification du mot de passe reste côté serveur (PBKDF2 ou bcrypt).
  assert.match(latest.sql, /verify_password_hash\(p_password, v_profile_hash\)/);
});

test('l’application ne compte plus un échec quand le serveur a vérifié', () => {
  const context = readFileSync(join(ROOT, 'src/context/AppContext.tsx'), 'utf8');
  assert.match(context, /serverVerified/);
  assert.match(context, /const authenticated = localPasswordOk \|\| cloudPasswordOk \|\| serverVerified/);
  assert.match(context, /session-not-opened/);
  // Google : jamais de navigation vers une page d’erreur serveur.
  const screen = readFileSync(join(ROOT, 'src/screens/AuthScreen.tsx'), 'utf8');
  assert.match(screen, /googleProvider\?\.configured === true/);
  assert.match(context, /La connexion Google n’est pas encore ouverte sur ce serveur/);
});
