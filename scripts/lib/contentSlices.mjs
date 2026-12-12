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
