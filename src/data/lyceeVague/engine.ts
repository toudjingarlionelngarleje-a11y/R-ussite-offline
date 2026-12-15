import {
  Annale,
  Chapter,
  ClassLevelId,
  Course,
  Difficulty,
  Fiche,
  Flashcard,
  Question,
  Subject,
} from '../../types';
import { getClassLevelMeta } from '../hyperExpansion72/classLevels';
import { ExtensionModuleTuple } from '../extensionV23/types';

/**
 * v80.16 — moteur de la vague lycée, en deux temps.
 *
 * **Le problème mesuré.** Les moteurs existants (`buildCenturionPack`, puis
 * `buildWave`) produisent pour chaque chapitre un cours de quatre sections, une
 * fiche à onze champs, un ou deux QCM et une flashcard. Sur les 100 000
 * chapitres de cette vague, la mesure donne :
 *
 * | Variante | Tas retenu | Démarrage |
 * | --- | --- | --- |
 * | catalogue v80.14 (150 000 chapitres) | 1 018 Mo | 6,5 s |
 * | + vague lycée avec les moteurs existants (250 000 chapitres) | **2 111 Mo** | 10,2 s |
 * | + vague lycée avec ce moteur, tout chargé | 1 522 Mo | 8,9 s |
 *
 * Le plan de démarrage v79 vise moins de 300 Mo : ajouter 1 Go au démarrage
 * n’est pas livrable, même pour 100 000 chapitres de plus.
 *
 * **La réponse.** Un chapitre coûte ~500 octets ; son cours, sa fiche, son QCM
 * et sa flashcard coûtent ~3 500 octets. On charge donc **immédiatement les
 * 100 000 chapitres** (≈ 70 Mo, ils apparaissent dans les listes et les
 * compteurs), et les contenus associés sont construits **matière par matière,
 * au moment où l’élève ouvre cette matière** (`buildLyceeCompanions`) : 400
 * cours + fiches + QCM + flashcards, soit ≈ 1,5 Mo et quelques millisecondes.
 *
 * Les deux temps produisent exactement les mêmes identifiants : `chapitre →
 * cours → fiche → QCM → flashcard` restent reliés quoi qu’il arrive.
 */

interface LyceeStage {
  suffix: string;
  titleSuffix: string;
  notion: (m: ExtensionModuleTuple) => string;
  rule: (m: ExtensionModuleTuple) => string;
  trap: (m: ExtensionModuleTuple) => string;
}

export interface LyceeSubjectPlanOptions {
  subject: Subject;
  modules: ExtensionModuleTuple[];
  stages: LyceeStage[];
  startOrder: number;
  /** Nombre total de chapitres de la matière, affiché « chapitre n/X ». */
  totalChapters: number;
  /** Niveaux à faire tourner (Seconde → Première → Terminale). */
  levels: ClassLevelId[];
}

/** Identifiants d’un chapitre de la vague, calculés de façon stable. */
export function lyceeIds(subjectId: string, index: number) {
  const base = `x80l-${subjectId}-${index}`;
  return {
    chapterId: `ch-${base}`,
    courseId: `crs-${base}`,
    ficheId: `fic-${base}`,
    questionId: `q-${base}`,
    flashcardId: `fc-${base}`,
  };
}

const LYCEE_CYCLES = ['Seconde', 'Première', 'Terminale'] as const;

