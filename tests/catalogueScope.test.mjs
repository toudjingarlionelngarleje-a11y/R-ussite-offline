/**
 * v78.9 — périmètre de matières (lot C″).
 *
 * Le périmètre décide de ce qui est **construit** : une matière hors périmètre
 * ne doit produire aucun objet. Ces tests verrouillent la règle la plus
 * importante — sans périmètre, rien ne change — parce que c’est elle qui protège
 * le catalogue complet de l’application.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getSubjectScope,
  isSubjectInScope,
  resetSubjectScope,
  scopeBySubject,
  scopeSubjects,
  setSubjectScope,
} from '../src/data/scope.ts';

const subjects = [{ id: 'maths' }, { id: 'svt' }, { id: 'droit' }];
const items = [
  { id: 'a', subjectId: 'maths' },
  { id: 'b', subjectId: 'svt' },
  { id: 'c', subjectId: 'droit' },
  { id: 'd', subjectId: undefined },
];

test.beforeEach(() => {
  delete process.env.CATALOGUE_SUBJECTS;
  resetSubjectScope();
});

test('sans périmètre, le catalogue est complet', () => {
  assert.equal(getSubjectScope(), null);
  assert.equal(isSubjectInScope('maths'), true);
  assert.equal(isSubjectInScope('inconnue'), true);
  assert.deepEqual(scopeSubjects(subjects), subjects);
  assert.deepEqual(scopeBySubject(items), items);
});

test('un périmètre restreint les matières et leurs contenus', () => {
  setSubjectScope(['maths']);
  assert.deepEqual(scopeSubjects(subjects).map((s) => s.id), ['maths']);
  assert.deepEqual(scopeBySubject(items).map((i) => i.id), ['a', 'd']);
  assert.equal(isSubjectInScope('maths'), true);
  assert.equal(isSubjectInScope('svt'), false);
});

test('un contenu sans matière est conservé (pas de trou silencieux)', () => {
  setSubjectScope(['svt']);
  assert.deepEqual(scopeBySubject(items).map((i) => i.id), ['b', 'd']);
});

test('un périmètre vide rend le catalogue complet', () => {
  setSubjectScope(['maths']);
  setSubjectScope([]);
  assert.equal(getSubjectScope(), null);
  assert.equal(scopeSubjects(subjects).length, 3);
});

test('le périmètre peut venir de l’environnement', () => {
  process.env.CATALOGUE_SUBJECTS = ' droit , maths ';
  resetSubjectScope();
  assert.deepEqual([...getSubjectScope()].sort(), ['droit', 'maths']);
  assert.deepEqual(scopeSubjects(subjects).map((s) => s.id), ['maths', 'droit']);
});

test('une variable d’environnement vide ou en virgules ne restreint rien', () => {
  process.env.CATALOGUE_SUBJECTS = ' , ';
  resetSubjectScope();
  assert.equal(getSubjectScope(), null);
  assert.equal(scopeSubjects(subjects).length, 3);
});

test('annuler le périmètre rend à nouveau tout le catalogue', () => {
  setSubjectScope(['droit']);
  setSubjectScope(null);
  assert.deepEqual(scopeSubjects(subjects).map((s) => s.id), ['maths', 'svt', 'droit']);
});
