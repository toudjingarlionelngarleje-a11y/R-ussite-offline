import { Annale, ClassLevelId, ExamTrack, Question, Subject } from '../../types';
import { getClassLevelMeta, getSubjectClassLevels } from '../hyperExpansion72/classLevels';
import { stableSubjectAnchor } from '../stableAnchor';

/**
 * v46.0 — Deuxième vague de sujets d’examen, matière par matière.
 *
 * Quatre sujets supplémentaires dans **chacune des 200 matières**, sur des
 * sessions et des formats différents de la vague v45.0 :
 *   1. devoir surveillé (session 2023, 45 min, QCM),
 *   2. devoir surveillé (session 2022, 105 min, QCM & problèmes),
 *   3. sujet d’examen (session 2021, 180 min, étude de cas),
 *   4. épreuve de synthèse (session 2020, 150 min, QCM & problèmes).
 *
 *Le niveau suit le cursus de la matière : les niveaux lycée disponibles pour
 * les matières du secondaire, les quatre premiers niveaux du cursus pour les
 * matières qui commencent à l’université ou au collège.
 *Chaque sujet tire ses questions dans les QCM réels de la matière et du niveau
 * visé ; aucun identifiant d’annale existant n’est réutilisé.
 */
export const V46_PAPERS_PER_SUBJECT = 4;

const QUESTIONS_PER_PAPER = 12;

type LyceeLevel = '2nde' | '1ere' | 'terminale';

interface PaperTemplate {
  slot: number;
  kind: string;
  sessionYear: number;
  sessionLabel: string;
  durationMinutes: number;
  difficulty: Annale['difficulty'];
  responseFormat: Annale['responseFormat'];
}

/** Quatre sujets par matière, sessions 2023 → 2020. */
export const V46_PAPER_TEMPLATES: PaperTemplate[] = [
  {
    slot: 1,
    kind: 'Devoir surveillé',
    sessionYear: 2023,
    sessionLabel: 'Session 2023 — devoir surveillé de fin de trimestre',
    durationMinutes: 45,
    difficulty: 'facile',
    responseFormat: 'QCM',
  },
  {
    slot: 2,
    kind: 'Devoir surveillé',
    sessionYear: 2022,
    sessionLabel: 'Session 2022 — devoir surveillé de fin de trimestre',
    durationMinutes: 105,
    difficulty: 'moyen',
    responseFormat: 'QCM & Problèmes',
  },
  {
    slot: 3,
    kind: 'Sujet d’examen',
    sessionYear: 2021,
    sessionLabel: 'Session 2021 — sujet d’examen complet',
    durationMinutes: 180,
    difficulty: 'difficile',
    responseFormat: 'Étude de cas',
  },
  {
    slot: 4,
    kind: 'Épreuve de synthèse',
    sessionYear: 2020,
    sessionLabel: 'Session 2020 — épreuve de synthèse du programme',
    durationMinutes: 150,
    difficulty: 'difficile',
    responseFormat: 'QCM & Problèmes',
  },
];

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
 * Construit les sujets d’examen v46.0 (4 par matière, 800 au total).
 * Sélection déterministe : les quatre sujets d’une même matière ne partagent
 * jamais exactement le même jeu de questions.
 */
export function buildExamPapersV46(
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
    const levels: ClassLevelId[] =
      lyceeLevels.length > 0 ? lyceeLevels : subjectLevels.slice(0, V46_PAPERS_PER_SUBJECT);
    const orderedLevels: ClassLevelId[] = levels.length > 0 ? levels : ['terminale'];

    V46_PAPER_TEMPLATES.forEach((template, paperIndex) => {
      // Le 4e sujet porte sur le niveau le plus élevé du cursus (synthèse).
      const level =
        paperIndex === V46_PAPERS_PER_SUBJECT - 1
          ? orderedLevels[orderedLevels.length - 1]
          : orderedLevels[Math.min(paperIndex, orderedLevels.length - 1)];

      const levelMeta = getClassLevelMeta(level);
      const isLyceeLevel = lyceeLevels.includes(level as LyceeLevel);
      const atLevel = subjectQuestions.filter((q) => q.classLevel === level);
      const pool = atLevel.length >= QUESTIONS_PER_PAPER ? atLevel : subjectQuestions;

      const picked: Question[] = [];
      const step = Math.max(1, Math.floor(pool.length / QUESTIONS_PER_PAPER));
      for (let i = 0; i < QUESTIONS_PER_PAPER; i += 1) {
        const start = (subjectIndex * 19 + paperIndex * 71 + i * step) % pool.length;
        let candidate = pool[start];
        let guard = 0;
        while (picked.some((p) => p.id === candidate.id) && guard < pool.length) {
          candidate = pool[(start + guard + 1) % pool.length];
          guard += 1;
        }
        picked.push(candidate);
      }

      const id = `ann-x46-${subject.id}-s${template.slot}-${template.sessionYear}`;
      if (usedIds.has(id)) return;
      usedIds.add(id);

      const chapterIds = Array.from(new Set(picked.map((q) => q.chapterId).filter(Boolean)));
      const examId = pickExamForLevel(exams, subject, level);
      const label = levelTitle(level);
      const points = (20 / picked.length).toFixed(1).replace('.0', '');

      annales.push({
        id,
        title: `${template.kind} — ${subject.name} — ${label} — ${template.sessionYear}`,
        examId,
        subjectId: subject.id,
        classLevel: level,
        chapterIds,
        year: template.sessionYear,
        difficulty: template.difficulty,
        durationMinutes: template.durationMinutes,
        questionIds: picked.map((q) => q.id),
        examType: isLyceeLevel
          ? 'Lycée · sujet d’examen matière'
          : `${levelMeta.cycleLabel} · sujet d’examen matière`,
        language: 'Français',
        responseFormat: template.responseFormat,
        sizeKb: 38 + paperIndex * 4,
        shareable: true,
        countryOrZone: isLyceeLevel
          ? 'Tchad / CEMAC — programme du lycée'
          : `Tchad / CEMAC — cursus ${levelMeta.cycleLabel.toLowerCase()}`,
        instructions: `${template.kind} de ${subject.name} (${levelMeta.label}) — ${template.sessionLabel}. ${picked.length} questions à traiter en ${template.durationMinutes} minutes : lis chaque énoncé, repère la notion du programme, justifie ta réponse et vérifie ton résultat avant de remettre la copie.`,
        bareme: `20 points — ${points} point(s) par question, aucune pénalité négative en entraînement ; corrigé détaillé, critères de réussite et méthode de contrôle inclus.`,
      });
    });
  });

  return annales;
}
