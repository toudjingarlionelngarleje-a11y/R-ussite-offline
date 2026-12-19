/**
 * v80.22 — « Certaines fonctionnalités sont lentes. »
 *
 * Mesures faites sur le catalogue réel (250 000 chapitres, 150 000 cours,
 * 150 000 fiches, 150 145 QCM, 149 075 flashcards) avant correction :
 *
 *   • liste des fiches : 250 `allFiches.filter(...)` par rendu → **≈ 670 ms** ;
 *   • espace Communauté : QCM + annales + fiches par matière → **≈ 2 s** ;
 *   • bibliothèque : compteurs par classe en 17 × 250 000 tests → **≈ 335 ms**
 *     à chaque ouverture, plus les compteurs globaux ;
 *   • lecteur de cours : un `CHAPTERS.find` (≈ 12 ms) par cours de la matière
 *     pour le dossier de données → **≈ 640 ms** ;
 *   • recherche dans les fiches : normalisation de 150 000 textes à chaque
 *     frappe → **≈ 350 ms par caractère saisi**.
 *
 * Ce que ces tests verrouillent :
 *   1. les tables de correspondance donnent **exactement** les mêmes résultats
 *      que les balayages d’origine (aucune perte, aucun doublon) ;
 *   2. elles sont **cachées** (deuxième appel instantané, même instance) ;
 *   3. elles sont **beaucoup plus rapides** que le balayage complet ;
 *   4. les écrans concernés utilisent bien ces index (garde de régression sur
 *      le source : un `filter` sur 150 000 objets ne doit pas revenir dans une
 *      boucle de 250 matières) ;
 *   5. la recherche des fiches est normalisée une fois et amortie.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const stripComments = (source) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

let libPromise = null;

/** Un seul chargement du catalogue pour tout le fichier (≈ 9 s de génération). */
function loadCatalogue() {
  libPromise ??= (async () => {
    const dir = mkdtempSync(join(tmpdir(), 'perf-catalogue-v8022-'));
    const entry = join(dir, 'entry.ts');
    writeFileSync(
      entry,
      `export * from ${JSON.stringify(join(ROOT, 'src/data/index.ts'))};\n` +
        `export * from ${JSON.stringify(join(ROOT, 'src/data/catalogueIndex.ts'))};\n`
    );
    const bundle = join(dir, 'bundle.mjs');
    execFileSync(join(ROOT, 'node_modules/.bin/esbuild'), [
      entry,
      '--bundle',
      '--platform=node',
      '--format=esm',
      '--outfile=' + bundle,
      '--define:import.meta.env={}',
      '--log-level=warning',
    ]);
    return import(bundle);
  })();
  return libPromise;
}

const ms = (fn) => {
  const start = process.hrtime.bigint();
  const value = fn();
  return [Number(process.hrtime.bigint() - start) / 1e6, value];
};

/* ————— 1. exactitude : mêmes chiffres que les balayages d’origine ————— */

test('les compteurs de chapitres par classe sont exacts', async () => {
  const cat = await loadCatalogue();
  const stats = cat.chapterClassStats();
  for (const meta of cat.CLASS_LEVELS) {
    const brute = cat.CHAPTERS.filter((c) =>
      cat.chapterMatchesLevel(c.classLevel, meta.id, c.subjectId)
    ).length;
    assert.equal(stats.byClass.get(meta.id) ?? 0, brute, `classe ${meta.id}`);
  }
  const totalByClass = [...stats.byClass.values()].reduce((a, b) => a + b, 0);
  assert.ok(totalByClass >= cat.CHAPTERS.length, 'chaque chapitre appartient à au moins une classe');
});

test('les compteurs par matière et par classe sont exacts', async () => {
  const cat = await loadCatalogue();
  const stats = cat.chapterClassStats();
  for (const subject of cat.SUBJECTS.slice(0, 12)) {
    for (const meta of cat.CLASS_LEVELS) {
      const brute = cat.CHAPTERS.filter(
        (c) =>
          c.subjectId === subject.id &&
          cat.chapterMatchesLevel(c.classLevel, meta.id, c.subjectId)
      ).length;
      assert.equal(
        stats.bySubjectAndClass.get(`${subject.id}:${meta.id}`) ?? 0,
        brute,
        `${subject.id} / ${meta.id}`
      );
    }
  }
});

