#!/usr/bin/env node
/**
 * v79.0 — vérification de l’ancrage stable des exercices de couverture.
 *
 * Le lot C″ a remplacé, dans `buildMissingChapterExercises`, l’index **global**
 * du chapitre par son **ordre dans sa matière** (option A). Conséquence assumée :
 * les options des QCM de couverture sont redistribuées. Ce script vérifie la
 * seule chose qui compte pédagogiquement — **la bonne réponse reste la bonne
 * réponse** :
 *
 *   pour chaque question `q-chcov-*`, `options[correctIndex]` doit être
 *   exactement la règle de la fiche du chapitre (formule, à défaut notion
 *   essentielle, à défaut résumé du chapitre).
 *
 * Il vérifie aussi la stabilité : la question produite ne doit pas dépendre de la
 * position du chapitre dans le tableau reçu.
 *
 *   node scripts/coverage-invariant.mjs
 *
 * Rapport : `docs/ANCRAGE-QCM-v79.0.md`.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPORT = path.join(ROOT, 'docs', 'ANCRAGE-QCM-v79.0.md');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'coverage-invariant-'));

const entry = path.join(TMP, 'entry.ts');
fs.writeFileSync(
  entry,
  `import * as catalogue from ${JSON.stringify(path.join(ROOT, 'src', 'data', 'index.ts'))};
import { buildMissingChapterExercises } from ${JSON.stringify(
    path.join(ROOT, 'src', 'data', 'megaExpansion50', 'engine.ts')
  )};

const coverage = catalogue.QUESTIONS.filter((q) => q.id.startsWith('q-chcov-'));
const ficheById = new Map(catalogue.FICHES.map((f) => [f.id, f]));
const chapterById = new Map(catalogue.CHAPTERS.map((c) => [c.id, c]));

let verified = 0;
let failures = 0;
const examples: string[] = [];
for (const q of coverage) {
  const fiche = ficheById.get(q.ficheId ?? '');
  const chapter = chapterById.get(q.chapterId ?? '');
  if (!fiche || !chapter) {
    failures += 1;
    if (examples.length < 5) examples.push(q.id + ' : fiche ou chapitre introuvable');
    continue;
  }
  const rule = fiche.formules[0]?.formule ?? fiche.notionsEssentielles[0] ?? chapter.summary;
  const answer = q.options[q.correctIndex];
  if (answer === rule) verified += 1;
  else {
    failures += 1;
    if (examples.length < 5) examples.push(q.id + ' : réponse « ' + String(answer).slice(0, 60) + ' » ≠ règle');
  }
  if (q.options.length !== 4 || new Set(q.options).size !== 4) {
    failures += 1;
    if (examples.length < 5) examples.push(q.id + ' : options non distinctes');
  }
}

/**
 * Stabilité : la question produite ne doit dépendre ni de la position du
 * chapitre dans le tableau reçu, ni de la présence des autres matières.
 * On reconstruit donc la matière deux fois — chapitres mélangés, puis précédés
 * de chapitres étrangers — et l’on compare à la construction de référence.
 */
const subject = 'maths';
const chapters = catalogue.CHAPTERS.filter((ch) => ch.subjectId === subject);
const fiches = catalogue.FICHES.filter((f) => f.subjectId === subject);
const existing = catalogue.QUESTIONS.filter((q) => q.subjectId === subject && !q.id.startsWith('q-chcov-'));
const meta = Object.fromEntries(
  catalogue.SUBJECTS.filter((s) => s.id === subject).map((s) => [s.id, { name: s.name, examIds: s.examIds }])
);
const foreign = catalogue.CHAPTERS.filter((ch) => ch.subjectId !== subject).slice(0, 200);

const reference = buildMissingChapterExercises(chapters, fiches, existing, meta);
const shuffled = buildMissingChapterExercises([...chapters].reverse(), fiches, existing, meta);
const withForeign = buildMissingChapterExercises([...foreign, ...chapters], fiches, existing, meta);

