import { Chapter, ClassLevelId, Subject } from '../../types';
import {
  buildCenturionPack,
  CenturionBundle,
  CenturionTopicTuple,
  mergeCenturionBundles,
} from '../centurion100/engine';
import { getSubjectClassLevels } from '../hyperExpansion72/classLevels';
import { getSubjectDiagramGallery } from '../../lib/subjectDiagrams';
import { LANGUAGE_MODULES } from './modules';
import { ExtensionModuleTuple, ExtensionSubjectModules } from '../extensionV23/types';

interface Stage {
  suffix: string;
  titleSuffix: string;
  notion: (m: ExtensionModuleTuple) => string;
  rule: (m: ExtensionModuleTuple) => string;
  trap: (m: ExtensionModuleTuple) => string;
}

/**
 * Dix étapes de l’apprentissage d’une langue vivante, pensées pour un
 * francophone : objectif communicatif, lexique en contexte, prononciation,
 * grammaire appliquée, dialogue guidé, piège du francophone, compréhension
 * écrite, production écrite, épreuve orale et auto-évaluation.
 */
const LANGUAGE_STAGES_V51: Stage[] = [
  {
    suffix: 'objectif-communicatif',
    titleSuffix: 'Objectif communicatif',
    notion: (m) => `Objectif de communication : ${m[1]} — ${m[2]}`,
    rule: (m) => `À la fin du chapitre, tu sais réaliser : ${m[5]}`,
    trap: () => 'Réciter des mots sans jamais produire une phrase complète',
  },
  {
    suffix: 'lexique-essentiel',
    titleSuffix: 'Lexique essentiel en contexte',
    notion: (m) => `Vingt mots et expressions à retenir autour de ${m[2]}`,
    rule: () => 'Apprendre chaque mot dans une phrase, jamais dans une liste isolée',
    trap: () => 'Réciter une liste de vocabulaire sans contexte d’emploi',
  },
  {
    suffix: 'prononciation-rythme',
    titleSuffix: 'Prononciation et rythme',
    notion: (m) => `Sons, accents et rythme de la langue : ${m[2]}`,
    rule: (m) => `Répéter à voix haute en imitant le rythme naturel : ${m[3]}`,
    trap: () => 'Prononcer la langue cible avec les sons et l’accent du français',
  },
  {
    suffix: 'grammaire-contexte',
    titleSuffix: 'Grammaire appliquée',
    notion: (m) => `Point de grammaire : ${m[3]}`,
    rule: (m) => `Appliquer la règle à trois phrases personnelles : ${m[3]}`,
    trap: (m) => m[4],
  },
  {
    suffix: 'dialogue-guide',
    titleSuffix: 'Dialogue guidé',
    notion: (m) => `Dialogue type : ${m[5]}`,
    rule: (m) => `Rejouer le dialogue en changeant un élément à chaque passage : ${m[2]}`,
    trap: () => 'Traduire le dialogue mot à mot au lieu de jouer la situation',
  },
  {
    suffix: 'piege-francophone',
    titleSuffix: 'Piège du francophone',
    notion: (m) => `Automatisme français à corriger : ${m[4]}`,
    rule: () => 'Comparer avec le français, nommer l’écart, puis produire la forme correcte',
    trap: (m) => m[4],
  },
  {
    suffix: 'comprehension-ecrite',
    titleSuffix: 'Compréhension écrite',
    notion: (m) => `Texte court sur ${m[1]}`,
    rule: () => 'Repérer d’abord le thème et les mots connus, puis les détails chiffrés',
    trap: () => 'Chercher chaque mot au dictionnaire avant d’avoir lu le texte entier',
  },
  {
    suffix: 'production-ecrite',
    titleSuffix: 'Production écrite courte',
    notion: (m) => `Écrire cinq phrases sur ${m[1]}`,
    rule: (m) => `Réutiliser la règle du chapitre : ${m[3]}`,
    trap: () => 'Rédiger en français puis traduire phrase par phrase',
  },
  {
    suffix: 'oral-examen',
    titleSuffix: 'Épreuve orale',
    notion: (m) => `Oral d’examen : ${m[1]} (${m[5]})`,
    rule: () => 'Parler soixante secondes sans notes, puis répondre à deux questions',
    trap: () => 'Réciter un texte appris par cœur au lieu de répondre',
  },
  {
    suffix: 'bilan-auto-evaluation',
    titleSuffix: 'Bilan et auto-évaluation',
    notion: (m) => `Bilan de l’unité : ${m[2]}`,
    rule: () => 'Auto-évaluer trois compétences par une preuve concrète (audio, écrit, dialogue)',
    trap: () => 'Se déclarer à l’aise sans aucune production vérifiable',
  },
];

