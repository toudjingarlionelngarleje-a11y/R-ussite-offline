import { ExtensionSubjectModules } from '../extensionV23/types';
import { MODULES_V36_1 } from './modules1';
import { MODULES_V36_2 } from './modules2';
import { MODULES_V36_3 } from './modules3';
import { MODULES_V36_4 } from './modules4';
import { MODULES_V36_5 } from './modules5';

/**
 * v36.0 — Douze modules par nouvelle matière (12 × 10 étapes = 120 chapitres).
 * Chaque module est curaté pour son métier : notion clé, règle de référence,
 * piège fréquent et situation professionnelle concrète.
 */
export const NEW_SUBJECT_MODULES_V36: ExtensionSubjectModules = {
  ...MODULES_V36_1,
  ...MODULES_V36_2,
  ...MODULES_V36_3,
  ...MODULES_V36_4,
  ...MODULES_V36_5,
};