const diff = (a: any[], b: any[]) => {
  if (a.length !== b.length) return Math.abs(a.length - b.length) + a.length;
  const byId = new Map(a.map((q) => [q.id, q]));
  return b.filter((q) => JSON.stringify(byId.get(q.id)) !== JSON.stringify(q)).length;
};

const stability = {
  subject,
  produced: reference.length,
  shuffled: diff(reference, shuffled),
  withForeign: diff(reference, withForeign),
};

process.stdout.write(
  JSON.stringify({
    coverage: coverage.length,
    verified,
    failures,
    examples,
    stability,
  })
);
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

const result = spawnSync(process.execPath, ['--max-old-space-size=3072', runner], {
  encoding: 'utf8',
  timeout: 300_000,
});
if (result.status !== 0) throw new Error(`Échec de la vérification : ${(result.stderr || '').slice(0, 600)}`);
const data = JSON.parse(result.stdout);

const fr = (value) => value.toLocaleString('fr-FR');
const ok = data.failures === 0 && data.stability.shuffled === 0 && data.stability.withForeign === 0;

const report = `# Ancrage stable des QCM de couverture — v79.0

**Généré par** \`node scripts/coverage-invariant.mjs\` — déterministe, sans horodatage.

## Le changement

Dans \`buildMissingChapterExercises\`, l’ancrage est passé de l’**index global** du
chapitre (sa position dans les 150 000 chapitres) à son **ordre dans sa matière**.
Sans cela, une matière générée seule recevait d’autres options que dans le
catalogue complet — ce que la preuve du périmètre (v78.9) avait mesuré : 57 QCM
sur 1 810 divergeaient pour trois matières.

C’est l’option A : **aucune donnée ajoutée**, mais les options des QCM de
couverture sont redistribuées. Ce document vérifie que la pédagogie n’en souffre
pas.

## Résultat

| Contrôle | Mesuré |
| --- | --- |
| Questions de couverture (\`q-chcov-*\`) | **${fr(data.coverage)}** |
| \`options[correctIndex]\` = règle de la fiche | **${fr(data.verified)}** |
| Échecs (réponse fausse, option manquante ou doublon) | **${fr(data.failures)}** |
| Chapitres de la matière mélangés | **${fr(data.stability.shuffled)}** écart sur ${fr(data.stability.produced)} |
| 200 chapitres étrangers ajoutés devant | **${fr(data.stability.withForeign)}** écart sur ${fr(data.stability.produced)} |

${
  ok
    ? `**Toutes les réponses restent justes.** La rotation change l’ordre des options et,
pour une part d’entre elles, le choix des distracteurs ; elle ne change jamais
la règle désignée par \`correctIndex\`. Et la question produite ne dépend plus de
la position du chapitre dans le tableau : inverser l’ordre des entrées ni la présence des autres
matières ne changent rien à la sortie.`
    : `**Échecs détectés** — voir les exemples ci-dessous.`
}

${data.examples.length > 0 ? `Exemples :\n\n${data.examples.map((line) => `- ${line}`).join('\n')}\n` : ''}
## Pourquoi c’est vérifiable

La règle attendue est celle que la génération elle-même place en première option
avant rotation : \`fiche.formules[0]?.formule ?? fiche.notionsEssentielles[0] ??
chapitre.summary\`. La rotation \`deterministicRotate\` déplace cette première option
de \`4 - shift\` positions, et \`correctIndex\` est calculé avec la même formule : la
réponse juste suit mécaniquement. Le contrôle ci-dessus ne fait pas confiance à
cette démonstration — il recompte les ${fr(data.coverage)} questions une par une.
`;

fs.writeFileSync(REPORT, report);
process.stderr.write(
  `\n→ ${fr(data.coverage)} questions de couverture · ${fr(data.verified)} réponses justes · ` +
    `${fr(data.failures)} échec(s) · stabilité ${fr(data.stability.shuffled + data.stability.withForeign)} écart\n` +
    `→ ${path.relative(ROOT, REPORT)} écrit\n`
);
if (!ok) process.exitCode = 1;
