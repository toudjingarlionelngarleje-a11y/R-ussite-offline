/**
 * v79.0 — exercices de couverture : ancrage stable.
 *
 * Le lot C″ a remplacé, dans `buildMissingChapterExercises`, l’index global du
 * chapitre par son ordre dans sa matière. Ces tests verrouillent les deux
 * propriétés qui rendent le changement acceptable :
 *
 *   1. la bonne réponse reste la bonne réponse (`options[correctIndex]`) ;
 *   2. la question produite ne dépend ni de la position du chapitre dans le
 *      tableau reçu, ni de la présence des autres matières.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { fileURLToPath } from 'node:url';

import { buildSync } from 'esbuild';

/**
 * Le moteur importe `../../types` (import de dossier) : Node ne sait pas le
 * résoudre en ESM. On l’emballe avec esbuild, exactement comme le fait le build
 * de production, puis on importe le bundle.
 */
const ENGINE = fileURLToPath(new URL('../src/data/megaExpansion50/engine.ts', import.meta.url));
const ENTRY = path.join(os.tmpdir(), `coverage-engine-${process.pid}.ts`);
fs.writeFileSync(ENTRY, `export { buildMissingChapterExercises } from ${JSON.stringify(ENGINE)};\n`);
const bundled = buildSync({
  entryPoints: [ENTRY],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  logLevel: 'error',
});
const BUNDLE = path.join(os.tmpdir(), `coverage-engine-${process.pid}.mjs`);
fs.writeFileSync(BUNDLE, bundled.outputFiles[0].text);
const { buildMissingChapterExercises } = await import(BUNDLE);

const fiche = (id, subjectId, chapterId, rule) => ({
  id,
  subjectId,
  chapterId,
  title: `Fiche ${chapterId}`,
  subtitle: '',
  sizeKb: 4,
  notionsEssentielles: [`Notion ${chapterId}`],
  definitions: [],
  formules: [{ formule: rule, condition: '' }],
  datesReperes: [],
  methodes: [],
  erreursFrequentes: [`Erreur fréquente ${chapterId}`],
  exemples: [],
  resumeExpress: `Résumé ${chapterId}`,
  tableauComparatif: [],
  autoEvaluation: [],
  classLevel: 'terminale',
  isPremium: false,
});

const chapter = (subjectId, order) => ({
  id: `ch-${subjectId}-${order}`,
  subjectId,
  title: `Chapitre ${order} de ${subjectId}`,
  order,
  summary: `Résumé du chapitre ${order}`,
  estimatedMinutes: 45,
  difficulty: 'moyen',
  courseId: `crs-${subjectId}-${order}`,
  ficheId: `fic-${subjectId}-${order}`,
  classLevel: 'terminale',
  isPremium: false,
});

const mathsChapters = [chapter('maths', 1), chapter('maths', 2), chapter('maths', 3)];
const mathsFiches = [
  fiche('fic-maths-1', 'maths', 'ch-maths-1', 'Règle un'),
  fiche('fic-maths-2', 'maths', 'ch-maths-2', 'Règle deux'),
  fiche('fic-maths-3', 'maths', 'ch-maths-3', 'Règle trois'),
];
const meta = { maths: { name: 'Mathématiques', examIds: ['bac-scientifique'] } };

const build = (chapters, fiches = mathsFiches, existing = [], subjectMeta = meta) =>
  buildMissingChapterExercises(chapters, fiches, existing, subjectMeta);

const rules = new Map([
  ['ch-maths-1', 'Règle un'],
  ['ch-maths-2', 'Règle deux'],
  ['ch-maths-3', 'Règle trois'],
]);

test('la bonne réponse est la règle de la fiche, quelle que soit la rotation', () => {
  const questions = build(mathsChapters);
  assert.equal(questions.length, 3);
  for (const question of questions) {
    assert.equal(question.options.length, 4, `${question.id} doit offrir 4 options`);
    assert.equal(new Set(question.options).size, 4, `${question.id} doit offrir 4 options distinctes`);
    assert.equal(
      question.options[question.correctIndex],
      rules.get(question.chapterId),
      `${question.id} : options[correctIndex] doit être la règle du chapitre`
    );
    assert.ok(question.correctIndex >= 0 && question.correctIndex < 4);
  }
});

test('l’ordre des chapitres dans le tableau ne change pas la question', () => {
  const forward = build(mathsChapters);
  const reversed = build([...mathsChapters].reverse());
  const byId = new Map(forward.map((question) => [question.id, question]));
  assert.equal(reversed.length, forward.length);
  for (const question of reversed) {
    assert.deepEqual(question, byId.get(question.id), `${question.id} ne doit pas dépendre de sa position`);
  }
});

test('la présence d’une autre matière ne change pas la question', () => {
  const alone = build(mathsChapters);
  const foreign = [chapter('svt', 1), chapter('svt', 2)];
  const foreignFiches = [
    fiche('fic-svt-1', 'svt', 'ch-svt-1', 'Règle SVT un'),
    fiche('fic-svt-2', 'svt', 'ch-svt-2', 'Règle SVT deux'),
  ];
  const mixed = build([...foreign, ...mathsChapters], [...foreignFiches, ...mathsFiches], [], {
    ...meta,
    svt: { name: 'SVT', examIds: ['bac-scientifique'] },
  });
  const onlyMaths = mixed.filter((question) => question.subjectId === 'maths');
  const byId = new Map(onlyMaths.map((question) => [question.id, question]));
  assert.equal(onlyMaths.length, alone.length);
  for (const question of alone) {
    assert.deepEqual(byId.get(question.id), question, `${question.id} ne doit pas dépendre de la matière voisine`);
  }
});

test('un chapitre déjà couvert par un QCM ne reçoit pas d’exercice de couverture', () => {
  const questions = build(mathsChapters, mathsFiches, [
    { id: 'q-existant', subjectId: 'maths', chapterId: 'ch-maths-2' },
  ]);
  assert.equal(questions.length, 2);
  assert.equal(questions.some((question) => question.chapterId === 'ch-maths-2'), false);
});

test('les identifiants sont stables et uniques', () => {
  const questions = build(mathsChapters);
  assert.deepEqual(
    questions.map((question) => question.id).sort(),
    ['q-chcov-ch-maths-1', 'q-chcov-ch-maths-2', 'q-chcov-ch-maths-3']
  );
});
