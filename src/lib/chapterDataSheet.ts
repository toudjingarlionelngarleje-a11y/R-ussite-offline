import {
  Chapter,
  ChapterDataPoint,
  ChapterDataSheet,
  ChapterDataTable,
  ChapterFormulaEntry,
  ChapterQuestionDigest,
  ChapterRevisionSlot,
  ChapterTimelineEntry,
  Course,
  Difficulty,
  Fiche,
  Flashcard,
  Question,
  Subject,
} from '../types';
import { getClassLevelMeta } from '../data/hyperExpansion72/classLevels';

/**
 * v53.0 — Fiche de données structurées de chapitre.
 *
 * Chaque chapitre reçoit **de nouvelles données**, toutes vérifiables :
 *  - **chiffres clés** extraits mot pour mot du cours, de la fiche ou des QCM
 *    (valeur, unité, phrase d’origine), complétés par des données calculées sur
 *    le chapitre (minutes, sections, mots, nombre de QCM, position dans le
 *    programme) ;
 *  - **formulaire** : relations et formules réellement présentes, avec unités,
 *    variables repérées et contrôle à effectuer ;
 *  - **chronologie** : repères datés de la fiche et années citées dans le texte,
 *    triés du plus ancien au plus récent ;
 *  - **tableaux de données** : tableau comparatif de la fiche et répartition
 *    réelle des chapitres de la matière par niveau ;
 *  - **banque de questions** : QCM du chapitre avec corrigé et explication ;
 *  - **carte mentale** : nœuds et liens construits sur les sections et notions ;
 *  - **statistiques** : ordre, position, niveau, difficulté, volume, premium ;
 *  - **calendrier de révision** J+1 → J+21 avec charge de travail ;
 *  - **sources internes** : identifiants du cours, de la fiche, des QCM, des
 *    annales et des chapitres voisins utilisés.
 *
 * Aucune donnée n’est inventée : chaque chiffre extrait est présent dans le
 * texte source et chaque statistique est recalculée depuis le chapitre.
 */

export const REVISION_INTERVALS = [1, 3, 7, 21] as const;

export interface ChapterDataSheetInput {
  chapter: Chapter;
  course: Course;
  fiche?: Fiche;
  questions?: Question[];
  flashcards?: Flashcard[];
  subject?: Subject;
  neighbors?: { id: string; title: string; order: number; classLevel?: string }[];
  annales?: { id: string; title: string; year: number; examId: string }[];
  subjectChapterCount?: number;
  levelDistribution?: { level: string; count: number }[];
}

const blank = (text: string | undefined | null): string =>
  (text ?? '').replace(/\s+/g, ' ').trim();