test('les compteurs Premium et les listes par matière sont exacts', async () => {
  const cat = await loadCatalogue();
  const stats = cat.chapterClassStats();
  assert.equal(stats.premiumTotal, cat.CHAPTERS.filter((c) => c.isPremium).length);
  assert.equal(stats.freeTotal + stats.premiumTotal, cat.CHAPTERS.length);

  const subjects = cat.chapterSubjects();
  assert.equal(
    [...subjects.values()].reduce((a, b) => a + b, 0),
    cat.CHAPTERS.length,
    'la somme des compteurs doit égaler le catalogue'
  );

  for (const subject of cat.SUBJECTS.slice(0, 3)) {
    const brute = cat.CHAPTERS.filter((c) => c.subjectId === subject.id)
      .slice()
      .sort((a, b) => {
        const orderA = cat.getClassLevelMeta(a.classLevel).order;
        const orderB = cat.getClassLevelMeta(b.classLevel).order;
        if (orderA !== orderB) return orderA - orderB;
        return a.order - b.order;
      })
      .map((c) => c.id);
    assert.deepEqual(
      cat.chaptersOfSubject(subject.id).map((c) => c.id),
      brute,
      `ordre des chapitres de ${subject.id}`
    );
  }
});

test('les regroupements par chapitre et par matière sont exacts', async () => {
  const cat = await loadCatalogue();
  const chapter = cat.CHAPTERS[1234];

  assert.deepEqual(
    cat.questionsOfChapter(chapter.id).map((q) => q.id),
    cat.QUESTIONS.filter((q) => q.chapterId === chapter.id).map((q) => q.id)
  );
  assert.equal(
    cat.coursesOfChapter(chapter.id)[0]?.id,
    cat.COURSES.find((c) => c.chapterId === chapter.id)?.id
  );
  assert.equal(
    cat.fichesOfChapter(chapter.id)[0]?.id,
    cat.FICHES.find((f) => f.chapterId === chapter.id)?.id
  );
  assert.equal(cat.chapterById(chapter.id)?.title, chapter.title);
  assert.equal(cat.ficheById(cat.FICHES[7].id)?.title, cat.FICHES[7].title);
  assert.equal(cat.questionById(cat.QUESTIONS[9].id)?.id, cat.QUESTIONS[9].id);

  // pickById suit l’ordre des identifiants demandés.
  const ids = [cat.FICHES[3].id, cat.FICHES[900].id];
  assert.deepEqual(cat.pickById(cat.FICHES, ids).map((f) => f.id), ids);
});

/* ————— 2. cache : on ne paie qu’une fois ————— */

test('les index sont construits une seule fois', async () => {
  const cat = await loadCatalogue();
  const first = cat.countBySubject(cat.FICHES);
  const again = cat.countBySubject(cat.FICHES);
  assert.equal(first, again, 'même instance de Map pour le même tableau');

  const [, a] = ms(() => cat.chapterClassStats());
  const [cachedMs, b] = ms(() => cat.chapterClassStats());
  assert.equal(a, b, 'statistiques mises en cache');
  assert.ok(cachedMs < 20, `statistiques déjà calculées en ${cachedMs.toFixed(1)} ms`);

  const stats = cat.chapterClassStats();
  assert.equal(stats.byClass.get('6e'), stats.byClass.get('6e'));
});

/* ————— 3. vitesse : le balayage complet ne doit plus être sur le chemin ————— */

test('l’accès par identifiant est sans commune mesure avec le balayage', async () => {
  const cat = await loadCatalogue();
  // Identifiants de la fin du catalogue : un balayage doit aller jusqu’au bout.
  const ids = cat.CHAPTERS.slice(-200).map((c) => c.id);

  const [brute] = ms(() => {
    let found = 0;
    for (const id of ids.slice(0, 20)) if (cat.CHAPTERS.find((c) => c.id === id)) found += 1;
    return found;
  });
  cat.chapterById(ids[0]); // construction de l’index
  const [indexed] = ms(() => {
    let found = 0;
    for (const id of ids) if (cat.chapterById(id)) found += 1;
    return found;
  });

  assert.ok(
    indexed * 5 < brute,
    `index ${indexed.toFixed(1)} ms pour 200 accès contre ${brute.toFixed(1)} ms pour 20 balayages`
  );
});

test('les compteurs par matière évitent 250 balayages', async () => {
  const cat = await loadCatalogue();
  cat.countBySubject(cat.FICHES); // premier calcul
  const [indexed] = ms(() => {
    const counts = cat.countBySubject(cat.FICHES);
    let total = 0;
    for (const subject of cat.SUBJECTS) total += counts.get(subject.id) ?? 0;
    return total;
  });
  const [brute] = ms(() => {
    let total = 0;
    for (const subject of cat.SUBJECTS.slice(0, 40)) total += cat.FICHES.filter((f) => f.subjectId === subject.id).length;
    return total;
  });
  assert.ok(
    indexed < brute,
    `250 compteurs indexés (${indexed.toFixed(1)} ms) contre 40 balayages (${brute.toFixed(1)} ms)`
  );
});

