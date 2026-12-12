/**
 * v78.6 — découpage du catalogue par matière (logique pure).
 *
 * Le prototype `scripts/subject-slices.mjs` s’appuie sur ces fonctions : elles
 * doivent être justes avant qu’on leur confie le chargement réel de
 * l’application (lot C). Testées ici sur un catalogue factice, sans exécuter les
 * 759 736 objets du vrai catalogue.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CONTENT_ARRAYS,
  buildIndexCore,
  buildIndexTitles,
  sliceForSubject,
  summarize,
  chapterIdsOf,
  bundleForChapter,
  titlesForSubject,
  summarizeBundle,
} from '../scripts/lib/contentSlices.mjs';

const catalogue = {
  SUBJECTS: [
    { id: 'maths', name: 'Mathématiques', examIds: ['bac-scientifique'] },
    { id: 'svt', name: 'SVT', examIds: ['bac-scientifique'] },
    { id: 'droit', name: 'Droit', examIds: [] },
  ],
  EXAMS: [
    { id: 'bac-scientifique', name: 'Bac scientifique', subjectIds: ['maths', 'svt'] },
  ],
  CHAPTERS: [
    { id: 'c1', subjectId: 'maths', title: 'Dérivées' },
    { id: 'c2', subjectId: 'maths', title: 'Intégrales' },
    { id: 'c3', subjectId: 'svt', title: 'Cellule' },
    { id: 'c4', subjectId: 'orphelin', title: 'Sans matière' },
  ],
  COURSES: [{ id: 'k1', subjectId: 'maths' }],
  FICHES: [{ id: 'f1', subjectId: 'maths' }, { id: 'f2', subjectId: 'svt' }],
  QUESTIONS: [
    { id: 'q1', subjectId: 'maths' },
    { id: 'q2', subjectId: 'maths' },
    { id: 'q3', subjectId: 'svt' },
  ],
  FLASHCARDS: [{ id: 'fc1', subjectId: 'svt' }],
  ANNALES: [],
};

test('l’index léger porte les compteurs et rien de plus lourd', () => {
  const index = buildIndexCore(catalogue);
  assert.equal(index.schema, 'catalogue-index-1');
  assert.equal(index.subjects.length, 3);
  assert.equal(index.exams.length, 1);

  const maths = index.subjects.find((subject) => subject.id === 'maths');
  assert.deepEqual(maths, {
    id: 'maths',
    name: 'Mathématiques',
    examIds: ['bac-scientifique'],
    chapterCount: 2,
    courseCount: 1,
    ficheCount: 1,
    questionCount: 2,
    flashcardCount: 0,
    annaleCount: 0,
  });

  // Une matière sans contenu reste présente (l’élève doit la voir).
  const droit = index.subjects.find((subject) => subject.id === 'droit');
  assert.equal(droit.chapterCount, 0);

  // Aucun titre dans l’index : c’est ce qui le garde à quelques Ko.
  assert.equal(JSON.stringify(index).includes('Dérivées'), false);
});

test('les contenus d’une matière inconnue ne sont pas inventés', () => {
  const index = buildIndexCore(catalogue);
  assert.equal(index.subjects.some((subject) => subject.id === 'orphelin'), false);
});

test('l’index des titres suit les chapitres, sans perte', () => {
  const titles = buildIndexTitles(catalogue);
  assert.equal(titles.schema, 'catalogue-titles-1');
  assert.equal(titles.chapters.length, catalogue.CHAPTERS.length);
  assert.deepEqual(titles.chapters[0], { s: 'maths', i: 'c1', t: 'Dérivées' });
});

test('un lot par matière ne contient que cette matière', () => {
  const slice = sliceForSubject(catalogue, 'maths');
  assert.equal(slice.schema, 'catalogue-slice-1');
  assert.equal(slice.subject.id, 'maths');
  for (const arrayName of CONTENT_ARRAYS) {
    for (const item of slice[arrayName]) {
      if ('subjectId' in item) assert.equal(item.subjectId, 'maths', `${arrayName} contient une autre matière`);
    }
  }
  assert.equal(slice.CHAPTERS.length, 2);
  assert.equal(slice.FICHES.length, 1);
  assert.equal(slice.FLASHCARDS.length, 0);
});

test('une matière inconnue échoue franchement', () => {
  assert.throws(() => sliceForSubject(catalogue, 'inexistante'), /Matière inconnue/);
});

test('le résumé compte exactement les objets du lot', () => {
  const slice = sliceForSubject(catalogue, 'svt');
  const summary = summarize(slice);
  assert.equal(summary.objects, 1 + 0 + 1 + 1 + 1 + 0);
  assert.deepEqual(summary.counts, {
    CHAPTERS: 1,
    COURSES: 0,
    FICHES: 1,
    QUESTIONS: 1,
    FLASHCARDS: 1,
    ANNALES: 0,
  });
});

test('la somme des lots redonne le catalogue', () => {
  const ids = catalogue.SUBJECTS.map((subject) => subject.id);
  const totals = {};
  for (const id of ids) {
    const summary = summarize(sliceForSubject(catalogue, id));
    for (const [key, value] of Object.entries(summary.counts)) totals[key] = (totals[key] ?? 0) + value;
  }
  // `c4` appartient à une matière inexistante : il n’est dans aucun lot.
  assert.equal(totals.CHAPTERS, 3);
  assert.equal(totals.QUESTIONS, 3);
});

/* ------------------------------------------------------------------ *
 * v78.7 — découpage par chapitre
 * ------------------------------------------------------------------ */

