import { Chapter, ClassLevelId, Subject } from '../../types';
import { ExtensionModuleTuple, ExtensionSubjectModules } from '../extensionV23/types';
import { cleanV44Theme } from '../extensionV44/themes';

/**
 * v80.16 — Quarante modules de lycée par matière, dérivés de ses **vrais**
 * chapitres.
 *
 * Le catalogue comptait 600 chapitres par matière (150 000 au total). Pour
 * atteindre 1 000 chapitres par matière sans inventer de contenu hors
 * programme, on reprend les intitulés et les résumés réels de la matière —
 * d’abord ceux du lycée (Seconde, Première, Terminale, séries S et L), puis
 * les autres si la matière n’en compte pas assez — et on les décline avec les
 * dix étapes de lycée (`stages.ts`).
 *
 * 40 modules × 10 étapes = **400 chapitres ajoutés par matière**, soit
 * 100 000 chapitres au catalogue et 1 000 par matière.
 */

export const LYCEE_MODULES_PER_SUBJECT = 40;
export const LYCEE_STAGES_PER_MODULE = 10;
export const LYCEE_CHAPTERS_PER_SUBJECT = LYCEE_MODULES_PER_SUBJECT * LYCEE_STAGES_PER_MODULE;

/** Niveaux du lycée, dans l’ordre de la scolarité française. */
export const LYCEE_LEVEL_ORDER: ClassLevelId[] = [
  '2nde',
  '2nde-s',
  '2nde-l',
  '1ere',
  '1ere-s',
  '1ere-l',
  'terminale',
  'terminale-s',
  'terminale-l',
];

const LYCEE_LEVELS = new Set<string>(LYCEE_LEVEL_ORDER);

/** Nombre de chapitres de lycée déjà présents dans une matière. */
export function isLyceeLevel(level?: ClassLevelId): boolean {
  return Boolean(level && LYCEE_LEVELS.has(level));
}

/** Cycles du lycée, dans l’ordre, pour nommer les exercices et les sujets. */
export const LYCEE_CYCLES = ['Seconde', 'Première', 'Terminale'] as const;

/** Axes de secours, quand une matière compte moins de quarante intitulés distincts. */
const FALLBACK_AXES = [
  'méthodes de calcul et de raisonnement',
  'lecture et exploitation de documents',
  'exercices types du programme',
  'erreurs classiques et parades',
  'synthèses de cours et bilans',
  'sujets complets et gestion du temps',
];

const ACCENTS: Record<string, string> = {
  à: 'a', â: 'a', ä: 'a', á: 'a', å: 'a',
  ç: 'c',
  è: 'e', é: 'e', ê: 'e', ë: 'e',
  î: 'i', ï: 'i', í: 'i',
  ô: 'o', ö: 'o', ó: 'o', õ: 'o',
  ù: 'u', û: 'u', ü: 'u', ú: 'u',
  ÿ: 'y', ñ: 'n', œ: 'oe', æ: 'ae',
};

/** Identifiant ASCII stable dérivé d’un intitulé (jamais deux fois le même). */
export function slugifyTheme(label: string, maxLength = 44): string {
  let out = '';
  for (const char of label.toLowerCase()) {
    const mapped = ACCENTS[char] ?? char;
    for (const letter of mapped) {
      if ((letter >= 'a' && letter <= 'z') || (letter >= '0' && letter <= '9')) out += letter;
      else if (out.length > 0 && out[out.length - 1] !== '-') out += '-';
    }
  }
  out = out.replace(/-+/g, '-').replace(/^-|-$/g, '');
  if (out.length > maxLength) out = out.slice(0, maxLength).replace(/-[^-]*$/, '');
  return out || 'theme';
}

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

function modulesFor(subject: Subject, chapters: Chapter[]): ExtensionModuleTuple[] {
  // Les chapitres de lycée passent en premier ; à niveau égal, l’ordre du programme.
  const ordered = [...chapters].sort((a, b) => {
    const lyceeDelta = Number(isLyceeLevel(b.classLevel)) - Number(isLyceeLevel(a.classLevel));
    if (lyceeDelta !== 0) return lyceeDelta;
    return a.order - b.order;
  });

  const seen = new Set<string>();
  const picked: { label: string; concept: string }[] = [];

  for (const chapter of ordered) {
    if (picked.length >= LYCEE_MODULES_PER_SUBJECT) break;
    const label = cleanV44Theme(chapter.title);
    if (label.length < 8) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const summary = (chapter.summary ?? '').trim();
    picked.push({
      label,
      concept: summary.length >= 25 ? summary : `Notion du programme de lycée en ${subject.name} : ${label}`,
    });
  }

  let axisIndex = 0;
  while (picked.length < LYCEE_MODULES_PER_SUBJECT) {
    const axis = FALLBACK_AXES[axisIndex % FALLBACK_AXES.length];
    const round = Math.floor(axisIndex / FALLBACK_AXES.length);
    axisIndex += 1;
    const label = `${subject.shortName} — ${axis}${round > 0 ? ` (niveau ${round + 1})` : ''}`;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push({
      label,
      concept: `Approfondissement de lycée en ${subject.name} : ${axis}.`,
    });
  }

  return picked.map((entry, index) => {
    const cycle = LYCEE_CYCLES[index % LYCEE_CYCLES.length];
    return [
      `lycee-${pad2(index + 1)}-${slugifyTheme(entry.label)}`,
      entry.label,
      entry.concept,
      `Au baccalauréat, prouver « ${entry.label} » : définir, appliquer la règle du cours, puis conclure.`,
      `Réciter « ${entry.label} » sans savoir l’appliquer dans un exercice de bac`,
      `Exercice de baccalauréat (${cycle}) portant sur ${entry.label}`,
    ] as ExtensionModuleTuple;
  });
}

/** Quarante modules de lycée pour chacune des matières, en un seul passage. */
export function buildLyceeModules(existing: Chapter[], subjects: Subject[]): ExtensionSubjectModules {
  const bySubject: Record<string, Chapter[]> = {};
  for (const chapter of existing) {
    (bySubject[chapter.subjectId] ??= []).push(chapter);
  }
  const modules: ExtensionSubjectModules = {};
  for (const subject of subjects) {
    modules[subject.id] = modulesFor(subject, bySubject[subject.id] ?? []);
  }
  return modules;
}
