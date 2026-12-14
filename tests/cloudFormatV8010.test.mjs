/**
 * v80.10 — « Si le Cloud de l’application a un problème, formate le et réinsère
 * les anciens comptes déjà créés dessus. »
 *
 * Ce que ces tests verrouillent, dans l’ordre du danger :
 *
 * 1. **Aucune suppression** dans la migration de formatage (pas un seul
 *    `delete`), et la photographie (`account_backups`) est écrite **avant** la
 *    première modification de `user_profiles`.
 * 2. La fonction est réservée au Propriétaire (`is_owner()`), refuse les autres
 *    explicitement (`owner_only`) et journalise chaque passage.
 * 3. Le rapport lu côté client ne peut pas afficher un chiffre inventé : un
 *    champ absent vaut 0, `ok` n’est vrai que si le serveur l’a dit.
 * 4. La couverture (`ensure_cloud_account_coverage()` renvoie un `TABLE(...)`)
 *    est capturée dans deux entiers — un composite ne se convertit pas en
 *    `jsonb`, c’est exactement l’erreur `22P02` qui a fait échouer la première
 *    exécution.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');

const dir = mkdtempSync(join(tmpdir(), 'cloud-v8010-'));
const entry = join(dir, 'entry.ts');
writeFileSync(
  entry,
  `export {
     parseCloudFormatReport,
     describeCloudFormatReport,
     describeCloudFormatError,
     cloudFormatNeedsAttention,
   } from '${join(ROOT, 'src/lib/cloudFormat.ts')}';\n`
);
const bundle = join(dir, 'bundle.mjs');
execFileSync(join(ROOT, 'node_modules/.bin/esbuild'), [
  entry,
  '--bundle',
  '--platform=node',
  '--format=esm',
  '--log-level=error',
  '--outfile=' + bundle,
]);
const mod = await import(bundle);
const {
  parseCloudFormatReport,
  describeCloudFormatReport,
  describeCloudFormatError,
  cloudFormatNeedsAttention,
} = mod;

const MIGRATION_DIR = join(ROOT, 'supabase/migrations');
const migrationName = readdirSync(MIGRATION_DIR).find((name) => name.includes('cloud_format_reinsert'));
const migration = migrationName ? readFileSync(join(MIGRATION_DIR, migrationName), 'utf8') : '';

test('la migration de formatage existe et ne supprime jamais rien', () => {
  assert.ok(migrationName, 'migration 20261122220000_cloud_format_reinsert.sql absente');
  const withoutComments = migration
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .toLowerCase();
  assert.equal(/delete\s+from/.test(withoutComments), false, 'la migration ne doit contenir aucun delete');
  assert.equal(/truncate/.test(withoutComments), false, 'la migration ne doit contenir aucun truncate');
  assert.equal(/drop\s+table/.test(withoutComments), false, 'aucune table ne doit être supprimée');
});

test('la photographie est prise avant la première écriture dans user_profiles', () => {
  const backup = migration.toLowerCase().indexOf('insert into public.account_backups');
  const firstProfileWrite = migration.toLowerCase().indexOf('insert into public.user_profiles');
  const firstProfileUpdate = migration.toLowerCase().indexOf('update public.user_profiles');
  assert.ok(backup > 0, 'aucune photographie account_backups');
  assert.ok(firstProfileWrite > backup, 'une fiche est créée avant la photographie');
  assert.ok(firstProfileUpdate > backup, 'une fiche est modifiée avant la photographie');
  assert.match(migration, /format-v80\.10/);
});

test('la fonction est réservée au Propriétaire et journalise ses passages', () => {
  assert.match(migration, /security definer/i);
  assert.match(migration, /public\.is_owner\(\)/);
  assert.match(migration, /'owner_only'/);
  assert.match(migration, /revoke all on function public\.format_and_reinsert_cloud\(\) from public/i);
  assert.match(migration, /grant execute on function public\.format_and_reinsert_cloud\(\) to authenticated/i);
  assert.match(migration, /insert into public\.cloud_repair_runs/);
  assert.match(migration, /enable row level security/i);
});

test('la couverture est capturée en deux entiers, jamais en jsonb', () => {
  assert.match(migration, /select profils_crees, archives_creees\s+into v_cov_profiles, v_cov_archives/);
  const assignment = /v_\w*cov\w*\s*:=\s*public\.ensure_cloud_account_coverage\(\)/i;
  assert.equal(assignment.test(migration), false, 'un TABLE(...) ne se convertit pas en jsonb (22P02)');
});

test('un rapport partiel ne fabrique aucun chiffre', () => {
  const report = parseCloudFormatReport({ ok: true });
  assert.equal(report.ok, true);
  assert.equal(report.profilesBefore, 0);
  assert.equal(report.backupsWritten, 0);
  assert.equal(report.finishedAt, null);

  const absent = parseCloudFormatReport(null);
  assert.equal(absent.ok, false);
  assert.equal(absent.error, 'unknown');

  const garbage = parseCloudFormatReport({ ok: 'yes', profils_avant: 'beaucoup', photos_ecrites: -3 });
  assert.equal(garbage.ok, false);
  assert.equal(garbage.profilesBefore, 0);
  assert.equal(garbage.backupsWritten, 0);
});

test('le vrai rapport mesuré en base se lit correctement', () => {
  const report = parseCloudFormatReport({
    ok: true,
    origine: 'format-and-reinsert-etapes',
    profils_avant: 11,
    profils_apres: 11,
    identites: 9,
    photos_ecrites: 11,
    fiches_creees: 0,
    rattachements: 0,
    empreintes_reprises: 0,
    etats_restaures: 0,
    fiches_sans_identite: 2,
    identites_sans_fiche: 0,
    archives: 2,
    couverture_profils_crees: 0,
    couverture_archives_creees: 0,
    termine_le: '2026-12-14T17:49:34.52924+00:00',
  });
  assert.equal(report.ok, true);
  assert.equal(report.profilesAfter, 11);
  assert.equal(report.backupsWritten, 11);
  assert.equal(report.archives, 2);

  const text = describeCloudFormatReport(report);
  assert.match(text, /11 comptes en place/);
  assert.match(text, /11 fiches photographiées avant toute modification/);
  assert.match(text, /Rien ne manquait/);
  assert.match(text, /2 fiche\(s\) conservée\(s\) sans identifiant Cloud/);
  assert.match(text, /2 archive\(s\) conservée\(s\)/);
  assert.equal(cloudFormatNeedsAttention(report), false);
});

test('les messages d’erreur sont factuels et sans perte', () => {
  assert.match(describeCloudFormatError('owner_only'), /Propriétaire/);
  assert.match(describeCloudFormatError('owner_only'), /Rien n’a été modifié/);
  assert.match(describeCloudFormatError('timeout'), /rejouable/);
  assert.match(describeCloudFormatError('network'), /aucun compte n’a été perdu/);
  assert.match(describeCloudFormatError('not_installed'), /pas encore installée/);
  assert.match(describeCloudFormatError('42501'), /42501/);

  const failed = describeCloudFormatReport(parseCloudFormatReport({ ok: false, error: 'owner_only' }));
  assert.match(failed, /Seul le compte Propriétaire/);

  const needsAttention = parseCloudFormatReport({ ok: true, identites_sans_fiche: 1 });
  assert.equal(cloudFormatNeedsAttention(needsAttention), true);
  assert.match(describeCloudFormatReport(needsAttention), /1 identité\(s\) restent sans fiche/);
});

test('la version publiée, le cache et le build APK sont d’accord (v80.10 incluse)', () => {
  const version = read('src/lib/appVersion.ts');
  const code = Number(version.match(/APP_VERSION_CODE = (\d+)/)?.[1]);
  const name = version.match(/APP_VERSION = '([\d.]+)'/)?.[1];
  const release = JSON.parse(read('app-release.json'));
  // v80.11 — le test ne fige plus un numéro : il vérifie la cohérence, ce qui
  // protège aussi les versions suivantes au lieu de casser à chaque livraison.
  assert.ok(code > 0, 'APP_VERSION_CODE illisible');
  assert.equal(release.code, code);
  assert.equal(release.version, name);
  assert.equal(release.releaseId, `v${name}`);
  assert.match(read('public/sw.js'), new RegExp(`reussite-offline-secure-v${code}-1`));
  assert.match(read('scripts/build-android-apk.sh'), new RegExp(`VERSION_CODE=${code}`));
  assert.match(read('scripts/build-android-apk.sh'), new RegExp(`VERSION_NAME="${name.replace(/\./g, '\\.')}"`));
  assert.equal(Number(name.split('.')[1]), 10 + (code - 118), 'version et versionCode doivent avancer ensemble');
});

test('l’écran Stockage expose le formatage, en deux temps, sans promesse de suppression', () => {
  const screen = read('src/screens/StorageSyncScreen.tsx');
  assert.match(screen, /data-testid="cloud-format-run"/);
  assert.match(screen, /Confirmer \(rien ne sera supprimé\)/);
  assert.match(screen, /runCloudFormatRepair/);
  assert.match(screen, /isOwnerProfile\(activeProfile\)/);
});
