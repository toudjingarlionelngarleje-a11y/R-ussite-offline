import { Chapter, ClassLevelId, Course, Difficulty, Fiche, Flashcard, Question, Subject } from '../../types';
import { getClassLevelMeta, getSubjectClassLevels } from '../hyperExpansion72/classLevels';
import { V47_DISTRACTORS, V47_TREATMENTS, V47Treatment } from './treatments';
import { V44Theme } from '../extensionV44/themes';

export interface V47Bundle {
  chapters: Chapter[];
  courses: Course[];
  fiches: Fiche[];
  questions: Question[];
  flashcards: Flashcard[];
}

export interface V47PackOptions {
  subject: Subject;
  startOrder: number;
  /** Nombre total de chapitres de la matière après la vague (520). */
  totalChapters: number;
  themes: V44Theme[];
  /** Nombre exact de chapitres à créer pour cette matière. */
  count: number;
  /** Titres déjà utilisés dans le catalogue (unicité globale des intitulés). */
  usedTitles: Set<string>;
  zone: string;
}

/** Textes structurels partagés : référencés une seule fois pour toute la vague. */
const HEADINGS = [
  '1. Ce que ce chapitre change dans ta copie',
  '2. Repère de référence',
  '3. La méthode, geste par geste',
  '4. L’erreur à désarmer et le contrôle final',
];

const TAKEAWAYS = [
  'Savoir dire en une phrase ce que ce chapitre apporte à une copie d’examen.',
  'Pouvoir citer le repère de référence sans regarder la fiche.',
  'Appliquer la méthode dans l’ordre, sans sauter de geste.',
  'Contrôler le résultat avant de rendre.',
];

const TABLE_HEADERS: [string, string, string] = ['Critère', 'Le bon geste', 'Le geste qui coûte des points'];

const SOURCE_V47 = 'Vague v47.0 — gestes d’examen (20 chapitres par matière)';

const QUESTION_EXPLANATIONS: Record<string, string> = Object.fromEntries(
  V47_TREATMENTS.map((tr) => [tr.slug, `${tr.good} À l’inverse, ${tr.bad.toLowerCase()}`])
);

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

/** Pas de parcours premier avec le nombre de thèmes : évite de boucler sur un sous-ensemble. */
function coprimeStride(total: number): number {
  const candidates = [23, 29, 31, 37, 17, 19, 13, 11, 7];
  for (const candidate of candidates) {
    if (gcd(candidate, total) === 1) return candidate;
  }
  return 1;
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

function buildTitle(treatment: V47Treatment, theme: string, usedTitles: Set<string>): string {
  const base = `${treatment.label} — ${theme}`;
  if (!usedTitles.has(base)) {
    usedTitles.add(base);
    return base;
  }
  let suffix = 2;
  while (usedTitles.has(`${base} (${suffix})`)) suffix += 1;
  const title = `${base} (${suffix})`;
  usedTitles.add(title);
  return title;
}

export function buildV47Pack(options: V47PackOptions): V47Bundle {
  const { subject, startOrder, totalChapters, themes, count, usedTitles, zone } = options;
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
  const stride = coprimeStride(themeCount);
  const treatmentCount = V47_TREATMENTS.length;

  for (let produced = 0; produced < count; produced += 1) {
    const treatment = V47_TREATMENTS[produced % treatmentCount];
    // Décalage par matière : deux matières voisines ne reçoivent pas les mêmes
    // notions sur les mêmes traitements.
    const themeEntry = themes[(produced * stride + subject.id.length * 7) % themeCount];
    const theme = themeEntry.label;
    // Le niveau du thème n’est conservé que s’il appartient au cursus de la
    // matière (les variantes de série « 2nde-s », « terminale-l » sont admises).
    const baseLevel = (lvl: string) => lvl.replace(/-(s|l)$/, '');
    const themeLevel = themeEntry.classLevel;
    const levelAllowed =
      !!themeLevel && (usableLevels.includes(themeLevel) || usableLevels.includes(baseLevel(themeLevel) as ClassLevelId));
    const cls: ClassLevelId = levelAllowed ? (themeLevel as ClassLevelId) : pickLevel();
    const meta = getClassLevelMeta(cls);
    const difficulty: Difficulty = LEVEL_DIFFICULTY[cls] ?? 'moyen';
    const order = startOrder + produced;
    const slug = `${treatment.slug}-${produced + 1}`;
    const chId = `ch-x47-${subject.id}-${slug}`;
    const crsId = `crs-x47-${subject.id}-${slug}`;
    const ficId = `fic-x47-${subject.id}-${slug}`;
    const qId = `q-x47-${subject.id}-${slug}`;
    const fcId = `fc-x47-${subject.id}-${slug}`;

    const title = buildTitle(treatment, theme, usedTitles);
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
      estimatedMinutes: difficulty === 'difficile' ? 24 : difficulty === 'moyen' ? 19 : 14,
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
      durationMinutes: difficulty === 'difficile' ? 21 : difficulty === 'moyen' ? 17 : 13,
      sizeKb: 11,
      sections: [
        {
          id: `${crsId}-s1`,
          heading: HEADINGS[0],
          content: `${notion} (${subject.name}, ${meta.label}) : ${treatment.aim}. Ce geste se voit directement sur la copie.`,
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
          content: `Geste qui coûte des points : ${trap}`,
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
      sizeKb: 8,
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
      autoEvaluation: [{ question: cardQuestion, reponse: answer }],
    });

    // Rotation complète des quatre positions (0 → 3) d’un chapitre à l’autre.
    const correctIndex = (order * 3 + 1) % 4;
    const shared = V47_DISTRACTORS[treatment.slug];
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
      prompt: treatment.question(theme),
      options,
      correctIndex,
      explanation: QUESTION_EXPLANATIONS[treatment.slug],
      steps: [step1, step2],
      notion,
      difficulty,
      ficheId: ficId,
      source: SOURCE_V47,
      isOfficial: true,
      estimatedSeconds: difficulty === 'difficile' ? 45 : difficulty === 'moyen' ? 35 : 25,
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
      `[v47.0] ${subject.id} : ${chapters.length} chapitres générés pour ${count} attendus (thèmes : ${themes.length}). Zone ${zone}.`
    );
  }

  return { chapters, courses, fiches, questions, flashcards };
}
