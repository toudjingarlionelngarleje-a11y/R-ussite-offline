/**
 * v80.22 — « Certaines fonctionnalités sont lentes. »
 *
 * Cause mesurée : le catalogue hors ligne est énorme (250 000 chapitres,
 * 150 000 cours, 150 000 fiches, 150 145 QCM, 149 075 flashcards) et plusieurs
 * écrans refaisaient un balayage complet **pour chaque matière** :
 *
 *   • la liste des fiches construisait 250 fois `allFiches.filter(...)`
 *     (≈ 250 × 4 ms = **1 s** à chaque rendu) ;
 *   • le tableau de bord faisait de même pour les fiches de chaque matière ;
 *   • l’espace Communauté balayait QCM, annales **et** fiches par matière
 *     (≈ **2 s** pour une seule ouverture) ;
 *   • la bibliothèque recalculait ses compteurs par classe en 8 × 250 000
 *     itérations (≈ **1 s** à l’ouverture) ;
 *   • un `CHAPTERS.find(...)` coûte ≈ 12 ms : les écrans qui en enchaînent
 *     plusieurs (lecteur de cours, méthode active, générateur) saccadaient.
 *
 * Ce module construit **une fois** les tables de correspondance, à la première
 * demande, et les garde en mémoire :
 *
 *   • index par identifiant et regroupements par matière — cachés par
 *     **identité du tableau** (`WeakMap`) : dès qu’un contenu est ajouté, le
 *     nouveau tableau est indexé et l’ancien est oublié ;
 *   • statistiques de chapitres par classe : un seul passage, en ne testant que
 *     les classes réellement candidates (la classe du chapitre et les filières
 *     qui en dérivent) ;
 *   • listes triées par matière, à la demande, une fois par matière.
 *
 * Rien n’est dupliqué durablement : on ne garde que des références vers les
 * objets du catalogue.
 */
import {
  ANNALES,
  CHAPTERS,
  CLASS_LEVELS,
  COURSES,
  FICHES,
  FLASHCARDS,
  QUESTIONS,
  chapterMatchesLevel,
  getClassLevelMeta,
} from './index';
import { STREAM_BASE_BY_LEVEL, isSubjectInStream } from './hyperExpansion72/classLevels';
import type { ClassLevelId } from '../types';

type WithId = { id: string };
type WithSubject = { subjectId: string };
type Chapter = (typeof CHAPTERS)[number];

/* ————— index génériques, cachés par identité de tableau ————— */

const idCaches = new WeakMap<readonly WithId[], Map<string, WithId>>();
const subjectCountCaches = new WeakMap<readonly WithSubject[], Map<string, number>>();
const subjectGroupCaches = new WeakMap<readonly WithSubject[], Map<string, WithSubject[]>>();

/** `id → objet`, construit une fois par tableau (≈ 1 ms pour 250 000 entrées). */
export function indexById<T extends WithId>(items: readonly T[]): Map<string, T> {
  const cached = idCaches.get(items as readonly WithId[]);
  if (cached) return cached as Map<string, T>;
  const map = new Map<string, T>();
  for (const item of items) map.set(item.id, item);
  idCaches.set(items as readonly WithId[], map as Map<string, WithId>);
  return map;
}

/** `matière → nombre d’objets`, en un seul passage. */
export function countBySubject(items: readonly WithSubject[]): Map<string, number> {
  const cached = subjectCountCaches.get(items);
  if (cached) return cached;
  const map = new Map<string, number>();
  for (const item of items) map.set(item.subjectId, (map.get(item.subjectId) ?? 0) + 1);
  subjectCountCaches.set(items, map);
  return map;
}

/** `matière → objets`, en un seul passage. */
export function groupBySubject<T extends WithSubject>(items: readonly T[]): Map<string, T[]> {
  const cached = subjectGroupCaches.get(items as readonly WithSubject[]);
  if (cached) return cached as Map<string, T[]>;
  const map = new Map<string, T[]>();
  for (const item of items) {
    const bucket = map.get(item.subjectId);
    if (bucket) bucket.push(item);
    else map.set(item.subjectId, [item]);
  }
  subjectGroupCaches.set(items as readonly WithSubject[], map as Map<string, WithSubject[]>);
  return map;
}

/** `id → nombre d’objets Premium`, en un seul passage (mise en cache par tableau). */
const premiumCountCaches = new WeakMap<readonly { isPremium?: boolean }[], number>();

export function premiumCount(items: readonly { isPremium?: boolean }[]): number {
  const cached = premiumCountCaches.get(items);
  if (cached !== undefined) return cached;
  let total = 0;
  for (const item of items) if (item.isPremium) total += 1;
  premiumCountCaches.set(items, total);
  return total;
}

/* ————— chapitres : statistiques par classe (calcul coûteux, une fois) ————— */

