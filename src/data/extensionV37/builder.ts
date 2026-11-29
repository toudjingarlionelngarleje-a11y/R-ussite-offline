import { Chapter, ClassLevelId, Subject } from '../../types';
import {
  buildCenturionPack,
  CenturionBundle,
  CenturionTopicTuple,
  mergeCenturionBundles,
} from '../centurion100/engine';
import { getSubjectClassLevels } from '../hyperExpansion72/classLevels';
import { getSubjectDiagramGallery } from '../../lib/subjectDiagrams';
import { X37_BOOST_MODULES } from './boostModules';
import { ExtensionModuleTuple, ExtensionSubjectModules } from '../extensionV23/types';

interface Stage {
  suffix: string;
  titleSuffix: string;
  notion: (m: ExtensionModuleTuple) => string;
  rule: (m: ExtensionModuleTuple) => string;
  trap: (m: ExtensionModuleTuple) => string;
}

/**
 * Dix étapes inédites v37.0, centrées sur la preuve de maîtrise :
 * rappel sans notes, exemple annoté, transfert, question inversée,
 * grille de barème, production écrite, verbalisation, confusion ciblée,
 * défi court et bilan documenté. Aucun suffixe ne réemploie
 * les vagues v19.0 à v36.0.
 */
const BOOST_STAGES_V37: Stage[] = [
  {
    suffix: 'rappel-actif',
    titleSuffix: 'Rappel actif sans notes',
    notion: (m) => `Rappel de mémoire sur ${m[1]}`,
    rule: (m) => `Restituer sans notes les points clés de ${m[2]}`,
    trap: () => 'Relire passivement en croyant retenir',
  },
  {
    suffix: 'exemple-annote',
    titleSuffix: 'Exemple annoté',
    notion: (m) => `Exemple annoté : ${m[5]}`,
    rule: (m) => `Annoter chaque étape de l’exemple : ${m[3]}`,
    trap: () => 'Recopier l’exemple sans annoter les choix',
  },
  {
    suffix: 'transfert-maitrise',
    titleSuffix: 'Transfert maîtrisé',
    notion: (m) => `Transfert de ${m[1]} hors du cadre habituel`,
    rule: (m) => `Réappliquer la règle dans un contexte voisin : ${m[3]}`,
    trap: () => 'Reconnaître la notion seulement dans son exemple d’origine',
  },
  {
    suffix: 'question-inversee',
    titleSuffix: 'Question inversée',
    notion: (m) => `Question inversée sur ${m[1]}`,
    rule: () => 'Rédiger la question et le corrigé, puis vérifier',
    trap: () => 'Poser une question dont la réponse est déjà dans l’énoncé',
  },
  {
    suffix: 'grille-bareme',
    titleSuffix: 'Grille de barème décortiquée',
    notion: (m) => `Points et critères attendus sur ${m[1]}`,
    rule: (m) => `Relier chaque exigence du barème à ${m[3]}`,
    trap: () => 'Répondre au fond sans respecter les critères formels',
  },
  {
    suffix: 'production-ecrite',
    titleSuffix: 'Production écrite courte',
    notion: (m) => `Paragraphe argumenté sur ${m[1]}`,
    rule: () => 'Écrire une réponse structurée en dix lignes maximum',
    trap: () => 'Empiler des idées sans phrase de transition',
  },
  {
    suffix: 'verbalisation',
    titleSuffix: 'Verbalisation à voix haute',
    notion: (m) => `Explication orale de ${m[2]}`,
    rule: (m) => `Expliquer ${m[1]} à quelqu’un qui ne la connaît pas`,
    trap: () => 'Réciter un texte appris sans comprendre',
  },
  {
    suffix: 'confusion-ciblee',
    titleSuffix: 'Confusion ciblée à lever',
    notion: (m) => `Deux notions à ne pas confondre autour de ${m[1]}`,
    rule: (m) => `Trancher la confusion par un critère net : ${m[3]}`,
    trap: (m) => m[4],
  },
  {
    suffix: 'defi-dix-minutes',
    titleSuffix: 'Défi de dix minutes',
    notion: (m) => `Défi chronométré sur ${m[1]}`,
    rule: () => 'Traiter trois questions en dix minutes sans perdre la rigueur',
    trap: () => 'Sacrifier la justification pour finir plus vite',
  },
  {
    suffix: 'bilan-preuves',
    titleSuffix: 'Bilan appuyé sur des preuves',
    notion: (m) => `Preuves de maîtrise de ${m[1]}`,
    rule: () => 'Joindre une trace vérifiable pour chaque compétence déclarée',
    trap: () => 'Confondre impression de maîtrise et résultat mesuré',
  },
];

export interface V37Bundle extends CenturionBundle {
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

function buildWave(
  existing: Chapter[],
  subjects: Subject[],
  modulesBySubject: ExtensionSubjectModules,
  stages: Stage[],
  options: { idPrefix: string; zone: string; annalesCount: number; label: string }
): V37Bundle {
  const maxOrder = maxOrders(existing);
  const bundles: CenturionBundle[] = [];
  const covered = new Set<string>();
  let illustrated = 0;

  for (const subject of subjects) {
    const modules = modulesBySubject[subject.id];
    if (!modules || modules.length === 0) {
      throw new Error(`[v37.0] Aucun module « ${options.label} » pour la matière « ${subject.id} ».`);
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

    modules.forEach((mod) => {
      const [slug, moduleTitle] = mod;
      stages.forEach((stage) => {
        const cls: ClassLevelId = pickLevel();
        const difficulty = index % 3 === 0 ? 'moyen' : index % 3 === 1 ? 'difficile' : 'moyen';
        topics.push([
          `${slug}-${stage.suffix}`,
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
      topics,
    });
    illustrated += illustrateBundle(pack, subject, startOrder, stages.length);
    bundles.push(pack);
    covered.add(subject.id);
  }

  const merged = mergeCenturionBundles(bundles);
  return { ...merged, subjectsCovered: covered.size, illustratedChapters: illustrated };
}

/**
 * v37.0 — vingt chapitres supplémentaires (2 modules × 10 étapes) dans chacune
 * des 200 matières : 4 000 chapitres de consolidation par la preuve.
 */
export function buildBoostV37(existing: Chapter[], subjects: Subject[]): V37Bundle {
  return buildWave(existing, subjects, X37_BOOST_MODULES, BOOST_STAGES_V37, {
    idPrefix: 'x37',
    zone: 'Consolidation par la preuve — vague v37.0',
    annalesCount: 3,
    label: 'consolidation v37.0',
  });
}
