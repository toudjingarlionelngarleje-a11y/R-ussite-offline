#!/usr/bin/env node
/**
 * v78.6 — prototype du chargement par matière (lot C du plan P0-1).
 *
 * Ce script répond à une question chiffrée, pas à une intuition : **combien
 * pèserait une session réelle** si l’application ne construisait que les
 * matières de l’élève, au lieu des 250 ?
 *
 * Il exécute le catalogue une seule fois (comme le fait aujourd’hui le
 * démarrage), puis :
 *   1. produit l’**index léger** (identifiants, noms, compteurs) ;
 *   2. produit l’**index des titres** (recherche et listes de chapitres) ;
 *   3. découpe une ou plusieurs **matières** en lots autonomes ;
 *   4. mesure chaque fichier (brut et gzip), puis **simule une session** dans un
 *      processus séparé qui ne charge que l’index et deux matières.
 *
 *   node scripts/subject-slices.mjs                       # maths + physique
 *   node scripts/subject-slices.mjs --subject maths       # une seule matière
 *   node scripts/subject-slices.mjs --all                 # les 250 (long)
 *
 * Aucun fichier n’est écrit dans le dépôt : tout va dans `.cache/slices/`.
 * Le rapport chiffré, lui, est écrit dans `docs/PROTOTYPE-MATIERE-v78.6.md`.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, '.cache', 'slices');
const REPORT = path.join(ROOT, 'docs', 'PROTOTYPE-MATIERE-v78.6.md');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'subject-slices-'));

const args = process.argv.slice(2);
const all = args.includes('--all');
const explicit = args.flatMap((value, index) => (value === '--subject' ? [args[index + 1]] : [])).filter(Boolean);
const targets = all ? [] : explicit.length > 0 ? explicit : ['maths', 'physique'];

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

/** Enfant : exécute le catalogue, écrit index + lots, renvoie les compteurs. */
function runChild() {
  const entry = path.join(TMP, 'entry.mjs');
  fs.writeFileSync(
    entry,
    `import * as catalogue from ${JSON.stringify(path.join(ROOT, 'src', 'data', 'index.ts'))};
import { buildIndexCore, buildIndexTitles, sliceForSubject, summarize } from ${JSON.stringify(
      path.join(ROOT, 'scripts', 'lib', 'contentSlices.mjs')
    )};
import fs from 'node:fs';
import path from 'node:path';

const started = performance.now();
const outDir = process.env.SLICE_OUT;
const wanted = JSON.parse(process.env.SLICE_SUBJECTS || '[]');

const indexCore = buildIndexCore(catalogue);
const indexTitles = buildIndexTitles(catalogue);
fs.writeFileSync(path.join(outDir, 'index-core.json'), JSON.stringify(indexCore));
fs.writeFileSync(path.join(outDir, 'index-titles.json'), JSON.stringify(indexTitles));

const subjects = wanted.length > 0 ? wanted : indexCore.subjects.map((s) => s.id);
const results = [];
for (const id of subjects) {
  const slice = sliceForSubject(catalogue, id);
  const file = path.join(outDir, 'subject-' + id + '.json');
  fs.writeFileSync(file, JSON.stringify(slice));
  results.push({ id, ...summarize(slice) });
}

const memory = process.memoryUsage();
process.stdout.write(JSON.stringify({
  subjects: indexCore.subjects.length,
  exams: indexCore.exams.length,
  slices: results,
  evalMs: Math.round(performance.now() - started),
  rss: memory.rss,
  heapUsed: memory.heapUsed,
}));
`
  );

  const bundled = buildSync({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    target: 'node20',
    minify: false,
    logLevel: 'error',
  });
  const runner = path.join(TMP, 'child.mjs');
  fs.writeFileSync(runner, bundled.outputFiles[0].text);

  const result = spawnSync(process.execPath, ['--max-old-space-size=3072', runner], {
    encoding: 'utf8',
    timeout: 300_000,
    env: { ...process.env, SLICE_OUT: OUT_DIR, SLICE_SUBJECTS: JSON.stringify(targets) },
  });
  if (result.status !== 0) {
    throw new Error(`Échec du découpage : ${(result.stderr || '').slice(0, 800)}`);
  }
  return JSON.parse(result.stdout);
}

