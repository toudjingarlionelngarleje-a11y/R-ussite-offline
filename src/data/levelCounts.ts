import type { Chapter, ClassLevelId } from '../types';

/**
 * v78.4 — comptage des niveaux par matière, en **un seul passage**.
 *
 * Les onze vagues d’extension (v26 → v47, langues, programme 1re S) partageaient
 * le même code d’équilibrage :
 *
 *     usableLevels.forEach((lvl) => {
 *       levelLoad[lvl] = existing.filter(
 *         (ch) => ch.subjectId === subject.id && ch.classLevel === lvl
 *       ).length;
 *     });
 *
 * Avec `existing` qui atteint 140 000 chapitres, ce filtre était rejoué une
 * fois par matière et par niveau : environ 750 parcours complets à chaque
 * vague, pour un résultat trivialement calculable en une seule boucle.
 *
 * Le profil du démarrage (v78.3) l’a désigné comme le premier coût évitable :
 * la vague du programme de 1re S est passée de 3 920 ms à 498 ms avec ce seul
 * changement, à contenu **rigoureusement identique** (mêmes compteurs, mêmes
 * identifiants, mêmes niveaux assignés).
 *
 * Note sémantique : un chapitre sans `classLevel` est compté sous la clé
 * `undefined`, comme auparavant il n’était jamais retenu par
 * `ch.classLevel === lvl`. Le comportement est donc préservé à l’identique.
 */

/** Table `matière → (niveau → nombre de chapitres)`, construite une seule fois. */
export function countLevelsBySubject(chapters: readonly Chapter[]): Map<string, Record<string, number>> {
  const counts = new Map<string, Record<string, number>>();
  for (const chapter of chapters) {
    const byLevel = counts.get(chapter.subjectId) ?? {};
    const level = chapter.classLevel ?? 'undefined';
    byLevel[level] = (byLevel[level] ?? 0) + 1;
    counts.set(chapter.subjectId, byLevel);
  }
  return counts;
}

/** Charge initiale des niveaux retenus pour une matière donnée. */
export function levelsFor(
  counts: Map<string, Record<string, number>>,
  subjectId: string,
  levels: readonly ClassLevelId[]
): Record<string, number> {
  const source = counts.get(subjectId) ?? {};
  const load: Record<string, number> = {};
  for (const level of levels) load[level] = source[level] ?? 0;
  return load;
}
