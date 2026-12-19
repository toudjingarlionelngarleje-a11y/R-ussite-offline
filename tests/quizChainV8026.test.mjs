/**
 * v80.26 — « Enchaîne automatiquement. »
 *
 * À la fin d'une session, l'élève repartait de zéro : retour à la
 * configuration, même matière, même chapitre. L'enchaînement prépare la
 * session suivante sur le **chapitre suivant** de la même matière, sans
 * repasser par l'écran de configuration, avec dix secondes pour l'annuler.
 *
 * Ce que ces tests verrouillent :
 *
 * 1. l'ordre de parcours met les chapitres de la classe de l'élève devant ;
 * 2. l'étape suivante est bien le chapitre **d'après**, jamais celui qu'on
 *    vient de faire ;
 * 3. le parcours est circulaire (le dernier chapitre renvoie au premier) ;
 * 4. les questions déjà vues dans la session sont écartées quand c'est possible ;
 * 5. un chapitre sans question est sauté au lieu de bloquer ;
 * 6. l'écran corrige bien le comportement : interrupteur dans le Quiz, mémoire
 *    du réglage, carte d'enchaînement avec compte à rebours et annulation, et
 *    aucun enchaînement pour un examen blanc.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8');
const stripComments = (source) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

async function loadChain() {
  const dir = mkdtempSync(join(tmpdir(), 'quiz-chain-'));
  const entry = join(dir, 'entry.ts');
  writeFileSync(entry, `export * from ${JSON.stringify(join(root, 'src/lib/quizChain'))};\n`);
  const bundle = join(dir, 'bundle.mjs');
  execFileSync(
    join(root, 'node_modules/.bin/esbuild'),
    [entry, '--bundle', '--platform=node', '--format=esm', `--outfile=${bundle}`, '--log-level=error'],
    { cwd: root, stdio: 'pipe' }
  );
  return import(pathToFileURL(bundle).href);
}

const { orderChaptersForLearner, buildChainStep } = await loadChain();

const CHAPTERS = [
  { id: 'six-1', title: 'Sixième : fractions', classLevel: '6e' },
  { id: 'term-1', title: 'Terminale : dérivées', classLevel: 'terminale' },
  { id: 'term-2', title: 'Terminale : intégrales', classLevel: 'terminale' },
  { id: 'master-1', title: 'Master : recherche opérationnelle', classLevel: 'master' },
];

/** Deux questions par chapitre, identifiants déterministes. */
const questionsOf = (chapterId) => [
  { id: `${chapterId}-q1` },
  { id: `${chapterId}-q2` },
  { id: `${chapterId}-q3` },
];

test('l’ordre met les chapitres de la classe de l’élève devant', () => {
  const ordered = orderChaptersForLearner(CHAPTERS, 'terminale');
  assert.deepEqual(ordered.map((c) => c.id), ['term-1', 'term-2', 'six-1', 'master-1']);
  assert.deepEqual(orderChaptersForLearner(CHAPTERS, null).map((c) => c.id), CHAPTERS.map((c) => c.id));
});

test('l’étape suivante est le chapitre d’après, jamais celui qu’on vient de faire', () => {
  const step = buildChainStep({
    chapters: CHAPTERS,
    currentChapterId: 'term-1',
    classLevel: 'terminale',
    questionCount: 2,
    questionsOf,
  });
  assert.equal(step.chapterId, 'term-2');
  assert.equal(step.chapterTitle, 'Terminale : intégrales');
  assert.equal(step.position, 2);
  assert.equal(step.total, 4);
  assert.deepEqual(step.questionIds, ['term-2-q1', 'term-2-q2']);
});

test('sans chapitre courant, l’enchaînement repart du premier chapitre de la classe', () => {
  const step = buildChainStep({
    chapters: CHAPTERS,
    currentChapterId: null,
    classLevel: 'terminale',
    questionCount: 1,
    questionsOf,
  });
  assert.equal(step.chapterId, 'term-1');
  assert.equal(step.position, 1);
});

