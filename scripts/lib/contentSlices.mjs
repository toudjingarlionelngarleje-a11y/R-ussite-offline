/**
 * v78.6 — découpage du catalogue par matière (prototype du lot C).
 *
 * L’inventaire de la v78.3 a montré que les familles ne se découpent pas
 * utilement : `megaExpansion50` pèse 1 203 Ko pour 51 matières, donc charger
 * « maths » via les familles demanderait 5,17 Mo sur 6,36. La seule granularité
 * qui change quelque chose est **la matière**.
 *
 * Ce module contient la logique pure, sans accès disque ni exécution de données :
 *   • `buildIndexCore`   : l’index léger (identifiants, noms, compteurs) ;
 *   • `buildIndexTitles` : les titres de chapitres, pour la recherche ;
 *   • `sliceForSubject`  : la part d’une matière dans chaque tableau ;
 *   • `summarize`        : les compteurs d’un lot, sans le sérialiser.
 *
 * Il est testé sur des données factices (`tests/contentSlices.test.mjs`) et
 * utilisé par `scripts/subject-slices.mjs` sur le vrai catalogue.
 */

/** Les tableaux de contenu qui portent un `subjectId`. */
export const CONTENT_ARRAYS = ['CHAPTERS', 'COURSES', 'FICHES', 'QUESTIONS', 'FLASHCARDS', 'ANNALES'];

const plural = {
  CHAPTERS: 'chapterCount',
  COURSES: 'courseCount',
  FICHES: 'ficheCount',
  QUESTIONS: 'questionCount',
  FLASHCARDS: 'flashcardCount',
  ANNALES: 'annaleCount',
};

/**
 * Index léger : une entrée par matière, avec ses compteurs.
 * Aucun texte de contenu — c’est ce qui rend l’index assez petit pour être
 * chargé d’entrée, avant même que l’élève ouvre une matière.
 */
export function buildIndexCore(catalogue) {
  const subjects = Array.isArray(catalogue.SUBJECTS) ? catalogue.SUBJECTS : [];
  const counts = new Map();
  for (const arrayName of CONTENT_ARRAYS) {
    const list = Array.isArray(catalogue[arrayName]) ? catalogue[arrayName] : [];
    for (const item of list) {
      const key = item && item.subjectId;
      if (typeof key !== 'string') continue;
      const entry = counts.get(key) ?? {};
      entry[arrayName] = (entry[arrayName] ?? 0) + 1;
      counts.set(key, entry);
    }
  }

  return {
    schema: 'catalogue-index-1',
    subjects: subjects.map((subject) => {
      const entry = counts.get(subject.id) ?? {};
      const row = {
        id: subject.id,
        name: subject.name,
        examIds: Array.isArray(subject.examIds) ? [...subject.examIds] : [],
      };
      for (const arrayName of CONTENT_ARRAYS) row[plural[arrayName]] = entry[arrayName] ?? 0;
      return row;
    }),
    exams: (Array.isArray(catalogue.EXAMS) ? catalogue.EXAMS : []).map((exam) => ({
      id: exam.id,
      name: exam.name,
      subjectIds: Array.isArray(exam.subjectIds) ? [...exam.subjectIds] : [],
    })),
  };
}

/**
 * Index des titres : `{ s: subjectId, i: chapterId, t: title }` par chapitre.
 * C’est le seul index qui contient du texte ; il sert à la recherche et aux
 * listes de chapitres sans charger les 150 000 objets complets.
 */
export function buildIndexTitles(catalogue) {
  const chapters = Array.isArray(catalogue.CHAPTERS) ? catalogue.CHAPTERS : [];
  return {
    schema: 'catalogue-titles-1',
    chapters: chapters.map((chapter) => ({ s: chapter.subjectId, i: chapter.id, t: chapter.title })),
  };
}

/** La part d’une matière dans chaque tableau, prête à être sérialisée. */
export function sliceForSubject(catalogue, subjectId) {
  const subject = (Array.isArray(catalogue.SUBJECTS) ? catalogue.SUBJECTS : []).find(
    (entry) => entry.id === subjectId
  );
  if (!subject) {
    throw new Error(`Matière inconnue : ${subjectId}`);
  }

  const slice = { schema: 'catalogue-slice-1', subject };
  for (const arrayName of CONTENT_ARRAYS) {
    const list = Array.isArray(catalogue[arrayName]) ? catalogue[arrayName] : [];
    slice[arrayName] = list.filter((item) => item && item.subjectId === subjectId);
  }
  return slice;
}

