import { Annale, Chapter, Subject } from '../../types';
import { V44Bundle, buildV44Pack } from './engine';
import { buildSubjectThemes } from './themes';
import { V44_TREATMENTS } from './treatments';

/** Cible imposée par la vague v44.0 : 500 chapitres dans chacune des 200 matières. */
export const V44_TARGET_CHAPTERS_PER_SUBJECT = 500;

export const V44_ZONE = 'Approfondissements ciblés v44.0 — 500 chapitres par matière';

export interface V44Extension extends V44Bundle {
  subjectsCovered: number;
  chaptersAdded: number;
  targetPerSubject: number;
  /** Déficit réel calculé matière par matière (jamais un nombre fixe). */
  deficitsBySubject: Record<string, number>;
  /** Nombre de chapitres par matière après la vague (contrôle d’acceptation). */
  totalsBySubject: Record<string, number>;
  annales: Annale[];
}

/**
 * v44.0 — Amène **chacune des 200 matières à exactement 500 chapitres**.
 *
 * Le déficit est recalculé pour chaque matière (`500 − chapitres existants`),
 * puis comblé par les seize traitements inédits v44.0 appliqués aux thèmes du
 * programme de la matière : contrôle par seconde voie, ordre de grandeur,
 * unités, contre-exemple, hypothèse oubliée, mot-clé décisif, erreur repérée,
 * auto-explication, relance mémoire, critère de décision, synthèse minute,
 * défi éclair, situation voisine, réponse en une phrase, preuve par étape et
 * erreur de consigne. Chaque chapitre reçoit cours en 4 sections, fiche, QCM
 * corrigé et flashcard, avec un niveau de classe équilibré sur le cursus de la
 * matière.
 */
export function buildExtensionV44(existing: Chapter[], subjects: Subject[]): V44Extension {
  const chapters: Chapter[] = [];
  const courses: V44Bundle['courses'] = [];
  const fiches: V44Bundle['fiches'] = [];
  const questions: V44Bundle['questions'] = [];
  const flashcards: V44Bundle['flashcards'] = [];
  const annales: Annale[] = [];

  const counts: Record<string, number> = {};
  const maxOrder: Record<string, number> = {};
  const titlesBySubject: Record<string, { title: string; classLevel?: Chapter['classLevel'] }[]> = {};
  /**
   * v79.2 — Déduplication **ancrée sur la matière** (option A).
   *
   * Le `Set` des titres déjà pris était amorcé avec les titres des 150 000
   * chapitres du catalogue : un chapitre héritait donc d’un suffixe
   * « (Matière) » selon ce que **d’autres** matières avaient déjà produit, et le
   * résultat dépendait du périmètre chargé. Chaque matière a désormais son
   * propre jeu de titres : deux matières peuvent porter le même intitulé de
   * chapitre sans que l’une soit renommée, et un build restreint produit
   * exactement les mêmes titres qu’un build complet.
   */
  const usedTitlesBySubject: Record<string, Set<string>> = {};
  for (const ch of existing) {
    counts[ch.subjectId] = (counts[ch.subjectId] ?? 0) + 1;
    maxOrder[ch.subjectId] = Math.max(maxOrder[ch.subjectId] ?? 0, ch.order);
    (titlesBySubject[ch.subjectId] ??= []).push({ title: ch.title, classLevel: ch.classLevel });
    (usedTitlesBySubject[ch.subjectId] ??= new Set<string>()).add(ch.title);
  }

  const deficitsBySubject: Record<string, number> = {};
  const totalsBySubject: Record<string, number> = {};
  let subjectsCovered = 0;

  for (const subject of subjects) {
    const current = counts[subject.id] ?? 0;
    const deficit = Math.max(0, V44_TARGET_CHAPTERS_PER_SUBJECT - current);
    deficitsBySubject[subject.id] = deficit;
    if (deficit === 0) {
      totalsBySubject[subject.id] = current;
      continue;
    }

    const themes = buildSubjectThemes(titlesBySubject[subject.id] ?? [], subject.shortName);
    // Numérotation : on repart après le plus grand numéro déjà utilisé, tout en
    // calant la vague pour que le dernier chapitre de la matière porte le n° 500.
    const startOrder = Math.max((maxOrder[subject.id] ?? 0) + 1, current + 1);

    const usedTitles = (usedTitlesBySubject[subject.id] ??= new Set<string>());

    const pack = buildV44Pack({
      subject,
      startOrder,
      totalChapters: V44_TARGET_CHAPTERS_PER_SUBJECT,
      themes,
      count: deficit,
      usedTitles,
      idPrefix: 'x44',
      zone: V44_ZONE,
    });

    chapters.push(...pack.chapters);
    courses.push(...pack.courses);
    fiches.push(...pack.fiches);
    questions.push(...pack.questions);
    flashcards.push(...pack.flashcards);

    const pool = pack.questions.slice(0, 6);
    annales.push({
      id: `ann-x44-${subject.id}-2026`,
      title: `Annale v44.0 — ${subject.name} (sujet d’approfondissement 2026)`,
      examId: subject.examIds[0] ?? 'certif-pro',
      subjectId: subject.id,
      classLevel: pool[0]?.classLevel,
      chapterIds: Array.from(new Set(pool.map((q) => q.chapterId))),
      year: 2026,
      difficulty: 'difficile',
      durationMinutes: 40,
      questionIds: pool.map((q) => q.id),
      examType: 'Approfondissement ciblé · Terminale → Master',
      language: 'Français',
      responseFormat: 'QCM',
      sizeKb: 42,
      shareable: true,
      countryOrZone: V44_ZONE,
      instructions: `Sujet d’approfondissement v44.0 (${pool.length} questions) : chaque question cible un traitement pédagogique distinct du programme de ${subject.name}. Lis l’énoncé, identifie le mot-clé, puis rédige ta justification avant de vérifier le corrigé.`,
      bareme: 'Barème /20 — une seule bonne réponse par question, corrigé détaillé et méthode de contrôle inclus.',
    });

    totalsBySubject[subject.id] = current + deficit;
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
    targetPerSubject: V44_TARGET_CHAPTERS_PER_SUBJECT,
    deficitsBySubject,
    totalsBySubject,
  };
}

/** Nombre de traitements inédits appliqués à chaque thème (contrôles de test). */
export const V44_TREATMENT_COUNT = V44_TREATMENTS.length;