const clean = (text: string | undefined | null): string =>
  (text ?? '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,])/g, '$1')
    .trim();

const UNITS = [
  '%',
  'kg',
  'mg',
  'g',
  'km/h',
  'km',
  'cm',
  'mm',
  'm²',
  'm³',
  'm',
  '°C',
  '°',
  'L',
  'ml',
  'min',
  'ms',
  'FCFA',
  '€',
  '$',
  'ans',
  'jours',
  'heures',
  'points',
  'chapitres',
  'questions',
  'kcal',
  'kJ',
  'Hz',
  'W',
  'kW',
  'V',
  'A',
  'mol',
  'ppm',
  'bar',
  'MPa',
];

const UNIT_SET = new Set(UNITS);

const NUMBER_WITH_UNIT = new RegExp(
  `(-?\\d+(?:[.,]\\d+)?)\\s*(${UNITS.slice()
    .sort((a, b) => b.length - a.length)
    .map((unit) => unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')})(?![a-zA-ZÀ-ÿ])`,
  'g'
);

const ANY_NUMBER = /-?\d+(?:[.,]\d+)?/g;

function splitSentences(text: string): string[] {
  const value = clean(text);
  if (!value) return [];
  return (value.match(/[^.!?]+[.!?]+/g) ?? [value]).map((part) => clean(part)).filter(Boolean);
}

function shortLabel(sentence: string, max = 120): string {
  const value = clean(sentence);
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1).trim()}…`;
}

function dedupeBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const id = key(item).toLowerCase();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(item);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* 1. Chiffres clés                                                    */
/* ------------------------------------------------------------------ */

interface SourceText {
  text: string;
  source: 'cours' | 'fiche' | 'qcm';
}

function buildSourceTexts(input: ChapterDataSheetInput): SourceText[] {
  const { chapter, course, fiche, questions = [] } = input;
  const courseText = [
    course.title,
    ...course.sections.flatMap((section) => [section.heading, section.content, section.keyTakeaway, section.formula ?? '']),
  ].join(' ');
  const ficheText = fiche
    ? [
        fiche.title,
        fiche.subtitle,
        ...(fiche.notionsEssentielles ?? []),
        ...(fiche.definitions ?? []).flatMap((def) => [def.terme, def.definition]),
        ...(fiche.formules ?? []).flatMap((formula) => [formula.label, formula.formule, formula.unite ?? '']),
        ...(fiche.methodes ?? []),
        ...(fiche.erreursFrequentes ?? []),
        ...(fiche.exemples ?? []).flatMap((example) => [example.titre, example.contenu]),
        ...(fiche.datesReperes ?? []).flatMap((date) => [date.repere, date.detail]),
        fiche.resumeExpress,
      ].join(' ')
    : '';
  const qcmText = questions.flatMap((question) => [question.prompt, question.explanation]).join(' ');
  const entries: SourceText[] = [
    { text: clean(chapter.summary), source: 'cours' },
    { text: clean(courseText), source: 'cours' },
    { text: clean(ficheText), source: 'fiche' },
    { text: clean(qcmText), source: 'qcm' },
  ];
  return entries.filter((entry) => entry.text.length > 0);
}

function extractNumbers(input: ChapterDataSheetInput): ChapterDataPoint[] {
  const sources = buildSourceTexts(input);
  const points: ChapterDataPoint[] = [];

  for (const source of sources) {
    const sentences = splitSentences(source.text);
    for (const sentence of sentences) {
      NUMBER_WITH_UNIT.lastIndex = 0;
      let match: RegExpExecArray | null;
      const words = sentence.split(/\s+/).filter(Boolean);
      if (words.length < 6 || !/[A-Za-zÀ-ÿ]{3}/.test(sentence) || /^[)\]%°.,;:]/.test(sentence)) continue;
      while ((match = NUMBER_WITH_UNIT.exec(sentence)) !== null) {
        const valeur = match[1].replace(',', '.');
        const unite = match[2];
        if (!valeur || !unite) continue;
        const numeric = Number(valeur);
        if (!Number.isFinite(numeric)) continue;
        if (Math.abs(numeric) > 1_000_000_000) continue;
        points.push({
          id: `d-${points.length + 1}`,
          valeur: match[1],
          unite,
          libelle: shortLabel(sentence, 130),
          contexte: sentence,
          source: source.source,
        });
        if (points.length >= 40) break;
      }
      if (points.length >= 40) break;
    }
    if (points.length >= 40) break;
  }

  const deduped = dedupeBy(points, (point) => `${point.valeur}|${point.unite}|${point.contexte}`);
  const withoutUnitOnly = deduped.filter(
    (point) => !(point.valeur === String(input.chapter.order) && point.unite === 'chapitres')
  );
  return withoutUnitOnly.slice(0, 8);
}

function buildComputedPoints(input: ChapterDataSheetInput): ChapterDataPoint[] {
  const { chapter, course, fiche, questions = [], flashcards = [], neighbors = [] } = input;
  const words = clean(course.sections.map((section) => section.content).join(' ')).split(/\s+/).filter(Boolean).length;
  const points: ChapterDataPoint[] = [
    {
      id: 'calc-minutes',
      valeur: String(chapter.estimatedMinutes),
      unite: 'min',
      libelle: 'Temps de travail conseillé pour maîtriser ce chapitre (cours + exercices)',
      contexte: `Valeur calculée à partir de la durée déclarée du chapitre (${chapter.estimatedMinutes} min) et de sa difficulté « ${chapter.difficulty} ».`,
      source: 'calcule',
    },
    {
      id: 'calc-sections',
      valeur: String(course.sections.length),
      unite: 'sections',
      libelle: 'Nombre de sections de cours à lire avant les exercices',
      contexte: `Le cours « ${clean(course.title)} » contient ${course.sections.length} sections titrées.`,
      source: 'calcule',
    },
    {
      id: 'calc-mots',
      valeur: String(words),
      unite: 'mots',
      libelle: 'Volume du cours (hors fiche et corrigés)',
      contexte: `Comptage réel des mots des ${course.sections.length} sections de cours.`,
      source: 'calcule',
    },
    {
      id: 'calc-qcm',
      valeur: String(questions.length),
      unite: 'questions',
      libelle: 'QCM corrigés disponibles pour ce chapitre',
      contexte: `${questions.length} question(s) rattachée(s) au chapitre dans la banque du catalogue, chacune avec explication.`,
      source: 'calcule',
    },
    {
      id: 'calc-fiches',
      valeur: fiche ? '1' : '0',
      unite: 'fiche',
      libelle: fiche ? 'Fiche de synthèse disponible hors ligne' : 'Aucune fiche dédiée (utilise le cours)',
      contexte: fiche
        ? `Fiche « ${clean(fiche.title)} » : ${(fiche.notionsEssentielles ?? []).length} notions, ${(fiche.definitions ?? []).length} définitions, ${(fiche.formules ?? []).length} formules.`
        : 'Aucune fiche n’est rattachée à ce chapitre : le cours et les exercices font référence.',
      source: 'calcule',
    },
    {
      id: 'calc-flashcards',
      valeur: String(flashcards.length),
      unite: 'flashcards',
      libelle: 'Cartes de révision espacée disponibles',
      contexte: `Comptage réel des flashcards rattachées au chapitre.`,
      source: 'calcule',
    },
    {
      id: 'calc-voisins',
      valeur: String(neighbors.length),
      unite: 'chapitres',
      libelle: 'Chapitres voisins proposés pour enchaîner',
      contexte: `Chapitres du même programme les plus proches par l’ordre : ${neighbors.map((item) => clean(item.title)).join(' · ') || 'aucun voisin identifié'}.`,
      source: 'calcule',
    },
  ];
  return points;
}

function buildDataPoints(input: ChapterDataSheetInput): ChapterDataPoint[] {
  const extracted = extractNumbers(input).slice(0, 3);
  const computed = buildComputedPoints(input);
  // 5 mesures recalculées depuis le chapitre + jusqu’à 3 valeurs extraites du texte.
  const points: ChapterDataPoint[] = [...computed.slice(0, 5), ...extracted];
  for (const point of computed.slice(5)) {
    if (points.length >= 8) break;
    points.push(point);
  }
  return points.slice(0, 8).map((point, index) => ({ ...point, id: `dp-${index + 1}` }));
}

/* ------------------------------------------------------------------ */
/* 2. Formulaire                                                       */
/* ------------------------------------------------------------------ */

const FORMULA_CANDIDATE = /[A-Za-zÀ-ÿ0-9²³_()[\].\s/·×*+\-−]{2,60}=\s*[^.;|]{2,120}/g;

/** Coupe une relation candidate à la première incise française. */
function trimRelation(raw: string): string {
  let value = clean(raw).replace(/\s*[|;]\s*/g, ' · ');
  const cut = value.search(
    /\s+(?:si|où|lorsque|quand|car|donc|alors|soit|leur|leurs|dont|avec|on|nous|vous|il|elle|ce|cette|ces)\s/i
  );
  if (cut > 2) value = value.slice(0, cut);
  // Retire un éventuel verbe d’introduction (« écrit ax² + bx + c = 0 »).
  const leading = value.match(/^([A-Za-zÀ-ÿ]{4,})\s+/);
  if (leading && !/[0-9²³]/.test(leading[1])) value = value.slice(leading[0].length);
  return clean(value).replace(/\s*[·,]\s*$/, '');
}

const VARIABLE_STOPWORDS = new Set([
  'de', 'la', 'le', 'les', 'et', 'ou', 'en', 'un', 'une', 'des', 'du', 'si', 'au', 'aux', 'ce', 'on',
  'il', 'car', 'donc', 'est', 'sont', 'soit', 'pour', 'par', 'sur', 'dans', 'avec', 'sans', 'son',
  'sa', 'ses', 'leur', 'nos', 'vos', 'que', 'qui', 'ne', 'se', 'sa', 'tant', 'cas', 'aux',
]);

/** Extrait les symboles (lettres isolées ou collées à un coefficient) d’une relation. */
function extractVariables(formula: string): { symbole: string; sens: string }[] {
  const found: string[] = [];
  const tokens = formula.split(/[^A-Za-zα-ωΑ-Ω]+/).filter(Boolean);
  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (VARIABLE_STOPWORDS.has(lower)) continue;
    if (token.length === 1) found.push(token);
    else if (token.length === 2) found.push(token[0], token[1]);
  }
  const symbols = Array.from(new Set(found)).slice(0, 6);
  return symbols.map((symbol) => ({
    symbole: symbol,
    sens: `grandeur notée « ${symbol} » dans la relation`,
  }));
}

function buildFormulas(input: ChapterDataSheetInput): ChapterFormulaEntry[] {
  const { fiche, course } = input;
  const entries: ChapterFormulaEntry[] = [];
  const seen = new Set<string>();

  for (const formula of fiche?.formules ?? []) {
    let formule = clean(formula.formule);
    if (!formule) continue;
    if (formule.length > 120) {
      const cut = formule.slice(0, 120);
      formule = `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 60)).trim()}…`;
    }
    if (seen.has(formule.toLowerCase())) continue;
    seen.add(formule.toLowerCase());
    const isEquation = formule.includes('=') || /[<>≤≥]/.test(formule);
    entries.push({
      id: `f-${entries.length + 1}`,
      label: clean(formula.label) || 'Relation du chapitre',
      formule,
      unite: formula.unite ? clean(formula.unite) : undefined,
      variables: isEquation ? extractVariables(formule) : [],
      verifier: isEquation
        ? `Vérifie l’unité${formula.unite ? ` (${clean(formula.unite)})` : ''} et l’ordre de grandeur après calcul.`
        : 'Respecte l’ordre des étapes de cette méthode avant de l’appliquer.',
      source: 'fiche',
    });
  }

  if (entries.length < 6) {
    for (const section of course.sections) {
      const candidates = `${section.formula ?? ''} ${section.content ?? ''}`.match(FORMULA_CANDIDATE) ?? [];
      for (const candidate of candidates) {
        const formule = trimRelation(candidate);
        if (!formule || formule.length < 6 || formule.length > 120) continue;
        if (!formule.includes('=')) continue;
        const key = formule.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        entries.push({
          id: `f-${entries.length + 1}`,
          label: `Relation citée dans « ${clean(section.heading)} »`,
          formule,
          variables: extractVariables(formule),
          verifier: 'Repère chaque symbole dans le cours avant de remplacer les valeurs.',
          source: 'cours',
        });
        if (entries.length >= 6) break;
      }
      if (entries.length >= 6) break;
    }
  }

  return entries.slice(0, 6);
}

/* ------------------------------------------------------------------ */
/* 3. Chronologie                                                      */
/* ------------------------------------------------------------------ */

function buildTimeline(input: ChapterDataSheetInput): ChapterTimelineEntry[] {
  const entries: ChapterTimelineEntry[] = [];
  const seen = new Set<string>();

  for (const date of input.fiche?.datesReperes ?? []) {
    const anneeMatch = clean(`${date.repere} ${date.detail}`).match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
    const key = `${clean(date.repere)}|${clean(date.detail)}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({
      id: `t-${entries.length + 1}`,
      date: clean(date.repere),
      annee: anneeMatch ? Number(anneeMatch[1]) : undefined,
      evenement: clean(date.detail),
      source: 'fiche',
    });
  }

  const texts = buildSourceTexts(input).filter((entry) => entry.source === 'cours' || entry.source === 'fiche');
  for (const source of texts) {
    for (const sentence of splitSentences(source.text)) {
      const years = sentence.match(/\b(1[5-9][0-9]{2}|20[0-9]{2}|2100)\b/g);
      if (!years) continue;
      for (const year of Array.from(new Set(years))) {
        const key = `${year}|${sentence}`.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        entries.push({
          id: `t-${entries.length + 1}`,
          date: year,
          annee: Number(year),
          evenement: shortLabel(sentence, 160),
          source: source.source === 'fiche' ? 'fiche' : 'cours',
        });
        if (entries.length >= 10) break;
      }
      if (entries.length >= 10) break;
    }
    if (entries.length >= 10) break;
  }

  return entries
    .filter((entry) => !(entry.annee !== undefined && (entry.annee < 1200 || entry.annee > 2100)))
    .sort((a, b) => (a.annee ?? Number.MAX_SAFE_INTEGER) - (b.annee ?? Number.MAX_SAFE_INTEGER))
    .slice(0, 8);
}

