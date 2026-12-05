import { Chapter, Subject } from '../../types';
import { buildLanguageBundleFor, V51Bundle } from '../languagesV51/builder';
import { LANGUAGE_MODULES_V65 } from './modules';

/**
 * v65.0 — 28 langues × 12 modules × 10 étapes = 3 360 chapitres dédiés
 * (cours, fiches, QCM corrigés, flashcards et trois annales par langue),
 * avant les vagues de consolidation qui portent chaque langue à 520 chapitres.
 */
export function buildLanguagesV65(existing: Chapter[], subjects: Subject[]): V51Bundle {
  return buildLanguageBundleFor(existing, subjects, LANGUAGE_MODULES_V65, {
    idPrefix: 'lang65',
    zone: 'Langue vivante v65.0 — expression native, écriture et épreuve',
    annalesCount: 3,
  });
}
