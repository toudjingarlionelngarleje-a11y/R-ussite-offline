import { ExtensionSubjectModules } from '../extensionV23/types';
import { LANGUAGE_SEEDS, LANGUAGE_THEMES } from './seed';

/**
 * v51.0 — Douze modules par langue (12 langues × 12 modules = 144 modules),
 * chaque module contenant une expression réelle de la langue, une règle de
 * grammaire structurante et un piège classique de francophone.
 */
export const LANGUAGE_MODULES: ExtensionSubjectModules = Object.fromEntries(
  LANGUAGE_SEEDS.map((seed) => {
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