test('le parcours est circulaire : après le dernier, on revient au premier', () => {
  const step = buildChainStep({
    chapters: CHAPTERS,
    currentChapterId: 'master-1',
    classLevel: 'terminale',
    questionCount: 1,
    questionsOf,
  });
  assert.equal(step.chapterId, 'term-1', 'retour au premier chapitre de la classe');
  assert.equal(step.position, 1);
});

test('les questions déjà vues sont écartées quand c’est possible', () => {
  const step = buildChainStep({
    chapters: CHAPTERS,
    currentChapterId: 'term-1',
    classLevel: 'terminale',
    questionCount: 2,
    seenQuestionIds: ['term-2-q1', 'term-2-q2'],
    questionsOf,
  });
  assert.equal(step.chapterId, 'term-2');
  assert.deepEqual(step.questionIds, ['term-2-q3']);
});

test('si tout a été vu, on repose quand même des questions (pas de blocage)', () => {
  const step = buildChainStep({
    chapters: CHAPTERS,
    currentChapterId: 'term-1',
    classLevel: 'terminale',
    questionCount: 2,
    seenQuestionIds: ['term-2-q1', 'term-2-q2', 'term-2-q3'],
    questionsOf,
  });
  assert.equal(step.chapterId, 'term-2');
  assert.equal(step.questionIds.length, 2);
});

test('un chapitre sans question est sauté', () => {
  const step = buildChainStep({
    chapters: CHAPTERS,
    currentChapterId: 'term-1',
    classLevel: 'terminale',
    questionCount: 1,
    questionsOf: (chapterId) => (chapterId === 'term-2' ? [] : questionsOf(chapterId)),
  });
  assert.equal(step.chapterId, 'six-1', 'on passe au chapitre suivant qui a du contenu');
});

test('rien à enchaîner : matière vide ou chapitres sans question', () => {
  assert.equal(buildChainStep({ chapters: [], questionCount: 5, questionsOf }), null);
  assert.equal(
    buildChainStep({ chapters: CHAPTERS, questionCount: 5, questionsOf: () => [] }),
    null
  );
});

test('le nombre de questions demandé est respecté et borné', () => {
  const step = buildChainStep({
    chapters: CHAPTERS,
    currentChapterId: 'term-1',
    classLevel: 'terminale',
    questionCount: 99,
    questionsOf,
  });
  assert.equal(step.questionIds.length, 3, 'le chapitre n’en compte que trois');
});

/* ————— comportement de l’écran ————— */

const correction = stripComments(read('src/screens/CorrectionScreen.tsx'));
const practice = stripComments(read('src/screens/PracticeScreen.tsx'));

test('le Quiz propose l’interrupteur d’enchaînement et le mémorise', () => {
  assert.match(practice, /Enchaîner automatiquement sur le chapitre suivant/);
  assert.match(practice, /autoChain: next,/);
  assert.match(practice, /setAutoChain\(choice\.autoChain\)/);
});

test('l’écran de correction prépare la session suivante', () => {
  assert.match(correction, /buildChainStep\(\{/);
  assert.match(correction, /chaptersOfSubject\(session\.subjectId\)/);
  assert.match(correction, /title: `Suite — \$\{chainStep\.chapterTitle\}`/);
  assert.match(correction, /Enchaînement — chapitre suivant/);
});

test('l’enchaînement laisse dix secondes pour être annulé', () => {
  assert.match(correction, /useState\(10\)/);
  assert.match(correction, /Démarrage automatique dans \$\{chainSeconds\} s/);
  assert.match(correction, /Arrêter là/);
  assert.match(correction, /Continuer maintenant/);
});

test('un examen blanc n’enchaîne jamais tout seul', () => {
  assert.match(correction, /session\.mode === 'examen_blanc' \|\| session\.mode === 'erreurs'/);
  assert.match(correction, /chainMemory\?\.autoChain !== true/);
});

test('les questions Réussite Plus ne sont pas glissées dans une session gratuite', () => {
  assert.match(correction, /premiumUnlocked \|\| !question\.isPremium/);
});