test('la recherche des fiches ne renormalise pas 150 000 textes à chaque frappe', async () => {
  const cat = await loadCatalogue();
  const texts = cat.normalizedTextsOf(cat.FICHES, 'test', cat.ficheSearchText);
  assert.equal(texts.length, cat.FICHES.length);
  assert.equal(texts[0], cat.ficheSearchText(cat.FICHES[0]).toLowerCase());
  const [again] = ms(() => cat.normalizedTextsOf(cat.FICHES, 'test', cat.ficheSearchText));
  assert.ok(again < 5, `texte déjà normalisé en ${again.toFixed(1)} ms`);
});

/* ————— 4. les écrans utilisent bien les index ————— */

test('aucun écran ne filtre 150 000 objets pour chaque matière', () => {
  const screens = [
    'src/screens/FicheViewerScreen.tsx',
    'src/screens/DashboardScreen.tsx',
    'src/screens/CommunityAdminScreen.tsx',
    'src/screens/LibraryScreen.tsx',
  ];
  for (const file of screens) {
    const code = stripComments(read(file));
    assert.doesNotMatch(
      code,
      /SUBJECTS\.map\([\s\S]{0,400}?(allFiches|allQuestions|ANNALES)\.filter\(/,
      `${file} : un balayage du catalogue dans une boucle de matières`
    );
  }
});

test('la recherche des fiches est indexée et amortie', () => {
  const code = stripComments(read('src/screens/FicheViewerScreen.tsx'));
  assert.match(code, /normalizedTextsOf\(allFiches/);
  assert.match(code, /setSearchApplied\(searchTerm\), 180/);
  assert.match(code, /useMemo\(/);
  assert.doesNotMatch(code, /`\$\{f\.title\}[\s\S]{0,80}\.toLowerCase\(\)/);
});

test('la bibliothèque et le lecteur de cours passent par l’index', () => {
  const library = stripComments(read('src/screens/LibraryScreen.tsx'));
  assert.match(library, /chapterClassStats\(\)/);
  assert.match(library, /chapterSubjects\(\)/);
  assert.match(library, /chaptersOfSubject\(selectedSubject\.id\)/);
  assert.doesNotMatch(library, /for \(const cl of CLASS_LEVELS\) \{\s*for \(const ch of CHAPTERS\)/);

  const reader = stripComments(read('src/screens/CourseReaderScreen.tsx'));
  assert.match(reader, /chapterById\(/);
  assert.doesNotMatch(reader, /CHAPTERS\.find\(/);
});

test('favoris, annales et professeur n’ont plus de balayage inutile', () => {
  const favorites = stripComments(read('src/screens/FavoritesNotesScreen.tsx'));
  assert.match(favorites, /pickById\(allFiches/);
  assert.doesNotMatch(favorites, /allFiches\.filter\(\(f\) => state\.favorites/);

  const annales = stripComments(read('src/screens/AnnalesScreen.tsx'));
  assert.match(annales, /questionById\(id\)/);
  assert.match(annales, /annaleById\(annaleId\)/);

  const teacher = stripComments(read('src/screens/TeacherScreen.tsx'));
  assert.doesNotMatch(teacher, /CHAPTERS\.find\(/);
  assert.match(teacher, /chaptersOfSubject\(/);
});

/* ————— 5. version ————— */

test('la version publiée accompagne les corrections, sans numéro figé', () => {
  // Contrôle **relatif** : la version, son code, le script de build et le
  // manifeste Android doivent dire la même chose. Un numéro figé casserait à
  // chaque livraison, sans rien prouver de plus.
  const version = read('src/lib/appVersion.ts');
  const versionName = version.match(/APP_VERSION = '(\d+\.\d+)'/)?.[1];
  const versionCode = Number(version.match(/APP_VERSION_CODE = (\d+)/)?.[1]);
  assert.ok(versionName, 'APP_VERSION introuvable');
  assert.ok(Number.isFinite(versionCode), 'APP_VERSION_CODE introuvable');
  assert.equal(version.includes(`APP_RELEASE_ID = 'v${versionName}'`), true);

  const build = read('scripts/build-android-apk.sh');
  assert.equal(build.includes(`VERSION_CODE=${versionCode}`), true, 'code du build désaligné');
  assert.equal(build.includes(`VERSION_NAME="${versionName}"`), true, 'nom du build désaligné');

  const manifest = read('android/app/src/main/AndroidManifest.xml');
  assert.equal(manifest.includes(`android:versionCode="${versionCode}"`), true, 'manifeste désaligné');
  assert.equal(manifest.includes(`android:versionName="${versionName}"`), true, 'manifeste désaligné');

  const release = JSON.parse(read('app-release.json'));
  assert.equal(release.version, versionName, 'app-release.json désaligné');
  assert.equal(release.code, versionCode, 'code d’app-release.json désaligné');
  assert.equal(release.apk.versionCode, versionCode, 'APK annoncé désaligné');
});