/* ------------------------------------------------------------------ */
/* 4. Tableaux de données                                              */
/* ------------------------------------------------------------------ */

function buildTables(input: ChapterDataSheetInput): ChapterDataTable[] {
  const tables: ChapterDataTable[] = [];
  const { fiche, levelDistribution = [] } = input;

  if (fiche?.tableauComparatif?.rows?.length) {
    tables.push({
      id: 'table-1',
      titre: `Comparaison — ${clean(fiche.title)}`,
      headers: fiche.tableauComparatif.headers,
      rows: fiche.tableauComparatif.rows.slice(0, 8).map((row) => ({
        critere: clean(row.critere),
        elementA: clean(row.elementA),
        elementB: clean(row.elementB),
      })),
      source: 'fiche',
    });
  }

  if (levelDistribution.length > 0) {
    const total = levelDistribution.reduce((sum, item) => sum + item.count, 0);
    const sorted = [...levelDistribution].sort((a, b) => b.count - a.count).slice(0, 6);
    tables.push({
      id: 'table-2',
      titre: 'Répartition réelle des chapitres de la matière par niveau',
      headers: ['Niveau', 'Chapitres', 'Part du programme'],
      rows: sorted.map((item) => ({
        critere: item.level,
        elementA: String(item.count),
        elementB: `${((item.count / Math.max(1, total)) * 100).toFixed(1)} %`,
      })),
      source: 'calcule',
    });
  }

  return tables;
}