const riche = {
  SUBJECTS: [{ id: 'maths', name: 'Mathématiques', examIds: [] }],
  EXAMS: [],
  CHAPTERS: [
    { id: 'c2', subjectId: 'maths', title: 'Intégrales', order: 2 },
    { id: 'c1', subjectId: 'maths', title: 'Dérivées', order: 1 },
  ],
  COURSES: [
    { id: 'k1', subjectId: 'maths', chapterId: 'c1', title: 'Cours dérivées', sections: [{ title: 'a' }] },
    { id: 'k2', subjectId: 'maths', chapterId: 'c2', title: 'Cours intégrales', sections: [] },
  ],
  FICHES: [{ id: 'f1', subjectId: 'maths', chapterId: 'c1', title: 'Fiche dérivées' }],
  QUESTIONS: [
    { id: 'q1', subjectId: 'maths', chapterId: 'c1' },
    { id: 'q2', subjectId: 'maths', chapterId: 'c1' },
    { id: 'q3', subjectId: 'maths', chapterId: 'c2' },
  ],
  FLASHCARDS: [{ id: 'fc1', subjectId: 'maths', chapterId: 'c1' }],
  ANNALES: [
    { id: 'a1', subjectId: 'maths', chapterIds: ['c1', 'c2'] },
    { id: 'a2', subjectId: 'maths', chapterIds: ['c2'] },
  ],
};

test('les chapitres sortent dans l’ordre du programme', () => {
  assert.deepEqual(chapterIdsOf(sliceForSubject(riche, 'maths')), ['c1', 'c2']);
});

test('un lot de chapitre ne contient que ce chapitre', () => {
  const bundle = bundleForChapter(sliceForSubject(riche, 'maths'), 'c1');
  assert.equal(bundle.schema, 'catalogue-chapter-1');
  assert.equal(bundle.chapter.id, 'c1');
  assert.equal(bundle.course.id, 'k1');
  assert.equal(bundle.fiche.id, 'f1');
  assert.deepEqual(bundle.questions.map((q) => q.id), ['q1', 'q2']);
  assert.deepEqual(bundle.flashcards.map((f) => f.id), ['fc1']);
  // L’annale a1 cite c1 et c2 : elle apparaît dans les deux lots, c’est voulu.
  assert.deepEqual(bundle.annales.map((a) => a.id), ['a1']);
  // Aucun contenu de c2 ne fuit dans le lot de c1.
  assert.equal(JSON.stringify(bundle).includes('Intégrales'), false);
});

test('un chapitre sans fiche ni flashcard reste valide', () => {
  const bundle = bundleForChapter(sliceForSubject(riche, 'maths'), 'c2');
  assert.equal(bundle.fiche, null);
  assert.deepEqual(bundle.flashcards, []);
  assert.equal(bundle.questions.length, 1);
});

test('un chapitre inconnu échoue franchement', () => {
  assert.throws(() => bundleForChapter(sliceForSubject(riche, 'maths'), 'c9'), /Chapitre inconnu/);
});

test('l’index d’une matière porte les titres, sans contenu', () => {
  const titles = titlesForSubject(sliceForSubject(riche, 'maths'));
  assert.equal(titles.schema, 'catalogue-subject-titles-1');
  assert.deepEqual(titles.chapters, [
    { i: 'c1', t: 'Dérivées', o: 1 },
    { i: 'c2', t: 'Intégrales', o: 2 },
  ]);
  assert.equal(JSON.stringify(titles).includes('Cours'), false);
});

test('le résumé d’un lot compte cours, fiche, QCM et flashcards', () => {
  const summary = summarizeBundle(bundleForChapter(sliceForSubject(riche, 'maths'), 'c1'));
  // chapitre + cours + fiche + 2 QCM + 1 flashcard = 6 ; les annales sont
  // comptées à part, car une même annale peut couvrir plusieurs chapitres.
  assert.deepEqual(summary, { objects: 6, questions: 2, flashcards: 1, annales: 1 });
});
