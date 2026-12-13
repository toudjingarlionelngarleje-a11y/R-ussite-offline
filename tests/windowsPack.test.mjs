/**
 * v79.6 — Pack Windows : archive valide, déterministe, et empreintes alignées.
 *
 * Trois garanties, mesurées et non déclarées :
 *   1. l’archive committée est un vrai ZIP (signatures, CRC, entrées lisibles) ;
 *   2. elle est **reproductible** : relancer le script redonne exactement les
 *      mêmes octets, donc la même empreinte SHA-256 ;
 *   3. l’empreinte publiée dans le manifeste, dans le panneau de l’application
 *      et dans le fichier `.sha256` est la même, et la taille annoncée existe.
 *
 * Plus les fonctions de détection Windows (`isWindows`, `defaultInstallTab`),
 * pures et sans DOM.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { transformSync } from 'esbuild';

const ROOT = new URL('..', import.meta.url).pathname;
const ZIP_PATH = `${ROOT}public/downloads/nova-education-windows.zip`;
const SHA_PATH = `${ZIP_PATH}.sha256`;
const MANIFEST_PATH = `${ROOT}app-release.json`;

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Lecture minimale du répertoire central d’un ZIP « stored ». */
function readZipEntries(buffer) {
  const eocd = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.notEqual(eocd, -1, 'fin du répertoire central introuvable');
  const count = buffer.readUInt16LE(eocd + 10);
  let pointer = buffer.readUInt32LE(eocd + 16);
  const entries = [];

  for (let index = 0; index < count; index += 1) {
    assert.equal(buffer.readUInt32LE(pointer), 0x02014b50, `entrée ${index} : signature invalide`);
    const compression = buffer.readUInt16LE(pointer + 10);
    const crc = buffer.readUInt32LE(pointer + 16);
    const size = buffer.readUInt32LE(pointer + 20);
    const nameLength = buffer.readUInt16LE(pointer + 28);
    const extraLength = buffer.readUInt16LE(pointer + 30);
    const commentLength = buffer.readUInt16LE(pointer + 32);
    const localOffset = buffer.readUInt32LE(pointer + 42);
    const name = buffer.toString('utf8', pointer + 46, pointer + 46 + nameLength);

    assert.equal(compression, 0, `${name} devrait être stocké sans compression`);
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    const data = buffer.subarray(start, start + size);
    assert.equal(crc32(data), crc, `CRC invalide pour ${name}`);

    entries.push({ name, size, data: data.toString('utf8') });
    pointer += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

const zip = readFileSync(ZIP_PATH);
const sha256 = createHash('sha256').update(zip).digest('hex');

test('le pack Windows est une archive lisible, sans exécutable', () => {
  const entries = readZipEntries(zip);
  assert.equal(entries.length, 3);
  const names = entries.map((entry) => entry.name).sort();
  assert.deepEqual(names, ['LISEZ-MOI.txt', 'Nova Éducation.cmd', 'Nova Éducation.url']);

  for (const entry of entries) {
    assert.ok(entry.size > 0, `${entry.name} est vide`);
    assert.ok(!/\.(exe|msi|bat|ps1|dll|scr)$/i.test(entry.name), `${entry.name} ne devrait pas être exécutable`);
  }
});

test('le lanceur ouvre l’application en mode fenêtre, avec repli navigateur', () => {
  const launcher = readZipEntries(zip).find((entry) => entry.name === 'Nova Éducation.cmd').data;
  assert.match(launcher, /msedge\.exe/);
  assert.match(launcher, /chrome\.exe/);
  assert.match(launcher, /--app=/);
  assert.match(launcher, /reussite-offline\.vercel\.app/);
  // Le repli final ne doit jamais laisser l’utilisateur devant une fenêtre vide.
  assert.match(launcher, /start "" "%URL%"/);

  const shortcut = readZipEntries(zip).find((entry) => entry.name === 'Nova Éducation.url').data;
  assert.match(shortcut, /^\[InternetShortcut\]/);
  assert.match(shortcut, /URL=https:\/\/reussite-offline\.vercel\.app/);

  const readme = readZipEntries(zip).find((entry) => entry.name === 'LISEZ-MOI.txt').data;
  assert.match(readme, /menu Démarrer/);
  assert.match(readme, /aucun exécutable/i);
});

test('le pack est reproductible : mêmes octets, même empreinte', () => {
  execFileSync(process.execPath, [`${ROOT}scripts/build-windows-package.mjs`], { cwd: ROOT });
  const rebuilt = readFileSync(ZIP_PATH);
  assert.equal(createHash('sha256').update(rebuilt).digest('hex'), sha256);
});

test('l’empreinte publiée est unique : fichier, manifeste, panneau', () => {
  const published = readFileSync(SHA_PATH, 'utf8').trim().split(/\s+/)[0];
  assert.equal(published, sha256);

  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
  assert.equal(manifest.windows.sha256, sha256);
  assert.equal(manifest.windows.bytes, zip.length);
  assert.equal(manifest.windows.path, '/downloads/nova-education-windows.zip');

  const panel = readFileSync(`${ROOT}src/components/WindowsDownloadPanel.tsx`, 'utf8');
  assert.ok(panel.includes(sha256), 'l’empreinte du panneau doit être celle du fichier');
  assert.ok(panel.includes(`/downloads/nova-education-windows.zip`));

  const installPage = readFileSync(`${ROOT}public/install.html`, 'utf8');
  assert.ok(installPage.includes(sha256), 'la page /install doit publier la même empreinte');
  assert.ok(installPage.includes('/downloads/nova-education-windows.zip'));
});

test('la page /install ne publie pas une empreinte APK périmée', () => {
  const installPage = readFileSync(`${ROOT}public/install.html`, 'utf8');
  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
  assert.ok(installPage.includes(manifest.apk.sha256), 'l’empreinte APK affichée doit être celle du manifeste');
  assert.ok(!/__WIN_SHA__|__APK_SHA__/.test(installPage), 'aucun gabarit non rempli ne doit rester');
});

test('les liens publiés mènent à une page qui existe', () => {
  // v79.7 — `/install` tombait dans la règle SPA et affichait l’écran de connexion.
  const vercel = JSON.parse(readFileSync(`${ROOT}vercel.json`, 'utf8'));
  const redirect = (vercel.redirects || []).find((rule) => rule.source === '/install');
  assert.ok(redirect, 'une redirection /install → /install.html doit exister');
  assert.equal(redirect.destination, '/install.html');

  // Le mode d’emploi du pack ne doit pas citer une adresse qui n’existe pas.
  const readme = readZipEntries(zip).find((entry) => entry.name === 'LISEZ-MOI.txt').data;
  assert.ok(!/vercel\.app\/install(?!\.html)/.test(readme), 'le pack ne doit pas publier /install nu');
  assert.match(readme, /vercel\.app\/telecharger/);

  // La route /telecharger, elle, existe vraiment dans l’application.
  const context = readFileSync(`${ROOT}src/context/AppContext.tsx`, 'utf8');
  assert.match(context, /\^\\\/telecharger/);
});

test('la page d’installation est bien un fichier du build', () => {
  assert.ok(existsSync(`${ROOT}public/install.html`));
  const page = readFileSync(`${ROOT}public/install.html`, 'utf8');
  // Aucun gabarit non rempli, et les deux téléchargements présents.
  assert.ok(!page.includes('{{') && !page.includes('__'));
  assert.ok(page.includes('href="/get/reussite-offline.apk"'));
  assert.ok(page.includes('href="/downloads/nova-education-windows.zip"'));
});

/* ————— détection Windows (fonctions pures) ————— */

const source = readFileSync(`${ROOT}src/lib/pwaInstall.ts`, 'utf8');
const { code } = transformSync(source, { loader: 'ts', format: 'esm', target: 'es2022' });
const { isWindows, defaultInstallTab, detectInstallPlatform, installPlatformLabel } = await import(
  'data:text/javascript,' + encodeURIComponent(code)
);

const UA_WINDOWS_EDGE =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';
const UA_WINDOWS_CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const UA_ANDROID =
  'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const UA_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const UA_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';

test('isWindows reconnaît un PC Windows et écarte les mobiles', () => {
  assert.equal(isWindows(UA_WINDOWS_EDGE), true);
  assert.equal(isWindows(UA_WINDOWS_CHROME), true);
  assert.equal(isWindows(UA_ANDROID), false);
  assert.equal(isWindows(UA_IPHONE), false);
  assert.equal(isWindows(UA_MAC), false);
  assert.equal(isWindows(''), false);
  // Un UA Android peut mentionner « Windows » : le mobile reste prioritaire.
  assert.equal(isWindows(`${UA_ANDROID} Windows NT 10.0`), false);
});

test('le volet ouvert par défaut suit la plateforme', () => {
  assert.equal(defaultInstallTab('android', UA_ANDROID), 'apk');
  assert.equal(defaultInstallTab('desktop', UA_WINDOWS_EDGE), 'windows');
  assert.equal(defaultInstallTab('desktop', UA_MAC), 'pwa');
  assert.equal(defaultInstallTab('ios', UA_IPHONE), 'pwa');
  assert.equal(defaultInstallTab('other', UA_IPHONE), 'pwa');
  // Compatibilité : l’appel historique à un seul argument ne casse pas.
  assert.equal(defaultInstallTab('android'), 'apk');
});

test('le libellé de la fenêtre nomme Windows', () => {
  assert.equal(installPlatformLabel('desktop', UA_WINDOWS_EDGE), 'PC Windows');
  assert.equal(installPlatformLabel('desktop', UA_MAC), 'Ordinateur');
  assert.equal(installPlatformLabel('android', UA_ANDROID), 'Android');
  assert.equal(installPlatformLabel('ios', UA_IPHONE), 'iPhone / iPad');
});

test('la détection de plateforme existante n’est pas cassée', () => {
  assert.equal(detectInstallPlatform(UA_ANDROID), 'android');
  assert.equal(detectInstallPlatform(UA_IPHONE), 'ios');
  assert.equal(detectInstallPlatform(UA_WINDOWS_EDGE), 'desktop');
  assert.ok(existsSync(ZIP_PATH));
});