export interface ChapterClassStats {
  /** Chapitres par classe, toutes matières confondues. */
  byClass: Map<string, number>;
  /** Chapitres par `matière:classe`. */
  bySubjectAndClass: Map<string, number>;
  /** Chapitres Premium par matière. */
  premiumBySubject: Map<string, number>;
  premiumTotal: number;
  freeTotal: number;
}

/**
 * Classes qu’un niveau de chapitre peut alimenter : la sienne, plus les filières
 * qui en dérivent (2nde → 2nde S / 2nde L…). On évite ainsi de tester les huit
 * classes pour chacun des 250 000 chapitres.
 */
function classesForChapterLevel(): Map<string, ClassLevelId[]> {
  const map = new Map<string, ClassLevelId[]>();
  const add = (level: string, classId: ClassLevelId) => {
    const list = map.get(level);
    if (list) list.push(classId);
    else map.set(level, [classId]);
  };
  for (const meta of CLASS_LEVELS) {
    add(meta.id, meta.id);
    const base = STREAM_BASE_BY_LEVEL[meta.id];
    if (base && base !== meta.id) add(base, meta.id);
  }
  return map;
}

let chapterClassStatsCache: ChapterClassStats | null = null;

/**
 * Classes dérivées d’un niveau du tronc commun : `2nde` alimente `2nde-s` et
 * `2nde-l` quand la matière y est enseignée. Aucune autre classe ne peut
 * correspondre : inutile de tester les dix-sept à chaque chapitre.
 */
function streamClassesByBase(): Map<string, ClassLevelId[]> {
  const map = new Map<string, ClassLevelId[]>();
  for (const meta of CLASS_LEVELS) {
    const base = STREAM_BASE_BY_LEVEL[meta.id];
    if (!base || base === meta.id) continue;
    const list = map.get(base);
    if (list) list.push(meta.id);
    else map.set(base, [meta.id]);
  }
  return map;
}

let chapterSubjectCountsCache: Map<string, number> | null = null;

/** Chapitres par matière — un passage, gardé en mémoire. */
export function chapterSubjects(): Map<string, number> {
  if (chapterSubjectCountsCache) return chapterSubjectCountsCache;
  const map = new Map<string, number>();
  for (const chapter of CHAPTERS) {
    map.set(chapter.subjectId, (map.get(chapter.subjectId) ?? 0) + 1);
  }
  chapterSubjectCountsCache = map;
  return map;
}

/**
 * Statistiques de chapitres par classe : **un seul passage**.
 *
 * Un chapitre alimente toujours sa propre classe (match exact) ; il n’alimente
 * une filière que si celle-ci dérive de son niveau et si la matière y est
 * enseignée. On ne fait donc que deux à trois opérations par chapitre, au lieu
 * du produit « 17 classes × 250 000 chapitres » des écrans d’origine.
 */
export function chapterClassStats(): ChapterClassStats {
  if (chapterClassStatsCache) return chapterClassStatsCache;
  const byClass = new Map<string, number>();
  const bySubjectLevel = new Map<string, Map<string, number>>();
  const premiumBySubject = new Map<string, number>();
  const streamsByBase = streamClassesByBase();
  let premiumTotal = 0;

  const bump = (map: Map<string, number>, key: string, amount: number) =>
    map.set(key, (map.get(key) ?? 0) + amount);

  for (const chapter of CHAPTERS) {
    if (chapter.isPremium) {
      premiumTotal += 1;
      bump(premiumBySubject, chapter.subjectId, 1);
    }
    const level = chapter.classLevel;
    if (!level) continue;

    // La classe du chapitre lui correspond toujours.
    bump(byClass, level, 1);
    let perSubject = bySubjectLevel.get(chapter.subjectId);
    if (!perSubject) {
      perSubject = new Map<string, number>();
      bySubjectLevel.set(chapter.subjectId, perSubject);
    }
    bump(perSubject, level, 1);

    // Les filières qui dérivent de ce niveau, si la matière y est enseignée.
    const streams = streamsByBase.get(level);
    if (!streams) continue;
    for (const stream of streams) {
      if (!isSubjectInStream(chapter.subjectId, stream)) continue;
      bump(byClass, stream, 1);
      bump(perSubject, stream, 1);
    }
  }

  const bySubjectAndClass = new Map<string, number>();
  for (const [subjectId, levels] of bySubjectLevel) {
    for (const [level, count] of levels) {
      bySubjectAndClass.set(`${subjectId}:${level}`, count);
    }
  }

  chapterClassStatsCache = {
    byClass,
    bySubjectAndClass,
    premiumBySubject,
    premiumTotal,
    freeTotal: CHAPTERS.length - premiumTotal,
  };
  return chapterClassStatsCache;
}

/* ————— listes triées par matière, à la demande ————— */

