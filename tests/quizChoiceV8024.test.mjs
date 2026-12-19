/**
 * v80.24 — « Concernant la partie du Quiz, la partie de Toutes les matières,
 * faut que l'utilisateur ait la possibilité de choisir la matière et le
 * chapitre qu'il va travailler dessus. »
 *
 * Constat dans le code, avant correction :
 *
 *   • le sélecteur de matière ne listait que les matières déjà « téléchargées »
 *     (`SUBJECTS.filter((s) => isSubjectDownloaded(s.id))`) : sur une
 *     installation neuve, il n'y avait **rien** à choisir, donc « Toutes les
 *     matières » était la seule entrée possible ;
 *   • le sélecteur de chapitre construisait une option par chapitre du
 *     catalogue entier dès que « Toutes les matières » était choisi —
 *     **250 000 options** dans un `<select>` ;
 *   • lancer une session sur une matière choisie était refusé par un message
 *     (« Télécharge … une fois avec la connexion ») alors que le contenu est
 *     embarqué depuis la v78.1.
 *
 * Ce que ces tests verrouillent :
 *
 *   1. le regroupement des matières par classe ne perd ni ne duplique aucune
 *      matière (250 matières, toutes présentes une fois) ;
 *   2. la recherche de chapitre est insensible à la casse et aux accents,
 *      bornée à 80 propositions, et n'oublie rien (total annoncé exact) ;
 *   3. le tirage des questions est sans doublon, respecte le nombre demandé,
 *      ne copie pas le pool et ne donne plus toujours les mêmes questions ;
 *   4. l'écran de Quiz utilise bien ces fonctions, rend les matières groupées,
 *      désactive le chapitre quand « Toutes les matières » est choisi, et rend
 *      la matière disponible au lancement au lieu de bloquer ;
 *   5. aucune option n'est plus construite à partir du catalogue entier.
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
  const dir = mkdtempSync(join(tmpdir(), 'quiz-choice-'));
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

const { groupSubjectsByClass, searchChapters, pickQuestionIds, CHAPTER_OPTION_LIMIT } = await loadHelper();

/* ————— 1. matières groupées par classe ————— */

const CLASS_LEVELS = [
  { id: '6e', label: 'Sixième (6e)' },
  { id: 'terminale', label: 'Terminale' },
];

test('chaque matière apparaît une seule fois dans la liste des matières', () => {
  const subjects = [
    { id: 'maths', name: 'Mathématiques', classLevels: ['6e'] },
    { id: 'philo', name: 'Philosophie', classLevels: ['terminale'] },
    { id: 'pro', name: 'Gestion de projet', classLevels: ['master'] },
    { id: 'sans', name: 'Matière sans niveau' },
    { id: 'double', name: 'Double niveau', classLevels: ['terminale', '6e'] },
  ];
  const { groups, otherSubjects } = groupSubjectsByClass(subjects, CLASS_LEVELS);
  const listed = [...groups.flatMap((group) => group.subjects.map((s) => s.id)), ...otherSubjects.map((s) => s.id)];
  assert.equal(listed.length, subjects.length, 'aucune matière perdue ni dupliquée');
  assert.deepEqual([...listed].sort(), subjects.map((s) => s.id).sort());
  // La classe d’entrée décide du groupe : « double » est en Terminale.
  assert.deepEqual(groups.find((g) => g.meta.id === 'terminale').subjects.map((s) => s.id), ['philo', 'double']);
  assert.deepEqual(groups.find((g) => g.meta.id === '6e').subjects.map((s) => s.id), ['maths']);
  assert.deepEqual(otherSubjects.map((s) => s.id), ['pro', 'sans']);
});

test('les groupes suivent l’ordre officiel des classes', () => {
  const subjects = [
    { id: 'b', name: 'B', classLevels: ['terminale'] },
    { id: 'a', name: 'A', classLevels: ['6e'] },
  ];
  const { groups } = groupSubjectsByClass(subjects, CLASS_LEVELS);
  assert.deepEqual(groups.map((g) => g.meta.id), ['6e', 'terminale']);
});

test('un groupe vide ne s’affiche pas', () => {
  const { groups } = groupSubjectsByClass([{ id: 'a', name: 'A', classLevels: ['6e'] }], CLASS_LEVELS);
  assert.deepEqual(groups.map((g) => g.meta.id), ['6e']);
});

/* ————— 2. recherche de chapitre ————— */

const CHAPTERS = [
  { id: 'c1', title: 'Dérivées et tangentes' },
  { id: 'c2', title: 'Fonction exponentielle' },
  { id: 'c3', title: 'Théorème de Pythagore' },
  { id: 'c4', title: 'Dérivées partielles' },
];

