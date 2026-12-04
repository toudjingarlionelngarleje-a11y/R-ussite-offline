import { Chapter, ClassLevelId, Subject } from '../../types';
import {
  buildCenturionPack,
  CenturionBundle,
  CenturionTopicTuple,
  mergeCenturionBundles,
} from '../centurion100/engine';
import { getSubjectClassLevels } from '../hyperExpansion72/classLevels';
import { getSubjectDiagramGallery } from '../../lib/subjectDiagrams';
import { X40_ATELIER_MODULES } from './modules';
import { ExtensionModuleTuple, ExtensionSubjectModules } from '../extensionV23/types';

interface Stage {
  suffix: string;
  titleSuffix: string;
  notion: (m: ExtensionModuleTuple) => string;
  rule: (m: ExtensionModuleTuple) => string;
  trap: (m: ExtensionModuleTuple) => string;
}

/**
 * v40.0 — dix étapes « atelier d’examen » : lecture de la consigne, critères,
 * plan, justification, rédaction, relecture, temps, barème inversé, sujet piégé
 * et bilan chiffré. Aucun suffixe ne réemploie les vagues v19.0 à v39.0.
 */
const ATELIER_STAGES: Stage[] = [
  {
    suffix: 'decodage-enonce',
    titleSuffix: 'Décodage de l’énoncé',
    notion: (m) => `Ce que l’énoncé exige sur ${m[1]}`,
    rule: () => 'Repérer le verbe d’action, les données et le livrable attendu',
    trap: () => 'Répondre à côté faute d’avoir décodé la consigne',
  },
  {
    suffix: 'mots-cles-criteres',
    titleSuffix: 'Mots-clés et critères',
    notion: (m) => `Mots-clés du sujet sur ${m[1]}`,
    rule: () => 'Surligner les critères de notation avant de rédiger',
    trap: () => 'Traiter un critère que le sujet ne demande pas',
  },
  {
    suffix: 'plan-reponse',
    titleSuffix: 'Plan de réponse',
    notion: (m) => `Plan en deux temps pour ${m[1]}`,
    rule: () => 'Annoncer le plan puis l’appliquer sans digression',
    trap: () => 'Rédiger au fil de la plume sans plan',
  },
  {
    suffix: 'justification-calcul',
    titleSuffix: 'Justification et calcul',
    notion: (m) => `Chaîne de raisonnement autour de ${m[3]}`,
    rule: () => 'Écrire la règle, l’application au cas, puis le résultat avec son unité',
    trap: () => 'Donner un résultat chiffré sans unité ni justification',
  },
  {
    suffix: 'redaction-notee',
    titleSuffix: 'Rédaction notée',
    notion: (m) => `Paragraphe noté sur ${m[2]}`,
    rule: () => 'Une idée par paragraphe, une phrase de liaison entre les idées',
    trap: () => 'Empiler des connaissances sans répondre à la question posée',
  },
  {
    suffix: 'relecture-ciblee',
    titleSuffix: 'Relecture ciblée',
    notion: (m) => `Oublis fréquents sur ${m[1]}`,
    rule: () => 'Relire en cochant chaque exigence du barème, une par une',
    trap: () => 'Relire seulement l’orthographe et non le fond',
  },
  {
    suffix: 'gestion-temps-epreuve',
    titleSuffix: 'Gestion du temps d’épreuve',
    notion: (m) => `Répartition du temps sur ${m[1]}`,
    rule: () => 'Calibrer minutes et points avant la première question',
    trap: () => 'Rester bloqué sur une question à faible rendement',
  },
  {
    suffix: 'bareme-inverse',
    titleSuffix: 'Barème inversé',
    notion: (m) => `Attentes d’une copie notée 20/20 sur ${m[1]}`,
    rule: () => 'Reconstituer le barème à partir des critères observables',
    trap: () => 'Imaginer un barème sans critère vérifiable',
  },
  {
    suffix: 'sujet-piege',
    titleSuffix: 'Sujet piégé',
    notion: (m) => `Piège classique : ${m[4]}`,
    rule: () => 'Repérer l’indice de l’énoncé qui invalide la réponse réflexe',
    trap: (m) => m[4],
  },
  {
    suffix: 'bilan-chiffre',
    titleSuffix: 'Bilan chiffré',
    notion: (m) => `Score et remédiation sur ${m[1]}`,
    rule: () => 'Comparer score, temps passé et critères perdus',
    trap: () => 'Se contenter du score global sans identifier la cause',
  },
];

