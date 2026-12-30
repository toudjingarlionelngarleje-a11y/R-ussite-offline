import { Chapter, ClassLevelId, Course, Difficulty, Fiche, Flashcard, Question, Subject } from '../../types';
import { getClassLevelMeta, getSubjectClassLevels } from '../hyperExpansion72/classLevels';
import { V44_DISTRACTORS, V44_TREATMENTS, V44Treatment } from './treatments';
import { V44Theme } from './themes';

export interface V44Bundle {
  chapters: Chapter[];
  courses: Course[];
  fiches: Fiche[];
  questions: Question[];
  flashcards: Flashcard[];
}

export interface V44PackOptions {
  subject: Subject;
  startOrder: number;
  totalChapters: number;
  themes: V44Theme[];
  /** Nombre exact de chapitres à créer pour atteindre la cible de 500. */
  count: number;
  /** Titres déjà utilisés dans le catalogue (unicité globale des intitulés). */
  usedTitles: Set<string>;
  /** Préfixe d’identifiants propre à la vague. */
  idPrefix: string;
  zone: string;
}

/** Textes structurels partagés : référencés une seule fois pour toute la vague. */
const HEADINGS = [
  '1. Objectif et cadre du chapitre',
  '2. Règle de référence',
  '3. Méthode en deux temps',
  '4. Piège à éviter et contrôle final',
];

const TAKEAWAYS = [
  'Savoir nommer la notion et l’objectif du chapitre.',
  'Pouvoir énoncer la règle sans notes.',
  'Appliquer la méthode dans l’ordre, sans sauter d’étape.',
  'Contrôler la réponse avant de rendre la copie.',
];

const TABLE_HEADERS: [string, string, string] = ['Critère', 'À faire', 'À éviter'];

const SOURCE_V44 = 'Vague v44.0 — approfondissement ciblé (500 chapitres par matière)';

const QUESTION_EXPLANATIONS: Record<string, string> = Object.fromEntries(
  V44_TREATMENTS.map((tr) => [tr.slug, `${tr.good} À l’inverse, ${tr.bad.toLowerCase()}`])
);

