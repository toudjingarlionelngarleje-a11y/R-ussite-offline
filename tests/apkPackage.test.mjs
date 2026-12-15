/**
 * v80.1 — L’APK doit s’annoncer avec sa vraie version.
 *
 * Défaut mesuré le 13 décembre 2026 : `aapt2 dump badging` sur l’APK publié
 * répondait `versionCode 87 / versionName 77.1` alors que le fichier s’appelait
 * `reussite-offline-108.apk` et que le site annonçait « code 108 ». Android ne
 * pouvait donc pas distinguer les versions.
 *
 * Deux familles de contrôles :
 *   1. **sans outil Android** (toujours en CI) : les quatre sources de version
 *      sont d’accord — `src/lib/appVersion.ts`, `scripts/build-android-apk.sh`,
 *      `android/.../AndroidManifest.xml`, `app-release.json` ;
 *   2. **avec les outils** (poste de build) : l’APK signé est relu et doit être
 *      conforme (`scripts/verify-apk.mjs`).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const ROOT = new URL('..', import.meta.url).pathname;

const appVersion = readFileSync(join(ROOT, 'src/lib/appVersion.ts'), 'utf8');
const version = appVersion.match(/APP_VERSION = '([^']+)'/)?.[1];
const code = Number(appVersion.match(/APP_VERSION_CODE = (\d+)/)?.[1]);
const releaseId = appVersion.match(/APP_RELEASE_ID = '([^']+)'/)?.[1];

test('la version de l’application est une seule fois décidée', () => {
  assert.ok(version, 'APP_VERSION introuvable');
  assert.ok(Number.isFinite(code), 'APP_VERSION_CODE introuvable');
  assert.equal(releaseId, `v${version}`);
});

test('le script de build annonce la même version que l’application', () => {
  const script = readFileSync(join(ROOT, 'scripts/build-android-apk.sh'), 'utf8');
  assert.equal(Number(script.match(/^VERSION_CODE=(\d+)$/m)?.[1]), code);
  assert.equal(script.match(/^VERSION_NAME="([^"]+)"$/m)?.[1], version);
  // v80.1 — la version est injectée à la liaison des ressources, sinon le
  // manifeste XML reprend la main et fige le versionCode.
  assert.match(script, /--version-code "\$VERSION_CODE" --version-name "\$VERSION_NAME"/);
  // …et l’APK signé est contrôlé avant publication.
  assert.match(script, /dump badging/);
  assert.match(script, /l’APK s’annonce versionCode=/);
});

test('le manifeste Android porte la version courante', () => {
  const manifest = readFileSync(join(ROOT, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  assert.equal(Number(manifest.match(/android:versionCode="(\d+)"/)?.[1]), code);
  assert.equal(manifest.match(/android:versionName="([^"]+)"/)?.[1], version);
});

test('le manifeste publié et l’APK annoncé sont cohérents', () => {
  const release = JSON.parse(readFileSync(join(ROOT, 'app-release.json'), 'utf8'));
  assert.equal(release.version, version);
  assert.equal(release.code, code);
  assert.equal(release.releaseId, releaseId);
  assert.equal(release.apk.version, version);
  assert.equal(release.apk.versionCode, code);
  assert.equal(release.apk.versionedPath, `/downloads/reussite-offline-${code}.apk`);

  // v80.1 — aucune empreinte codée en dur dans l’interface : un APK ne peut pas
  // contenir sa propre empreinte (la recopier change le fichier, donc le hash).
  // L’interface lit l’empreinte publiée à l’exécution ; seules les pages
  // statiques servies par le site peuvent l’afficher.
  for (const file of ['src/components/ApkDownloadPanel.tsx', 'src/screens/InstallAppScreen.tsx']) {
    const source = readFileSync(join(ROOT, file), 'utf8');
    assert.doesNotMatch(source, /[0-9a-f]{64}/, `${file} ne doit pas coder d’empreinte SHA-256 en dur`);
  }
  const panel = readFileSync(join(ROOT, 'src/components/ApkDownloadPanel.tsx'), 'utf8');
  assert.ok(panel.includes('EMBEDDED_RELEASE?.version'), 'APK_VERSION dérivée du manifeste compilé');
  assert.ok(panel.includes('expectedSha256: publishedSha ?? null'), 'empreinte de transfert = empreinte publiée');

  // La page d’installation publie la même empreinte, et le fichier existe.
  const install = readFileSync(join(ROOT, 'public/install.html'), 'utf8');
  assert.ok(install.includes(release.apk.sha256), 'empreinte de /install');
  // La page d’installation affiche aussi la taille réelle du fichier publié
  // (« 3,8 Mo »), pour qu’un téléchargement interrompu se voie tout de suite.
  const sizeLabel = `${(release.apk.bytes / 1_000_000).toFixed(1).replace('.', ',')} Mo`;
  assert.ok(install.includes(sizeLabel), `taille « ${sizeLabel} » absente de /install`);
  const apkPath = join(ROOT, `public/downloads/reussite-offline-${code}.apk`);
  assert.ok(existsSync(apkPath), `APK ${code} présent dans public/downloads`);
  assert.ok(existsSync(join(ROOT, 'public/get/reussite-offline.apk')));
});

/* ————— contenu embarqué : l’APK doit porter la vague du lycée ————— */

