/**
 * v80.25 — « Oui oui » : le Quiz se souvient de la dernière matière, du
 * chapitre, du mode et du nombre de questions ; et il propose d'abord les
 * chapitres de la classe de l'élève.
 *
 * Ce que ces tests verrouillent :
 *
 * 1. `splitChaptersByClass` place les chapitres de la classe de l'élève en
 *    tête, sans en perdre un seul et sans changer l'ordre interne ;
 * 2. `restoreQuizChoice` valide la mémoire enregistrée (matière supprimée,
 *    chapitre disparu, nombre de questions incohérent) au lieu de casser
 *    l'écran ;
 * 3. la mémoire est bien rangée dans `AppState` (et non dans le composant) :
 *    elle survit donc à la fermeture et suit le compte ;
 * 4. l'écran restaure, affiche un rappel et propose « Choisir autre chose » ;
 * 5. le garde-fou de `startPractice` lit une valeur **synchrone** : choisir une
 *    matière dans le Quiz lance bien la session dans le même geste (régression
 *    corrigée : le refus « Télécharge … une fois avec la connexion » revenait).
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

async function loadHelper() {
  const dir = mkdtempSync(join(tmpdir(), 'quiz-memo-'));
  const entry = join(dir, 'entry.ts');
  writeFileSync(entry, `export * from ${JSON.stringify(join(root, 'src/lib/practicePicker'))};\n`);
  const bundle = join(dir, 'bundle.mjs');
  execFileSync(
    join(root, 'node_modules/.bin/esbuild'),
    [entry, '--bundle', '--platform=node', '--format=esm', `--outfile=${bundle}`, '--log-level=error'],
    { cwd: root, stdio: 'pipe' }
  );
  return import(pathToFileURL(bundle).href);
}

const { splitChaptersByClass, restoreQuizChoice } = await loadHelper();

/* ————— 1. chapitres de la classe d’abord ————— */

const CHAPTERS = [
  { id: 'c1', title: 'Sixième : fractions', classLevel: '6e' },
  { id: 'c2', title: 'Terminale : dérivées', classLevel: 'terminale' },
  { id: 'c3', title: 'Terminale : intégrales', classLevel: 'terminale' },
  { id: 'c4', title: 'Master : recherche opérationnelle', classLevel: 'master' },
];

test('les chapitres de la classe de l’élève passent devant', () => {
  const { ownClass, otherClasses } = splitChaptersByClass(CHAPTERS, 'terminale');
  assert.deepEqual(ownClass.map((c) => c.id), ['c2', 'c3']);
  assert.deepEqual(otherClasses.map((c) => c.id), ['c1', 'c4']);
});

test('aucun chapitre n’est perdu ni dupliqué par le découpage', () => {
  const { ownClass, otherClasses } = splitChaptersByClass(CHAPTERS, 'terminale');
  assert.equal(ownClass.length + otherClasses.length, CHAPTERS.length);
  assert.deepEqual(
    [...ownClass, ...otherClasses].map((c) => c.id).sort(),
    CHAPTERS.map((c) => c.id).sort()
  );
});

test('l’ordre interne de chaque groupe est celui du catalogue', () => {
  const many = Array.from({ length: 50 }, (_, i) => ({
    id: `k${i}`,
    title: `Chapitre ${i}`,
    classLevel: i % 2 === 0 ? 'terminale' : '6e',
  }));
  const { ownClass } = splitChaptersByClass(many, 'terminale');
  assert.deepEqual(ownClass.map((c) => c.id), many.filter((c) => c.classLevel === 'terminale').map((c) => c.id));
});

test('sans classe connue, tout reste dans « autres classes »', () => {
  const { ownClass, otherClasses } = splitChaptersByClass(CHAPTERS, null);
  assert.deepEqual(ownClass, []);
  assert.equal(otherClasses.length, CHAPTERS.length);
  const unknown = splitChaptersByClass(CHAPTERS, 'seconde');
  assert.deepEqual(unknown.ownClass, []);
  assert.equal(unknown.otherClasses.length, 4);
});

/* ————— 2. restauration validée ————— */

const SUBJECT_IDS = ['maths', 'physique'];
const CHAPTER_IDS = ['ch-1', 'ch-2'];

