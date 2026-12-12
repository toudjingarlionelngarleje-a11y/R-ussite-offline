import { ClassLevelId } from '../../types';

/**
 * v44.0 — Extraction des thèmes de travail d’une matière.
 *
 * Les thèmes sont dérivés des intitulés déjà présents dans le programme de la
 * matière (aucune notion inventée) : on retire les suffixes de vague
 * (« … — Simulation finale »), les mentions de niveau entre parenthèses et les
 * doublons. Chaque thème est ensuite décliné avec les seize traitements v44.0.
 */
/** Caractères considérés comme espace par `\s` en JavaScript. */
const isSpaceCode = (code: number): boolean =>
  code === 32 ||
  (code >= 9 && code <= 13) ||
  code === 0xa0 ||
  code === 0x1680 ||
  (code >= 0x2000 && code <= 0x200a) ||
  code === 0x2028 ||
  code === 0x2029 ||
  code === 0x202f ||
  code === 0x205f ||
  code === 0x3000 ||
  code === 0xfeff;

/** Équivalent exact de `value.replace(/\s+/g, ' ')`, sans expression régulière. */
const collapseSpaces = (value: string): string => {
  let result = '';
  let pendingSpace = false;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (isSpaceCode(code)) {
      pendingSpace = true;
      continue;
    }
    if (pendingSpace && result.length > 0) result += ' ';
    pendingSpace = false;
    result += value[index];
  }
  return result;
};

/** Équivalent exact de `value.trim()` (espaces JS en tête et en queue). */
const trimSpaces = (value: string): string => {
  let start = 0;
  let end = value.length;
  while (start < end && isSpaceCode(value.charCodeAt(start))) start += 1;
  while (end > start && isSpaceCode(value.charCodeAt(end - 1))) end -= 1;
  return start === 0 && end === value.length ? value : value.slice(start, end);
};

/** Vrai si `collapseSpaces` changerait la chaîne : suite d’espaces ou espace non standard. */
const needsCollapse = (value: string): boolean => {
  let previousWasSpace = false;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (!isSpaceCode(code)) {
      previousWasSpace = false;
      continue;
    }
    if (code !== 32 || previousWasSpace) return true;
    previousWasSpace = true;
  }
  return false;
};

const isEdgeChar = (char: string): boolean => char === '·' || char === '–' || char === '-';

/**
 * v78.5 — nettoyage d’un intitulé de thème.
 *
 * Appelé sur **chaque titre de chapitre du catalogue** (140 000 appels) à chaque
 * construction, cette fonction enchaînait cinq expressions régulières : le profil
 * du démarrage la montrait à elle seule à ~800 ms. Chaque étape est désormais
 * conditionnée par un test en O(1) — la plupart des titres sont déjà propres et
 * ne déclenchent plus aucun passage d’expression régulière.
 *
 * Équivalence vérifiée caractère par caractère sur les 150 000 titres du
 * catalogue et sur un jeu de cas piégeux (espaces insécables, tirets, suffixes
 * entre parenthèses, titres de plus de 64 caractères).
 */
export function cleanV44Theme(title: string): string {
  let theme = needsCollapse(title) ? collapseSpaces(title) : title;
  theme = trimSpaces(theme);

  const dashIndex = theme.indexOf(' — ');
  if (dashIndex >= 12) theme = theme.slice(0, dashIndex);

  if (theme.endsWith(')')) theme = theme.replace(/\s*\([^)]*\)\s*$/, '');
  theme = trimSpaces(theme);

  let start = 0;
  let end = theme.length;
  while (start < end && (isEdgeChar(theme[start]) || isSpaceCode(theme.charCodeAt(start)))) start += 1;
  while (end > start && (isEdgeChar(theme[end - 1]) || isSpaceCode(theme.charCodeAt(end - 1)))) end -= 1;
  theme = start === 0 && end === theme.length ? theme : theme.slice(start, end);
  theme = trimSpaces(theme);

  if (theme.length > 64) {
    theme = trimSpaces(theme.slice(0, 64).replace(/[\s,;:.!?'’–-]+\S*$/, ''));
  }
  return theme;
}

export interface V44Theme {
  /** Intitulé du thème, dérivé d’un chapitre existant de la matière. */
  label: string;
  /** Niveau de classe d’origine : le nouveau chapitre reste au bon niveau. */
  classLevel?: ClassLevelId;
}

const FALLBACK_AXES = [
  'fondamentaux du programme',
  'méthodes de référence',
  'exercices types corrigés',
  'erreurs classiques à éviter',
  'applications au quotidien',
  'synthèses et bilans',
];

export function buildSubjectThemes(
  chapterTitles: { title: string; classLevel?: ClassLevelId }[],
  subjectShortName: string
): V44Theme[] {
  const seen = new Set<string>();
  const themes: V44Theme[] = [];
  for (const chapter of chapterTitles) {
    const label = cleanV44Theme(chapter.title);
    if (label.length < 10) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    themes.push({ label, classLevel: chapter.classLevel });
  }
  if (themes.length < 40) {
    for (const axis of FALLBACK_AXES) {
      const label = `${subjectShortName} — ${axis}`;
      const key = label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      themes.push({ label });
    }
  }
  if (themes.length === 0) themes.push({ label: `${subjectShortName} — programme complet` });
  return themes;
}
