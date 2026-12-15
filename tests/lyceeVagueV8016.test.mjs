/**
 * v80.16 — la vague du lycée : 1 000 chapitres par matière.
 *
 * Demande : « ajoute encore des chapitres, chaque matière doit compter près de
 * 1 000 chapitres, en mettant l’accent sur le lycée ».
 *
 * Ces tests ne lisent pas le code, ils **construisent le catalogue** et
 * vérifient le résultat :
 *   • 250 000 chapitres, exactement 1 000 par matière ;
 *   • les 100 000 chapitres ajoutés sont aux niveaux du lycée ;
 *   • aucun identifiant réutilisé, aucun numéro d’ordre repris ;
 *   • les cours, fiches, QCM et flashcards associés se construisent **à
 *     l’ouverture de la matière**, une seule fois, et se relient au chapitre ;
 *   • rien de l’existant n’a disparu (les 150 000 chapitres de la v80.14 sont
 *     toujours là).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildSync } from 'esbuild';

const INDEX = fileURLToPath(new URL('../src/data/index.ts', import.meta.url));
const ENTRY = path.join(os.tmpdir(), `cohorte-lycee-${process.pid}.ts`);
fs.writeFileSync(ENTRY, `export * from ${JSON.stringify(INDEX)};\n`);
const bundled = buildSync({
  entryPoints: [ENTRY],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  logLevel: 'error',
});
const moduleUrl = `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`;
const catalogue = await import(moduleUrl);

const LYCEE_LEVELS = new Set([
  '2nde',
  '2nde-s',
  '2nde-l',
  '1ere',
  '1ere-s',
  '1ere-l',
  'terminale',
  'terminale-s',
  'terminale-l',
]);

const wave = catalogue.CHAPTERS.filter((ch) => ch.id.startsWith('ch-x80l-'));

test('chaque matière compte exactement 1 000 chapitres', () => {
  const perSubject = new Map();
  for (const ch of catalogue.CHAPTERS) {
    perSubject.set(ch.subjectId, (perSubject.get(ch.subjectId) ?? 0) + 1);
  }
  assert.equal(catalogue.SUBJECTS.length, 250);
  assert.equal(perSubject.size, 250, 'aucune matière ne doit rester sans chapitre');
  const counts = new Set(perSubject.values());
  assert.deepEqual([...counts], [1000], `chapitres par matière : ${[...counts].join(', ')}`);
  assert.equal(catalogue.CHAPTERS.length, 250000);
});

test('la vague ajoute 400 chapitres à chacune des 250 matières', () => {
  assert.equal(wave.length, 100000);
  const perSubject = new Map();
  for (const ch of wave) perSubject.set(ch.subjectId, (perSubject.get(ch.subjectId) ?? 0) + 1);
  assert.equal(perSubject.size, 250);
  assert.deepEqual([...new Set(perSubject.values())], [400]);
});

test('les chapitres ajoutés mettent l’accent sur le lycée', () => {
  const lycee = wave.filter((ch) => LYCEE_LEVELS.has(ch.classLevel ?? ''));
  const share = lycee.length / wave.length;
  assert.ok(share >= 0.85, `part des chapitres de lycée : ${(share * 100).toFixed(1)} %`);

  // Une matière qui propose des niveaux de lycée n’en sort pas : ses 400
  // nouveaux chapitres sont tous au lycée.
  let subjectsWithLycee = 0;
  for (const subject of catalogue.SUBJECTS) {
    const offered = catalogue.getSubjectClassLevels(subject.id);
    const proposesLycee = offered.some((level) => LYCEE_LEVELS.has(level));
    const subjectWave = wave.filter((ch) => ch.subjectId === subject.id);
    if (!proposesLycee) {
      // Matière de licence ou professionnelle sans niveau de lycée : la vague
      // garde ses propres niveaux, aucun chapitre n’est créé hors programme.
      assert.ok(
        subjectWave.every((ch) => offered.includes(ch.classLevel)),
        `${subject.id} : niveau créé hors des niveaux de la matière`
      );
      continue;
    }
    subjectsWithLycee += 1;
    const horsLycee = subjectWave.filter((ch) => !LYCEE_LEVELS.has(ch.classLevel ?? ''));
    assert.equal(
      horsLycee.length,
      0,
      `${subject.id} : ${horsLycee.length} chapitre(s) ajouté(s) hors lycée`
    );
  }
  assert.ok(subjectsWithLycee >= 200, `matières avec niveau de lycée : ${subjectsWithLycee}`);
});

test('aucun identifiant de chapitre n’est réutilisé', () => {
  const ids = new Set(catalogue.CHAPTERS.map((ch) => ch.id));
  assert.equal(ids.size, catalogue.CHAPTERS.length);
});

test('les nouveaux chapitres sont numérotés après les anciens', () => {
  const maxOrder = new Map();
  for (const ch of catalogue.CHAPTERS) {
    if (ch.id.startsWith('ch-x80l-')) continue;
    maxOrder.set(ch.subjectId, Math.max(maxOrder.get(ch.subjectId) ?? 0, ch.order));
  }
  for (const ch of wave) {
    assert.ok(
      ch.order > (maxOrder.get(ch.subjectId) ?? 0),
      `${ch.id} réutilise le numéro ${ch.order} de ${ch.subjectId}`
    );
  }
});

test('aucun chapitre de la v80.14 n’a disparu', () => {
  assert.equal(catalogue.CHAPTERS.length - wave.length, 150000);
  const anciens = catalogue.CHAPTERS.filter((ch) => !ch.id.startsWith('ch-x80l-'));
  assert.equal(anciens.length, 150000);
  assert.ok(anciens.every((ch) => ch.courseId && ch.ficheId));
});

test('les contenus d’une matière se construisent à l’ouverture, une seule fois', () => {
  const subjectId = 'maths';
  const avant = {
    courses: catalogue.COURSES.length,
    fiches: catalogue.FICHES.length,
    questions: catalogue.QUESTIONS.length,
    flashcards: catalogue.FLASHCARDS.length,
    annales: catalogue.ANNALES.length,
  };

  assert.equal(catalogue.lyceeCompanionsReady(subjectId), false);
  assert.equal(catalogue.COURSES.some((crs) => crs.id.startsWith('crs-x80l-')), false);

  const built = catalogue.ensureLyceeCompanions(subjectId);
  assert.equal(built, 400);
  assert.equal(catalogue.lyceeCompanionsReady(subjectId), true);
  assert.equal(catalogue.COURSES.length, avant.courses + 400);
  assert.equal(catalogue.FICHES.length, avant.fiches + 400);
  assert.equal(catalogue.QUESTIONS.length, avant.questions + 400);
  assert.equal(catalogue.FLASHCARDS.length, avant.flashcards + 400);
  assert.equal(catalogue.ANNALES.length, avant.annales + 2);

  // Deuxième appel : rien n’est dupliqué.
  assert.equal(catalogue.ensureLyceeCompanions(subjectId), 0);
  assert.equal(catalogue.COURSES.length, avant.courses + 400);
});

test('chaque chapitre ajouté est relié à son cours, sa fiche, son QCM et sa flashcard', () => {
  const subjectId = 'physique';
  catalogue.ensureLyceeCompanions(subjectId);
  const chapitres = wave.filter((ch) => ch.subjectId === subjectId);
  assert.equal(chapitres.length, 400);

  const courseById = new Map(catalogue.COURSES.map((crs) => [crs.id, crs]));
  const ficheById = new Map(catalogue.FICHES.map((fiche) => [fiche.id, fiche]));
  const questionsByChapter = new Map();
  for (const q of catalogue.QUESTIONS) questionsByChapter.set(q.chapterId, (questionsByChapter.get(q.chapterId) ?? 0) + 1);
  const cardsByChapter = new Map();
  for (const card of catalogue.FLASHCARDS) cardsByChapter.set(card.chapterId, (cardsByChapter.get(card.chapterId) ?? 0) + 1);

  for (const ch of chapitres) {
    const course = courseById.get(ch.courseId);
    const fiche = ficheById.get(ch.ficheId);
    assert.ok(course, `cours manquant pour ${ch.id}`);
    assert.ok(fiche, `fiche manquante pour ${ch.id}`);
    assert.equal(course.chapterId, ch.id);
    assert.equal(fiche.chapterId, ch.id);
    assert.ok(course.sections.length >= 1 && course.sections[0].content.length > 80);
    assert.ok((questionsByChapter.get(ch.id) ?? 0) >= 1, `QCM manquant pour ${ch.id}`);
    assert.ok((cardsByChapter.get(ch.id) ?? 0) >= 1, `flashcard manquante pour ${ch.id}`);
  }
});

test('le coût du démarrage reste mesuré et documenté', () => {
  // Garde-fou de lecture : la vague ne charge au démarrage que les chapitres.
  const coursesX80l = catalogue.COURSES.filter((crs) => crs.id.startsWith('crs-x80l-')).length;
  const subjectsEnsured = catalogue.SUBJECTS.filter((s) => catalogue.lyceeCompanionsReady(s.id)).length;
  assert.equal(coursesX80l, subjectsEnsured * 400);
  assert.equal(catalogue.X80L_VAGUE.chaptersPerSubject, 400);
  assert.equal(catalogue.X80L_VAGUE.chaptersAdded, 100000);
});