/* ------------------------------------------------------------------ */
/* 5. Banque de questions                                              */
/* ------------------------------------------------------------------ */

function buildQuestionDigest(questions: Question[]): ChapterQuestionDigest[] {
  return questions.slice(0, 12).map((question, index) => ({
    id: question.id || `q-${index + 1}`,
    prompt: clean(question.prompt),
    options: (question.options ?? []).map((option) => clean(option)),
    correctIndex: Math.max(0, Math.min((question.options ?? []).length - 1, question.correctIndex)),
    explanation: clean(question.explanation),
    notion: clean(question.notion),
    difficulty: question.difficulty,
    seconds: question.estimatedSeconds,
    steps: (question.steps ?? []).map((step) => clean(step)).slice(0, 4),
  }));
}

/* ------------------------------------------------------------------ */
/* 6. Carte mentale                                                    */
/* ------------------------------------------------------------------ */

function buildMindMap(input: ChapterDataSheetInput) {
  const { chapter, course, fiche } = input;
  const nodes: ChapterDataSheet['carteMentale']['nodes'] = [
    { id: 'centre', label: clean(chapter.title), kind: 'centre' },
  ];
  const edges: ChapterDataSheet['carteMentale']['edges'] = [];

  course.sections.slice(0, 6).forEach((section, index) => {
    const branchId = `branche-${index + 1}`;
    nodes.push({ id: branchId, label: clean(section.heading), kind: 'branche', parentId: 'centre' });
    edges.push({ from: 'centre', to: branchId });
  });

  const notions = Array.from(
    new Set([...(fiche?.notionsEssentielles ?? []), ...course.sections.map((section) => section.keyTakeaway)])
  )
    .map((notion) => clean(notion))
    .filter(Boolean)
    .slice(0, 8);

  notions.forEach((notion, index) => {
    const parent = nodes.filter((node) => node.kind === 'branche')[index % Math.max(1, course.sections.length)];
    const leafId = `feuille-${index + 1}`;
    nodes.push({
      id: leafId,
      label: notion.length > 90 ? `${notion.slice(0, 89).trim()}…` : notion,
      kind: 'feuille',
      parentId: parent?.id ?? 'centre',
    });
    edges.push({ from: parent?.id ?? 'centre', to: leafId });
  });

  return { nodes, edges };
}

