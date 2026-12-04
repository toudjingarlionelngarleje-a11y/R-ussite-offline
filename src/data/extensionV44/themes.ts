import { ClassLevelId } from '../../types';

/**
 * v44.0 — Extraction des thèmes de travail d’une matière.
 *
 * Les thèmes sont dérivés des intitulés déjà présents dans le programme de la
 * matière (aucune notion inventée) : on retire les suffixes de vague
 * (« … — Simulation finale »), les mentions de niveau entre parenthèses et les
 * doublons. Chaque thème est ensuite décliné avec les seize traitements v44.0.
 */
export function cleanV44Theme(title: string): string {
  let theme = title.replace(/\s+/g, ' ').trim();
  const dashIndex = theme.indexOf(' — ');
  if (dashIndex >= 12) theme = theme.slice(0, dashIndex);
  theme = theme.replace(/\s*\([^)]*\)\s*$/, '').trim();
  theme = theme.replace(/^[\s·–-]+|[\s·–-]+$/g, '');
  if (theme.length > 64) {
    theme = theme.slice(0, 64).replace(/[\s,;:.!?'’–-]+\S*$/, '').trim();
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
    const key = label.toLocaleLowerCase('fr-FR');
    if (seen.has(key)) continue;
    seen.add(key);
    themes.push({ label, classLevel: chapter.classLevel });
  }
  if (themes.length < 40) {
    for (const axis of FALLBACK_AXES) {
      const label = `${subjectShortName} — ${axis}`;
      const key = label.toLocaleLowerCase('fr-FR');
      if (seen.has(key)) continue;
      seen.add(key);
      themes.push({ label });
    }
  }
  if (themes.length === 0) themes.push({ label: `${subjectShortName} — programme complet` });
  return themes;
}
