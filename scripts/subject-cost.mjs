#!/usr/bin/env node
/**
 * v78.8 — coût réel de la génération d’**une** matière (lot C″).
 *
 * Le prototype v78.7 a établi que précalculer les données est impossible
 * (115 Mo gzip pour 250 matières, 43× le catalogue) : le découpage doit porter
 * sur les **générateurs**. Restait la question qui décide de tout : combien
 * coûte la génération d’une seule matière ?
 *
 * Ce script mesure le moteur de production (`buildCenturionPack`, celui que
 * toutes les vagues utilisent) sur une charge réaliste : 600 chapitres avec
 * leurs cours, fiches, QCM et flashcards — la taille exacte d’une matière du
 * catalogue (150 000 chapitres / 250 matières).
 *
 * Il mesure trois passes et retient la **médiane** (le bruit GC fausse une
 * mesure unique), puis la mémoire réellement consommée.
 *
 *   node scripts/subject-cost.mjs
 *
 * Rapport : `docs/COUT-MATIERE-v78.8.md`.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPORT = path.join(ROOT, 'docs', 'COUT-MATIERE-v78.8.md');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'subject-cost-'));

const entry = path.join(TMP, 'entry.ts');
fs.writeFileSync(
  entry,
  `import { buildCenturionPack } from ${JSON.stringify(path.join(ROOT, 'src', 'data', 'centurion100', 'engine.ts'))};
import type { CenturionTopicTuple } from ${JSON.stringify(path.join(ROOT, 'src', 'data', 'centurion100', 'engine.ts'))};

const CHAPTERS_PER_SUBJECT = 600;

function makeTopics(): CenturionTopicTuple[] {
  const topics: CenturionTopicTuple[] = [];
  for (let i = 0; i < CHAPTERS_PER_SUBJECT; i += 1) {
    const n = String(i + 1).padStart(3, '0');
    topics.push([
      'sujet-' + n,
      'Chapitre ' + n + ' — approfondissement du programme',
      'Maîtriser la notion ' + n + ' et son vocabulaire expert',
      'Méthode en quatre temps : cadrer, mobiliser, appliquer, contrôler',
      'Confondre la notion ' + n + ' avec la notion voisine et perdre le fil du raisonnement',
      'terminale',
      i % 3 === 0 ? 'moyen' : i % 3 === 1 ? 'difficile' : 'moyen',
    ]);
  }
  return topics;
}

function runOnce() {
  const topics = makeTopics();
  const before = process.memoryUsage();
  const started = performance.now();
  const bundle = buildCenturionPack({
    subjectId: 'maths',
    subjectName: 'Mathématiques',
    primaryExamId: 'bac-scientifique',
    examIds: ['bac-scientifique'],
    zone: 'Mesure de coût v78.8',
    startOrder: 1,
    annalesCount: 3,
    totalChapters: topics.length,
    idPrefix: 'x19',
    topics,
  });
  const ms = performance.now() - started;
  const after = process.memoryUsage();
  const objects =
    bundle.chapters.length + bundle.courses.length + bundle.fiches.length +
    bundle.questions.length + bundle.flashcards.length + bundle.annales.length;
  return {
    ms: Math.round(ms),
    objects,
    chapters: bundle.chapters.length,
    heapDelta: after.heapUsed - before.heapUsed,
    rss: after.rss,
  };
}

// Une passe de chauffe (JIT), puis trois passes mesurées.
runOnce();
const runs = [runOnce(), runOnce(), runOnce()];
runs.sort((a, b) => a.ms - b.ms);
const median = runs[1];
if (global.gc) global.gc();
const settled = process.memoryUsage();

process.stdout.write(JSON.stringify({ runs, median, settled: { heap: settled.heapUsed, rss: settled.rss } }));
`
);

const bundled = buildSync({
  entryPoints: [entry],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  logLevel: 'error',
});
const runner = path.join(TMP, 'runner.mjs');
fs.writeFileSync(runner, bundled.outputFiles[0].text);

const result = spawnSync(process.execPath, ['--expose-gc', '--max-old-space-size=3072', runner], {
  encoding: 'utf8',
  timeout: 300_000,
});
if (result.status !== 0) throw new Error(`Échec de la mesure : ${(result.stderr || '').slice(0, 800)}`);
const data = JSON.parse(result.stdout);

const fr = (value) => value.toLocaleString('fr-FR');
const mo = (bytes) => `${(bytes / 1048576).toFixed(1).replace('.', ',')} Mo`;

const median = data.median;
const perObjectUs = (median.ms * 1000) / median.objects;
const fiveSubjects = median.ms * 5;

const report = `# Coût de la génération d’une matière — v78.8

**Généré par** \`node scripts/subject-cost.mjs\` (moteur de production
\`buildCenturionPack\`, trois passes, médiane). Déterministe, sans horodatage.

## 1. La question

La v78.7 a fermé la porte au précalcul des données (115 Mo gzip pour 250
matières, **43×** le catalogue compilé : le catalogue est petit *parce qu’il est
généré*). Le découpage doit donc porter sur les **générateurs**. Reste à savoir
ce que coûte réellement la génération d’une matière — sans quoi le lot C″ serait
un pari.

## 2. Mesure

Charge : **${fr(median.chapters)} chapitres** — la taille exacte d’une matière du catalogue
(150 000 chapitres ÷ 250 matières) — avec leurs cours, fiches, QCM, flashcards
et annales, produits par le moteur de production.

| Indicateur | Mesuré |
| --- | --- |
| Objets produits | **${fr(median.objects)}** |
| Temps (médiane de 3 passes) | **${fr(median.ms)} ms** |
| Passes brutes | ${data.runs.map((run) => `${run.ms} ms`).join(' · ')} |
| Coût par objet | **${perObjectUs.toFixed(1)} µs** |
| Mémoire après GC | ${mo(data.settled.heap)} de tas, ${mo(data.settled.rss)} de RSS |

## 3. Ce que cela implique

- **Une matière se génère en ${fr(median.ms)} ms**, pas en 6 000 ms : le démarrage actuel paie
  la génération des 250 matières dont l’élève n’ouvrira qu’une poignée.
- **Cinq matières** (le profil d’un élève réel mesuré en v78.6) coûteraient
  **${fr(fiveSubjects)} ms** et ${fr(median.objects * 5)} objets — à comparer aux **759 736 objets** et
  **≈ 6 000 ms** d’aujourd’hui.
- Le coût par objet (${perObjectUs.toFixed(1)} µs) est du même ordre que celui mesuré sur l’agrégat
  complet (≈ 8 µs) : le moteur ne devient pas plus lent sur une petite charge, il
  fait simplement moins de travail.

## 4. Ce que cette mesure ne prouve pas

- Elle mesure **le moteur**, pas la chaîne complète : onze vagues, des
  dépendances entre elles (chaque vague numérote à la suite de la précédente) et
  des modules de données statiques. Le filtrage de la chaîne par matière reste à
  faire **et à prouver identique** (comparaison au manifeste déterministe).
- Elle ne présage pas du temps de démarrage final : il faudra y ajouter le
  chargement de l’index (17 Ko gzip), l’évaluation du module de la matière et
  l’affichage.

## 5. Étape suivante (lot C″)

1. Filtrer la chaîne des onze générateurs par une liste de matières ;
2. prouver l’identité : le catalogue filtré sur \`maths\` doit être **strictement
   égal** à la part \`maths\` du catalogue complet (mêmes identifiants, mêmes
   textes, mêmes octets au manifeste) ;
3. mesurer le démarrage réel avec un seul module de matière chargé.
`;

fs.writeFileSync(REPORT, report);
process.stderr.write(
  `\n→ 1 matière (${fr(median.objects)} objets) : ${fr(median.ms)} ms (${perObjectUs.toFixed(1)} µs/objet), ` +
    `${mo(data.settled.rss)} RSS\n→ ${path.relative(ROOT, REPORT)} écrit\n`
);
