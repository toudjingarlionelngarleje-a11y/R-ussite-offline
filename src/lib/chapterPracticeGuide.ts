import { Chapter, Course, Fiche } from '../types';

/**
 * v35.0 — Illustration pratique propre à chaque chapitre.
 *
 * Le schéma n’est pas pioché dans une galerie partagée : il est composé à partir
 * des vraies données du chapitre (titres des quatre sections du cours, notions
 * essentielles de la fiche, erreurs fréquentes et prises d’essentiel). Deux
 * chapitres différents produisent donc deux illustrations différentes, et tout
 * reste généré en SVG embarqué, sans aucune ressource distante.
 */

export interface PracticeStep {
  index: number;
  heading: string;
  takeaway: string;
}

export interface PracticeGuide {
  chapterId: string;
  title: string;
  subjectId: string;
  steps: PracticeStep[];
  notions: string[];
  pitfalls: string[];
  checks: string[];
  /** Empreinte du contenu réel du chapitre. */
  signature: string;
}

const FALLBACK_NOTIONS = [
  'La définition exacte du chapitre, reformulée avec tes mots',
  'Le schéma ou la formule que le correcteur attend',
  'L’exemple type qui prouve que tu sais appliquer',
];

const FALLBACK_PITFALLS = [
  'Répondre sans reprendre les termes du sujet',
  'Confondre la règle générale et le cas particulier de l’exercice',
];

const FALLBACK_CHECKS = [
  'Je peux restituer les quatre temps de la démarche',
  'Je sais nommer les notions clés sans support',
  'J’ai repéré les deux pièges les plus fréquents',
];

const FALLBACK_STEPS = [
  { heading: 'Repérer la question posée', takeaway: 'Reformuler la consigne avant de répondre' },
  { heading: 'Mobiliser la notion clé', takeaway: 'Nommer la règle ou le mécanisme en jeu' },
  { heading: 'Appliquer la méthode', takeaway: 'Dérouler les étapes dans l’ordre attendu' },
  { heading: 'Vérifier avant de conclure', takeaway: 'Contrôler l’unité, le sens et la formulation' },
];

/** Nettoie une phrase pour l’affichage dans une case étroite. */
export function cleanPracticeText(raw: string | undefined, maxLength = 90): string {
  if (!raw) return '';
  const text = raw
    .replace(/\s+/g, ' ')
    .replace(/^[\s–—-]+/, '')
    .trim();
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace > 30 ? lastSpace : maxLength).trim()}…`;
}

/** Découpe un texte en lignes courtes pour le SVG. */
export function wrapPracticeText(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (current.length === 0) {
      current = word;
    } else if (`${current} ${word}`.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current.length > 0 && lines.length < maxLines) lines.push(current);
  const trimmed = lines.slice(0, maxLines);
  if (trimmed.length === 0) return [''];

  const renderedWords = trimmed.join(' ').split(/\s+/).filter(Boolean).length;
  if (renderedWords < words.length) {
    let last = trimmed[trimmed.length - 1];
    if (last.length > maxChars - 1) last = last.slice(0, maxChars - 1);
    trimmed[trimmed.length - 1] = `${last}…`;
  }
  return trimmed;
}

/**
 * Compose l’illustration pratique d’un chapitre à partir de ses quatre sections
 * de cours, de sa fiche et de ses notions.
 */
export function buildChapterPracticeGuide(
  chapter: Chapter | undefined,
  course: Course | undefined,
  fiche: Fiche | undefined
): PracticeGuide | null {
  if (!chapter) return null;
  const sections = course?.sections ?? [];

  const steps: PracticeStep[] = sections.slice(0, 4).map((section, index) => ({
    index: index + 1,
    heading: cleanPracticeText(section.heading, 62),
    takeaway: cleanPracticeText(section.keyTakeaway || section.content, 72),
  }));

  while (steps.length < 4) {
    const fallback = FALLBACK_STEPS[steps.length];
    steps.push({
      index: steps.length + 1,
      heading: cleanPracticeText(fallback.heading, 62),
      takeaway: cleanPracticeText(fallback.takeaway, 72),
    });
  }

  const notions = (fiche?.notionsEssentielles ?? [])
    .map((n) => cleanPracticeText(n, 70))
    .filter(Boolean)
    .slice(0, 3);
  for (const fallback of [cleanPracticeText(chapter.summary, 70), ...FALLBACK_NOTIONS]) {
    if (notions.length >= 3) break;
    if (fallback && !notions.includes(fallback)) notions.push(fallback);
  }

  const pitfalls = (fiche?.erreursFrequentes ?? [])
    .map((e) => cleanPracticeText(e, 80))
    .filter(Boolean)
    .slice(0, 2);
  for (const fallback of FALLBACK_PITFALLS) {
    if (pitfalls.length >= 2) break;
    if (!pitfalls.includes(fallback)) pitfalls.push(fallback);
  }

  const checks = (sections.length > 0
    ? sections.slice(0, 3).map((s) => cleanPracticeText(s.keyTakeaway || s.heading, 60))
    : []
  ).filter(Boolean);
  for (const fallback of FALLBACK_CHECKS) {
    if (checks.length >= 3) break;
    if (!checks.includes(fallback)) checks.push(fallback);
  }

  return {
    chapterId: chapter.id,
    title: chapter.title,
    subjectId: chapter.subjectId,
    steps: steps.slice(0, 4),
    notions: notions.slice(0, 3),
    pitfalls: pitfalls.slice(0, 2),
    checks: checks.slice(0, 3),
    signature: [
      chapter.id,
      steps.map((s) => s.heading).join('|'),
      notions.join('|'),
      pitfalls.join('|'),
      checks.join('|'),
    ].join('::'),
  };
}
