#!/usr/bin/env node
/**
 * v54.0 — Injecte la liste exacte des fichiers produits par Vite dans `dist/sw.js`.
 *
 * Sans cette liste, une PWA fraîchement installée ne pourrait démarrer hors
 * ligne qu’après avoir déjà chargé ses assets une fois. Avec elle, le Service
 * Worker précache tout le build pendant l’installation : l’application
 * s’ouvre sans réseau dès le premier lancement suivant.
 */
import { copyFileSync, readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const DIST = 'dist';
// v66.0 — le manifeste de version publié est copié à la racine du build : c’est
// lui que l’application compare à sa version embarquée pour proposer la mise à jour.
const RELEASE_SOURCE = 'app-release.json';
const SW = join(DIST, 'sw.js');
const MAX_ASSETS = 420; // aligné sur MAX_CACHE_ENTRIES du Service Worker

if (!existsSync(SW)) {
  console.error('inject-sw-precache : dist/sw.js introuvable, build incomplet.');
  process.exit(1);
}

const skipDirs = new Set(['downloads', 'get']); // APK : téléchargement explicite, pas de précache
const skipFiles = new Set(['sw.js']);

if (existsSync(RELEASE_SOURCE)) {
  copyFileSync(RELEASE_SOURCE, join(DIST, 'app-release.json'));
} else {
  console.error('inject-sw-precache : app-release.json introuvable à la racine.');
  process.exit(1);
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (skipDirs.has(entry)) continue;
      walk(full, out);
    } else if (!skipFiles.has(entry)) {
      out.push(full);
    }
  }
  return out;
}

const files = walk(DIST)
  .map((full) => '/' + relative(DIST, full).split(sep).join('/'))
  .sort((a, b) => {
    // index.html et le manifeste d’abord, puis les assets.
    const weight = (path) => (path === '/index.html' ? 0 : path.endsWith('.js') ? 1 : 2);
    return weight(a) - weight(b) || a.localeCompare(b);
  });

const limited = files.slice(0, MAX_ASSETS);
const sw = readFileSync(SW, 'utf8');
const injected = `const BUILD_ASSETS = ${JSON.stringify(limited)};`;
const next = sw.replace('const BUILD_ASSETS = [];', injected);

if (next === sw && !sw.includes(injected)) {
  console.error('inject-sw-precache : marqueur BUILD_ASSETS introuvable.');
  process.exit(1);
}

writeFileSync(SW, next);
console.log(`inject-sw-precache : ${limited.length} fichier(s) précaché(s).`);