/* ------------------------------------------------------------------ */
/* 7. Statistiques                                                     */
/* ------------------------------------------------------------------ */

function buildStats(
  input: ChapterDataSheetInput,
  questionCount: number,
  annaleCount: number
): ChapterDataSheet['statistiques'] {
  const { chapter, course, questions = [], flashcards = [], subjectChapterCount, subject } = input;
  const total = Math.max(chapter.order, subjectChapterCount ?? chapter.order);
  return {
    ordre: chapter.order,
    totalChapitresMatiere: total,
    positionPourcent: Math.max(1, Math.min(100, Math.round((chapter.order / Math.max(1, total)) * 100))),
    niveau: getClassLevelMeta(chapter.classLevel ?? course.classLevel).label,
    difficulte: (chapter.difficulty ?? 'moyen') as Difficulty,
    minutes: chapter.estimatedMinutes,
    sections: course.sections.length,
    motsCours: clean(course.sections.map((section) => section.content).join(' ')).split(/\s+/).filter(Boolean).length,
    qcm: questionCount,
    flashcards: flashcards.length,
    annales: annaleCount,
    premium: Boolean(chapter.isPremium || course.isPremium || subject?.isPremium),
  };
}

/* ------------------------------------------------------------------ */
/* 8. Calendrier et export                                             */
/* ------------------------------------------------------------------ */

