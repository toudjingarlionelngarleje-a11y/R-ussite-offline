/**
 * v80.21 — « Ajoutes une option permettant de modifier le mot de passe du
 * Cloud en cas d'oubli pour le compte propriétaire. »
 *
 * Deux chemins, deux défauts à ne jamais réintroduire :
 *
 *   • **session ouverte** — le propriétaire remplace son mot de passe Cloud
 *     sans connaître l’ancien (`owner_set_cloud_password`) ; le serveur réécrit
 *     bcrypt (GoTrue) **et** PBKDF2 (`user_profiles`), et l’application aligne
 *     l’empreinte locale, sinon la connexion hors ligne refuserait le nouveau
 *     mot de passe ;
 *   • **oubli total** — une clé de secours, notée à l’avance, est échangée
 *     contre un nouveau mot de passe (`owner_recover_password`) : aucune
 *     session, aucun courriel. Seule **l’empreinte** de la clé part au serveur,
 *     elle est à usage unique, et cinq essais ratés bloquent la clé.
 *
 * Ces tests verrouillent la forme de la clé, l’empreinte, la migration SQL
 * (droits, verrouillage, consommation) et le montage de l’interface.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');

const MIGRATION = 'supabase/migrations/20261122250000_mot_de_passe_proprietaire_v80_21.sql';
const sql = read(MIGRATION);
const lib = read('src/lib/ownerPassword.ts');
const panel = read('src/components/OwnerCloudPasswordPanel.tsx');
const recoveryPanel = read('src/components/OwnerPasswordRecoveryPanel.tsx');
const storageScreen = read('src/screens/StorageSyncScreen.tsx');
const authScreen = read('src/screens/AuthScreen.tsx');
const context = read('src/context/AppContext.tsx');

const stripComments = (source) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/** Le bundle est coûteux à charger (client Supabase inclus) : une seule fois. */
let libPromise = null;
function loadLib() {
  libPromise ??= buildLib();
  return libPromise;
}

async function buildLib() {
  const dir = mkdtempSync(join(tmpdir(), 'owner-password-v8021-'));
  const entry = join(dir, 'entry.ts');
  writeFileSync(entry, `export * from ${JSON.stringify(join(ROOT, 'src/lib/ownerPassword.ts'))};\n`);
  const bundle = join(dir, 'bundle.mjs');
  execFileSync(join(ROOT, 'node_modules/.bin/esbuild'), [
    entry,
    '--bundle',
    '--platform=node',
    '--format=esm',
    '--outfile=' + bundle,
    '--define:import.meta.env={}',
    '--log-level=warning',
  ]);
  return import(bundle);
}

/* ————— 1. la clé de secours ————— */

test('la clé de secours tient en 24 caractères, en 6 groupes de 4', async () => {
  const { generateOwnerRecoveryKey, OWNER_RECOVERY_LENGTH } = await loadLib();
  const key = generateOwnerRecoveryKey();
  assert.equal(OWNER_RECOVERY_LENGTH, 24);
  assert.match(key, /^[A-Z2-9]{4}(-[A-Z2-9]{4}){5}$/);
  assert.equal(key.replace(/-/g, '').length, 24);
});

test('la clé évite les caractères ambigus et ne se répète pas', async () => {
  const { generateOwnerRecoveryKey, OWNER_RECOVERY_ALPHABET } = await loadLib();
  for (const banned of ['I', 'O', '0', '1']) {
    assert.ok(!OWNER_RECOVERY_ALPHABET.includes(banned), `« ${banned} » ne doit pas être utilisable`);
  }
  const seen = new Set();
  for (let i = 0; i < 200; i += 1) seen.add(generateOwnerRecoveryKey());
  assert.equal(seen.size, 200, 'deux clés identiques en 200 tirages : générateur suspect');
});

test('la saisie tolère tirets, espaces et minuscules', async () => {
  const { normalizeOwnerRecoveryKey, isOwnerRecoveryKeyShaped } = await loadLib();
  const written = '7K2M-9QX4-ABCD-EFGH-JKLM-NPQR';
  assert.equal(normalizeOwnerRecoveryKey(' 7k2m 9qx4-abcd-efgh-jklm-npqr '), '7K2M9QX4ABCDEFGHJKLMNPQR');
  assert.ok(isOwnerRecoveryKeyShaped(written));
  assert.ok(isOwnerRecoveryKeyShaped('7k2m9qx4abcdefghjklmnpqr'));
  assert.ok(!isOwnerRecoveryKeyShaped('7K2M-9QX4-ABCD-EFGH-JKLM'));
  assert.ok(!isOwnerRecoveryKeyShaped('7K2M-9QX4-ABCD-EFGH-IJKL-MNPQ'));
});