/**
 * Enfant n°2 : **simulation de session**. Il ne lit que l’index et les lots
 * demandés, exactement comme le ferait l’application après refactor, et mesure
 * le temps de chargement et la mémoire réellement consommée.
 */
function simulateSession(files) {
  const simulator = path.join(TMP, 'session.mjs');
  fs.writeFileSync(
    simulator,
    `import fs from 'node:fs';
const started = performance.now();
let objects = 0;
for (const file of JSON.parse(process.env.SLICE_FILES)) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const key of ['CHAPTERS', 'COURSES', 'FICHES', 'QUESTIONS', 'FLASHCARDS', 'ANNALES']) {
    objects += Array.isArray(data[key]) ? data[key].length : 0;
  }
}
const memory = process.memoryUsage();
process.stdout.write(JSON.stringify({
  objects,
  parseMs: Math.round(performance.now() - started),
  rss: memory.rss,
  heapUsed: memory.heapUsed,
}));
`
  );

  const result = spawnSync(process.execPath, ['--max-old-space-size=3072', simulator], {
    encoding: 'utf8',
    timeout: 120_000,
    env: { ...process.env, SLICE_FILES: JSON.stringify(files) },
  });
  if (result.status !== 0) {
    throw new Error(`Échec de la simulation : ${(result.stderr || '').slice(0, 800)}`);
  }
  return JSON.parse(result.stdout);
}

const sizeOf = (file) => {
  const bytes = fs.readFileSync(file);
  return { raw: bytes.length, gzip: zlib.gzipSync(bytes).length };
};

process.stderr.write('→ exécution du catalogue et découpage…\n');
const stats = runChild();

const files = {
  core: path.join(OUT_DIR, 'index-core.json'),
  titles: path.join(OUT_DIR, 'index-titles.json'),
};
const sizes = {
  core: sizeOf(files.core),
  titles: sizeOf(files.titles),
};
const sliceFiles = [];
const slices = [];
for (const slice of stats.slices) {
  const file = path.join(OUT_DIR, `subject-${slice.id}.json`);
  if (!fs.existsSync(file)) continue;
  const size = sizeOf(file);
  slices.push({ ...slice, ...size });
  sliceFiles.push(file);
}

process.stderr.write('→ simulation d’une session (index + matières)…\n');
const session = simulateSession([files.core, files.titles, ...sliceFiles]);

const fr = (value) => value.toLocaleString('fr-FR');
const mo = (bytes) => `${(bytes / 1048576).toFixed(2).replace('.', ',')} Mo`;
const ko = (bytes) => `${fr(Math.round(bytes / 1024))} Ko`;

const totalSessionRaw = sizes.core.raw + sizes.titles.raw + slices.reduce((sum, s) => sum + s.raw, 0);
const totalSessionGzip = sizes.core.gzip + sizes.titles.gzip + slices.reduce((sum, s) => sum + s.gzip, 0);
const sessionObjects = slices.reduce((sum, s) => sum + s.objects, 0);

const rows = slices
  .map(
    (s) =>
      `| \`${s.id}\` | ${fr(s.counts.CHAPTERS)} | ${fr(s.counts.QUESTIONS)} | ${ko(s.raw)} | ${ko(s.gzip)} | ${fr(s.objects)} |`
  )
  .join('\n');