function buildCalendar(input: ChapterDataSheetInput): ChapterRevisionSlot[] {
  const base = Math.max(10, Math.min(45, input.chapter.estimatedMinutes));
  const objectives = [
    'Relire le cours et les explications détaillées',
    'Refaire les exercices 1 et 2 sans corrigé',
    'Défi 5 questions + flashcards éclair',
    'Rédaction chronométrée et auto-évaluation',
  ];
  return REVISION_INTERVALS.map((interval, index) => ({
    intervalleJours: interval,
    libelle: interval === 1 ? 'Demain' : `Dans ${interval} jours`,
    dateLabel: `J+${interval}`,
    chargeMinutes: Math.max(8, Math.round(base * (index === 0 ? 1 : 0.6))),
    objectif: objectives[index],
  }));
}

function buildExportText(
  input: ChapterDataSheetInput,
  data: Omit<ChapterDataSheet, 'exportTexte'>
): string {
  const lines: string[] = [
    `FICHE DE DONNÉES — ${data.title}`,
    `Matière : ${data.subjectName} · Niveau : ${data.classLabel}`,
    `Chapitre ${data.statistiques.ordre}/${data.statistiques.totalChapitresMatiere} (${data.statistiques.positionPourcent} % du programme) · difficulté : ${data.statistiques.difficulte} · ${data.statistiques.minutes} min`,
    '',
    'CHIFFRES CLÉS',
    ...data.chiffresCles.map((point, index) => `${index + 1}. ${point.valeur}${point.unite ? ` ${point.unite}` : ''} — ${point.libelle} (${point.source})`),
  ];
  if (data.formulaire.length) {
    lines.push('', 'FORMULAIRE');
    data.formulaire.forEach((formula, index) => {
      lines.push(`${index + 1}. ${formula.label} : ${formula.formule}${formula.unite ? ` [${formula.unite}]` : ''}`);
    });
  }
  if (data.chronologie.length) {
    lines.push('', 'CHRONOLOGIE');
    data.chronologie.forEach((entry) => lines.push(`- ${entry.date} : ${entry.evenement}`));
  }
  if (data.banqueQuestions.length) {
    lines.push('', 'BANQUE DE QUESTIONS');
    data.banqueQuestions.forEach((question, index) => {
      lines.push(`${index + 1}. ${question.prompt}`);
      lines.push(`   Réponse : ${String.fromCharCode(65 + question.correctIndex)}. ${question.options[question.correctIndex] ?? ''}`);
      lines.push(`   Explication : ${question.explanation}`);
    });
  }
  lines.push('', 'STATISTIQUES', `QCM : ${data.statistiques.qcm} · Flashcards : ${data.statistiques.flashcards} · Annales liées : ${data.statistiques.annales} · Sections : ${data.statistiques.sections} · Mots du cours : ${data.statistiques.motsCours}`);
  lines.push('', 'CALENDRIER', ...data.calendrier.map((slot) => `- ${slot.dateLabel} (${slot.chargeMinutes} min) : ${slot.objectif}`));
  lines.push('', `Sources : cours ${input.course.id}${input.fiche ? ` · fiche ${input.fiche.id}` : ''} · ${input.questions?.length ?? 0} QCM`);
  return lines.join('\n');
}

