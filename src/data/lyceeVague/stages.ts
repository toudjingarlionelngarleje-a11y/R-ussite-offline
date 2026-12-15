import { ExtensionModuleTuple } from '../extensionV23/types';

/**
 * v80.16 — Dix étapes **de lycée** appliquées à un thème réel de la matière.
 *
 * Le principe est celui des vagues précédentes : on ne réécrit pas le contenu
 * du chapitre source, on le décline selon les gestes qu’un élève de Seconde,
 * de Première ou de Terminale doit réellement maîtriser pour le baccalauréat.
 * Chaque étape porte donc une compétence de lycée distincte (prérequis,
 * démonstration, méthode de bac, analyse de sujet, gestion du temps, synthèse
 * de cycle, objectif mention).
 *
 * Aucun suffixe ne réemploie les vagues v19.0 à v76.4 : les identifiants des
 * 100 000 chapitres ajoutés restent uniques.
 */
interface Stage {
  suffix: string;
  titleSuffix: string;
  notion: (m: ExtensionModuleTuple) => string;
  rule: (m: ExtensionModuleTuple) => string;
  trap: (m: ExtensionModuleTuple) => string;
}

export const LYCEE_STAGES: Stage[] = [
  {
    suffix: 'prerequis-college',
    titleSuffix: 'Prérequis du collège à réactiver',
    notion: (m) => `Prérequis indispensables pour aborder « ${m[1]} » au lycée`,
    rule: (m) => `Réactiver d’abord les acquis du collège : ${m[2]}`,
    trap: (m) => `Attaquer « ${m[1]} » sans vérifier les prérequis`,
  },
  {
    suffix: 'cours-lycee',
    titleSuffix: 'Cours de lycée : définitions et cadre',
    notion: (m) => `Cours de référence sur « ${m[1]} » : ${m[2]}`,
    rule: (m) => `Restituer la définition exacte et son domaine de validité — ${m[3]}`,
    trap: (m) => `Apprendre « ${m[1]} » sans ses conditions d’application`,
  },
  {
    suffix: 'demonstration',
    titleSuffix: 'Démonstration et justification',
    notion: (m) => `Démonstration attendue au lycée autour de « ${m[1]} »`,
    rule: (m) => `Chaque affirmation doit être justifiée par une propriété du cours — ${m[3]}`,
    trap: () => 'Affirmer un résultat sans le démontrer',
  },
  {
    suffix: 'methode-bac',
    titleSuffix: 'Méthode attendue au baccalauréat',
    notion: (m) => `Méthode de baccalauréat sur « ${m[1]} »`,
    rule: (m) => m[3],
    trap: (m) => m[4],
  },
  {
    suffix: 'exercice-application',
    titleSuffix: 'Exercice d’application corrigé',
    notion: (m) => `Application directe : ${m[5]}`,
    rule: (m) => `Poser les données, appliquer « ${m[3]} », puis contrôler l’ordre de grandeur`,
    trap: () => 'Donner un résultat sans unité ni phrase de conclusion',
  },
  {
    suffix: 'analyse-sujet',
    titleSuffix: 'Lecture et découpage du sujet',
    notion: (m) => `Découpage d’un sujet de baccalauréat : ${m[5]}`,
    rule: () => 'Repérer les questions indépendantes, le barème et le temps à consacrer avant de rédiger',
    trap: () => 'Se lancer dans la rédaction sans avoir lu tout le sujet',
  },
  {
    suffix: 'pieges-parades',
    titleSuffix: 'Pièges fréquents et parades',
    notion: (m) => `Erreurs qui coûtent des points sur « ${m[1]} »`,
    rule: (m) => `Contrôler chaque étape et se méfier de ce piège : ${m[4]}`,
    trap: (m) => m[4],
  },
  {
    suffix: 'synthese-cycle',
    titleSuffix: 'Synthèse de cycle : Seconde → Terminale',
    notion: (m) => `Place de « ${m[1]} » dans le cycle du lycée : ${m[2]}`,
    rule: () => 'Relier le chapitre aux notions de Seconde, de Première et de Terminale qui le prolongent',
    trap: () => 'Réviser les chapitres isolément sans construire de liens entre les années',
  },
  {
    suffix: 'sujet-complet',
    titleSuffix: 'Sujet complet type baccalauréat',
    notion: (m) => `Sujet complet portant sur « ${m[1]} » : ${m[5]}`,
    rule: () => 'Gérer l’épreuve : répartition du temps, barème, relecture finale',
    trap: () => 'Rester bloqué sur une seule question et sacrifier la fin du sujet',
  },
  {
    suffix: 'objectif-mention',
    titleSuffix: 'Objectif mention : révision ciblée',
    notion: (m) => `Révision ciblée de « ${m[1]} » pour viser la mention`,
    rule: () => 'Trois passages : cours actif, exercices chronométrés, sujet complet en conditions réelles',
    trap: () => 'Se contenter de relire le cours sans s’entraîner en temps limité',
  },
];
