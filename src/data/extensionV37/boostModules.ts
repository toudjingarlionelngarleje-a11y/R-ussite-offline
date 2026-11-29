import { ExtensionSubjectModules } from '../extensionV23/types';
import { MODULES_V37_1 } from './boostModules1';
import { MODULES_V37_2 } from './boostModules2';
import { MODULES_V37_3 } from './boostModules3';

/**
 * v37.0 — Deux modules de consolidation par matière (200 matières),
 * soit 400 modules et 4 000 chapitres supplémentaires.
 */
export const X37_BOOST_MODULES: ExtensionSubjectModules = {
  ...MODULES_V37_1,
  ...MODULES_V37_2,
  ...MODULES_V37_3,
};
