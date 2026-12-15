import { Chapter, ClassLevelId, Subject } from '../../types';
import { getSubjectClassLevels } from '../hyperExpansion72/classLevels';
import {
  buildLyceeChapters,
  buildLyceeCompanions,
  LyceeCompanions,
  LyceeSubjectPlanOptions,
} from './engine';
import {
  buildLyceeModules,
  LYCEE_CHAPTERS_PER_SUBJECT,
  LYCEE_LEVEL_ORDER,
  LYCEE_MODULES_PER_SUBJECT,
} from './modules';
import { LYCEE_STAGES } from './stages';

/**
 * v80.16 — La vague du lycée : **1 000 chapitres par matière**.
 *
 * Demande : « ajoute encore des chapitres, chaque matière doit compter près de
 * 1 000 chapitres, en mettant l’accent sur le lycée ».
 *
 * Le catalogue partait de 600 chapitres par matière (150 000 au total). Cette
 * vague ajoute 40 modules × 10 étapes = **400 chapitres par matière**, adossés
 * aux intitulés et aux résumés réels de la matière, et tous situés au lycée :
 * les niveaux tournent Seconde → Première → Terminale (séries S / L comprises
 * quand la matière les propose) et les dix étapes sont des gestes de lycée
 * (prérequis du collège, cours, démonstration, méthode de bac, exercice,
 * découpage du sujet, pièges, synthèse de cycle, sujet complet, objectif
 * mention).
 *
 * Le chargement se fait **en deux temps** (voir `engine.ts` pour les mesures) :
 * les 100 000 chapitres sont disponibles immédiatement — listes, compteurs,
 * recherche — et les cours, fiches, QCM et flashcards d’une matière sont
 * construits quand l’élève ouvre cette matière, puis conservés.
 */
export const LYCEE_VAGUE_CHAPTERS_PER_SUBJECT = LYCEE_CHAPTERS_PER_SUBJECT;
export const LYCEE_VAGUE_MODULES_PER_SUBJECT = LYCEE_MODULES_PER_SUBJECT;
export const LYCEE_VAGUE_ZONE = 'Lycée — Seconde, Première et Terminale (Tchad / CEMAC)';

/** Niveaux visés par la vague, dans l’ordre de rotation. */
export const LYCEE_VAGUE_LEVELS = LYCEE_LEVEL_ORDER;

/**
 * Niveaux de la vague réellement proposés par une matière, dans l’ordre.
 * Une matière sans niveau de lycée garde ses propres niveaux : aucun chapitre
 * n’est créé dans un niveau que la matière ne propose pas.
 */
export function lyceeVagueLevelsFor(subjectId: string): ClassLevelId[] {
  const offered = getSubjectClassLevels(subjectId);
  const rotation = LYCEE_LEVEL_ORDER.filter((level) => offered.includes(level));
  return rotation.length > 0 ? rotation : offered;
}

export interface LyceeVague {
  chapters: Chapter[];
  /** Plan de chaque matière : de quoi construire ses contenus à la demande. */
  plans: Record<string, LyceeSubjectPlanOptions>;
  subjectsCovered: number;
  chaptersAdded: number;
  chaptersPerSubject: number;
}

/**
 * Première moitié de la vague : les chapitres, ajoutés à la suite de ceux de
 * chaque matière (`order` maximal existant + 1).
 */
export function buildLyceeVagueChapters(existing: Chapter[], subjects: Subject[]): LyceeVague {
  const modulesBySubject = buildLyceeModules(existing, subjects);
  const maxOrder: Record<string, number> = {};
  const countBySubject: Record<string, number> = {};
  for (const chapter of existing) {
    maxOrder[chapter.subjectId] = Math.max(maxOrder[chapter.subjectId] ?? 0, chapter.order);
    countBySubject[chapter.subjectId] = (countBySubject[chapter.subjectId] ?? 0) + 1;
  }

  const chapters: Chapter[] = [];
  const plans: Record<string, LyceeSubjectPlanOptions> = {};

  for (const subject of subjects) {
    const startOrder = Math.max((maxOrder[subject.id] ?? 0) + 1, (countBySubject[subject.id] ?? 0) + 1);
    const plan: LyceeSubjectPlanOptions = {
      subject,
      modules: modulesBySubject[subject.id] ?? [],
      stages: LYCEE_STAGES,
      startOrder,
      totalChapters: startOrder - 1 + LYCEE_CHAPTERS_PER_SUBJECT,
      levels: lyceeVagueLevelsFor(subject.id),
    };
    plans[subject.id] = plan;
    chapters.push(...buildLyceeChapters(plan));
  }

  return {
    chapters,
    plans,
    subjectsCovered: subjects.length,
    chaptersAdded: chapters.length,
    chaptersPerSubject: LYCEE_CHAPTERS_PER_SUBJECT,
  };
}

/** Deuxième moitié : cours, fiches, QCM, flashcards et annales d’une matière. */
export function buildLyceeCompanionsFor(plan: LyceeSubjectPlanOptions): LyceeCompanions {
  return buildLyceeCompanions(plan, 2);
}
