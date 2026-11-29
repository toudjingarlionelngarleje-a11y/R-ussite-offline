import { ExtensionSubjectModules } from '../extensionV23/types';
import { MODULES_V40_1 } from './modules1';
import { MODULES_V40_2 } from './modules2';
import { MODULES_V40_3 } from './modules3';

/**
 * v40.0 — Un module « atelier d’examen » ancré dans le programme réel de
 * chacune des 200 matières, décliné en dix ateliers et dix épreuves blanches.
 */
export const X40_ATELIER_MODULES: ExtensionSubjectModules = {
  ...MODULES_V40_1,
  ...MODULES_V40_2,
  ...MODULES_V40_3,
};
