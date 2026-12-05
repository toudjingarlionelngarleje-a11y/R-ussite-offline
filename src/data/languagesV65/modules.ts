import { ExtensionSubjectModules } from '../extensionV23/types';
import { LANGUAGE_THEMES } from '../languagesV51/seed';
import { LANGUAGE_SEEDS_V65 } from './seed';

/**
 * v65.0 — Douze modules par nouvelle langue (28 langues × 12 modules = 336 modules).
 * Chaque module porte une expression réelle de la langue, une règle de grammaire
 * structurante et un piège classique de francophone.
 */
export const LANGUAGE_MODULES_V65: ExtensionSubjectModules = Object.fromEntries(
  LANGUAGE_SEEDS_V65.map((seed) => {
    const modules = LANGUAGE_THEMES.map((theme, index) => {
      const phrase = seed.phrases[index] ?? seed.phrases[seed.phrases.length - 1];
      const grammar = seed.grammar[index % seed.grammar.length];
      const trap = seed.traps[index % seed.traps.length];
      return [
        theme.slug,
        `${theme.label} en ${seed.shortName.toLowerCase()}`,
        `${theme.label} — ${phrase}. ${seed.shortName} : langue ${seed.family}, écriture ${seed.script}, ${seed.speakers}.`,
        grammar,
        `Piège de francophone : ${trap}`,
        `Mise en situation : ${theme.situation} (${seed.region}, référence ${seed.reference}).`,
      ] as [string, string, string, string, string, string];
    });
    return [seed.id, modules];
  })
);
