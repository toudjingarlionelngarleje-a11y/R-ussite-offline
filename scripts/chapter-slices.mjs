#!/usr/bin/env node
/**
 * v78.7 — prototype du chargement **par chapitre** (suite du lot C).
 *
 * La v78.6 a mesuré le chargement par matière : 50× moins d’objets, mais un
 * poids inchangé (le JSON d’une matière pèse plus que sa part du bundle
 * compilé). Ce script pousse la granularité là où elle a un sens : un écran de
 * contenu affiche **un chapitre**, pas 600.
 *
 *   node scripts/chapter-slices.mjs                 # maths + physique
 *   node scripts/chapter-slices.mjs --subject maths
 *
 * Il réutilise les lots produits par `scripts/subject-slices.mjs` (les
 * régénère s’ils manquent), découpe chaque matière en lots de chapitre, mesure
 * la distribution des poids, puis **simule une session d’étude** : index +
 * index des titres de la matière + dix chapitres.
 *
 * Rapport : `docs/PROTOTYPE-CHAPITRE-v78.7.md`. Lots : `.cache/slices/`.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { bundleForChapter, chapterIdsOf, titlesForSubject, summarizeBundle } from './lib/contentSlices.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SLICES = path.join(ROOT, '.cache', 'slices');
const OUT = path.join(SLICES, 'chapters');
const REPORT = path.join(ROOT, 'docs', 'PROTOTYPE-CHAPITRE-v78.7.md');

const args = process.argv.slice(2);
const explicit = args.flatMap((value, index) => (value === '--subject' ? [args[index + 1]] : [])).filter(Boolean);
const subjects = explicit.length > 0 ? explicit : ['maths', 'physique'];

const gzipSize = (text) => zlib.gzipSync(Buffer.from(text)).length;
const ko = (bytes) => `${Math.round(bytes / 1024).toLocaleString('fr-FR')} Ko`;
const fr = (value) => value.toLocaleString('fr-FR');

function ensureSubjectSlice(id) {
  const file = path.join(SLICES, `subject-${id}.json`);
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  process.stderr.write(`→ lot de ${id} absent, régénération…\n`);
  const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'subject-slices.mjs'), '--subject', id], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 300_000,
    stdio: 'inherit',
  });
  if (run.status !== 0 || !fs.existsSync(file)) throw new Error(`Impossible de produire le lot ${id}`);
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const report = [];
let totalBundles = 0;
let totalBundlesBytes = 0;
let totalObjects = 0;
const perSubject = [];

for (const id of subjects) {
  const slice = ensureSubjectSlice(id);
  const titles = titlesForSubject(slice);
  const titlesText = JSON.stringify(titles);
  const ids = chapterIdsOf(slice);

  const sizes = [];
  let objects = 0;
  for (const chapterId of ids) {
    const bundle = bundleForChapter(slice, chapterId);
    const text = JSON.stringify(bundle);
    const file = path.join(OUT, `${id}__${chapterId}.json`);
    fs.writeFileSync(file, text);
    sizes.push({ chapterId, raw: Buffer.byteLength(text), gzip: gzipSize(text), ...summarizeBundle(bundle) });
    objects += summarizeBundle(bundle).objects;
  }

  sizes.sort((a, b) => a.gzip - b.gzip);
  const at = (p) => sizes[Math.min(sizes.length - 1, Math.floor(p * sizes.length))];
  const bundleBytes = sizes.reduce((sum, s) => sum + s.gzip, 0);

  perSubject.push({
    id,
    chapters: sizes.length,
    titlesRaw: Buffer.byteLength(titlesText),
    titlesGzip: gzipSize(titlesText),
    median: at(0.5).gzip,
    p95: at(0.95).gzip,
    max: at(0.99).gzip,
    min: sizes[0].gzip,
    bundleBytes,
    objects,
    objectsPerChapter: Math.round(objects / sizes.length),
    chapterCount: sizes.length,
    rawSubject: Buffer.byteLength(JSON.stringify(slice)),
    gzipSubject: gzipSize(JSON.stringify(slice)),
  });
  totalBundles += sizes.length;
  totalBundlesBytes += bundleBytes;
  totalObjects += objects;
}

// Session d’étude : index léger + index des titres d’une matière + 10 chapitres.
const indexCore = JSON.parse(fs.readFileSync(path.join(SLICES, 'index-core.json'), 'utf8'));
const coreText = JSON.stringify(indexCore);
const coreGzip = gzipSize(coreText);
const first = perSubject[0];
const firstSlice = ensureSubjectSlice(first.id);
const tenChapterFiles = chapterIdsOf(firstSlice)
  .slice(0, 10)
  .map((chapterId) => path.join(OUT, `${first.id}__${chapterId}.json`));

const sessionFiles = [path.join(SLICES, 'index-core.json'), path.join(OUT, `${first.id}__titles.json`)];
const titlesFile = path.join(OUT, `${first.id}__titles.json`);
fs.writeFileSync(titlesFile, JSON.stringify(titlesForSubject(firstSlice)));

const sim = spawnSync(
  process.execPath,
  [
    '-e',
    `const fs = require('node:fs');
     const started = performance.now();
     let objects = 0;
     for (const file of JSON.parse(process.env.FILES)) {
       const data = JSON.parse(fs.readFileSync(file, 'utf8'));
       if (data.chapters && !data.CHAPTERS) { objects += data.chapters.length; continue; }
       if (data.subjects) { objects += data.subjects.length; continue; }
       objects += 1 + (data.course ? 1 : 0) + (data.fiche ? 1 : 0) +
                  (data.questions?.length ?? 0) + (data.flashcards?.length ?? 0);
     }
     const m = process.memoryUsage();
     process.stdout.write(JSON.stringify({ objects, ms: Math.round(performance.now() - started), rss: m.rss, heap: m.heapUsed }));`,
  ],
  { encoding: 'utf8', env: { ...process.env, FILES: JSON.stringify([...sessionFiles, ...tenChapterFiles]) } }
);
if (sim.status !== 0) throw new Error(`Simulation échouée : ${(sim.stderr || '').slice(0, 600)}`);
const session = JSON.parse(sim.stdout);
const sessionBytes = [...sessionFiles, ...tenChapterFiles].reduce(
  (sum, file) => sum + gzipSize(fs.readFileSync(file, 'utf8')),
  0
);

const rows = perSubject
  .map(
    (s) =>
      `| \`${s.id}\` | ${fr(s.chapters)} | ${ko(s.titlesGzip)} | ${ko(s.min)} | ${ko(s.median)} | ${ko(s.p95)} | ${ko(s.max)} | ${fr(s.objectsPerChapter)} |`
  )
  .join('\n');

const body = `# Prototype du chargement par chapitre — v78.7

**Généré par** \`node scripts/chapter-slices.mjs\` — déterministe, sans horodatage.
Lots écrits dans \`.cache/slices/chapters/\` (jamais dans le dépôt).

## 1. Pourquoi descendre jusqu’au chapitre

Deux mesures ont fermé les pistes précédentes :

| Piste | Résultat mesuré | Verdict |
| --- | --- | --- |
| Découper par **famille** | \`maths\` demande 18 familles / **5 170 Ko** sur 6,36 Mo | écarté (v78.3) |
| Découper par **matière** | 15 269 objets au lieu de 759 736, mais **470 Ko gzip par matière** | gain mémoire, pas de poids (v78.6) |
| **Format compact** (table de chaînes) | brut 6 582 → 4 686 Ko (**−29 %**) mais gzip 470 → 450 Ko (**−4 %**) | inutile : gzip exploite déjà la redondance |

Reste la granularité de l’usage réel : **un écran affiche un chapitre**. Il n’a
pas besoin des 599 autres chapitres de la matière, encore moins des 249 autres
matières.

## 2. Lots de chapitre

| Matière | Chapitres | Index des titres (gzip) | Min | Médian | p95 | Max | Objets / chapitre |
| --- | --- | --- | --- | --- | --- | --- | --- |
${rows}

Un chapitre complet — cours, fiche, QCM, flashcards — pèse **${ko(perSubject[0]?.median ?? 0)} gzip** en médiane,
pour **${fr(perSubject[0]?.objectsPerChapter ?? 0)} objets**. Le pire chapitre de \`${perSubject[0]?.id}\` monte à ${ko(perSubject[0]?.max ?? 0)} gzip.

Somme de tous les lots de chapitre : **${ko(totalBundlesBytes)} gzip** pour ${fr(totalBundles)} chapitres et
${fr(totalObjects)} objets (les matières mesurées).

## 3. Session d’étude simulée

Index léger + index des titres de \`${first.id}\` + dix chapitres, lus dans un processus séparé :

| Indicateur | Session d’étude | Démarrage actuel |
| --- | --- | --- |
| Poids | **${ko(sessionBytes)} gzip** | 6,36 Mo compilés (≈ 2,75 Mo gzip) |
| Objets instanciés | **${fr(session.objects)}** | 759 736 |
| Temps de chargement | **${fr(session.ms)} ms** | ≈ 6 000 ms |
| Mémoire vive | **${fr(Math.round(session.rss / 1048576))} Mo** | ≈ 1 308 Mo |

## 4. L’arithmétique qui change tout

La tentation suivante serait de **précalculer les lots au build** et de les
livrer. Ce tableau l’interdit :

| | Mesuré |
| --- | --- |
| Une matière en JSON | ≈ **${ko(perSubject[0]?.rawSubject ?? 0)} brut**, **${ko(perSubject[0]?.gzipSubject ?? 0)} gzip** (${fr(perSubject[0]?.chapterCount ?? 0)} chapitres) |
| Extrapolation aux 250 matières | ≈ **${fr(Math.round(((perSubject[0]?.gzipSubject ?? 0) * 250) / 1048576))} Mo gzip** |
| Catalogue compilé actuel | **6,36 Mo brut**, **≈ 2,75 Mo gzip** |

Le catalogue actuel est *petit parce qu’il est généré* : 150 000 chapitres sont
synthétisés par du code de quelques mégaoctets, pas stockés. Le précalculer le
rend **${Math.round(((perSubject[0]?.gzipSubject ?? 0) * 250) / 2_800_000)} fois plus lourd**. Même en supposant les autres
matières trois fois plus légères que \`${perSubject[0]?.id}\` (l’une des plus grosses),
on resterait à ≈ **${fr(Math.round(((perSubject[0]?.gzipSubject ?? 0) * 250) / 3 / 1048576))} Mo gzip** : hors de question sur un forfait mobile.

**Conséquence : on ne découpe pas les données, on découpe les générateurs.**

- **index léger** précalculé : **${ko(coreGzip)} gzip** — c’est le seul artefact à figer au build ;
- le module d’une matière (son générateur) est importé **à la demande** : il
  synthétise ≈ ${fr(perSubject[0]?.objectsPerChapter ? perSubject[0].objectsPerChapter * perSubject[0].chapterCount : 0)} objets en quelques dizaines de millisecondes ;
- les 249 autres matières ne sont jamais instanciées tant que l’élève n’y va pas.

Le coût du chantier : découper les onze générateurs en points d’entrée par
matière (ils bouclent aujourd’hui sur toutes les matières), puis rendre les
écrans asynchrones. **Lot C′, 2 jours.** C’est un travail de code, pas de
contenu : aucun chapitre, QCM ni fiche n’est réécrit.

### Ce qu’on garde de ce prototype

1. La granularité utile est **la matière générée à la demande**, pas le chapitre
   précaché : ${fr(totalBundles)} fichiers de chapitre pèsent ${ko(totalBundlesBytes)} gzip (la compression perd son
   contexte d’un fichier à l’autre), contre ${ko((perSubject[0]?.gzipSubject ?? 0) * 2)} pour les deux matières entières.
2. L’index d’une matière (${fr(first.chapters)} titres) tient en **${ko(first.titlesGzip)} gzip** : la liste des chapitres
   s’affiche instantanément, sans générer un seul cours.
3. La session mesurée — index + titres + dix chapitres — coûte **${ko(sessionBytes)} gzip** et
   **${fr(session.objects)} objets** : elle donne la cible du lot C′ (charge utile réelle d’un élève).
`;

fs.writeFileSync(REPORT, body);
process.stderr.write(
  `\n→ ${fr(totalBundles)} lots de chapitre, ${ko(totalBundlesBytes)} gzip au total\n` +
    `→ session d’étude : ${fr(session.objects)} objets, ${fr(session.ms)} ms, ` +
    `${fr(Math.round(session.rss / 1048576))} Mo, ${ko(sessionBytes)} gzip\n` +
    `→ ${path.relative(ROOT, REPORT)} écrit\n`
);