/**
 * v40.0 — dix étapes « épreuve blanche » construites sur le même contenu réel :
 * consignes, question de cours, application, cas pratique, réponse courte,
 * QCM piégés, problème de synthèse, correction, remédiation, simulation.
 */
const BLANCHE_STAGES: Stage[] = [
  {
    suffix: 'epreuve-consignes',
    titleSuffix: 'Consignes officielles',
    notion: (m) => `Consignes d’épreuve sur ${m[1]}`,
    rule: () => 'Lire la totalité des consignes avant la première question',
    trap: () => 'Commencer à rédiger sans lire les documents joints',
  },
  {
    suffix: 'epreuve-question-cours',
    titleSuffix: 'Question de cours',
    notion: (m) => `Restitution structurée de ${m[2]}`,
    rule: () => 'Définir, illustrer, puis relier explicitement au sujet',
    trap: () => 'Réciter une définition sans lien avec la question',
  },
  {
    suffix: 'epreuve-application',
    titleSuffix: 'Exercice d’application',
    notion: (m) => `Application directe : ${m[3]}`,
    rule: () => 'Appliquer la règle au cas donné sans élargir le problème',
    trap: () => 'Changer les données de l’énoncé pour aller plus vite',
  },
  {
    suffix: 'epreuve-etude-cas',
    titleSuffix: 'Étude de cas',
    notion: (m) => `Cas pratique : ${m[5]}`,
    rule: () => 'Qualifier les faits, appliquer la règle, puis conclure',
    trap: () => 'Conclure avant d’avoir qualifié les faits',
  },
  {
    suffix: 'epreuve-reponse-courte',
    titleSuffix: 'Réponse courte',
    notion: (m) => `Réponse en cinq lignes sur ${m[1]}`,
    rule: () => 'Une phrase de thèse, deux justifications, pas davantage',
    trap: () => 'Dépasser la longueur demandée et perdre les points de forme',
  },
  {
    suffix: 'epreuve-qcm-pieges',
    titleSuffix: 'QCM piégés',
    notion: (m) => `QCM piégé sur ${m[2]}`,
    rule: () => 'Éliminer les options fausses par la règle, jamais par la mémoire',
    trap: () => 'Choisir l’option la plus longue en croyant reconnaître la bonne',
  },
  {
    suffix: 'epreuve-synthese',
    titleSuffix: 'Problème de synthèse',
    notion: (m) => `Synthèse sur ${m[1]}`,
    rule: () => 'Mobiliser plusieurs notions dans un ordre logique explicite',
    trap: () => 'Juxtaposer les notions sans lien de raisonnement',
  },
  {
    suffix: 'epreuve-correction',
    titleSuffix: 'Correction commentée',
    notion: (m) => `Correction de ${m[1]}`,
    rule: () => 'Comparer sa copie au corrigé critère par critère',
    trap: () => 'Corriger les réponses sans noter la cause de l’erreur',
  },
  {
    suffix: 'epreuve-remediation',
    titleSuffix: 'Remédiation ciblée',
    notion: (m) => `Remédiation sur ${m[4]}`,
    rule: () => 'Retravailler la notion faible par un exercice voisin',
    trap: () => 'Refaire à l’identique l’exercice déjà raté',
  },
  {
    suffix: 'epreuve-simulation',
    titleSuffix: 'Simulation finale',
    notion: (m) => `Simulation notée de ${m[1]}`,
    rule: () => 'Faire l’épreuve en temps réel, sans pause ni relecture différée',
    trap: () => 'S’arrêter au premier blocage au lieu de poursuivre',
  },
];

export interface V40Bundle extends CenturionBundle {
  subjectsCovered: number;
  illustratedChapters: number;
  chaptersAdded: number;
}

function maxOrders(existing: Chapter[]): Record<string, number> {
  const maxOrder: Record<string, number> = {};
  for (const ch of existing) {
    maxOrder[ch.subjectId] = Math.max(maxOrder[ch.subjectId] ?? 0, ch.order);
  }
  return maxOrder;
}

