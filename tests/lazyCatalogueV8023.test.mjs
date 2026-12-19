/**
 * v80.23 — construction à la demande du catalogue.
 *
 * Mesure de départ (node, bundle de production) : 7,5 s pour charger le module
 * de données, dont 4,5 s de ramasse-miettes. Les cours (150 000 objets, chacun
 * avec ses sections recopiées) étaient construits **avant le premier écran**,
 * alors qu'aucun écran d'ouverture ne les affiche.
 *
 * Ce que ces tests verrouillent :
 *
 * 1. `lazyArray` se comporte comme un tableau normal (`Array.isArray`, `length`,
 *    `map`, `filter`, `for…of`, indiçage) ;
 * 2. la construction n'a lieu qu'au **premier accès**, et une seule fois ;
 * 3. un `push` fait avant la construction (contenus de lycée ajoutés à
 *    l'ouverture d'une matière) n'est ni perdu ni dupliqué, et il ne force pas
 *    la construction ;
 * 4. le module de données déclare bien `COURSES` en tableau différé, et ne le
 *    touche pas pendant son évaluation ;
 * 5. les deux tables d'identifiants de chapitres sont des `Map`, pas des objets
 *    à 250 000 clés.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

async function loadLazyArray() {
  const dir = mkdtempSync(join(tmpdir(), 'lazy-'));
  const entry = join(dir, 'entry.ts');
  writeFileSync(entry, `export * from ${JSON.stringify(join(root, 'src/data/lazyArray'))};\n`);
  const bundle = join(dir, 'bundle.mjs');
  execFileSync(
    join(root, 'node_modules/.bin/esbuild'),
    [entry, '--bundle', '--platform=node', '--format=esm', `--outfile=${bundle}`, '--log-level=error'],
    { cwd: root, stdio: 'pipe' }
  );
  return import(pathToFileURL(bundle).href);
}

const { lazyArray, isLazyMaterialized, LAZY_ARRAY_STATE } = await loadLazyArray();

test("un tableau différé se comporte comme un tableau normal", () => {
  const array = lazyArray(() => [3, 1, 2]);
  assert.equal(Array.isArray(array), true);
  assert.equal(array.length, 3);
  assert.deepEqual([...array], [3, 1, 2]);
  assert.deepEqual(array.map((n) => n * 2), [6, 2, 4]);
  assert.deepEqual(array.filter((n) => n > 1), [3, 2]);
  assert.equal(array[2], 2);
  assert.equal(array.indexOf(1), 1);
  assert.equal(JSON.stringify(array), '[3,1,2]');
  assert.equal(array instanceof Array, true);
});

test("la construction attend le premier accès, puis ne se répète jamais", () => {
  let builds = 0;
  const array = lazyArray(() => {
    builds += 1;
    return ['a', 'b'];
  });
  assert.equal(isLazyMaterialized(array), false);
  assert.equal(builds, 0);
  assert.equal(array.length, 2);
  assert.equal(isLazyMaterialized(array), true);
  assert.deepEqual(array.map((x) => x), ['a', 'b']);
  assert.equal(array[0], 'a');
  assert.equal(builds, 1);
});

test("le symbole d’état ne force pas la construction", () => {
  let builds = 0;
  const array = lazyArray(() => {
    builds += 1;
    return [1];
  });
  assert.equal(array[LAZY_ARRAY_STATE].materialized, false);
  assert.equal(builds, 0);
  array.length;
  assert.equal(array[LAZY_ARRAY_STATE].materialized, true);
});

test("un push avant construction est conservé, dans l’ordre, sans construire", () => {
  let builds = 0;
  const array = lazyArray(() => {
    builds += 1;
    return ['socle'];
  });
  array.push('lycée 1');
  array.push('lycée 2');
  assert.equal(builds, 0, 'le push ne doit pas construire le catalogue');
  assert.equal(isLazyMaterialized(array), false);
  assert.deepEqual([...array], ['socle', 'lycée 1', 'lycée 2']);
  assert.equal(builds, 1);
  array.push('après');
  assert.deepEqual(array.slice(-1), ['après']);
});

test("un push après construction écrit directement", () => {
  const array = lazyArray(() => [1, 2]);
  array.push(3);
  assert.deepEqual([...array], [1, 2, 3]);
  array.push(4);
  assert.deepEqual([...array], [1, 2, 3, 4]);
});

test("les éléments poussés sont vus par map, length et l’indiçage", () => {
  const array = lazyArray(() => ['a']);
  array.push('b');
  assert.equal(array.length, 2);
  assert.equal(array[1], 'b');
  assert.deepEqual(array.map((x) => x.toUpperCase()), ['A', 'B']);
});

test("les affectations et suppressions passent par le tableau construit", () => {
  const array = lazyArray(() => ['x', 'y', 'z']);
  array[1] = 'Y';
  assert.equal(array[1], 'Y');
  delete array[0];
  assert.equal(array.length, 3);
  assert.equal(array[0], undefined);
});

test("COURSES est construit à la demande dans le module de données", () => {
  const source = stripComments(readFileSync(join(root, 'src/data/index.ts'), 'utf8'));
  assert.match(source, /const COURSES = lazyArray<Course>\(\(\) => \[/);
  assert.match(source, /import \{ lazyArray \} from '\.\/lazyArray';/);
});

test("PREMIUM_SCOPE ne construit pas les cours avant qu’on les demande", () => {
  const source = stripComments(readFileSync(join(root, 'src/data/index.ts'), 'utf8'));
  assert.match(source, /get courseCount\(\) \{\s*return COURSES\.filter/);
  assert.doesNotMatch(source, /^\s{2}courseCount: COURSES\.filter/m);
});

test("les tables d’identifiants de chapitres sont des Map", () => {
  const source = stripComments(readFileSync(join(root, 'src/data/index.ts'), 'utf8'));
  assert.match(source, /const CHAPTER_CLASS_MAP = new Map<string, ClassLevelId>\(\)/);
  assert.match(source, /const CHAPTER_SUBJECT_ID = new Map<string, string>\(\)/);
  assert.doesNotMatch(source, /Record<string, ClassLevelId> = Object\.fromEntries/);
  assert.doesNotMatch(source, /CHAPTER_CLASS_MAP\[/);
  assert.doesNotMatch(source, /CHAPTER_SUBJECT_ID\[/);
});

test("les constructions différées ne sont pas défaites par un accès au chargement", () => {
  const dir = mkdtempSync(join(tmpdir(), 'lazy-data-'));
  const entry = join(dir, 'entry.ts');
  writeFileSync(
    entry,
    [
      `import * as data from ${JSON.stringify(join(root, 'src/data/index.ts'))};`,
      `import { isLazyMaterialized } from ${JSON.stringify(join(root, 'src/data/lazyArray'))};`,
      "(globalThis as any).__etat = () => ({",
      "  cours: isLazyMaterialized(data.COURSES),",
      "  subjects: data.SUBJECTS.length,",
      "});",
    ].join('\n')
  );
  const bundle = join(dir, 'bundle.mjs');
  execFileSync(
    join(root, 'node_modules/.bin/esbuild'),
    [entry, '--bundle', '--platform=node', '--format=esm', `--outfile=${bundle}`, '--log-level=error'],
    { cwd: root, stdio: 'pipe' }
  );
  const lines = execFileSync(
    process.execPath,
    ['--input-type=module', '-e', `await import(${JSON.stringify(pathToFileURL(bundle).href)}); console.log(JSON.stringify(globalThis.__etat()));`],
    { cwd: root, encoding: 'utf8' }
  )
    .trim()
    .split('\n');
  const etat = JSON.parse(lines[lines.length - 1]);
  assert.equal(etat.subjects, 250, 'les matières restent construites au chargement');
  assert.equal(etat.cours, false, 'les cours ne doivent pas être construits au chargement');
});
