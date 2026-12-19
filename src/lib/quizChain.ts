/**
 * v80.26 — enchaînement automatique des sessions de Quiz.
 *
 * Après une session, l'élève repartait de zéro : retour à la configuration,
 * même matière, même chapitre — ou abandon. On enchaîne désormais sur le
 * **chapitre suivant** de la même matière, dans l'ordre de sa classe d'abord,
 * avec des questions qu'il n'a pas déjà vues dans cette session.
 */

export interface ChainChapter {
  id: string;
  title: string;
  classLevel?: string;
}

export interface ChainInput {
  /** Chapitres de la matière, dans l'ordre du catalogue. */
  chapters: ChainChapter[];
  /** Chapitre travaillé (null ou 'all' si la session portait sur toute la matière). */
  currentChapterId?: string | null;
  /** Classe de l'élève : ses chapitres passent devant. */
  classLevel?: string | null;
  /** Nombre de questions souhaité. */
  questionCount: number;
  /** Identifiants des questions à éviter (celles de la session qui vient de finir). */
  seenQuestionIds?: readonly string[];
  /** Questions disponibles par chapitre (déjà filtrées selon l'accès Premium). */
  questionsOf: (chapterId: string) => { id: string }[];
}

export interface ChainStep {
  chapterId: string;
  chapterTitle: string;
  questionIds: string[];
  /** Rang du chapitre dans l'ordre proposé (1 = premier). */
  position: number;
  total: number;
}

/**
 * Ordonne les chapitres comme l'écran les propose : classe de l'élève d'abord,
 * puis les autres — l'ordre interne de chaque groupe est conservé.
 */
export function orderChaptersForLearner<T extends ChainChapter>(
  chapters: T[],
  classLevel?: string | null
): T[] {
  if (!classLevel) return chapters;
  const own: T[] = [];
  const others: T[] = [];
  for (const chapter of chapters) {
    (chapter.classLevel === classLevel ? own : others).push(chapter);
  }
  return [...own, ...others];
}

/**
 * Calcule l'étape suivante. Renvoie `null` quand il n'y a rien à enchaîner :
 * matière vide, aucun chapitre exploitable, ou aucune question disponible.
 *
 * Le parcours est **circulaire** : après le dernier chapitre on revient au
 * premier, pour ne jamais laisser l'élève devant un cul-de-sac.
 */
export function buildChainStep(input: ChainInput): ChainStep | null {
  const ordered = orderChaptersForLearner(input.chapters ?? [], input.classLevel);
  if (ordered.length === 0) return null;

  const seen = new Set(input.seenQuestionIds ?? []);
  const wanted = Math.max(1, Math.floor(input.questionCount) || 5);

  const currentIndex =
    input.currentChapterId && input.currentChapterId !== 'all'
      ? ordered.findIndex((chapter) => chapter.id === input.currentChapterId)
      : -1;

  // On essaie le chapitre suivant, puis les suivants, jusqu'à en trouver un
  // qui ait réellement des questions à poser.
  for (let offset = 1; offset <= ordered.length; offset += 1) {
    const index = currentIndex < 0 ? offset - 1 : (currentIndex + offset) % ordered.length;
    const chapter = ordered[index];
    const pool = (input.questionsOf(chapter.id) ?? []).filter((question) => !seen.has(question.id));
    const usable = pool.length > 0 ? pool : input.questionsOf(chapter.id) ?? [];
    if (usable.length === 0) continue;
    return {
      chapterId: chapter.id,
      chapterTitle: chapter.title,
      questionIds: usable.slice(0, wanted).map((question) => question.id),
      position: index + 1,
      total: ordered.length,
    };
  }

  return null;
}
