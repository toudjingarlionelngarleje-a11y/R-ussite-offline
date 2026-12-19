/**
 * v80.24 — logique du lanceur de Quiz : choisir la matière, puis le chapitre.
 *
 * Extraite du composant pour être vérifiable : le catalogue compte 250 matières
 * et 1 000 chapitres par matière, deux volumes qui rendaient les listes
 * inutilisables (250 000 options construites d'un coup).
 */

export interface SubjectLike {
  id: string;
  name: string;
  classLevels?: string[];
}

export interface ClassLevelLike {
  id: string;
  label: string;
}

export interface ChapterLike {
  id: string;
  title: string;
  classLevel?: string;
}

/** Nombre de chapitres proposés d'un coup dans la liste déroulante. */
export const CHAPTER_OPTION_LIMIT = 80;

/**
 * Regroupe les matières par classe d'entrée (la première de `classLevels`).
 * Toute matière dont la classe n'est pas dans `classLevels` atterrit dans
 * « Autres matières » : aucune matière ne disparaît de la liste.
 */
export function groupSubjectsByClass<T extends SubjectLike>(
  subjects: T[],
  classLevels: ClassLevelLike[]
): { groups: { meta: ClassLevelLike; subjects: T[] }[]; otherSubjects: T[] } {
  const groups = classLevels
    .map((meta) => ({
      meta,
      subjects: subjects.filter((subject) => (subject.classLevels?.[0] ?? '') === meta.id),
    }))
    .filter((group) => group.subjects.length > 0);
  const groupedIds = new Set(groups.flatMap((group) => group.subjects.map((subject) => subject.id)));
  return { groups, otherSubjects: subjects.filter((subject) => !groupedIds.has(subject.id)) };
}

/** Recherche insensible à la casse et aux accents dans les titres de chapitres. */
export function searchChapters<T extends ChapterLike>(
  chapters: T[],
  query: string,
  limit: number = CHAPTER_OPTION_LIMIT
): { matching: T[]; visible: T[] } {
  const needle = normalize(query);
  const matching = needle ? chapters.filter((chapter) => normalize(chapter.title).includes(needle)) : chapters;
  return { matching, visible: matching.slice(0, Math.max(1, limit)) };
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Tirage sans remise dans le pool filtré.
 *
 * Avant, le lanceur prenait `pool.slice(0, count)` : une fois la matière et le
 * chapitre choisis, l'élève retombait toujours sur les mêmes premières
 * questions. On tire au hasard, sans copier le pool (jusqu'à 150 000 objets).
 */
export function pickQuestionIds<T extends { id: string }>(
  pool: T[],
  count: number,
  random: () => number = Math.random
): string[] {
  const wanted = Math.max(0, Math.min(Math.floor(count), pool.length));
  if (pool.length <= wanted) return pool.slice(0, wanted).map((question) => question.id);
  const indexes = new Set<number>();
  // Garde-fou : une source aléatoire qui répète la même valeur ne doit pas
  // boucler. On complète alors dans l'ordre, pour toujours rendre `wanted`.
  let guard = 0;
  const guardLimit = pool.length * 4;
  while (indexes.size < wanted && guard < guardLimit) {
    indexes.add(Math.floor(random() * pool.length));
    guard += 1;
  }
  for (let index = 0; index < pool.length && indexes.size < wanted; index += 1) indexes.add(index);
  return [...indexes].map((index) => pool[index].id);
}

/**
 * v80.25 — les chapitres de la classe de l'élève d'abord.
 *
 * Une matière compte 1 000 chapitres répartis de la 6e au Master : sans ce
 * découpage, un élève de Terminale devait faire défiler des chapitres de
 * Sixième pour trouver les siens. La recherche continue de couvrir les deux
 * groupes ; seul l'ordre d'affichage change.
 */
export function splitChaptersByClass<T extends ChapterLike>(
  chapters: T[],
  classLevel?: string | null
): { ownClass: T[]; otherClasses: T[] } {
  if (!classLevel) return { ownClass: [], otherClasses: chapters };
  const ownClass: T[] = [];
  const otherClasses: T[] = [];
  for (const chapter of chapters) {
    (chapter.classLevel === classLevel ? ownClass : otherClasses).push(chapter);
  }
  return { ownClass, otherClasses };
}

/**
 * v80.25 — restaure la dernière configuration de Quiz, en la validant : une
 * matière supprimée ou un chapitre renommé ne doit pas bloquer l'écran.
 */
export function restoreQuizChoice(
  memory: {
    subjectId?: string | null;
    chapterId?: string | null;
    mode?: string | null;
    questionCount?: number | null;
    difficulty?: string | null;
    autoChain?: boolean | null;
  } | null | undefined,
  subjectIds: readonly string[],
  chapterIds: readonly string[]
):
  | {
      subjectId: string;
      chapterId: string;
      mode: string;
      questionCount: number;
      difficulty: string;
      autoChain: boolean;
    }
  | null {
  if (!memory) return null;
  const subjectId = memory.subjectId ?? 'all';
  if (subjectId !== 'all' && !subjectIds.includes(subjectId)) return null;
  const chapterId = memory.chapterId ?? 'all';
  const chapterOk = chapterId === 'all' || subjectId === 'all' || chapterIds.includes(chapterId);
  const questionCount = [5, 10, 20].includes(Number(memory.questionCount)) ? Number(memory.questionCount) : 5;
  return {
    subjectId,
    chapterId: chapterOk ? chapterId : 'all',
    mode: memory.mode ?? 'rapide',
    questionCount,
    difficulty: memory.difficulty ?? 'all',
    autoChain: memory.autoChain === true,
  };
}
