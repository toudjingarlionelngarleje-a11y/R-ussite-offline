/**
 * v80.30 — « Cloud non configuré sur cette installation » : le défaut qui
 * empêchait l'application installée d'enregistrer le moindre compte.
 *
 * Constat sur le téléphone : l'APK affichait « Cette installation ne contient
 * pas les identifiants Cloud », refusait la session Supabase comme Turso, et
 * la liste des comptes restait vide. Le site, lui, fonctionnait.
 *
 * Cause mesurée : l'APK des versions 80.24 → 80.29 était construit sans `.env`
 * (fichier ignoré par Git). Le bundle embarqué ne contenait donc ni
 * `VITE_SUPABASE_URL` ni `VITE_SUPABASE_ANON_KEY` — alors que Vercel fournit
 * ces variables au build du site. Rien, dans la chaîne de livraison, ne le
 * signalait : l'APK était déclaré « conforme ».
 *
 * Ce que ces tests verrouillent :
 *
 * 1. `.env.production` est versionné (non ignoré par Git) et porte les deux
 *    identifiants publics au bon format ;
 * 2. le contrôle de build refuse une configuration absente ou invalide ;
 * 3. `npm run build` passe par ce contrôle (`prebuild`) ;
 * 4. `scripts/verify-apk.mjs` vérifie les identifiants dans l'APK ;
 * 5. l'**APK publié** les embarque réellement — le test qui aurait attrapé le
 *    défaut avant livraison.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { checkCloudEnv, isAnonKey, isCloudUrl, readCloudEnv } from '../scripts/check-cloud-env.mjs';
import { readZipEntries } from '../scripts/verify-apk.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8');

test('.env.production est versionné et porte les identifiants publics', () => {
  const env = read('.env.production');
  assert.match(env, /^VITE_SUPABASE_URL=https:\/\/[a-z0-9-]+\.supabase\.co$/m);
  assert.match(env, /^VITE_SUPABASE_ANON_KEY=eyJ[\w-]+\.[\w-]+\.[\w-]+$/m);

  // Le fichier doit réellement partir dans le dépôt : s'il était ignoré, le
  // prochain build local perdrait de nouveau les identifiants.
  let ignored = false;
  try {
    execFileSync('git', ['check-ignore', '-q', '.env.production'], { cwd: root, stdio: 'ignore' });
    ignored = true;
  } catch {
    ignored = false;
  }
  assert.equal(ignored, false, '.env.production ne doit pas être ignoré par Git');

  let dotEnvIgnored = false;
  try {
    execFileSync('git', ['check-ignore', '-q', '.env'], { cwd: root, stdio: 'ignore' });
    dotEnvIgnored = true;
  } catch {
    dotEnvIgnored = false;
  }
  assert.equal(dotEnvIgnored, true, '.env local reste ignoré : les secrets personnels n’entrent pas dans le dépôt');
});

test('les identifiants du dépôt sont valides et de rôle « anon »', () => {
  const values = readCloudEnv(root);
  const result = checkCloudEnv(values);
  assert.equal(result.ok, true, result.problems.join(' · '));
  assert.equal(isCloudUrl(values.VITE_SUPABASE_URL), true);
  assert.equal(isAnonKey(values.VITE_SUPABASE_ANON_KEY), true);
});

test('un build sans identifiants est refusé', () => {
  const empty = checkCloudEnv({});
  assert.equal(empty.ok, false);
  assert.equal(empty.problems.length, 2);
  assert.match(empty.problems[0], /VITE_SUPABASE_URL/);
  assert.match(empty.problems[1], /VITE_SUPABASE_ANON_KEY/);

  assert.equal(checkCloudEnv({ VITE_SUPABASE_URL: 'http://pas-https.example', VITE_SUPABASE_ANON_KEY: 'abc' }).ok, false);
  assert.equal(isCloudUrl('https://autre-projet.example.com'), false);
  assert.equal(isAnonKey('eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.signature'), false, 'une clé de service n’est jamais acceptée');
});

test('la clé de service n’est jamais publiée dans le dépôt', () => {
  const env = read('.env.production');
  const key = env.match(/^VITE_SUPABASE_ANON_KEY=(.+)$/m)?.[1]?.trim() ?? '';
  const payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8'));
  assert.equal(payload.role, 'anon', 'seule la clé anon, protégée par RLS, est publique');
  assert.ok(!/SERVICE_ROLE|service_role/i.test(env));
});

test('npm run build passe par le contrôle des identifiants', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.match(pkg.scripts.prebuild ?? '', /check-cloud-env\.mjs/);
  assert.ok(pkg.scripts.build.startsWith('tsc -b'), 'le typage reste la première étape du build');
});

test('la vérification de l’APK contrôle les identifiants Cloud', () => {
  const script = read('scripts/verify-apk.mjs');
  assert.match(script, /checkCloudEnv/);
  assert.match(script, /n’embarque pas l’adresse du projet Cloud/);
  assert.match(script, /n’embarque pas la clé anon Cloud/);
});

test('l’APK publié embarque bien les identifiants Cloud', () => {
  const env = readCloudEnv(root);
  const entries = readZipEntries(readFileSync(join(root, 'public/get/reussite-offline.apk')));
  const blobs = [...entries.entries()]
    .filter(([name]) => name.endsWith('.js'))
    .map(([, reader]) => reader().toString('utf8'));
  const host = env.VITE_SUPABASE_URL.replace(/^https:\/\//, '');
  assert.ok(
    blobs.some((code) => code.includes(host)),
    `l’APK publié ne contient pas ${host} : il afficherait « Cloud non configuré »`
  );
  assert.ok(
    blobs.some((code) => code.includes(env.VITE_SUPABASE_ANON_KEY)),
    'l’APK publié ne contient pas la clé anon : la session Cloud ne peut pas s’ouvrir'
  );
});

test('le client Cloud lit toujours ces variables au build', () => {
  const source = read('src/lib/supabaseSync.ts');
  assert.match(source, /import\.meta\.env\.VITE_SUPABASE_URL/);
  assert.match(source, /import\.meta\.env\.VITE_SUPABASE_ANON_KEY/);
  const vite = read('vite.config.ts');
  assert.match(vite, /loadEnv\(mode, '\.', ''\)/, 'Vite charge les .env du dépôt');
});
