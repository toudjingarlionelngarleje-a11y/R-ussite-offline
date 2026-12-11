import { Chapter, Subject } from '../../types';
import { ExtensionModuleTuple, ExtensionSubjectModules } from '../extensionV23/types';
import { buildWave, V36Bundle } from '../extensionV36/builder';
import { firstSModulesFor } from './modules';

/**
 * v76.4 — Dix étapes propres au **programme officiel de 1ère S** (Tchad),
 * telles qu’elles structurent une séquence de classe au lycée (référence :
 * Lycée Sacré-Cœur) : ouverture de séquence, cours et capacités exigibles,
 * activité expérimentale, exercice type, méthode du correcteur, analyse de
 * document, évaluation par compétences, devoir surveillé, remédiation et
 * bilan. Aucun suffixe ne réemploie les vagues v19.0 à v76.3.
 */
interface Stage {
  suffix: string;
  titleSuffix: string;
  notion: (m: ExtensionModuleTuple) => string;
  rule: (m: ExtensionModuleTuple) => string;
  trap: (m: ExtensionModuleTuple) => string;
}

const PREMIERE_S_STAGES: Stage[] = [
  {
    suffix: 'ouverture-sequence',
    titleSuffix: 'Ouverture de la séquence',
    notion: (m) => `Place de « ${m[1]} » dans la progression annuelle de 1ère S`,
    rule: (m) => `Situer la séquence et annoncer les capacités visées : ${m[2]}`,
    trap: () => 'Commencer les exercices sans savoir ce qui est évalué',
  },
  {
    suffix: 'cours-capacites',
    titleSuffix: 'Cours et capacités exigibles',
    notion: (m) => `Cours de référence : ${m[2]}`,
    rule: (m) => `Restituer la notion exacte et son domaine de validité`,
    trap: () => 'Apprendre la formule sans ses conditions d’application',
  },
  {
    suffix: 'activite-experimentale',
    titleSuffix: 'Activité expérimentale et mesure',
    notion: (m) => `Protocole, mesures et incertitudes autour de ${m[1]}`,
    rule: (m) => `Mesurer, répéter, comparer et consigner : ${m[3]}`,
    trap: () => 'Conclure sur une seule mesure isolée',
  },
  {
    suffix: 'exercice-type',
    titleSuffix: 'Exercice type du contrôle',
    notion: (m) => `Énoncé type de 1ère S : ${m[5]}`,
    rule: (m) => `Rédiger la démarche complète attendue au contrôle`,
    trap: () => 'Donner le résultat sans écrire les étapes',
  },
  {
    suffix: 'methode-correcteur',
    titleSuffix: 'Méthode attendue par le correcteur',
    notion: (m) => `Critères de correction sur ${m[1]}`,
    rule: (m) => `Appliquer la méthode exigée : ${m[3]}`,
    trap: () => 'Soigner le résultat et négliger la justification',
  },
  {
    suffix: 'document-analyse',
    titleSuffix: 'Analyse de document',
    notion: (m) => `Document support : ${m[5]}`,
    rule: () => 'Présenter nature, source et date avant d’exploiter le document',
    trap: () => 'Recopier le document sans le confronter à la notion',
  },
  {
    suffix: 'evaluation-competences',
    titleSuffix: 'Évaluation par compétences',
    notion: (m) => `Indicateurs de maîtrise de ${m[1]}`,
    rule: () => 'Associer chaque niveau de maîtrise à une preuve observable',
    trap: () => 'Se déclarer maîtrisé sans preuve produite',
  },
  {
    suffix: 'devoir-surveille',
    titleSuffix: 'Devoir surveillé de deux heures',
    notion: (m) => `Sujet de devoir surveillé : ${m[5]}`,
    rule: () => 'Gérer le temps : cours, exercices, relecture',
    trap: () => 'Rester bloqué sur la première question',
  },
  {
    suffix: 'remediation',
    titleSuffix: 'Remédiation ciblée',
    notion: (m) => `Erreur fréquente à corriger : ${m[4]}`,
    rule: (m) => `Reprendre l’erreur, refaire l’exercice, vérifier : ${m[3]}`,
    trap: () => 'Refaire le même type d’exercice sans corriger l’erreur',
  },
  {
    suffix: 'bilan-sequence',
    titleSuffix: 'Bilan de séquence',
    notion: (m) => `Ce qu’il faut savoir et savoir faire sur ${m[1]}`,
    rule: () => 'Lister trois acquis et une fragilité, puis réviser en conséquence',
    trap: () => 'Tout réviser à égalité au lieu de cibler la fragilité',
  },
];

/**
 * v76.4 — Ajoute à **chaque matière** les chapitres du programme officiel de
 * 1ère S (Tchad) : huit séquences × dix étapes = **80 chapitres**, tous au
 * niveau `1ere-s`. Le catalogue passe de 520 à **600 chapitres par matière**.
 */
export function buildProgrammeFirstS(existing: Chapter[], subjects: Subject[]): V36Bundle {
  const modules: ExtensionSubjectModules = {};
  subjects.forEach((subject) => {
    modules[subject.id] = firstSModulesFor(subject);
  });
  return buildWave(existing, subjects, modules, PREMIERE_S_STAGES, {
    idPrefix: 'x764s',
    zone: 'Programme officiel de 1ère S (Tchad) — Lycée Sacré-Cœur',
    annalesCount: 2,
    label: 'programme 1ère S',
    forceClassLevel: '1ere-s',
  });
}
