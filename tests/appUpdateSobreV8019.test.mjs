/**
 * v80.19 — « À chaque nouvelle version n'affiche pas les nouvelles
 * fonctionnalités ou les données qui ont été ajoutées lorsque tu envoies le
 * message de mise à jour. »
 *
 * Capture du 12 décembre 2026, application Android : le dialogue « Mettre à
 * jour » déroulait cinq paragraphes de notes de version (« Les contenus hors
 * ligne sont enfin honorées (v78.1) », « Consentement explicite pour l'IA »,
 * « Base de données : sélection déterministe à la connexion »…) puis la liste
 * des compteurs ajoutés (« 250 000 chapitres, +100 000 »). Un élève qui veut
 * juste installer la mise à jour devait faire défiler un journal technique.
 *
 * Ce que ces tests verrouillent :
 *
 * 1. le dialogue et le bandeau ne reprennent **ni les nouveautés** (highlights),
 *    **ni les données ajoutées** (compteurs `changes`, résumé `summary`) ;
 * 2. il ne reste que ce qui sert à installer : version, taille, garantie que les
 *    comptes et la progression sont conservés ;
 * 3. le libellé d'état ne parle plus de « nouvelles données » ;
 * 4. la taille annoncée est en Mo décimaux, comme la page /install (3,8 Mo et
 *    non 3,6 Mo) ;
 * 5. les notes de version restent publiées (site, `app-release.json`) : elles ne
 *    sont simplement plus poussées dans le message de mise à jour.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');

const stripComments = (source) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const component = read('src/components/AppUpdatePrompt.tsx');
const code = stripComments(component);

test('le dialogue de mise à jour n’affiche plus les nouveautés', () => {
  assert.doesNotMatch(code, /remote\.highlights/);
  assert.doesNotMatch(code, /highlights\.slice/);
  // Aucun rendu de liste de fonctionnalités dans le composant.
  assert.doesNotMatch(code, /map\(\(item\)/);
});

test('le dialogue de mise à jour n’affiche plus les données ajoutées', () => {
  assert.doesNotMatch(code, /app-update-changes/);
  assert.doesNotMatch(code, /state\.changes\.map/);
  assert.doesNotMatch(code, /deltaLabel/);
  assert.doesNotMatch(code, /state\.summary/);
});

test('il ne reste que ce qui sert à installer', () => {
  // Version, taille réelle, garantie de conservation, boutons.
  assert.match(code, /Mise à jour de l’application — \{remote\.releaseId\}/);
  assert.match(code, /formatMegaBytes\(remote\.apk\.bytes\)/);
  assert.match(code, /tes comptes, ta progression et tes réglages sont conservés/);
  assert.match(code, /data-testid="app-update-now"/);
  assert.match(code, /data-testid="app-update-later"/);
  // La promesse « rien n'est perdu » reste, la promesse de contenu disparaît.
  assert.doesNotMatch(code, /tu retrouves immédiatement les nouvelles/i);
  assert.doesNotMatch(code, /Nouvelles fonctions et corrections/i);
  assert.doesNotMatch(code, /Installe cette version pour en profiter/i);
});

test('le bandeau reste sobre et ne résume pas le catalogue', () => {
  assert.match(code, /Mise à jour disponible — \{remote\.releaseId\}/);
  assert.match(code, /Une nouvelle version est disponible : tes comptes et ta progression sont conservés\./);
  assert.doesNotMatch(code, /catalogue a été enrichi/);
  assert.doesNotMatch(code, /Nouvelles données disponibles/);
});

test('la carte « Version des données » ne résume plus les ajouts', () => {
  assert.doesNotMatch(code, /Nouveautés :/);
  // Les versions installée/publiée restent lisibles.
  assert.match(code, /data-testid="data-version-local"/);
  assert.match(code, /data-testid="data-version-remote"/);
});

test('la taille de l’APK est annoncée en Mo décimaux, comme /install', () => {
  const dir = mkdtempSync(join(tmpdir(), 'app-update-v8019-'));
  const entry = join(dir, 'entry.ts');
  writeFileSync(entry, `export * from ${JSON.stringify(join(ROOT, 'src/lib/apkTransfer.ts'))};\n`);
  const bundle = join(dir, 'bundle.mjs');
  execFileSync(join(ROOT, 'node_modules/.bin/esbuild'), [
    entry,
    '--bundle',
    '--platform=node',
    '--format=esm',
    '--outfile=' + bundle,
    '--log-level=warning',
  ]);
  return import(bundle).then(({ formatMegaBytes }) => {
    assert.equal(formatMegaBytes(3_807_566), '3,8 Mo');
    assert.equal(formatMegaBytes(3_799_374), '3,8 Mo');
    assert.equal(formatMegaBytes(12_400_000), '12 Mo');
    assert.equal(formatMegaBytes(0), '—');
    assert.equal(formatMegaBytes(null), '—');
  });
});

test('les notes de version restent publiées, hors du message de mise à jour', () => {
  const release = JSON.parse(read('app-release.json'));
  assert.ok(Array.isArray(release.highlights) && release.highlights.length > 0);
  // Le composant ne les lit plus ; le manifeste les conserve pour le site.
  assert.doesNotMatch(code, /highlights/);
});
