import { Subject } from '../../types';
import { LANGUAGE_SEEDS_V65 } from './seed';

const LANGUAGE_CLASS_LEVELS: Subject['classLevels'] = ['6e', '5e', '4e', '3e', '2nde', '1ere'];

/**
 * v65.0 — Vingt-huit nouvelles langues vivantes, ouvertes du collège à la
 * Première (donc entièrement gratuites), chacune avec 120 chapitres dédiés
 * puis complétés par les vagues de consolidation jusqu’aux 520 chapitres
 * du catalogue (comme les douze langues de la v51.0).
 */
export const LANGUAGE_SUBJECTS_V65: Subject[] = LANGUAGE_SEEDS_V65.map((seed) => ({
  id: seed.id,
  name: seed.name,
  shortName: seed.shortName,
  examIds: [
    'concours-langues-lettres-afrique',
    'certif-langues-regionales-commerce',
    'certif-pro',
  ],
  classLevels: LANGUAGE_CLASS_LEVELS,
  color: seed.color,
  icon: seed.icon,
  description: `120 chapitres : saluer et se présenter, politesse et respect, compter et négocier, famille, marché et repas, heure et rendez-vous, école, entretien d’embauche, santé et urgence, transport, achats et Mobile Money, culture et épreuve orale. ${seed.shortName} (${seed.nativeName}) : langue ${seed.family}, écriture ${seed.script}, ${seed.speakers}, référence ${seed.reference}.`,
  sizeKb: 340,
}));
