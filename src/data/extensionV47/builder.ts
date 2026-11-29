import { Annale, Chapter, ClassLevelId, Subject } from '../../types';
import { getSubjectClassLevels } from '../hyperExpansion72/classLevels';
import { buildSubjectThemes } from '../extensionV44/themes';
import { buildV47Pack, V47Bundle } from './engine';
import { V47_TREATMENTS } from './treatments';

export const V47_CHAPTERS_PER_SUBJECT = 20;
export const V47_ZONE = 'Tchad / CEMAC — gestes d’examen';

export interface V47Extension extends V47Bundle {
  annales: Annale[];
  subjectsCovered: number;
  chaptersAdded: number;
  chaptersPerSubject: number;
  totalsBySubject: Record<string, number>;
}

const TREATMENT_COUNT = V47_TREATMENTS.length;

/**
 * v47.2 — Vingt chapitres inédits dans chacune des 200 matières.
 *
 * Chaque matière reçoit exactement vingt chapitres supplémentaires (4 000 au
 * total) adossés à ses thèmes réels, chacun décliné selon un geste d’examen
 * distinct. Un sujet d’examen de synthèse (session 2019) est ajouté par
 * matière, construit sur les douze premiers QCM de la vague.
 */
export function buildExtensionV47(existing: Chapter[], subjects: Subject[]): V47Extension {
  const chapters: Chapter[] = [];
  const courses: V47Bundle['courses'] = [];
  const fiches: V47Bundle['fiches'] = [];
  const questions: V47Bundle['questions'] = [];
  const flashcards: V47Bundle['flashcards'] = [];
  const annales: Annale[] = [];

  const counts: Record<string, number> = {};
  const maxOrder: Record<string, number> = {};
  const titlesBySubject: Record<string, { title: string; classLevel?: Chapter['classLevel'] }[]> = {};
  const usedTitles = new Set<string>();
  for (const ch of existing) {
    counts[ch.subjectId] = (counts[ch.subjectId] ?? 0) + 1;
    maxOrder[ch.subjectId] = Math.max(maxOrder[ch.subjectId] ?? 0, ch.order);
    (titlesBySubject[ch.subjectId] ??= []).push({ title: ch.title, classLevel: ch.classLevel });
    usedTitles.add(ch.title);
  }

  const totalsBySubject: Record<string, number> = {};
  let subjectsCovered = 0;

  for (const subject of subjects) {
    const current = counts[subject.id] ?? 0;
    const themes = buildSubjectThemes(titlesBySubject[subject.id] ?? [], subject.shortName);
    // Numérotation : on repart après le plus grand numéro déjà utilisé et après
    // le nombre réel de chapitres, pour ne jamais réutiliser un numéro.
    const startOrder = Math.max((maxOrder[subject.id] ?? 0) + 1, current + 1);
    const totalChapters = current + V47_CHAPTERS_PER_SUBJECT;

    const pack = buildV47Pack({
      subject,
      startOrder,
      totalChapters,
      themes,
      count: V47_CHAPTERS_PER_SUBJECT,
      usedTitles,
      zone: V47_ZONE,
    });

    chapters.push(...pack.chapters);
    courses.push(...pack.courses);
    fiches.push(...pack.fiches);
    questions.push(...pack.questions);
    flashcards.push(...pack.flashcards);

    const levels = getSubjectClassLevels(subject.id);
    const lyceeLevels = levels.filter((l) => ['2nde', '1ere', 'terminale'].includes(l));
    // Le sujet porte sur le dernier niveau du cursus (Terminale pour le lycée).
    const targetLevel: ClassLevelId | undefined =
      lyceeLevels[lyceeLevels.length - 1] ?? levels[levels.length - 1] ?? 'terminale';
    const atLevel = pack.questions.filter((q) => q.classLevel === targetLevel);
    const pool = (atLevel.length >= 12 ? atLevel : pack.questions).slice(0, 12);
    const classLevel = targetLevel;

    annales.push({
      id: `ann-x47-${subject.id}-2019`,
      title: `Sujet d’examen — ${subject.name} — 2019`,
      examId: subject.examIds[0] ?? 'certif-pro',
      subjectId: subject.id,
      classLevel,
      chapterIds: Array.from(new Set(pool.map((q) => q.chapterId))),
      year: 2019,
      difficulty: 'moyen',
      durationMinutes: 90,
      questionIds: pool.map((q) => q.id),
      examType: 'Gestes d’examen · sujet de synthèse',
      language: 'Français',
      responseFormat: 'QCM & Problèmes',
      sizeKb: 40,
      shareable: true,
      countryOrZone: V47_ZONE,
      instructions: `Sujet d’examen de synthèse 2019 (${pool.length} questions) sur les gestes d’examen de ${subject.name} : lis chaque énoncé, applique le geste attendu (question décisive, schéma minimal, vérification croisée…), puis justifie ta réponse en une phrase avant de vérifier le corrigé.`,
      bareme: 'Barème /20 — une seule bonne réponse par question, corrigé détaillé et critère de vérification inclus.',
    });

    totalsBySubject[subject.id] = totalChapters;
    subjectsCovered += 1;
  }

  return {
    chapters,
    courses,
    fiches,
    questions,
    flashcards,
    annales,
    subjectsCovered,
    chaptersAdded: chapters.length,
    chaptersPerSubject: V47_CHAPTERS_PER_SUBJECT,
    totalsBySubject,
  };
}

export { TREATMENT_COUNT };
