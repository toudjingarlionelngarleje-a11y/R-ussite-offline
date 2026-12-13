/**
 * v80.2 — L’application installée ne doit jamais proposer de se télécharger
 * elle-même.
 *
 * Défaut mesuré dans l’APK : `display-mode: standalone` n’existe pas dans une
 * WebView, donc `isStandaloneMode()` répondait « pas installée ». Conséquence
 * visible : une bannière « Installer l’application » et un panneau « Télécharger
 * l’APK » **dans l’application déjà installée**. Le téléchargement, servi par le
 * serveur local de l’APK, renvoyait `index.html` → « Le serveur a renvoyé une
 * page HTML au lieu de l’APK ».
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const dir = mkdtempSync(join(tmpdir(), 'installed-app-'));
const entry = join(dir, 'entry.ts');
writeFileSync(
  entry,
  `export { isInstalledApp, isLocalBundle } from '${join(ROOT, 'src/lib/offlineAccess.ts')}';\n` +
    `export { shouldShowInstallBanner } from '${join(ROOT, 'src/lib/pwaInstall.ts')}';\n`
);
const bundle = join(dir, 'bundle.mjs');
execFileSync(join(ROOT, 'node_modules/.bin/esbuild'), [
  entry,
  '--bundle',
  '--platform=node',
  '--format=esm',
  '--outfile=' + bundle,
  '--log-level=warning',
]);
const { isInstalledApp, isLocalBundle, shouldShowInstallBanner } = await import(bundle);

/** Faux `window` minimal, comme dans le WebView de l’APK. */
function withWindow(location, extras = {}) {
  const previous = globalThis.window;
  globalThis.window = {
    location,
    navigator: { userAgent: 'Android', ...(extras.navigator ?? {}) },
    matchMedia: extras.matchMedia ?? (() => ({ matches: false })),
  };
  return () => {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  };
}

test('l’APK (serveur local) est reconnu comme application installée', () => {
  const restore = withWindow({ protocol: 'http:', hostname: '127.0.0.1', origin: 'http://127.0.0.1:47821' });
  try {
    assert.equal(isLocalBundle(), true);
    assert.equal(isInstalledApp(), true);
  } finally {
    restore();
  }
});

test('un fichier local (ancien WebView) est reconnu comme installé', () => {
  const restore = withWindow({ protocol: 'file:', hostname: '', origin: 'null' });
  try {
    assert.equal(isInstalledApp(), true);
  } finally {
    restore();
  }
});

test('une PWA en mode autonome est reconnue comme installée', () => {
  const restore = withWindow(
    { protocol: 'https:', hostname: 'reussite-offline.vercel.app', origin: 'https://reussite-offline.vercel.app' },
    { matchMedia: () => ({ matches: true }) }
  );
  try {
    assert.equal(isInstalledApp(), true);
  } finally {
    restore();
  }
});

test('le site ouvert dans un navigateur n’est pas « installé »', () => {
  const restore = withWindow({
    protocol: 'https:',
    hostname: 'reussite-offline.vercel.app',
    origin: 'https://reussite-offline.vercel.app',
  });
  try {
    assert.equal(isLocalBundle(), false);
    assert.equal(isInstalledApp(), false);
    // … et la bannière d’installation reste légitime sur Android.
    assert.equal(shouldShowInstallBanner({ platform: 'android', installed: false }), true);
  } finally {
    restore();
  }
});

test('la bannière d’installation est masquée quand l’application est installée', () => {
  const restore = withWindow({ protocol: 'http:', hostname: '127.0.0.1', origin: 'http://127.0.0.1:47821' });
  try {
    assert.equal(
      shouldShowInstallBanner({ platform: 'android', installed: isInstalledApp() }),
      false,
      'dans l’APK, aucune bannière ne doit inviter à télécharger l’APK'
    );
  } finally {
    restore();
  }
});

test('le panneau de téléchargement ne s’affiche pas dans l’application installée', async () => {
  // Contrôle de branchement : le panneau doit sortir tôt quand l’application
  // est déjà installée, et la page d’accueil masquer sa carte de téléchargement.
  const { readFileSync } = await import('node:fs');
  const panel = readFileSync(join(ROOT, 'src/components/ApkDownloadPanel.tsx'), 'utf8');
  assert.match(panel, /if \(isInstalledApp\(\)\)/, 'sortie anticipée du panneau');
  assert.match(panel, /data-testid="apk-panel-installed"/, 'panneau « déjà installé »');
  const banner = readFileSync(join(ROOT, 'src/components/MobileDownloadBanner.tsx'), 'utf8');
  assert.match(banner, /isStandaloneMode\(\) \|\| isInstalledApp\(\)/, 'bannière silencieuse dans l’APK');
  const welcome = readFileSync(join(ROOT, 'src/screens/WelcomeScreen.tsx'), 'utf8');
  assert.match(welcome, /isInstalledApp\(\) \? 'hidden' : ''/, 'carte de téléchargement masquée dans l’APK');
});

test('le serveur local de l’APK ne renvoie plus de HTML à la place d’un fichier', async () => {
  const { readFileSync } = await import('node:fs');
  const server = readFileSync(
    join(ROOT, 'android/app/src/main/java/com/reussiteoffline/app/LocalAssetServer.java'),
    'utf8'
  );
  assert.match(server, /boolean hasFileExtension\(String path\)/, 'détection des chemins de fichier');
  assert.match(server, /if \(hasFileExtension\(path\)\) \{/, 'refus du repli SPA pour un fichier');
  assert.match(server, /send\(socket, 404, mime/, 'réponse 404 explicite');
});