/** Compteurs d’un lot, sans sérialisation : sert aux rapports et aux tests. */
export function summarize(slice) {
  const counts = {};
  let objects = 0;
  for (const arrayName of CONTENT_ARRAYS) {
    const list = Array.isArray(slice[arrayName]) ? slice[arrayName] : [];
    counts[arrayName] = list.length;
    objects += list.length;
  }
  return { objects, counts };
}

/* ------------------------------------------------------------------ *
 * v78.7 — découpage par chapitre
 *
 * Le prototype v78.6 a montré deux choses : le chargement par matière fait
 * tomber la mémoire de 1 308 Mo à 231 Mo, mais le poids ne baisse pas (le JSON
 * d’une matière pèse 470 Ko gzip, plus que sa part du bundle compilé). La
 * mesure suivante a écarté l’hypothèse « format compact » : une table de
 * chaînes fait passer le brut de 6 582 à 4 686 Ko (−29 %) mais le gzip de 470 à
 * 450 Ko seulement (−4 %) — gzip exploite déjà cette redondance.
 *
 * Reste la vraie granularité : **le chapitre**. Un écran de contenu affiche un
 * chapitre ; il n’a besoin ni des 599 autres, ni des autres matières.
 * ------------------------------------------------------------------ */

/** Identifiants de chapitres d’un lot de matière, dans l’ordre du programme. */
export function chapterIdsOf(subjectSlice) {
  const chapters = Array.isArray(subjectSlice.CHAPTERS) ? subjectSlice.CHAPTERS : [];
  return [...chapters].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((chapter) => chapter.id);
}

/**
 * Le lot d’un chapitre : le chapitre, son cours, sa fiche, ses QCM, ses
 * flashcards, et les annales qui le citent. Tout ce qu’un écran de contenu
 * affiche, et rien d’autre.
 */
export function bundleForChapter(subjectSlice, chapterId) {
  const chapter = (subjectSlice.CHAPTERS ?? []).find((item) => item.id === chapterId);
  if (!chapter) throw new Error(`Chapitre inconnu : ${chapterId}`);

  const byChapter = (list) => (Array.isArray(list) ? list : []).filter((item) => item.chapterId === chapterId);

  return {
    schema: 'catalogue-chapter-1',
    subject: subjectSlice.subject,
    chapter,
    course: byChapter(subjectSlice.COURSES)[0] ?? null,
    fiche: byChapter(subjectSlice.FICHES)[0] ?? null,
    questions: byChapter(subjectSlice.QUESTIONS),
    flashcards: byChapter(subjectSlice.FLASHCARDS),
    annales: (Array.isArray(subjectSlice.ANNALES) ? subjectSlice.ANNALES : []).filter((annale) =>
      Array.isArray(annale.chapterIds) ? annale.chapterIds.includes(chapterId) : false
    ),
  };
}

/**
 * Index d’une matière : ses chapitres (identifiant, titre, ordre) et ses
 * compteurs. C’est ce qu’il faut pour dessiner la liste des chapitres — quelques
 * dizaines de Ko, sans un seul cours ni QCM.
 */
export function titlesForSubject(subjectSlice) {
  const chapters = [...(subjectSlice.CHAPTERS ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  return {
    schema: 'catalogue-subject-titles-1',
    subject: { id: subjectSlice.subject.id, name: subjectSlice.subject.name },
    chapters: chapters.map((chapter) => ({
      i: chapter.id,
      t: chapter.title,
      o: chapter.order ?? 0,
    })),
  };
}

/** Compteurs d’un lot de chapitre, pour les rapports et les tests. */
export function summarizeBundle(bundle) {
  const objects =
    1 + (bundle.course ? 1 : 0) + (bundle.fiche ? 1 : 0) + bundle.questions.length + bundle.flashcards.length;
  return {
    objects,
    questions: bundle.questions.length,
    flashcards: bundle.flashcards.length,
    annales: bundle.annales.length,
  };
}