function illustrateBundle(bundle: CenturionBundle, subject: Subject, startOrder: number, stagesPerModule: number): number {
  const gallery = getSubjectDiagramGallery(subject);
  if (gallery.length === 0) return 0;
  const orderByChapter = new Map(bundle.chapters.map((ch) => [ch.id, ch.order]));
  const moduleIndex = (chapterId: string) => {
    const order = orderByChapter.get(chapterId) ?? startOrder;
    return Math.max(0, Math.floor((order - startOrder) / stagesPerModule));
  };
  let illustrated = 0;
  bundle.courses = bundle.courses.map((crs) => {
    const diagramId = gallery[moduleIndex(crs.chapterId) % gallery.length];
    illustrated += 1;
    return {
      ...crs,
      sections: crs.sections.map((sec, idx) => (idx === 0 ? { ...sec, diagramId } : { ...sec, diagramId: undefined })),
    };
  });
  bundle.flashcards = bundle.flashcards.map((fc) => ({
    ...fc,
    diagramId: gallery[moduleIndex(fc.chapterId) % gallery.length],
  }));
  return illustrated;
}

function buildWave(
  existing: Chapter[],
  subjects: Subject[],
  modulesBySubject: ExtensionSubjectModules,
  options: { idPrefix: string; zone: string; annalesCount: number; label: string }
): V40Bundle {
  const maxOrder = maxOrders(existing);
  const bundles: CenturionBundle[] = [];
  const covered = new Set<string>();
  let illustrated = 0;
  let chaptersAdded = 0;

  for (const subject of subjects) {
    const modules = modulesBySubject[subject.id];
    if (!modules || modules.length === 0) {
      throw new Error(`[v40.0] Aucun module « ${options.label} » pour la matière « ${subject.id} ».`);
    }

    const levels = getSubjectClassLevels(subject.id);
    const usableLevels = levels.length > 0 ? levels : (['terminale'] as ClassLevelId[]);
    const startOrder = (maxOrder[subject.id] ?? 0) + 1;
    const levelLoad: Record<string, number> = {};
    usableLevels.forEach((lvl) => {
      levelLoad[lvl] = existing.filter((ch) => ch.subjectId === subject.id && ch.classLevel === lvl).length;
    });
    const pickLevel = (): ClassLevelId => {
      let best = usableLevels[0];
      for (const lvl of usableLevels) {
        if (levelLoad[lvl] < levelLoad[best]) best = lvl;
      }
      levelLoad[best] += 1;
      return best;
    };

    const topics: CenturionTopicTuple[] = [];
    let index = 0;
    const push = (slug: string, title: string, notion: string, rule: string, trap: string) => {
      const cls: ClassLevelId = pickLevel();
      const difficulty = index % 3 === 0 ? 'moyen' : index % 3 === 1 ? 'difficile' : 'moyen';
      topics.push([slug, title, notion, rule, trap, cls, difficulty as CenturionTopicTuple[6]]);
      index += 1;
    };

    modules.forEach((mod) => {
      ATELIER_STAGES.forEach((stage) => {
        push(
          `${mod[0]}-${stage.suffix}`,
          `${mod[1]} — ${stage.titleSuffix}`,
          stage.notion(mod),
          stage.rule(mod),
          stage.trap(mod)
        );
      });
      BLANCHE_STAGES.forEach((stage) => {
        push(
          `${mod[0]}-${stage.suffix}`,
          `Épreuve blanche — ${mod[1]} — ${stage.titleSuffix}`,
          stage.notion(mod),
          stage.rule(mod),
          stage.trap(mod)
        );
      });
    });

    const pack = buildCenturionPack({
      subjectId: subject.id,
      subjectName: subject.name,
      primaryExamId: subject.examIds[0] ?? 'certif-pro',
      examIds: subject.examIds,
      zone: options.zone,
      startOrder,
      annalesCount: options.annalesCount,
      totalChapters: startOrder - 1 + topics.length,
      idPrefix: options.idPrefix,
      topics,
    });
    illustrated += illustrateBundle(pack, subject, startOrder, ATELIER_STAGES.length);
    chaptersAdded += topics.length;
    bundles.push(pack);
    covered.add(subject.id);
  }

  const merged = mergeCenturionBundles(bundles);
  return { ...merged, subjectsCovered: covered.size, illustratedChapters: illustrated, chaptersAdded };
}

/**
 * v40.0 — vingt chapitres supplémentaires dans chacune des 200 matières :
 * dix ateliers d’examen et dix épreuves blanches, soit 4 000 chapitres.
 */
export function buildAtelierV40(existing: Chapter[], subjects: Subject[]): V40Bundle {
  return buildWave(existing, subjects, X40_ATELIER_MODULES, {
    idPrefix: 'x40',
    zone: 'Ateliers d’examen et épreuves blanches — vague v40.0',
    annalesCount: 2,
    label: 'ateliers d’examen v40.0',
  });
}