const sortedChaptersBySubject = new Map<string, Chapter[]>();

/** Chapitres d’une matière, triés classe puis ordre (calcul une fois par matière). */
export function chaptersOfSubject(subjectId: string): Chapter[] {
  const cached = sortedChaptersBySubject.get(subjectId);
  if (cached) return cached;
  const list = (groupBySubject(CHAPTERS).get(subjectId) ?? []).slice().sort((a, b) => {
    const orderA = getClassLevelMeta(a.classLevel).order;
    const orderB = getClassLevelMeta(b.classLevel).order;
    if (orderA !== orderB) return orderA - orderB;
    return a.order - b.order;
  });
  sortedChaptersBySubject.set(subjectId, list);
  return list;
}

/** QCM regroupés par chapitre (un seul passage, à la première demande). */
let questionsByChapterCache: Map<string, (typeof QUESTIONS)[number][]> | null = null;

export function questionsOfChapter(chapterId: string) {
  if (!questionsByChapterCache) {
    const map = new Map<string, (typeof QUESTIONS)[number][]>();
    for (const question of QUESTIONS) {
      const bucket = map.get(question.chapterId);
      if (bucket) bucket.push(question);
      else map.set(question.chapterId, [question]);
    }
    questionsByChapterCache = map;
  }
  return questionsByChapterCache.get(chapterId) ?? [];
}

/** Cours regroupés par chapitre (un seul passage, à la première demande). */
let coursesByChapterCache: Map<string, (typeof COURSES)[number][]> | null = null;

export function coursesOfChapter(chapterId: string) {
  if (!coursesByChapterCache) {
    const map = new Map<string, (typeof COURSES)[number][]>();
    for (const course of COURSES) {
      const bucket = map.get(course.chapterId);
      if (bucket) bucket.push(course);
      else map.set(course.chapterId, [course]);
    }
    coursesByChapterCache = map;
  }
  return coursesByChapterCache.get(chapterId) ?? [];
}

/** Fiches regroupées par chapitre (un seul passage, à la première demande). */
let fichesByChapterCache: Map<string, (typeof FICHES)[number][]> | null = null;

export function fichesOfChapter(chapterId: string) {
  if (!fichesByChapterCache) {
    const map = new Map<string, (typeof FICHES)[number][]>();
    for (const fiche of FICHES) {
      const bucket = map.get(fiche.chapterId);
      if (bucket) bucket.push(fiche);
      else map.set(fiche.chapterId, [fiche]);
    }
    fichesByChapterCache = map;
  }
  return fichesByChapterCache.get(chapterId) ?? [];
}

/**
 * Textes de recherche normalisés (minuscules), dans l’ordre du tableau.
 * Recalculés une seule fois par tableau : chercher dans 150 000 fiches passait
 * de ≈ 320 ms par frappe à quelques millisecondes.
 */
const normalizedTextCaches = new WeakMap<readonly unknown[], Map<string, string[]>>();

export function normalizedTextsOf<T>(
  items: readonly T[],
  cacheKey: string,
  selector: (item: T) => string
): string[] {
  let perKey = normalizedTextCaches.get(items as readonly unknown[]);
  if (!perKey) {
    perKey = new Map<string, string[]>();
    normalizedTextCaches.set(items as readonly unknown[], perKey);
  }
  const cached = perKey.get(cacheKey);
  if (cached) return cached;
  const texts = new Array<string>(items.length);
  for (let i = 0; i < items.length; i += 1) texts[i] = selector(items[i]).toLowerCase();
  perKey.set(cacheKey, texts);
  return texts;
}

/** Texte de recherche d’une fiche : titre, sous-titre, résumé express. */
export const ficheSearchText = (fiche: { title: string; subtitle?: string; resumeExpress?: string }) =>
  `${fiche.title} ${fiche.subtitle ?? ''} ${fiche.resumeExpress ?? ''}`;

/**
 * Objets correspondant à une liste d’identifiants, dans l’ordre des identifiants.
 * On parcourt la liste courte (favoris) et non le catalogue entier.
 */
export function pickById<T extends WithId>(items: readonly T[], ids: readonly string[]): T[] {
  if (ids.length === 0) return [];
  const index = indexById(items);
  const out: T[] = [];
  for (const id of ids) {
    const found = index.get(id);
    if (found) out.push(found);
  }
  return out;
}

/* ————— accès direct par identifiant, sans balayage ————— */

export const chapterById = (id: string) => indexById(CHAPTERS).get(id);
export const ficheById = (id: string) => indexById(FICHES).get(id);
export const courseById = (id: string) => indexById(COURSES).get(id);
export const questionById = (id: string) => indexById(QUESTIONS).get(id);
export const annaleById = (id: string) => indexById(ANNALES).get(id);
export const flashcardById = (id: string) => indexById(FLASHCARDS).get(id);
