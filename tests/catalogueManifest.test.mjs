/**
 * v78.3 — l’inventaire du catalogue ne doit pas mentir.
 *
 * `src/data/manifest.json` est produit par `node scripts/data-manifest.mjs` et
 * sert de base au découpage du lot B. Ces tests le confrontent à la réalité
 * publiée : les compteurs du manifeste (matières, chapitres, QCM, flashcards,
 * annales, examens) doivent être **exactement** ceux d’`app-release.json`, sinon
 * la vitrine et le contenu divergent sans que personne ne le voie.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (relative) => fs.readFileSync(new URL(`../${relative}`, import.meta.url).pathname, 'utf8');
const manifest = JSON.parse(read('src/data/manifest.json'));
const release = JSON.parse(read('app-release.json'));

test('le manifeste est versionné et complet', () => {
  assert.equal(manifest.schema, 'catalogue-manifest-1');
  assert.equal(manifest.source, 'src/data/index.ts');
  assert.ok(manifest.families.length >= 45, `${manifest.families.length} familles seulement`);
  assert.ok(manifest.aggregate, 'l’agrégat doit être mesuré');
  assert.deepEqual(
    manifest.families.filter((family) => family.errors.length > 0).map((family) => family.family),
    [],
    'une famille n’a pas pu être mesurée'
  );
});

test('chaque famille déclare son poids et ses matières', () => {
  for (const family of manifest.families) {
    assert.ok(family.modules.length >= 1, `${family.family} sans module`);
    assert.ok(family.exportBytes >= 0, `${family.family} sans poids`);
    assert.ok(Array.isArray(family.subjects), `${family.family} sans liste de matières`);
  }
});

test('les compteurs du manifeste sont ceux publiés dans app-release.json', () => {
  const { arrays } = manifest.aggregate;
  const pairs = [
    ['SUBJECTS', 'subjects'],
    ['CHAPTERS', 'chapters'],
    ['COURSES', 'courses'],
    ['FICHES', 'fiches'],
    ['QUESTIONS', 'questions'],
    ['FLASHCARDS', 'flashcards'],
    ['ANNALES', 'annales'],
    ['EXAMS', 'exams'],
  ];
  for (const [arrayName, releaseKey] of pairs) {
    assert.equal(
      arrays[arrayName],
      release.counts[releaseKey],
      `${arrayName} (${arrays[arrayName]}) ≠ app-release.counts.${releaseKey} (${release.counts[releaseKey]})`
    );
  }
});

test('l’agrégat est bien le point de démarrage coûteux à découper', () => {
  // Garde-fou de cohérence : si l’agrégat devenait soudain petit, c’est que la
  // mesure serait cassée (et le lot B piloté à l’aveugle).
  assert.ok(manifest.aggregate.items > 500_000, `${manifest.aggregate.items} objets mesurés`);
  assert.ok(manifest.aggregate.exportBytes > 4_000_000, `${manifest.aggregate.exportBytes} octets mesurés`);
});

test('la table « matière → familles » du lot C est exploitable', () => {
  // Le lot C chargera, pour chaque matière affichée, uniquement les familles qui
  // la fournissent. Cette table n’a de sens que si elle couvre réellement le
  // catalogue et si les familles transverses sont identifiables (0 matière).
  const covered = new Set();
  for (const family of manifest.families) for (const id of family.subjects) covered.add(id);
  assert.ok(covered.size >= 150, `${covered.size} matières couvertes : table inexploitable`);
  const independent = manifest.families.filter((family) => family.subjectCount === 0);
  assert.ok(independent.length >= 5, `${independent.length} familles transverses seulement`);
});
