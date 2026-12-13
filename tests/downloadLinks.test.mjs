/**
 * v80.3 — Les adresses de téléchargement doivent suivre la version livrée.
 *
 * Deux chemins étaient figés alors que l’application continuait d’avancer :
 *
 *   • `src/lib/apkTransfer.ts` — `APK_VERSIONED_PATH` pointait sur la v98 :
 *     la deuxième adresse de secours servait un APK deux versions plus ancien,
 *     d’où « empreinte différente de celle publiée » (ou l’installation d’une
 *     version périmée si l’empreinte n’était pas disponible) ;
 *   • `public/install.js` — `reussite-offline-70.apk` : cette adresse ne
 *     correspondait plus à aucun fichier livré.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const appVersion = readFileSync(join(ROOT, 'src/lib/appVersion.ts'), 'utf8');
const code = Number(appVersion.match(/APP_VERSION_CODE = (\d+)/)?.[1]);
const version = appVersion.match(/APP_VERSION = '([^']+)'/)?.[1];
const release = JSON.parse(readFileSync(join(ROOT, 'app-release.json'), 'utf8'));

test('le chemin versionné de l’APK est calculé, pas recopié', () => {
  const source = readFileSync(join(ROOT, 'src/lib/apkTransfer.ts'), 'utf8');
  assert.doesNotMatch(
    source,
    /'\/downloads\/reussite-offline-\d+\.apk'/,
    'aucune version figée dans apkTransfer.ts'
  );
  assert.match(source, /APK_VERSIONED_PATH = `\/downloads\/reussite-offline-\$\{APP_VERSION_CODE\}\.apk`/);
});

test('la page d’installation lit ses adresses dans le manifeste publié', () => {
  const script = readFileSync(join(ROOT, 'public/install.js'), 'utf8');
  assert.doesNotMatch(script, /reussite-offline-\d+\.apk/, 'aucune version figée dans install.js');
  assert.match(script, /fetch\('\/app-release\.json'/, 'le manifeste est consulté');
  assert.match(script, /manifest\.versionedPath/, 'le fichier versionné vient du manifeste');
  assert.match(script, /manifest\.path/, 'le lien stable vient du manifeste');
  assert.match(script, /getElementById\('sha-line'\)/, 'l’empreinte affichée suit le manifeste');
});

test('la page d’installation ne pousse pas à désinstaller sans prévenir', () => {
  const page = readFileSync(join(ROOT, 'public/install.html'), 'utf8');
  assert.match(page, /incomplet/, 'la première hypothèse est un fichier incomplet');
  assert.match(page, /seront perdus/, 'la perte des données locales est annoncée');
  assert.match(page, /id="apk-version-line"/, 'la version publiée est affichée');
});

test('le manifeste, le code et les fichiers publiés sont d’accord', () => {
  assert.equal(release.code, code);
  assert.equal(release.version, version);
  assert.equal(release.apk.versionCode, code);
  assert.equal(release.apk.versionedPath, `/downloads/reussite-offline-${code}.apk`);
  assert.ok(
    existsSync(join(ROOT, `public${release.apk.versionedPath}`)),
    `le fichier ${release.apk.versionedPath} doit exister`
  );
  assert.ok(existsSync(join(ROOT, release.apk.path.replace(/^\//, 'public/'))));
});

test('le miroir GitHub vise la version courante', () => {
  const source = readFileSync(join(ROOT, 'src/lib/apkTransfer.ts'), 'utf8');
  assert.match(source, new RegExp(`@v${version.replace(/\./g, '\\.')}/public/get/reussite-offline\\.apk`));
});
