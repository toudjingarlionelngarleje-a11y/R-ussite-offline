/**
 * v80.20 — plus de catalogue sur la première page.
 *
 * L’écran de démarrage (`#boot-splash`, `index.html`) affichait un paragraphe
 * de catalogue : « Ouverture de ton espace — 250 matières, 115 examens,
 * 250 000 chapitres (dont 100 000 au lycée, Seconde → Terminale) et
 * 9 570 annales sont déjà dans ton appareil · lecture par l’IA disponible. »
 * Ces compteurs n’apprennent rien à l’élève qui ouvre l’application ; ils
 * donnaient l’impression d’une fiche commerciale au lieu d’un simple temps de
 * préparation. La page de connexion (`AuthScreen`) et le bandeau d’accueil
 * (`WelcomeScreen`) portaient les mêmes compteurs.
 *
 * Ce test verrouille la sobriété de la première page, et garde tout le reste
 * de l’écran de démarrage (logo, titre, barre de progression, phrase
 * d’attente, bloc de téléchargement).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

/** Retire les commentaires : ils peuvent citer le texte fautif sans l’afficher. */
function stripComments(source) {
  return source
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/^\s*\/\/.*$/gm, ' ');
}

const html = read('index.html');
const splash = (() => {
  const start = html.indexOf('id="boot-splash"');
  assert.ok(start > 0, 'l’écran de démarrage #boot-splash doit exister');
  const end = html.indexOf('boot.js', start) > 0 ? html.indexOf('<script', start) : html.length;
  return stripComments(html.slice(start, end > start ? end : html.length));
})();

const authScreen = stripComments(read('src/screens/AuthScreen.tsx'));
const welcomeScreen = stripComments(read('src/screens/WelcomeScreen.tsx'));

test('l’écran de démarrage ne publie plus le catalogue chiffré', () => {
  for (const banned of [
    '250 matières',
    '115 examens',
    '250 000 chapitres',
    '100 000 au lycée',
    '9 570 annales',
  ]) {
    assert.ok(
      !splash.includes(banned),
      `la première page ne doit plus afficher « ${banned} »`
    );
  }
  assert.doesNotMatch(
    splash,
    /\b\d[\d\s\u00a0.]{2,}\s*(matières?|examens?|chapitres?|annales?|cours|fiches)\b/i,
    'aucun compteur de contenu sur la première page'
  );
});

test('l’écran de démarrage reste complet et sobre', () => {
  assert.ok(splash.includes('boot-splash'), 'conteneur #boot-splash conservé');
  assert.ok(/<h1[^>]*>\s*Nova Éducation\s*<\/h1>/.test(splash), 'titre conservé');
  assert.ok(splash.includes('boot-bar'), 'barre de progression conservée');
  assert.ok(splash.includes('boot-splash-hint'), 'phrase d’attente conservée');
  assert.ok(splash.includes('boot-download'), 'bloc de téléchargement conservé');
  assert.ok(
    splash.includes('Première ouverture : quelques secondes de préparation.'),
    'le message d’attente reste explicite'
  );
  assert.match(
    splash,
    /Ouverture de ton espace/,
    'la phrase d’ouverture reste présente, sans catalogue'
  );
});

test('l’écran de connexion n’affiche plus le nombre de matières et de chapitres', () => {
  assert.ok(
    !/SUBJECTS\.length|CHAPTERS\.length/.test(authScreen),
    'AuthScreen ne compte plus les matières ni les chapitres'
  );
  assert.ok(
    authScreen.includes('Ton espace d’apprentissage, même hors connexion'),
    'le sous-titre reste une phrase utile'
  );
});

test('la page d’accueil ne sert plus de vitrine chiffrée', () => {
  assert.ok(
    !/SUBJECTS\.length|CHAPTERS\.length|COURSES\.length/.test(welcomeScreen),
    'le bandeau d’accueil ne compte plus les contenus'
  );
  assert.ok(
    !/\{EXAMS\.length\}\s*examens/.test(welcomeScreen),
    'la pastille « examens » est retirée'
  );
  assert.ok(
    welcomeScreen.includes('Tout le programme dans l’appareil, accessible hors connexion'),
    'le bandeau dit l’essentiel : hors connexion'
  );
});

test('la page d’installation du site décrit l’application sans compteurs', () => {
  const install = stripComments(read('public/install.html'));
  for (const banned of ['250 matières', '115 examens', '250 000 chapitres', '9 570 annales']) {
    assert.ok(!install.includes(banned), `« ${banned} » ne doit plus s’afficher sur /install`);
  }
  assert.ok(
    install.includes('Le programme complet déjà dans l’appareil, accessible hors connexion'),
    'la page d’installation garde une phrase utile'
  );
});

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