test('seule l’empreinte part au serveur, au format qu’il accepte', async () => {
  const { hashOwnerRecoveryKey, generateOwnerRecoveryKey } = await loadLib();
  const key = generateOwnerRecoveryKey();
  const hash = await hashOwnerRecoveryKey(key);
  assert.match(hash, /^pbkdf2\$120000\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
  assert.ok(!hash.includes(key.replace(/-/g, '')));
  assert.ok(!hash.includes(key));
  // Même clé, deux empreintes : le sel change.
  assert.notEqual(await hashOwnerRecoveryKey(key), hash);
  // Le format de la lib est exactement celui qu’accepte le contrôle SQL.
  assert.match(sql, /p_key_hash !~ '\^pbkdf2\\\$\[0-9\]\{4,7\}\\\$\[0-9a-f\]\{16,64\}\\\$\[0-9a-f\]\{64\}\$'/);
});

/* ————— 2. les deux refus visibles côté client ————— */

test('une clé mal formée est refusée avant tout appel réseau', async () => {
  const { recoverOwnerCloudPassword } = await loadLib();
  const result = await recoverOwnerCloudPassword({
    email: 'proprietaire@example.com',
    key: 'ABC',
    newPassword: 'motdepasse123',
  });
  assert.equal(result.ok, false);
  assert.equal(result.failure, 'bad-key');
});

test('un mot de passe trop court est refusé avant tout appel réseau', async () => {
  const { recoverOwnerCloudPassword } = await loadLib();
  const result = await recoverOwnerCloudPassword({
    email: 'proprietaire@example.com',
    key: '7K2M-9QX4-ABCD-EFGH-JKLM-NPQR',
    newPassword: 'court',
  });
  assert.equal(result.ok, false);
  assert.equal(result.failure, 'invalid');
});

test('les refus serveur restent lisibles en français', async () => {
  const { ownerPasswordFailureMessage } = await loadLib();
  assert.match(ownerPasswordFailureMessage('bad-key'), /Clé de secours incorrecte/);
  assert.match(ownerPasswordFailureMessage('locked'), /15 minutes/);
  assert.match(ownerPasswordFailureMessage('session-required'), /clé de secours/);
  assert.match(ownerPasswordFailureMessage('not-owner'), /propriétaire/);
});

/* ————— 3. la base : aucun secret en clair, droits minimaux ————— */

test('la clé n’est stockée que sous forme d’empreinte', () => {
  assert.match(sql, /create table if not exists public\.owner_password_recovery/);
  assert.match(sql, /key_hash text not null/);
  const table = sql.slice(
    sql.indexOf('create table if not exists public.owner_password_recovery'),
    sql.indexOf('comment on table public.owner_password_recovery')
  );
  assert.doesNotMatch(table, /\bkey\s+text\b/, 'aucune colonne ne doit garder la clé en clair');
  assert.match(sql, /enable row level security/);
  assert.match(sql, /force row level security/);
  assert.match(sql, /revoke all on public\.owner_password_recovery from anon, authenticated/);
});

test('la récupération sans session est le seul point d’entrée anonyme', () => {
  // Anonyme : une seule fonction, celle qui exige la clé de secours.
  assert.match(sql, /grant execute on function public\.owner_recover_password\(text, text, text\) to anon, authenticated/);
  for (const fn of [
    'owner_set_cloud_password(text)',
    'owner_set_recovery_key(text)',
    'owner_clear_recovery_key()',
    'owner_password_state()',
  ]) {
    // Un `revoke ... from anon` ne suffit pas : PostgreSQL accorde EXECUTE à
    // PUBLIC par défaut, et `anon` en hérite. Le retrait doit viser PUBLIC.
    assert.match(
      sql,
      new RegExp(`revoke all on function public\\.${fn.replace(/[()]/g, '\\$&')} from public`),
      `${fn} ne doit jamais être joignable sans session (ni par héritage PUBLIC)`
    );
  }
});

test('le serveur ne touche qu’aux adresses de app_owners', () => {
  assert.match(sql, /join public\.app_owners o on lower\(o\.email\) = lower\(u\.email\)/);
  assert.match(sql, /if not public\.is_owner\(\) then/);
  // Toute identité douteuse renvoie le même refus, sans dire si le compte existe.
  const recover = sql.slice(sql.indexOf('create or replace function public.owner_recover_password'));
  assert.ok(
    recover.includes("'cle_invalide'"),
    'l’adresse inconnue et la clé fausse doivent donner le même refus'
  );
  assert.ok(!recover.includes("'compte_inconnu'"), 'aucun oracle sur l’existence du compte');
});

test('la clé est à usage unique et se verrouille après cinq essais', () => {
  const recover = sql.slice(sql.indexOf('create or replace function public.owner_recover_password'));
  assert.match(recover, /failures >= 5/);
  assert.match(recover, /interval '15 minutes'/);
  assert.match(recover, /delete from public\.owner_password_recovery where user_id = v_uid/);
  assert.match(recover, /'cle_consommee', true/);
});

test('le changement direct réécrit les deux empreintes', () => {
  const direct = sql.slice(
    sql.indexOf('create or replace function public.owner_set_cloud_password'),
    sql.indexOf('create or replace function public.owner_set_recovery_key')
  );
  assert.match(direct, /update auth\.users\s+set encrypted_password = crypt\(p_new_password, gen_salt\('bf'\)\)/);
  assert.match(direct, /update public\.user_profiles\s+set password_hash = v_hash/);
  assert.match(direct, /length\(p_new_password\) < 8/);
});

/* ————— 4. l’interface ————— */

test('l’espace Propriétaire propose le changement et la clé de secours', () => {
  assert.ok(storageScreen.includes('<OwnerCloudPasswordPanel />'), 'panneau absent du Centre de synchronisation');
  const hub = read('src/screens/OwnerHubScreen.tsx');
  assert.match(hub, /data-testid="owner-cloud-password-link"/, 'l’espace Propriétaire doit y mener');
  assert.match(hub, /navigate\('sync'\)/, 'le bouton ouvre le Centre de synchronisation');
  assert.match(panel, /Mot de passe Cloud du Propriétaire/);
  assert.match(panel, /Enregistrer le nouveau mot de passe Cloud/);
  assert.match(panel, /data-testid="owner-cloud-password"/);
  assert.match(panel, /data-testid="owner-recovery-key"/);
  // La clé neuve est proposée une seule fois, jamais relue depuis un stockage.
  assert.doesNotMatch(stripComments(panel), /localStorage|sessionStorage|indexedDB/);
});

test('l’écran de connexion ouvre la récupération du compte propriétaire', () => {
  assert.ok(authScreen.includes('<OwnerPasswordRecoveryPanel defaultEmail={email} />'));
  assert.match(recoveryPanel, /Mot de passe Cloud oublié — compte propriétaire/);
  assert.match(recoveryPanel, /data-testid="owner-password-recovery"/);
  assert.match(recoveryPanel, /Remplacer le mot de passe Cloud/);
  // La saisie affichée est normalisée (jamais de clé brute recopiée dans un champ caché).
  assert.match(recoveryPanel, /normalizeOwnerRecoveryKey\(e\.target\.value\)/);
});

test('le changement aligne l’empreinte locale, donc la connexion hors ligne', () => {
  const impl = context.slice(context.indexOf('const changeOwnerCloudPassword'));
  assert.match(impl, /setOwnerCloudPassword\(newPassword\)/);
  assert.match(impl, /const localHash = await hashPassword\(newPassword\)/);
  assert.match(impl, /passwordHash: localHash/);
  assert.match(context, /changeOwnerCloudPassword: \(newPassword: string\) => Promise<\{ ok: boolean; message\?: string \}>;/);
});

/* ————— 5. version ————— */

test('la version et le build restent d’accord entre eux', () => {
  // La version avance à chaque livraison : ce test compare les fichiers entre
  // eux, il ne fige aucun numéro (les tests de version dédiés s’en chargent).
  const version = read('src/lib/appVersion.ts');
  const name = version.match(/APP_VERSION = '([0-9.]+)'/)?.[1];
  const code = version.match(/APP_VERSION_CODE = (\d+)/)?.[1];
  assert.ok(name && code, 'src/lib/appVersion.ts doit publier version et code');
  assert.match(version, new RegExp(`APP_RELEASE_ID = 'v${name.replace(/\./g, '\\.')}'`));
  const build = read('scripts/build-android-apk.sh');
  assert.ok(build.includes(`VERSION_CODE=${code}`), 'code identique dans le build APK');
  assert.ok(build.includes(`VERSION_NAME="${name}"`), 'version identique dans le build APK');
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  assert.ok(manifest.includes(`android:versionCode="${code}"`), 'code identique dans le manifeste');
  assert.ok(manifest.includes(`android:versionName="${name}"`), 'version identique dans le manifeste');
});