/**
 * Défaut mesuré le 22 novembre 2026 : l’APK publié (code 122) avait été assemblé
 * **avant** les 100 000 chapitres du lycée. Un téléphone hors ligne ouvrait donc
 * un catalogue sans les nouveaux chapitres, alors que le site les affichait.
 * Ces contrôles lisent l’archive publiée, sans aucun outil Android.
 */
test('l’APK publié embarque la vague du lycée (v80.16)', async () => {
  const { readZipEntries } = await import('../scripts/verify-apk.mjs');
  const apkPath = join(ROOT, 'public/get/reussite-offline.apk');
  assert.ok(existsSync(apkPath), 'APK publié absent');

  const entries = readZipEntries(readFileSync(apkPath));
  const mainBundles = [...entries.keys()].filter((name) =>
    /^assets\/www\/assets\/index-[^/]+\.js$/.test(name)
  );
  assert.equal(mainBundles.length, 1, 'un seul bundle principal attendu');

  const bundle = entries.get(mainBundles[0])().toString('utf8');
  // Ces libellés n’existent que dans `src/data/lyceeVague/stages.ts` (v80.16).
  for (const stage of ['Prérequis du collège', 'Objectif mention', 'Sujet complet type baccalauréat']) {
    assert.ok(bundle.includes(stage), `étape « ${stage} » absente de l’APK`);
  }
  assert.ok(
    bundle.length > 1_300_000,
    `bundle principal trop petit (${bundle.length} o) : la vague du lycée n’y est pas`
  );
});

test('le fichier publié et sa copie versionnée sont identiques', () => {
  const stable = readFileSync(join(ROOT, 'public/get/reussite-offline.apk'));
  const versioned = readFileSync(join(ROOT, `public/downloads/reussite-offline-${code}.apk`));
  assert.equal(
    createHash('sha256').update(stable).digest('hex'),
    createHash('sha256').update(versioned).digest('hex')
  );
  const release = JSON.parse(readFileSync(join(ROOT, 'app-release.json'), 'utf8'));
  assert.equal(release.apk.bytes, stable.length);
  assert.equal(release.apk.sha256, createHash('sha256').update(stable).digest('hex'));
});

/* ————— contrôles avec les outils Android (poste de build) ————— */

const AAPT2 = join(ROOT, '.cache/android-tools/aapt2');
const hasAndroidTools = existsSync(AAPT2);

/** Sans JDK (runner nu), la relecture de signature est ignorée, pas cassée. */
function javaAvailable() {
  try {
    
    execFileSync('java', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return existsSync(
      '/home/user/.local/lib/python3.11/site-packages/jdk4py/java-runtime/bin/java'
    );
  }
}

test('l’APK signé est conforme (version Android, fichiers, signature)', { skip: !hasAndroidTools || !javaAvailable() }, async () => {
  const { verifyApk } = await import('../scripts/verify-apk.mjs');
  const result = verifyApk();
  assert.equal(
    result.ok,
    true,
    `APK refusé :\n${result.failures.map((failure) => `  • ${failure}`).join('\n')}`
  );
  assert.equal(result.report.versionCode, code);
  assert.equal(result.report.versionName, version);
  assert.match(String(result.report.signature), /v2/);
  assert.ok(result.report.webFiles > 50, 'la copie hors ligne doit rester embarquée');
});