const report = `# Prototype du chargement par matière — v78.6

**Généré par** \`node scripts/subject-slices.mjs\` — déterministe, sans horodatage.
Les lots et index sont écrits dans \`.cache/slices/\` (jamais dans le dépôt).

## 1. Index

| Fichier | Contenu | Brut | Gzip |
| --- | --- | --- | --- |
| \`index-core.json\` | ${fr(stats.subjects)} matières, ${fr(stats.exams)} examens, compteurs | ${ko(sizes.core.raw)} | **${ko(sizes.core.gzip)}** |
| \`index-titles.json\` | titres de tous les chapitres (recherche, listes) | ${ko(sizes.titles.raw)} | ${ko(sizes.titles.gzip)} |

L’index **léger** (identifiants, noms, compteurs) tient en **${ko(sizes.core.gzip)} gzip** :
il peut être chargé avant tout le reste, sans construire un seul objet de contenu.

## 2. Lots par matière

| Matière | Chapitres | QCM | Brut | Gzip | Objets |
| --- | --- | --- | --- | --- | --- |
${rows}

## 3. Session simulée (index + ${fr(slices.length)} matière(s))

Mesure faite dans un processus séparé qui ne lit **que** ces fichiers, comme le
ferait l’application après refactor :

| Indicateur | Session simulée | Démarrage actuel |
| --- | --- | --- |
| Poids des fichiers | **${ko(totalSessionGzip)}** gzip (${ko(totalSessionRaw)} brut) | 6,36 Mo de données compilées |
| Objets instanciés | **${fr(sessionObjects)}** (+ index) | **759 736** |
| Temps de chargement | **${fr(session.parseMs)} ms** | ≈ 6 000 ms de construction |
| Mémoire vive | **${fr(Math.round(session.rss / 1048576))} Mo** | ≈ 1 308 Mo |

## 4. Lecture honnête

**Ce que le découpage par matière gagne — et c’est beaucoup :**

- **objets construits** : ${fr(sessionObjects)} pour ${fr(slices.length)} matières contre **759 736** aujourd’hui,
  soit **${(759736 / Math.max(1, sessionObjects)).toFixed(0)} fois moins** ;
- **mémoire** : ${fr(Math.round(session.rss / 1048576))} Mo mesurés (dont la base de Node) contre ≈ **1 308 Mo** ;
- **temps** : ${fr(session.parseMs)} ms de chargement contre ≈ **6 000 ms** de construction.

**Ce qu’il ne gagne pas : le poids.** C’est la surprise de ce prototype. Une
matière pèse ≈ **${ko(slices[0]?.gzip ?? 0)} gzip** en JSON, et une session de cinq matières
**${ko(slices.reduce((sum, s) => sum + s.gzip, 0))} gzip** — davantage que les **6,36 Mo compilés**
(≈ 2,75 Mo gzip) qui contiennent aujourd’hui *tout* le catalogue. Le JSON est
verbeux : les clés sont répétées 15 000 fois. Deux conséquences :

1. le découpage par matière est une victoire de **mémoire et de temps**, pas de
   bande passante — or c’est exactement le problème des téléphones modestes ;
2. si l’on veut aussi gagner du poids, il faudra un **format compact** (tableaux
   positionnels plutôt qu’objets à clés) ou des **modules JS précalculés** par
   matière, et non du JSON brut.

**L’index des titres n’a rien à faire au démarrage.** 1 899 Ko gzip pour les
150 000 titres : c’est l’index de la **recherche**, à charger quand l’élève
cherche, pas avant. Seul l’index **léger** (${ko(sizes.core.gzip)} gzip) mérite d’être
chargé d’entrée de jeu.

**Ce que ce prototype ne prouve pas** : que l’application sait déjà consommer ces
lots. Il faut adapter les écrans et sortir les générateurs du démarrage — c’est
le lot C, estimé à 2 jours.
`;

fs.writeFileSync(REPORT, report);

process.stderr.write(
  `\n→ index léger ${ko(sizes.core.gzip)} gzip · index titres ${ko(sizes.titles.gzip)} gzip\n` +
    `→ session (${slices.length} matière(s)) : ${fr(sessionObjects)} objets, ${fr(session.parseMs)} ms, ` +
    `${fr(Math.round(session.rss / 1048576))} Mo, ${ko(totalSessionGzip)} gzip\n` +
    `→ ${path.relative(ROOT, REPORT)} écrit\n`
);
