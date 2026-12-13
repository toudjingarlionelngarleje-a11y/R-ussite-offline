import { Annale, ClassLevelId, ExamTrack, Question, Subject } from '../../types';
import { getClassLevelMeta, getSubjectClassLevels } from '../hyperExpansion72/classLevels';
import { stableSubjectAnchor } from '../stableAnchor';

/**
 * v45.0 — Sujets d’examen du lycée, matière par matière.
 *
 * Chaque matière reçoit **trois sujets d’examen supplémentaires** adossés aux
 * QCM réels déjà présents dans la matière :
 *   • Seconde (2nde) — sujet d’entraînement,
 *   • Première (1ère) — sujet d’entraînement,
 *   • Terminale (Tle) — sujet type bac / bac blanc.
 *
 * Les matières qui n’ont pas de niveau lycée dans leur cursus (21 matières
 * universitaires : L1 → Master) reçoivent leurs trois sujets au niveau d’entrée
 * de leur cursus, afin que **chaque matière** dispose de nouveaux sujets.
 * Aucun identifiant d’annale existant n’est réutilisé et chaque sujet tire ses
 * questions parmi les QCM de la matière au niveau visé.
 */
export const V45_PAPERS_PER_SUBJECT = 3;

type LyceeLevel = '2nde' | '1ere' | 'terminale';

interface PaperTemplate {
  level: LyceeLevel;
  slug: string;
  sessionYear: number;
  sessionLabel: string;
  durationMinutes: number;
  difficulty: Annale['difficulty'];
  responseFormat: Annale['responseFormat'];
  titlePrefix: string;
}

/** Trois sujets par matière : Seconde, Première, Terminale (sessions glissantes). */
export const V45_PAPER_TEMPLATES: PaperTemplate[] = [
  {
    level: '2nde',
    slug: '2nde',
    sessionYear: 2026,
    sessionLabel: 'Session 2026 — sujet d’entraînement',
    durationMinutes: 60,
    difficulty: 'moyen',
    responseFormat: 'QCM',
    titlePrefix: 'Sujet d’examen — Seconde',
  },
  {
    level: '1ere',
    slug: '1ere',
    sessionYear: 2025,
    sessionLabel: 'Session 2025 — sujet d’entraînement',
    durationMinutes: 90,
    difficulty: 'moyen',
    responseFormat: 'QCM & Problèmes',
    titlePrefix: 'Sujet d’examen — Première',
  },
  {
    level: 'terminale',
    slug: 'terminale',
    sessionYear: 2024,
    sessionLabel: 'Session 2026 — sujet type bac / bac blanc',
    durationMinutes: 120,
    difficulty: 'difficile',
    responseFormat: 'QCM & Problèmes',
    titlePrefix: 'Bac blanc — Terminale',
  },
];

const QUESTIONS_PER_PAPER = 10;

const LYCEe_LEVELS: LyceeLevel[] = ['2nde', '1ere', 'terminale'];

/** Libellés lisibles dans les titres (les métadonnées gardent leurs libellés longs). */
const LEVEL_TITLES: Partial<Record<ClassLevelId, string>> = {
  '2nde': 'Seconde',
  '1ere': 'Première',
  terminale: 'Terminale',
  l1: 'Licence 1',
  l2: 'Licence 2',
  l3: 'Licence 3',
  master: 'Master',
  '6e': 'Sixième',
  '5e': 'Cinquième',
  '4e': 'Quatrième',
  '3e': 'Troisième',
};

function levelTitle(level: ClassLevelId): string {
  return LEVEL_TITLES[level] ?? getClassLevelMeta(level).shortLabel;
}

/** Durée d’épreuve cohérente avec le niveau visé. */
const DURATION_BY_LEVEL: Partial<Record<ClassLevelId, number>> = {
  '2nde': 60,
  '1ere': 90,
  terminale: 120,
};

function difficultyFor(level: ClassLevelId, isLyceeLevel: boolean): Annale['difficulty'] {
  return isLyceeLevel && level === 'terminale' ? 'difficile' : 'moyen';
}

function pickExamForLevel(exams: ExamTrack[], subject: Subject, level: ClassLevelId): string {
  const matching = exams.filter(
    (exam) =>
      exam.subjectIds.includes(subject.id) &&
      ((exam.classLevels ?? []).includes(level) || (exam.classLevels ?? []).length === 0)
  );
  if (matching.length > 0) return matching[0].id;
  const bySubject = exams.filter((exam) => exam.subjectIds.includes(subject.id));
  if (bySubject.length > 0) return bySubject[0].id;
  return subject.examIds[0] ?? 'bac-general';
}