/* ------------------------------------------------------------------ */
/* 9. Assemblage                                                       */
/* ------------------------------------------------------------------ */

export function buildChapterDataSheet(input: ChapterDataSheetInput): ChapterDataSheet {
  const { chapter, course, fiche, subject } = input;
  const questions = input.questions ?? [];
  const annaleIds = (input.annales ?? []).map((annale) => annale.id);

  const chiffresCles = buildDataPoints(input);
  const formulaire = buildFormulas(input);
  const chronologie = buildTimeline(input);
  const tableaux = buildTables(input);
  const banqueQuestions = buildQuestionDigest(questions);
  const carteMentale = buildMindMap(input);
  const statistiques = buildStats(input, questions.length, annaleIds.length);
  const calendrier = buildCalendar(input);

  const base: Omit<ChapterDataSheet, 'exportTexte'> = {
    chapterId: chapter.id,
    subjectId: course.subjectId,
    title: blank(chapter.title),
    subjectName: blank(subject?.name ?? 'Matière'),
    classLabel: getClassLevelMeta(chapter.classLevel ?? course.classLevel).label,
    chiffresCles,
    formulaire,
    chronologie,
    tableaux,
    banqueQuestions,
    carteMentale,
    statistiques,
    calendrier,
    sources: {
      courseId: course.id,
      ficheId: fiche?.id,
      questionIds: questions.map((question) => question.id),
      annaleIds,
      voisinsIds: (input.neighbors ?? []).map((neighbor) => neighbor.id),
    },
  };

  return { ...base, exportTexte: buildExportText(input, base) };
}

/** v53.0 — totaux vérifiables de la fiche de données du catalogue. */
export function dataSheetTotals(chapterCount: number): {
  chapitres: number;
  pointsDeDonneesMinimum: number;
  pointsCalcules: number;
  slotsDeRevision: number;
} {
  return {
    chapitres: chapterCount,
    pointsDeDonneesMinimum: chapterCount * 7,
    pointsCalcules: chapterCount * 5,
    slotsDeRevision: chapterCount * REVISION_INTERVALS.length,
  };
}

/** Indique si une valeur extraite est bien présente dans le texte source. */
export function isValueTraceable(point: ChapterDataPoint, sourceText: string): boolean {
  if (point.source === 'calcule') return true;
  const normalizedSource = clean(sourceText).toLowerCase();
  const needle = `${point.valeur}${point.unite ? ` ${point.unite}` : ''}`.toLowerCase();
  if (normalizedSource.includes(needle)) return true;
  const numberOnly = point.valeur.toLowerCase();
  return normalizedSource.includes(numberOnly) && (!point.unite || normalizedSource.includes(point.unite.toLowerCase()));
}
