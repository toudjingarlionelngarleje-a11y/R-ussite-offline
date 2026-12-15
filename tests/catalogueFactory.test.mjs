/**
 * v79.1 — fabrique de catalogue.
 *
 * `src/data/index.ts` expose désormais `buildCatalogue(subjectIds)` : la même
 * chaîne de onze générateurs, mais constructible à la demande et sur un
 * périmètre de matières. L’application continue d’utiliser le build par défaut
 * (complet), donc rien ne change pour elle — c’est la brique du chargement à la
 * demande (lot C′).
 *
 * Ces tests vérifient la fabrique elle-même, sans navigateur :
 *   • périmètre : `['maths']` ne produit que des objets de maths, 1 000 chapitres ;
 *   • déterminisme : deux constructions du même périmètre sont identiques ;
 *   • indépendance : un build restreint ne modifie pas le catalogue complet.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { buildSync } from 'esbuild';

/** Le catalogue importe `../../types` (import de dossier) : on l’emballe. */
const INDEX = fileURLToPath(new URL('../src/data/index.ts', import.meta.url));
const ENTRY = path.join(os.tmpdir(), `catalogue-factory-${process.pid}.ts`);
fs.writeFileSync(
  ENTRY,
  `export { buildCatalogue } from ${JSON.stringify(INDEX)};
export * from ${JSON.stringify(INDEX)};\n`
);
const bundled = buildSync({
  entryPoints: [ENTRY],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  logLevel: 'error',
});
const BUNDLE = path.join(os.tmpdir(), `catalogue-factory-${process.pid}.mjs`);
fs.writeFileSync(BUNDLE, bundled.outputFiles[0].text);
const catalogue = await import(BUNDLE);

const TABLES = ['CHAPTERS', 'COURSES', 'FICHES', 'QUESTIONS', 'FLASHCARDS', 'ANNALES'];
const digest = (data) => {
  const hasher = createHash('sha256');
  for (const table of TABLES) {
    for (const item of data[table]) hasher.update(`${table}:${item.id}\n`);
  }
  return `${hasher.digest('hex').slice(0, 16)}|${TABLES.map((t) => data[t].length).join(',')}`;
};

test('la fabrique construit une seule matière sur demande', () => {
  const maths = catalogue.buildCatalogue(['maths']);
  assert.equal(maths.SUBJECTS.length, 1);
  assert.equal(maths.SUBJECTS[0].id, 'maths');
  assert.equal(maths.CHAPTERS.length, 1000);
  for (const table of TABLES) {
    for (const item of maths[table]) {
      assert.equal(item.subjectId, 'maths', `${table} contient une autre matière`);
    }
  }
});

test('deux constructions du même périmètre sont identiques', () => {
  const first = digest(catalogue.buildCatalogue(['maths', 'svt']));
  const second = digest(catalogue.buildCatalogue(['maths', 'svt']));
  assert.equal(first, second);
});

/**
 * Le catalogue complet est celui que le module construit à son chargement
 * (build par défaut). On ne le reconstruit jamais : 759 736 objets en double ne
 * tiennent pas dans le tas d’un processus de test.
 */
test('un build restreint ne touche pas le catalogue complet', () => {
  const before = digest(catalogue);
  catalogue.buildCatalogue(['droit']);
  assert.equal(digest(catalogue), before);
});

test('un périmètre intermédiaire est exactement la part du catalogue complet', () => {
  const scoped = catalogue.buildCatalogue(['maths', 'svt']);
  const full = catalogue;
  for (const table of TABLES) {
    const expected = full[table].filter((item) => item.subjectId === 'maths' || item.subjectId === 'svt');
    assert.equal(scoped[table].length, expected.length, `${table} : nombre d’objets`);
    const byId = new Map(scoped[table].map((item) => [item.id, JSON.stringify(item)]));
    for (const item of expected) {
      assert.equal(byId.get(item.id), JSON.stringify(item), `${table} ${item.id} diffère`);
    }
  }
});
/**
 * v79.2 — option A : la déduplication des titres de la vague v44 est ancrée sur
 * la matière. Deux chapitres v44 d’une même matière ne peuvent pas porter le
 * même intitulé (un suffixe « (Matière) » ajouté pour éviter une collision avec
 * une *autre* matière rendrait le contenu dépendant du périmètre chargé).
 */
test('les titres de la vague v44 sont uniques à l’intérieur de chaque matière', () => {
  const seen = new Set();
  for (const chapter of catalogue.CHAPTERS) {
    if (!chapter.id.startsWith('ch-x44-')) continue;
    const key = `${chapter.subjectId}::${chapter.title}`;
    assert.equal(seen.has(key), false, `titre dupliqué : ${key}`);
    seen.add(key);
  }
  assert.ok(seen.size > 60_000, `vague v44 trop petite : ${seen.size}`);
});