test('une mémoire valide est restaurée telle quelle', () => {
  const choice = restoreQuizChoice(
    { subjectId: 'maths', chapterId: 'ch-2', mode: 'libre', questionCount: 10, difficulty: 'moyen' },
    SUBJECT_IDS,
    CHAPTER_IDS
  );
  assert.deepEqual(choice, {
    subjectId: 'maths',
    chapterId: 'ch-2',
    mode: 'libre',
    questionCount: 10,
    difficulty: 'moyen',
    // v80.26 — l'absence du réglage vaut « pas d'enchaînement ».
    autoChain: false,
  });
});

test('une matière disparue annule la reprise au lieu de casser l’écran', () => {
  assert.equal(
    restoreQuizChoice({ subjectId: 'matiere-supprimee', chapterId: 'ch-1' }, SUBJECT_IDS, CHAPTER_IDS),
    null
  );
  assert.equal(restoreQuizChoice(null, SUBJECT_IDS, CHAPTER_IDS), null);
  assert.equal(restoreQuizChoice(undefined, SUBJECT_IDS, CHAPTER_IDS), null);
});

test('un chapitre disparu retombe sur « tous les chapitres »', () => {
  const choice = restoreQuizChoice({ subjectId: 'maths', chapterId: 'ch-99' }, SUBJECT_IDS, CHAPTER_IDS);
  assert.equal(choice.subjectId, 'maths');
  assert.equal(choice.chapterId, 'all');
});

test('un nombre de questions incohérent retombe sur 5', () => {
  assert.equal(restoreQuizChoice({ subjectId: 'maths', questionCount: 7 }, SUBJECT_IDS, []).questionCount, 5);
  assert.equal(restoreQuizChoice({ subjectId: 'maths', questionCount: 20 }, SUBJECT_IDS, []).questionCount, 20);
});

test('une mémoire partielle reste utilisable', () => {
  const choice = restoreQuizChoice({}, SUBJECT_IDS, []);
  assert.deepEqual(choice, {
    subjectId: 'all',
    chapterId: 'all',
    mode: 'rapide',
    questionCount: 5,
    difficulty: 'all',
    autoChain: false,
  });
});

/* ————— 3. la mémoire vit dans l'état ————— */

test('la mémoire du Quiz est un champ de l’état de l’application', () => {
  const types = stripComments(read('src/types/index.ts'));
  assert.match(types, /export interface QuizLauncherMemory \{/);
  assert.match(types, /lastQuizConfig\?: QuizLauncherMemory \| null;/);
  const context = stripComments(read('src/context/AppContext.tsx'));
  assert.match(context, /lastQuizConfig: null,/);
  assert.match(context, /const rememberQuizConfig = useCallback\(/);
  assert.match(context, /rememberQuizConfig,/);
});

/* ————— 4. l'écran se souvient ————— */

const practice = stripComments(read('src/screens/PracticeScreen.tsx'));

test('l’écran restaure la configuration enregistrée', () => {
  assert.match(practice, /restoreQuizChoice\(/);
  assert.match(practice, /setSelectedSubject\(choice\.subjectId\)/);
  assert.match(practice, /setSelectedChapter\(choice\.chapterId\)/);
  assert.match(practice, /setQuestionCount\(choice\.questionCount as 5 \| 10 \| 20\)/);
  assert.match(practice, /rememberQuizConfig\(\{/);
});

test('un rappel de reprise est affiché, avec « Choisir autre chose »', () => {
  assert.match(practice, /Reprise : \{resumeHint\}/);
  assert.match(practice, /Choisir autre chose/);
  assert.match(practice, /rememberQuizConfig\(null\)/);
});

test('les chapitres de la classe de l’élève sont mis en avant dans la liste', () => {
  assert.match(practice, /splitChaptersByClass\(/);
  assert.match(practice, /mapStudyLevelToClassId\(activeProfile\?\.studyLevel/);
  assert.match(practice, /label=\{`Ta classe/);
  assert.match(practice, /Autres classes \(/);
});

/* ————— 5. régression : lancement dans le même geste ————— */

test('le garde-fou de startPractice lit une valeur synchrone', () => {
  const context = stripComments(read('src/context/AppContext.tsx'));
  assert.match(context, /const downloadedItemsRef = useRef<Record<string, DownloadedItem>>\(\{\}\);/);
  assert.match(context, /downloadedItemsRef\.current = state\.downloadedItems;/);
  assert.match(context, /downloadedItemsRef\.current = \{ \.\.\.downloadedItemsRef\.current, \[key\]: entry \};/);
  assert.match(context, /const downloaded = downloadedItemsRef\.current;/);
  assert.doesNotMatch(context, /!state\.downloadedItems\[`subject:\$\{config\.subjectId\}`\]/);
});