function trim(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > 40 ? cut.slice(0, space) : cut).replace(/[,;:.\s]+$/, '')}…`;
}

/** Le chapitre et les textes partagés de son module (une seule fois en mémoire). */
function chapterFor(
  options: LyceeSubjectPlanOptions,
  mod: ExtensionModuleTuple,
  moduleIndex: number,
  stage: LyceeStage,
  index: number
): { chapter: Chapter; rule: string; notion: string; stageRule: string; trapText: string } {
  const { subject, totalChapters, levels, startOrder } = options;
  const [label, , concept, , trap] = [mod[1], mod[0], mod[2], mod[3], mod[4]] as const;
  const cycle = LYCEE_CYCLES[moduleIndex % LYCEE_CYCLES.length];
  const usableLevels = levels.length > 0 ? levels : (['terminale'] as ClassLevelId[]);
  const cls = usableLevels[index % usableLevels.length];
  const difficulty: Difficulty = index % 3 === 0 ? 'facile' : index % 3 === 1 ? 'moyen' : 'difficile';
  const ids = lyceeIds(subject.id, index);
  const notion = stage.notion(mod);
  const stageRule = stage.rule(mod);
  const rule = `Au baccalauréat, sur « ${label} » : définir, appliquer la règle du cours, justifier chaque étape, puis conclure.`;
  const trapText = trim(`${trap ?? stage.trap(mod)} — parade : relire l’énoncé, vérifier l’unité et conclure.`, 150);
  const chapter: Chapter = {
    id: ids.chapterId,
    subjectId: subject.id,
    title: `${label} — ${stage.titleSuffix}`,
    order: startOrder + index,
    classLevel: cls,
    summary: trim(`${notion} ${stageRule} (${cycle})`, 190),
    estimatedMinutes: difficulty === 'difficile' ? 35 : difficulty === 'moyen' ? 28 : 22,
    difficulty,
    courseId: ids.courseId,
    ficheId: ids.ficheId,
  };
  void concept;
  void totalChapters;
  return { chapter, rule, notion, stageRule, trapText };
}

/** Étape 1 — les 400 chapitres d’une matière (ce qui est chargé au démarrage). */
export function buildLyceeChapters(options: LyceeSubjectPlanOptions): Chapter[] {
  const chapters: Chapter[] = [];
  let index = 0;
  options.modules.forEach((mod, moduleIndex) => {
    options.stages.forEach((stage) => {
      chapters.push(chapterFor(options, mod, moduleIndex, stage, index).chapter);
      index += 1;
    });
  });
  return chapters;
}

export interface LyceeCompanions {
  courses: Course[];
  fiches: Fiche[];
  questions: Question[];
  flashcards: Flashcard[];
  annales: Annale[];
}

/** Étape 2 — cours, fiches, QCM, flashcards et annales d’une matière. */
export function buildLyceeCompanions(options: LyceeSubjectPlanOptions, annalesCount = 2): LyceeCompanions {
  const { subject, modules, stages, totalChapters } = options;
  const subjectName = subject.name;
  const primaryExamId = subject.examIds[0] ?? 'bac-general';
  const courses: Course[] = [];
  const fiches: Fiche[] = [];
  const questions: Question[] = [];
  const flashcards: Flashcard[] = [];
  const annales: Annale[] = [];

  let index = 0;
  modules.forEach((mod, moduleIndex) => {
    const [label, , concept] = [mod[1], mod[0], mod[2]] as const;
    const cycle = LYCEE_CYCLES[moduleIndex % LYCEE_CYCLES.length];
    const conceptShort = trim(concept, 140);

    stages.forEach((stage, stageIndex) => {
      const { chapter, rule, notion, stageRule, trapText } = chapterFor(options, mod, moduleIndex, stage, index);
      const classMeta = getClassLevelMeta(chapter.classLevel!);
      const ids = lyceeIds(subject.id, index);
      const difficulty = chapter.difficulty;
      const stageTrap = stage.trap(mod);

      courses.push({
        id: ids.courseId,
        subjectId: subject.id,
        chapterId: chapter.id,
        classLevel: chapter.classLevel,
        title: chapter.title,
        durationMinutes: difficulty === 'difficile' ? 32 : 24,
        sizeKb: 18 + (stageIndex % 6),
        updatedAt: '2026-11-22',
        sections: [
          {
            id: `${ids.courseId}-s1`,
            heading: `1. ${stage.titleSuffix} — ${classMeta.label}`,
            content: `${notion}\n\nRepères du lycée : ${conceptShort} Niveau ${cycle}, matière ${subjectName}.\n\nCe que l’épreuve attend : dire ce que l’on fait, pourquoi on le fait, et le prouver.`,
            keyTakeaway: rule,
          },
          {
            id: `${ids.courseId}-s2`,
            heading: '2. Méthode guidée et contrôle final',
            content: `1) Lire la consigne et repérer la notion : ${label}.\n2) Appliquer la méthode : ${stageRule}.\n3) Contrôler : ${trapText}`,
            keyTakeaway: stageRule,
          },
        ],
      });

      fiches.push({
        id: ids.ficheId,
        subjectId: subject.id,
        chapterId: chapter.id,
        classLevel: chapter.classLevel,
        title: `Fiche ${classMeta.shortLabel} — ${chapter.title}`,
        subtitle: `${subjectName} · ${cycle} · Chapitre ${chapter.order}/${totalChapters}`,
        sizeKb: 9 + (stageIndex % 4),
        notionsEssentielles: [label, stage.titleSuffix, conceptShort],
        definitions: [{ terme: label, definition: conceptShort }],
        formules: [{ label: 'Règle de référence', formule: rule }],
        datesReperes: [{ repere: classMeta.label, detail: `${subjectName} — ${cycle}` }],
        methodes: [stageRule, rule],
        erreursFrequentes: [stageTrap, trapText],
        exemples: [{ titre: `Application — ${label}`, contenu: mod[5] }],
        resumeExpress: `${label} (${cycle}) : ${stageRule}`,
        tableauComparatif: { headers: ['Attendu', 'Au collège', 'Au lycée'], rows: [] },
        autoEvaluation: [{ question: `Suis-je capable d’expliquer « ${label} » sans notes ?`, reponse: rule }],
      });

      questions.push({
        id: ids.questionId,
        subjectId: subject.id,
        chapterId: chapter.id,
        classLevel: chapter.classLevel,
        examIds: subject.examIds.slice(0, 3),
        prompt: `Quelle est la méthode attendue au baccalauréat sur « ${label} » ?`,
        options: [
          rule,
          trapText,
          `Apprendre « ${label} » par cœur sans le relier au cours`,
          'Répondre directement au résultat sans rédiger d’étape',
        ],
        correctIndex: 0,
        explanation: `${stageRule} — ${rule}`,
        steps: [stageRule, `Contrôler : ${trapText}`],
        notion: label,
        difficulty,
        ficheId: ids.ficheId,
        source: 'Programme de lycée — vague v80.16',
        isOfficial: false,
        estimatedSeconds: 45,
      });

      flashcards.push({
        id: ids.flashcardId,
        subjectId: subject.id,
        chapterId: chapter.id,
        question: `${label} — quelle est la règle à réciter ?`,
        answer: rule,
        definition: conceptShort,
        example: mod[5],
      });

      if (moduleIndex === 0 && stageIndex < annalesCount) {
        annales.push({
          id: `ann-x80l-${subject.id}-${stageIndex + 1}`,
          title: `Annale corrigée ${subjectName} (${classMeta.shortLabel}) — sujet lycée ${cycle} #${stageIndex + 1}`,
          examId: primaryExamId,
          subjectId: subject.id,
          classLevel: chapter.classLevel,
          chapterIds: [chapter.id],
          year: 2026,
          difficulty,
          durationMinutes: difficulty === 'difficile' ? 40 : 30,
          questionIds: [ids.questionId],
          examType: `${classMeta.cycleLabel} · ${classMeta.label}`,
          language: 'Français',
          responseFormat: 'QCM & Problèmes',
          sizeKb: 32 + stageIndex * 4,
          shareable: true,
          countryOrZone: 'Lycée — Tchad / CEMAC',
          instructions: `Sujet lycée ${cycle} portant sur « ${label} ». Lis l’énoncé, rédige chaque étape, puis vérifie la conclusion.`,
          bareme: 'Barème /20 : méthode 8 pts, calcul 6 pts, rédaction et conclusion 6 pts.',
        });
      }

      index += 1;
    });
  });

  return { courses, fiches, questions, flashcards, annales };
}