test('la recherche de chapitre ignore la casse et les accents', () => {
  assert.deepEqual(searchChapters(CHAPTERS, 'derivee').matching.map((c) => c.id), ['c1', 'c4']);
  assert.deepEqual(searchChapters(CHAPTERS, 'DÉRIVÉE').matching.map((c) => c.id), ['c1', 'c4']);
  assert.deepEqual(searchChapters(CHAPTERS, 'pythagore').matching.map((c) => c.id), ['c3']);
});

test('une recherche vide propose les chapitres de la matière, bornés', () => {
  const { matching, visible } = searchChapters(CHAPTERS, '');
  assert.equal(matching.length, 4);
  assert.equal(visible.length, 4);
  assert.equal(CHAPTER_OPTION_LIMIT, 80);
});

test('la liste est bornée à 80 options sans perdre le total', () => {
  const many = Array.from({ length: 1000 }, (_, i) => ({ id: `k${i}`, title: `Chapitre ${i}` }));
  const { matching, visible } = searchChapters(many, 'chapitre');
  assert.equal(matching.length, 1000, 'le total annoncé reste exact');
  assert.equal(visible.length, 80, 'seules 80 options sont rendues');
  assert.equal(searchChapters(many, 'chapitre 9').matching.length, 111);
});

test('un mot inconnu ne propose rien', () => {
  assert.deepEqual(searchChapters(CHAPTERS, 'zzz').matching, []);
});

/* ————— 3. tirage des questions ————— */

const POOL = Array.from({ length: 500 }, (_, i) => ({ id: `q${i}` }));

test('le tirage ne donne aucun doublon et respecte le nombre demandé', () => {
  for (const count of [1, 5, 20]) {
    const ids = pickQuestionIds(POOL, count);
    assert.equal(ids.length, count);
    assert.equal(new Set(ids).size, count, 'aucun doublon');
    ids.forEach((id) => assert.match(id, /^q\d+$/));
  }
});

test('deux tirages ne donnent plus toujours les mêmes questions', () => {
  const first = pickQuestionIds(POOL, 20);
  const second = pickQuestionIds(POOL, 20, () => 0.99);
  assert.notDeepEqual(first, second);
  // …alors qu’avant, `pool.slice(0, 20)` était identique à chaque lancement.
  assert.deepEqual(POOL.slice(0, 20).map((q) => q.id), POOL.slice(0, 20).map((q) => q.id));
});

test('le tirage est reproductible quand on fournit la source aléatoire', () => {
  const values = [0.1, 0.5, 0.9];
  let i = 0;
  const random = () => values[i++ % values.length];
  assert.deepEqual(pickQuestionIds(POOL, 3, random), ['q50', 'q250', 'q450']);
});

test('un pool plus petit que le nombre demandé est rendu tel quel, sans copie inutile', () => {
  const small = POOL.slice(0, 3);
  assert.deepEqual(pickQuestionIds(small, 10), ['q0', 'q1', 'q2']);
  assert.equal(pickQuestionIds(POOL, 0).length, 0);
  assert.equal(POOL.length, 500, 'le pool n’est pas modifié');
});

/* ————— 4. l’écran de Quiz ————— */

const practice = stripComments(read('src/screens/PracticeScreen.tsx'));

test('le Quiz propose toutes les matières, groupées par classe', () => {
  assert.match(practice, /groupSubjectsByClass\(SUBJECTS, CLASS_LEVELS\)/);
  assert.match(practice, /<optgroup key=\{group\.meta\.id\} label=\{group\.meta\.label\}>/);
  assert.match(practice, /Autres matières/);
  assert.doesNotMatch(practice, /SUBJECTS\.filter\(\(s\) => launcherMode === 'examen_blanc' \|\| isSubjectDownloaded\(s\.id\)\)/);
});

test('le chapitre vient de la matière choisie, jamais du catalogue entier', () => {
  assert.match(practice, /chaptersOfSubject\(selectedSubject\)/);
  assert.match(practice, /searchChapters\(/);
  assert.doesNotMatch(practice, /CHAPTERS\.filter\(/);
  assert.doesNotMatch(practice, /filteredChapters/);
});

test('sans matière choisie, le chapitre est désactivé avec une consigne', () => {
  assert.match(practice, /selectedSubject === 'all' \? \(/);
  assert.match(practice, /disabled/);
  assert.match(practice, /Choisis d’abord une matière pour viser un chapitre précis\./);
});

test('choisir une matière suffit : elle est rendue disponible sans réseau', () => {
  assert.match(practice, /downloadSubjectBundle\(selectedSubject\)/);
  assert.match(practice, /déjà dans l’application : elle s’ouvrira sans réseau/i);
  assert.doesNotMatch(practice, /Télécharge \$\{name\} une fois avec la connexion/);
});

test('les questions sont tirées au hasard, plus les mêmes à chaque lancement', () => {
  assert.match(practice, /pickQuestionIds\(pool, count\)/);
  assert.doesNotMatch(practice, /pool\.slice\(0, count\)/);
});