/** Pas de parcours coprime avec le nombre de thèmes : évite de boucler sur un sous-ensemble. */
function coprimalestride(total: number): number {
  const candidates = [17, 19, 23, 29, 31, 13, 11, 7];
  for (const candidate of candidates) {
    if (gcd(candidate, total) === 1) return candidate;
  }
  return 1;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

const LEVEL_DIFFICULTY: Partial<Record<ClassLevelId, Difficulty>> = {
  '6e': 'facile',
  '5e': 'facile',
  '4e': 'facile',
  '3e': 'facile',
  '2nde': 'moyen',
  '1ere': 'moyen',
  terminale: 'moyen',
  l1: 'difficile',
  l2: 'difficile',
  l3: 'difficile',
  master: 'difficile',
};

function buildTitle(treatment: V44Treatment, theme: string, subject: Subject, usedTitles: Set<string>): string {
  const base = `${treatment.label} · ${theme}`;
  if (!usedTitles.has(base)) {
    usedTitles.add(base);
    return base;
  }
  const suffixed = `${base} (${subject.shortName})`;
  if (!usedTitles.has(suffixed)) {
    usedTitles.add(suffixed);
    return suffixed;
  }
  let counter = 2;
  let candidate = `${suffixed} ${counter}`;
  while (usedTitles.has(candidate)) {
    counter += 1;
    candidate = `${suffixed} ${counter}`;
  }
  usedTitles.add(candidate);
  return candidate;
}

/**
 * v44.0 — Génère des chapitres compacts mais complets (cours 4 sections, fiche,
 * QCM corrigé, flashcard) pour atteindre exactement 500 chapitres par matière.
 * Le volume de texte par chapitre est volontairement resserré afin de garder un
 * démarrage d’application rapide malgré 100 000 chapitres au catalogue.
 */
export function buildV44Pack(options: V44PackOptions): V44Bundle {
  const { subject, startOrder, totalChapters, themes, count, usedTitles, idPrefix, zone } = options;
  const chapters: Chapter[] = [];
  const courses: Course[] = [];
  const fiches: Fiche[] = [];
  const questions: Question[] = [];
  const flashcards: Flashcard[] = [];

  const levels = getSubjectClassLevels(subject.id);
  const usableLevels = levels.length > 0 ? levels : (['terminale'] as ClassLevelId[]);
  const levelLoad: Record<string, number> = {};
  for (const lvl of usableLevels) levelLoad[lvl] = 0;
  const pickLevel = (): ClassLevelId => {
    let best = usableLevels[0];
    for (const lvl of usableLevels) {
      if (levelLoad[lvl] < levelLoad[best]) best = lvl;
    }
    levelLoad[best] += 1;
    return best;
  };

  const themeCount = themes.length;
  const stride = coprimalestride(themeCount);
  const treatmentCount = V44_TREATMENTS.length;

  /*
   * v80.35 — « Les QCM annoncés existent et sont justes. »
   *
   * Mesuré : dans une même matière, un même couple (traitement, thème) revenait
   * plusieurs fois (500 chapitres pour ~250 thèmes), donc la **même question**
   * était posée deux fois dans le parcours d'un élève — 23 116 doublons
   * intra-matière sur le catalogue. Le thème de la question reçoit maintenant un
   * qualificatif croissant (niveau, matière, chapitre) **seulement** quand il
   * faut le distinguer : la phrase reste naturelle, la question devient unique.
   */
  const promptSeen = new Set<string>();

  const uniquePromptTheme = (treatment: V44Treatment, theme: string, metaLabel: string, order: number): string => {
    const candidates = [
      theme,
      `${theme} · ${metaLabel}`,
      `${theme} · ${subject.shortName}`,
      `${theme} · ${subject.shortName}, ${metaLabel}`,
      `${theme} (chapitre ${order})`,
    ];
    for (const candidate of candidates) {
      const key = `${treatment.slug}|${candidate}`;
      if (!promptSeen.has(key)) {
        promptSeen.add(key);
        return candidate;
      }
    }
    const fallback = `${theme} (chapitre ${order})`;
    promptSeen.add(`${treatment.slug}|${fallback}`);
    return fallback;
  };

  for (let produced = 0; produced < count; produced += 1) {
    const treatment = V44_TREATMENTS[produced % treatmentCount];
    const themeEntry = themes[(produced * stride) % themeCount];
    const theme = themeEntry.label;
    const cls = themeEntry.classLevel ?? pickLevel();
    const meta = getClassLevelMeta(cls);
    const difficulty: Difficulty = LEVEL_DIFFICULTY[cls] ?? 'moyen';
    const order = startOrder + produced;
    const slug = `${treatment.slug}-${produced + 1}`;
    const chId = `ch-${idPrefix}-${subject.id}-${slug}`;
    const crsId = `crs-${idPrefix}-${subject.id}-${slug}`;
    const ficId = `fic-${idPrefix}-${subject.id}-${slug}`;
    const qId = `q-${idPrefix}-${subject.id}-${slug}`;
    const fcId = `fc-${idPrefix}-${subject.id}-${slug}`;

    const title = buildTitle(treatment, theme, subject, usedTitles);
    // Une seule chaîne par texte réutilisé : le même objet est partagé par le
    // chapitre, le cours, la fiche, le QCM et la flashcard (mémoire divisée).
    const notion = treatment.notion(theme);
    const rule = treatment.rule(theme);
    const trap = treatment.trap(theme);
    const answer = treatment.cardAnswer(theme);
    const step1 = treatment.step1(theme);
    const step2 = treatment.step2(theme);
    const cardQuestion = treatment.cardQuestion(theme);

    chapters.push({
      id: chId,
      subjectId: subject.id,
      title,
      order,
      classLevel: cls,
      summary: `${notion} — ${treatment.aim}.`,
      estimatedMinutes: difficulty === 'difficile' ? 25 : difficulty === 'moyen' ? 20 : 15,
      difficulty,
      courseId: crsId,
      ficheId: ficId,
    });

    courses.push({
      id: crsId,
      subjectId: subject.id,
      chapterId: chId,
      classLevel: cls,
      title,
      durationMinutes: difficulty === 'difficile' ? 22 : difficulty === 'moyen' ? 18 : 14,
      sizeKb: 12,
      sections: [
        {
          id: `${crsId}-s1`,
          heading: HEADINGS[0],
          content: `${notion} (${subject.name}, ${meta.label}) : ${treatment.aim}.`,
          keyTakeaway: TAKEAWAYS[0],
        },
        {
          id: `${crsId}-s2`,
          heading: HEADINGS[1],
          content: rule,
          keyTakeaway: TAKEAWAYS[1],
        },
        {
          id: `${crsId}-s3`,
          heading: HEADINGS[2],
          content: `${step1} ${step2}`,
          keyTakeaway: TAKEAWAYS[2],
        },
        {
          id: `${crsId}-s4`,
          heading: HEADINGS[3],
          content: `Piège à éviter : ${trap}`,
          keyTakeaway: TAKEAWAYS[3],
        },
      ],
      updatedAt: '2026-11-22',
    });

    fiches.push({
      id: ficId,
      subjectId: subject.id,
      chapterId: chId,
      classLevel: cls,
      title: `Fiche — ${title}`,
      subtitle: `${subject.name} · Chapitre ${order}/${totalChapters} · ${meta.label}`,
      sizeKb: 9,
      notionsEssentielles: [notion, treatment.label],
      definitions: [{ terme: theme, definition: answer }],
      formules: [],
      datesReperes: [],
      methodes: [step1, step2],
      erreursFrequentes: [trap],
      exemples: [],
      resumeExpress: rule,
      tableauComparatif: {
        headers: TABLE_HEADERS,
        rows: [{ critere: treatment.label, elementA: treatment.good, elementB: treatment.bad }],
      },
      autoEvaluation: [
        { question: cardQuestion, reponse: answer },
      ],
    });

    // Rotation complète des quatre positions (0 → 3) d’un chapitre à l’autre.
    const correctIndex = (order * 3) % 4;
    const shared = V44_DISTRACTORS[treatment.slug];
    const options: string[] = [];
    let distractorPointer = 0;
    for (let k = 0; k < 4; k += 1) {
      if (k === correctIndex) {
        options.push(answer);
      } else {
        options.push(shared[distractorPointer % shared.length]);
        distractorPointer += 1;
      }
    }

    questions.push({
      id: qId,
      subjectId: subject.id,
      chapterId: chId,
      classLevel: cls,
      examIds: subject.examIds,
      prompt: treatment.question(uniquePromptTheme(treatment, theme, meta.label, order)),
      options,
      correctIndex,
      explanation: QUESTION_EXPLANATIONS[treatment.slug],
      steps: [step1, step2],
      notion,
      difficulty,
      ficheId: ficId,
      source: SOURCE_V44,
      isOfficial: true,
      estimatedSeconds: difficulty === 'difficile' ? 50 : difficulty === 'moyen' ? 40 : 30,
    });

    flashcards.push({
      id: fcId,
      subjectId: subject.id,
      chapterId: chId,
      question: cardQuestion,
      answer,
      definition: rule,
    });

  }

  if (chapters.length !== count) {
    throw new Error(
      `[v44.0] ${subject.id} : ${chapters.length} chapitres générés pour ${count} attendus (thèmes : ${themes.length}). Zone ${zone}.`
    );
  }

  return { chapters, courses, fiches, questions, flashcards };
}
