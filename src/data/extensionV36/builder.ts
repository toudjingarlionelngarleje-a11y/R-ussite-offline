import { Chapter, ClassLevelId, Subject } from '../../types';
import {
  buildCenturionPack,
  CenturionBundle,
  CenturionTopicTuple,
  mergeCenturionBundles,
} from '../centurion100/engine';
import { getSubjectClassLevels } from '../hyperExpansion72/classLevels';
import { getSubjectDiagramGallery } from '../../lib/subjectDiagrams';
import { NEW_SUBJECT_MODULES_V36 } from '../newSubjectsV36/modules';
import { NEW_SUBJECT_MODULES_V762 } from '../newSubjectsV762/modules';
import { ExtensionModuleTuple, ExtensionSubjectModules } from '../extensionV23/types';
import { countLevelsBySubject, levelsFor } from '../levelCounts';

interface Stage {
  suffix: string;
  titleSuffix: string;
  notion: (m: ExtensionModuleTuple) => string;
  rule: (m: ExtensionModuleTuple) => string;
  trap: (m: ExtensionModuleTuple) => string;
}

/**
 * Dix étapes inédites v36.0, centrées sur le geste professionnel réel :
 * situation d’amorce, lexique du métier, règle de l’art, démonstration,
 * incident analysé, norme appliquée, dossier technique, chiffrage,
 * parole au client et bilan de progression. Aucun suffixe ne réemploie
 * les vagues v19.0 à v35.0.
 */
const NEW_SUBJECT_STAGES_V36: Stage[] = [
  {
    suffix: 'situation-amorce',
    titleSuffix: 'Situation d’amorce',
    notion: (m) => `Situation professionnelle de départ : ${m[5]}`,
    rule: (m) => `Identifier les faits, les acteurs et l’enjeu de ${m[5]}`,
    trap: () => 'Répondre avant d’avoir analysé la situation',
  },
  {
    suffix: 'mots-du-metier',
    titleSuffix: 'Les mots du métier',
    notion: (m) => `Lexique exigible autour de ${m[2]}`,
    rule: (m) => `Définir chaque terme en contexte : ${m[2]}`,
    trap: () => 'Employer un mot approximatif sans le définir',
  },
  {
    suffix: 'regle-de-lart',
    titleSuffix: 'Règle de l’art',
    notion: (m) => `Règle de référence : ${m[3]}`,
    rule: (m) => `Appliquer la règle de l’art : ${m[3]}`,
    trap: () => 'Improviser au lieu d’appliquer la règle',
  },
  {
    suffix: 'demonstration-gestee',
    titleSuffix: 'Démonstration geste par geste',
    notion: (m) => `Geste commenté sur ${m[1]}`,
    rule: () => 'Décomposer le geste en étapes vérifiables',
    trap: () => 'Aller trop vite et sauter une étape',
  },
  {
    suffix: 'incident-analyse',
    titleSuffix: 'Incident analysé',
    notion: (m) => `Retour d’expérience : ${m[4]}`,
    rule: (m) => `Remonter aux causes de l’incident : ${m[4]}`,
    trap: () => 'Chercher un coupable au lieu d’une cause',
  },
  {
    suffix: 'norme-appliquee',
    titleSuffix: 'Norme appliquée',
    notion: (m) => `Norme ou procédure applicable à ${m[1]}`,
    rule: () => 'Vérifier la conformité avant de valider',
    trap: () => 'Se fier à l’habitude au lieu de la norme',
  },
  {
    suffix: 'dossier-technique',
    titleSuffix: 'Dossier technique à constituer',
    notion: (m) => `Pièces du dossier technique : ${m[1]}`,
    rule: () => 'Rassembler preuves, mesures et références datées',
    trap: () => 'Produire un dossier sans pièces datées',
  },
  {
    suffix: 'chiffrage-prestation',
    titleSuffix: 'Chiffrage de la prestation',
    notion: (m) => `Coût et prix de ${m[1]}`,
    rule: (m) => `Chiffrer matière, temps et charges : ${m[3]}`,
    trap: () => 'Oublier les charges indirectes',
  },
  {
    suffix: 'parole-client',
    titleSuffix: 'Parole au client ou à l’usager',
    notion: (m) => `Formulation professionnelle face à ${m[5]}`,
    rule: () => 'Écouter, reformuler, expliquer la décision',
    trap: () => 'Promettre ce qui n’est pas maîtrisé',
  },
  {
    suffix: 'bilan-progression',
    titleSuffix: 'Bilan de progression',
    notion: (m) => `Compétences acquises sur ${m[1]}`,
    rule: () => 'Auto-évaluer trois compétences par une preuve',
    trap: () => 'Se déclarer compétent sans preuve',
  },
];