/**
 * Construit les sujets d’examen lycée v45.0 (3 par matière, 600 au total).
 * Les questions sont tirées de façon déterministe : deux sujets d’une même
 * matière ne partagent pas le même jeu de questions.
 */
export function buildLyceePapersV45(
  subjects: Subject[],
  questions: Question[],
  exams: ExamTrack[]
): Annale[] {
  const bySubject = new Map<string, Question[]>();
  for (const question of questions) {
    const bucket = bySubject.get(question.subjectId);
    if (bucket) bucket.push(question);
    else bySubject.set(question.subjectId, [question]);
  }

  const annales: Annale[] = [];
  const usedIds = new Set<string>();

  subjects.forEach((subject) => {
    // v79.1 — ancre stable : la sélection ne doit pas dépendre du périmètre chargé
    const subjectIndex = stableSubjectAnchor(subject.id);
    const subjectQuestions = bySubject.get(subject.id) ?? [];
    if (subjectQuestions.length === 0) return;

    const subjectLevels = getSubjectClassLevels(subject.id);
    const lyceeLevels = LYCEe_LEVELS.filter((level) => subjectLevels.includes(level));
    // Matières sans lycée : les trois sujets suivent les premiers niveaux du cursus
    // (L1 → L3 pour l’université, sixième → quatrième pour le collège).
    const availableLevels: ClassLevelId[] =
      lyceeLevels.length > 0 ? lyceeLevels : subjectLevels.slice(0, V45_PAPERS_PER_SUBJECT);
    const levels = availableLevels.length > 0 ? availableLevels : (['terminale'] as ClassLevelId[]);

    V45_PAPER_TEMPLATES.forEach((template, paperIndex) => {
      const level = levels[paperIndex % levels.length];
      const levelMeta = getClassLevelMeta(level);
      const atLevel = subjectQuestions.filter((q) => q.classLevel === level);
      const pool = atLevel.length >= QUESTIONS_PER_PAPER ? atLevel : subjectQuestions;

      const picked: Question[] = [];
      const step = Math.max(1, Math.floor(pool.length / QUESTIONS_PER_PAPER));
      for (let i = 0; i < QUESTIONS_PER_PAPER; i += 1) {
        const start =
          (subjectIndex * 17 + paperIndex * 53 + i * step) % pool.length;
        let candidate = pool[start];
        let guard = 0;
        while (picked.some((p) => p.id === candidate.id) && guard < pool.length) {
          candidate = pool[(start + guard + 1) % pool.length];
          guard += 1;
        }
        picked.push(candidate);
      }

      const chapterIds = Array.from(new Set(picked.map((q) => q.chapterId).filter(Boolean)));
      const examId = pickExamForLevel(exams, subject, level);
      const id = `ann-x45-${subject.id}-${template.slug}-${template.sessionYear}`;
      if (usedIds.has(id)) return;
      usedIds.add(id);

      const points = (20 / picked.length).toFixed(1).replace('.0', '');
      const label = levelTitle(level);
      const isLyceeLevel = lyceeLevels.includes(level as LyceeLevel);
      const prefix = isLyceeLevel && level === 'terminale' ? 'Bac blanc' : 'Sujet d’examen';
      const durationMinutes = DURATION_BY_LEVEL[level] ?? template.durationMinutes;
      const difficulty = difficultyFor(level, isLyceeLevel);
      const sessionLabel = `Session ${template.sessionYear} — ${
        prefix === 'Bac blanc' ? 'sujet type bac / bac blanc' : 'sujet d’entraînement'
      }`;
      annales.push({
        id,
        title: `${prefix} — ${subject.name} — ${label} — ${template.sessionYear}`,
        examId,
        subjectId: subject.id,
        classLevel: level,
        chapterIds,
        year: template.sessionYear,
        difficulty,
        durationMinutes,
        questionIds: picked.map((q) => q.id),
        examType: isLyceeLevel ? 'Lycée · sujet d’examen matière' : `${levelMeta.cycleLabel} · sujet d’examen matière`,
        language: 'Français',
        responseFormat: template.responseFormat,
        sizeKb: 34 + paperIndex * 3,
        shareable: true,
        countryOrZone: 'Tchad / CEMAC — programme du lycée',
        instructions: `${prefix} de ${subject.name} (${levelMeta.label}) — ${sessionLabel}. ${picked.length} questions à traiter en ${durationMinutes} minutes : lis chaque énoncé, identifie la notion du programme puis justifie ta réponse.`,
        bareme: `20 points — ${points} point(s) par question, aucune pénalité négative en entraînement ; corrigé détaillé et méthode de contrôle inclus.`,
      });
    });
  });

  return annales;
}

export const V45_PAPER_COUNT = V45_PAPERS_PER_SUBJECT;