export interface V51Bundle extends CenturionBundle {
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

function illustrateBundle(
  bundle: CenturionBundle,
  subject: Subject,
  startOrder: number,
  stagesPerModule: number
): number {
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
      sections: crs.sections.map((sec, idx) =>
        idx === 0 ? { ...sec, diagramId } : { ...sec, diagramId: undefined }
      ),
    };
  });
  bundle.flashcards = bundle.flashcards.map((fc) => ({
    ...fc,
    diagramId: gallery[moduleIndex(fc.chapterId) % gallery.length],
  }));
  return illustrated;
}

/**
 * v51.0 — Douze langues × 12 modules × 10 étapes = 1 440 chapitres dédiés
 * (cours, fiches, QCM corrigés, flashcards et trois annales par langue).
 */
export function buildLanguageBundleFor(
  existing: Chapter[],
  subjects: Subject[],
  modulesBySubject: ExtensionSubjectModules,
  options: { idPrefix: string; zone: string; annalesCount: number }
): V51Bundle {
  const maxOrder = maxOrders(existing);
  const bundles: CenturionBundle[] = [];
  const covered = new Set<string>();
  let illustrated = 0;

  for (const subject of subjects) {
    const modules = modulesBySubject[subject.id];
    if (!modules || modules.length === 0) {
      throw new Error(`[langues] Aucun module de langue pour la matière « ${subject.id} ».`);
    }

    const levels = getSubjectClassLevels(subject.id);
    const usableLevels = levels.length > 0 ? levels : (['terminale'] as ClassLevelId[]);
    const startOrder = (maxOrder[subject.id] ?? 0) + 1;
    const levelLoad: Record<string, number> = {};
    usableLevels.forEach((lvl) => {
      levelLoad[lvl] = existing.filter(
        (ch) => ch.subjectId === subject.id && ch.classLevel === lvl
      ).length;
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
      LANGUAGE_STAGES_V51.forEach((stage) => {
        const cls: ClassLevelId = pickLevel();
        const difficulty = index % 3 === 0 ? 'facile' : index % 3 === 1 ? 'moyen' : 'moyen';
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
      topics: topics.map(
        (topic, topicIndex) =>
          [`${topic[0]}-${topicIndex}`, ...topic.slice(1)] as CenturionTopicTuple
      ),
    });
    illustrated += illustrateBundle(pack, subject, startOrder, LANGUAGE_STAGES_V51.length);
    bundles.push(pack);
    covered.add(subject.id);
  }

  const merged = mergeCenturionBundles(bundles);
  return { ...merged, subjectsCovered: covered.size, illustratedChapters: illustrated };
}

/**
 * v51.0 — Douze langues × 12 modules × 10 étapes = 1 440 chapitres dédiés
 * (cours, fiches, QCM corrigés, flashcards et trois annales par langue).
 */
export function buildLanguagesV51(existing: Chapter[], subjects: Subject[]): V51Bundle {
  return buildLanguageBundleFor(existing, subjects, LANGUAGE_MODULES, {
    idPrefix: 'lang51',
    zone: 'Langue vivante v51.0 — expression réelle, prononciation et épreuve',
    annalesCount: 3,
  });
}