export interface V36Bundle extends CenturionBundle {
  subjectsCovered: number;
  illustratedChapters: number;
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

export function buildWave(
  existing: Chapter[],
  subjects: Subject[],
  modulesBySubject: ExtensionSubjectModules,
  stages: Stage[],
  options: {
    idPrefix: string;
    zone: string;
    annalesCount: number;
    label: string;
    /** v76.4 — impose un niveau de classe à tous les chapitres de la vague. */
    forceClassLevel?: ClassLevelId;
  }
): V36Bundle {
  const maxOrder = maxOrders(existing);
  // v78.4 — comptage des niveaux en un seul passage (voir src/data/levelCounts.ts).
  const levelCounts = countLevelsBySubject(existing);
  const bundles: CenturionBundle[] = [];
  const covered = new Set<string>();
  let illustrated = 0;

  for (const subject of subjects) {
    const modules = modulesBySubject[subject.id];
    if (!modules || modules.length === 0) {
      throw new Error(`[v36.0] Aucun module « ${options.label} » pour la matière « ${subject.id} ».`);
    }

    const levels = getSubjectClassLevels(subject.id);
    const usableLevels = levels.length > 0 ? levels : (['terminale'] as ClassLevelId[]);
    const startOrder = (maxOrder[subject.id] ?? 0) + 1;
    const levelLoad = levelsFor(levelCounts, subject.id, usableLevels);
    const pickLevel = (): ClassLevelId => {
      if (options.forceClassLevel) return options.forceClassLevel;
      let best = usableLevels[0];
      for (const lvl of usableLevels) {
        if (levelLoad[lvl] < levelLoad[best]) best = lvl;
      }
      levelLoad[best] += 1;
      return best;
    };
    const topics: CenturionTopicTuple[] = [];
    let index = 0;

    modules.forEach((mod) => {
      const [slug, moduleTitle] = mod;
      stages.forEach((stage) => {
        const cls: ClassLevelId = pickLevel();
        const difficulty = index % 3 === 0 ? 'moyen' : index % 3 === 1 ? 'difficile' : 'moyen';
        topics.push([
          slug,
          `${moduleTitle} — ${stage.titleSuffix}`,
          stage.notion(mod),
          stage.rule(mod),
          stage.trap(mod),
          cls,
          difficulty as CenturionTopicTuple[6],
        ]);
        index += 1;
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
      topics: topics.map((topic, topicIndex) => [`${topic[0]}-${topicIndex}`, ...topic.slice(1)] as CenturionTopicTuple),
    });
    illustrated += illustrateBundle(pack, subject, startOrder, stages.length);
    bundles.push(pack);
    covered.add(subject.id);
  }

  const merged = mergeCenturionBundles(bundles);
  return { ...merged, subjectsCovered: covered.size, illustratedChapters: illustrated };
}

/**
 * v36.0 — Programme des cinquante nouvelles matières (120 chapitres chacune).
 *
 * v76.2 — `modules` devient paramétrable : la même mécanique (12 modules
 * × 10 étapes, cours, fiches, QCM, flashcards, annales) sert aux vagues
 * suivantes, sans dupliquer le moteur ni changer les matières v36.0.
 */
export function buildNewSubjectsV36(
  existing: Chapter[],
  subjects: Subject[],
  modules: ExtensionSubjectModules = NEW_SUBJECT_MODULES_V36
): V36Bundle {
  return buildWave(existing, subjects, modules, NEW_SUBJECT_STAGES_V36, {
    idPrefix: 'x36n',
    zone: 'Nouveau programme v36.0 — matière créée, ancrée dans le métier et illustrée',
    annalesCount: 3,
    label: 'nouvelle matière v36.0',
  });
}

/** v76.2 — Dix nouvelles matières professionnelles (240 → 250), 120 chapitres chacune. */
export function buildNewSubjectsV762(existing: Chapter[], subjects: Subject[]): V36Bundle {
  return buildWave(existing, subjects, NEW_SUBJECT_MODULES_V762, NEW_SUBJECT_STAGES_V36, {
    idPrefix: 'x762n',
    zone: 'Nouveau programme v76.2 — métier, norme et cas de terrain',
    annalesCount: 3,
    label: 'nouvelle matière v76.2',
  });
}
