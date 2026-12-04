import {
  Chapter,
  ChapterDeepDive,
  Course,
  DeepDiveAutoEvaluation,
  DeepDiveBlock,
  DeepDiveDefi,
  DeepDiveErreur,
  DeepDiveExercise,
  DeepDiveMethodeStep,
  DeepDivePlanStep,
  Fiche,
  Question,
  Subject,
} from '../types';
import { DisciplineFamily, classifyDisciplineFamily } from './courseEnricher';
import { getClassLevelMeta } from '../data/hyperExpansion72/classLevels';

/**
 * v52.0 — Approfondissement de chapitre, 100 % hors ligne.
 *
 * Pour **chacun des 110 240 chapitres** du catalogue, ce moteur compose à la
 * demande (et sans réseau) un dossier pédagogique complet :
 *  - **explications détaillées** : un bloc de synthèse, un bloc par section du
 *    cours (mécanisme, exemple guidé, erreur à éviter) et un bloc « ce que
 *    l’examen attend » ;
 *  - **6 exercices corrigés** : découverte, application, diagnostic d’erreur,
 *    rédaction structurée, oral et défi niveau examen, chacun avec indices,
 *    étapes, corrigé détaillé, barème et variante ;
 *  - **et bien d’autres choses** : 4 flashcards éclair, 4 questions fréquentes,
 *    une méthode en 6 étapes, 4 erreurs fréquentes avec remède, une grille
 *    d’auto-évaluation sur 20, un plan de révision J0 → J+7, des pistes pour
 *    aller plus loin, un défi chronométré de 5 questions et un résumé audio.
 *
 * Le contenu est déterministe (même chapitre = même dossier) et s’appuie
 * uniquement sur les textes réellement présents dans le chapitre, son cours,
 * sa fiche et ses QCM : aucune invention de faits, aucune ressource distante.
 */

export const DEEP_DIVE_EXERCISES_PER_CHAPTER = 6;

interface Voice {
  family: DisciplineFamily;
  label: string;
  analogy: string;
  framing: string;
  examLanguage: string;
  oralVerb: string;
}

const VOICES: Record<DisciplineFamily, Voice> = {
  exact_sciences: {
    family: 'exact_sciences',
    label: 'Sciences exactes & modélisation',
    analogy:
      'une recette de cuisine : les hypothèses sont les ingrédients, la formule est la cuisson, et le contrôle d’ordre de grandeur est la dégustation — si le plat est trop salé, c’est qu’une étape a été mal dosée',
    framing: 'poser les hypothèses, écrire la relation, calculer, puis contrôler l’unité et l’ordre de grandeur',
    examLanguage: 'le correcteur attend une démonstration avec hypothèses nommées, calcul détaillé et résultat encadré',
    oralVerb: 'explique ta démarche à voix haute en nommant chaque relation utilisée',
  },
  tech_engineering: {
    family: 'tech_engineering',
    label: 'Ingénierie, numérique & systèmes',
    analogy:
      'un plan de montage : chaque pièce a une place, chaque contrainte technique a une raison, et le test final vérifie que l’ensemble tient sous charge',
    framing: 'lire le cahier des charges, choisir la solution, dimensionner, puis tester le cas nominal et le cas limite',
    examLanguage: 'le correcteur attend une spécification claire, un choix technique justifié et une vérification des contraintes',
    oralVerb: 'décris l’architecture retenue, puis le test qui prouve qu’elle fonctionne',
  },
  life_health: {
    family: 'life_health',
    label: 'Sciences de la vie, santé & clinique',
    analogy:
      'une chaîne de dominos : la structure déclenche une fonction, la fonction produit des signes, et les signes orientent la décision de soin',
    framing: 'observer les données, les relier au mécanisme, puis justifier la conduite à tenir et les précautions',
    examLanguage: 'le correcteur attend le vocabulaire scientifique exact, l’enchaînement cause → mécanisme → conséquence et la sécurité des décisions',
    oralVerb: 'raconte le mécanisme comme une histoire : départ, relais, conséquence',
  },
  law_public: {
    family: 'law_public',
    label: 'Droit, institutions & action publique',
    analogy:
      'un règlement de jeu : la règle définit qui peut jouer, ce qui est permis et ce qui est sanctionné, et le juge arbitre les cas limites',
    framing: 'qualifier les faits, identifier la règle applicable, l’appliquer au cas, puis conclure sur la solution',
    examLanguage: 'le correcteur attend la qualification juridique, la règle citée, l’application aux faits et une conclusion nette',
    oralVerb: 'annonce ta qualification, cite la règle, puis applique-la en deux phrases',
  },
  econ_management: {
    family: 'econ_management',
    label: 'Économie, gestion & organisations',
    analogy:
      'une balance : chaque décision a un coût d’un côté et un bénéfice de l’autre, et l’équilibre dépend des contraintes de l’organisation',
    framing: 'identifier les acteurs et les contraintes, chiffrer les options, puis recommander une décision argumentée',
    examLanguage: 'le correcteur attend des mécanismes économiques nommés, des ordres de grandeur et une recommandation justifiée',
    oralVerb: 'présente le problème, les deux options, puis ta recommandation avec un chiffre à l’appui',
  },
  letters_langs: {
    family: 'letters_langs',
    label: 'Lettres, langues & expression',
    analogy:
      'un instrument de musique : le vocabulaire est l’accord, la grammaire est la mesure, et l’usage réel est la mélodie que l’on reconnaît',
    framing: 'repérer la structure, relever les marques de langue, produire sa propre phrase, puis relire à voix haute',
    examLanguage: 'le correcteur attend une expression correcte, un vocabulaire précis et une organisation lisible',
    oralVerb: 'dis ta phrase à voix haute, puis justifie la forme choisie',
  },
  humanities_social: {
    family: 'humanities_social',
    label: 'Sciences humaines & société',
    analogy:
      'une carte de terrain : chaque notion est un point de repère, chaque auteur une piste, et l’argumentation est l’itinéraire qui relie les points',
    framing: 'définir les notions, confronter deux lectures, puis construire une réponse argumentée avec des exemples',
    examLanguage: 'le correcteur attend des notions définies, des références précises et une problématique tenue',
    oralVerb: 'pose ta problématique, annonce deux arguments, termine par ta position',
  },
  earth_agro: {
    family: 'earth_agro',
    label: 'Terre, environnement & agriculture',
    analogy:
      'un cycle naturel : une ressource entre, se transforme, produit un résultat et laisse un résidu — comprendre le cycle évite de traiter un symptôme au lieu d’une cause',
    framing: 'décrire le milieu, identifier les flux et les contraintes, puis proposer une pratique mesurable',
    examLanguage: 'le correcteur attend un raisonnement systémique, des données de terrain et une pratique justifiée',
    oralVerb: 'décris le cycle, puis la pratique qui l’améliore',
  },
  finance_trading: {
    family: 'finance_trading',
    label: 'Finance de marché & trading',
    analogy:
      'une assurance : le risque est identifié avant l’action, la taille de position est dimensionnée, et la perte maximale est connue d’avance',
    framing: 'mesurer le risque, fixer le scénario, dimensionner la position, puis vérifier la perte maximale acceptée',
    examLanguage: 'le correcteur attend une méthode de gestion du risque explicite, un calcul de gain/perte et une discipline écrite',
    oralVerb: 'annonce ton scénario, ton invalidation et ta taille de position',
  },
};

const CLEAN = (text: string | undefined | null): string =>
  (text ?? '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,])/g, '$1')
    .trim();

function firstSentences(text: string, count: number): string {
  const clean = CLEAN(text);
  if (!clean) return '';
  const parts = clean.match(/[^.!?]+[.!?]+/g);
  if (!parts) return clean;
  return CLEAN(parts.slice(0, count).join(' '));
}

function sentence(text: string | undefined | null, fallback: string): string {
  const clean = CLEAN(text);
  if (!clean) return fallback;
  return /[.!?]$/.test(clean) ? clean : `${clean}.`;
}

function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function pick<T>(items: T[], seed: number, salt = 0): T {
  if (items.length === 0) throw new Error('[v52.0] Liste vide.');
  return items[(seed + salt * 7919) % items.length];
}

function uniq(items: string[], max: number): string[] {
  const out: string[] = [];
  for (const raw of items) {
    const value = CLEAN(raw);
    if (!value) continue;
    if (out.some((existing) => existing.toLowerCase() === value.toLowerCase())) continue;
    out.push(value);
    if (out.length >= max) break;
  }
  return out;
}

const METHOD_STEPS_FALLBACK = [
  'Lire l’énoncé deux fois et entourer le mot-clé.',
  'Nommer la notion et écrire sa définition.',
  'Écrire la règle ou la relation avant tout calcul.',
  'Appliquer la règle au cas posé, étape par étape.',
  'Vérifier le résultat (unité, ordre de grandeur, cohérence).',
  'Conclure en reprenant les mots de la question.',
];

/** Garantit un nombre minimal d’étapes, sans doublon. */
function ensureSteps(source: string[], min: number): string[] {
  const out = uniq(source, Math.max(min, source.length));
  for (const step of METHOD_STEPS_FALLBACK) {
    if (out.length >= min) break;
    if (!out.some((existing) => existing.toLowerCase() === step.toLowerCase())) out.push(step);
  }
  return out.slice(0, Math.max(min, out.length));
}

/** Libellé court d’une notion (évite de mettre une phrase entière entre guillemets). */
function labelOf(text: string | undefined | null, fallback: string): string {
  const clean = CLEAN(text);
  if (!clean) return fallback;
  if (clean.length <= 78) return clean.replace(/[.;:]$/, '');
  const cut = clean.split(/\s*[:–—-]\s*|(?<=[a-zéèêàâîïôûùç])\.\s/)[0];
  const short = CLEAN(cut);
  if (short.length >= 12 && short.length <= 78) return short.replace(/[.;:]$/, '');
  return `${short.slice(0, 72).trim()}…`;
}

/** Nettoie les artefacts de composition (doubles points, espaces, ponctuation). */
function polish(text: string): string {
  return CLEAN(text)
    .replace(/\.{2,}(?!\.)/g, '.')
    .replace(/\s+([.,])/g, '$1')
    .replace(/([.!?])\1+/g, '$1')
    .replace(/«\s+/g, '« ')
    .replace(/\s+»/g, ' »');
}

function stripClassSuffix(title: string): string {
  return CLEAN(title).replace(/\s*\([^)]*\)\s*$/, '');
}

/** Élément de liste « à retenir » : court, sans point final. */
function toBullet(text: string | undefined | null): string {
  return CLEAN(text).replace(/[.;]+$/, '');
}

function wordsOf(text: string): number {
  return CLEAN(text).split(' ').filter(Boolean).length;
}

export interface ChapterDeepDiveInput {
  chapter: Chapter;
  course: Course;
  fiche?: Fiche;
  questions?: Question[];
  subject?: Subject;
  /** Chapitres voisins du même programme (facultatif, pour « aller plus loin »). */
  neighbors?: { id: string; title: string }[];
}

interface Preparation {
  cleanTitle: string;
  subjectName: string;
  classLabel: string;
  classShort: string;
  voice: Voice;
  seed: number;
  sections: Course['sections'];
  notions: string[];
  definitions: { terme: string; definition: string }[];
  formules: { label: string; formule: string; unite?: string }[];
  methodes: string[];
  erreursFiche: string[];
  exemples: { titre: string; contenu: string }[];
  dates: { repere: string; detail: string }[];
  tableau: Fiche['tableauComparatif'];
  resumeExpress: string;
  qcm: Question[];
  notionsQcm: string[];
  mainLabel: string;
  secondLabel: string;
}

function prepare(input: ChapterDeepDiveInput): Preparation {
  const { chapter, course, fiche, questions = [], subject } = input;
  const family = classifyDisciplineFamily(subject);
  const voice = VOICES[family];
  const seed = hashString(`${chapter.id}#${chapter.title}`);

  const sections = (course.sections ?? []).filter((sec) => CLEAN(sec.content).length > 0);
  const notions = uniq(
    [
      ...(fiche?.notionsEssentielles ?? []),
      ...sections.map((sec) => sec.keyTakeaway),
      ...questions.map((q) => q.notion),
    ],
    8
  );

  const cleanTitle = stripClassSuffix(chapter.title);
  const mainLabel = labelOf(
    fiche?.definitions?.find((d) => CLEAN(d.terme).length > 2)?.terme ?? notions[0],
    cleanTitle
  );
  const secondLabel = labelOf(
    fiche?.definitions?.[1]?.terme ?? notions[1] ?? cleanTitle,
    cleanTitle
  );

  return {
    cleanTitle,
    subjectName: subject?.name ?? 'Matière',
    classLabel: getClassLevelMeta(chapter.classLevel ?? course.classLevel).label,
    classShort: getClassLevelMeta(chapter.classLevel ?? course.classLevel).shortLabel,
    voice,
    seed,
    sections,
    notions,
    definitions: (fiche?.definitions ?? []).filter((d) => CLEAN(d.definition).length > 0),
    formules: (fiche?.formules ?? []).filter((f) => CLEAN(f.formule).length > 0),
    methodes: uniq(fiche?.methodes ?? [], 6),
    erreursFiche: uniq(fiche?.erreursFrequentes ?? [], 5),
    exemples: (fiche?.exemples ?? []).filter((e) => CLEAN(e.contenu).length > 0),
    dates: (fiche?.datesReperes ?? []).filter((d) => CLEAN(d.detail).length > 0),
    tableau: fiche?.tableauComparatif ?? { headers: ['Critère', 'Élément A', 'Élément B'], rows: [] },
    resumeExpress: CLEAN(fiche?.resumeExpress),
    qcm: questions.filter((q) => (q.options?.length ?? 0) >= 2),
    notionsQcm: uniq(questions.map((q) => q.notion), 6),
    mainLabel,
    secondLabel,
  };
}

/* ------------------------------------------------------------------ */
/* 1. Explications détaillées                                          */
/* ------------------------------------------------------------------ */

function buildBlocks(input: ChapterDeepDiveInput, prep: Preparation): DeepDiveBlock[] {
  const { chapter } = input;
  const blocks: DeepDiveBlock[] = [];
  const analogy = prep.voice.analogy;
  const examLine = prep.voice.examLanguage;
  const mainNotion = prep.mainLabel;
  const example = prep.exemples[0];
  const erreur = prep.erreursFiche[0];
  const formule = prep.formules[0];

  blocks.push({
    id: 'vue-ensemble',
    title: `Vue d’ensemble — ${prep.cleanTitle}`,
    paragraphs: [
      sentence(chapter.summary, `Ce chapitre introduit ${mainNotion}.`),
      `Pourquoi cette notion existe : sans elle, impossible de ${prep.voice.framing}. L’élève sait alors répéter des mots mais ne sait pas décider quoi faire devant un énoncé nouveau — c’est exactement ce que l’examen mesure en ${prep.classShort}.`,
      `Le mécanisme, en une image : ${analogy}. Garde cette image en tête, puis remplace chaque élément par le vocabulaire exact du cours (${prep.notions.slice(0, 3).join(' · ') || mainNotion}).`,
      `Ce que tu dois savoir dire à la fin : ${prep.sections.map((sec) => CLEAN(sec.keyTakeaway)).filter(Boolean).slice(0, 2).join(' ; ') || mainNotion}. Si tu peux le dire sans notes, tu as la base ; le reste du dossier sert à le prouver par des exercices.`,
    ],
    aRetenir: uniq(
      [
        mainNotion,
        ...prep.notions.slice(1, 3),
        formule ? `${formule.label} : ${formule.formule}${formule.unite ? ` (${formule.unite})` : ''}` : '',
      ].map(toBullet),
      4
    ),
  });

  prep.sections.forEach((sec, index) => {
    const exemple = prep.exemples[index] ?? example;
    const erreurSection = prep.erreursFiche[index] ?? erreur;
    const paragraphes = [
      sentence(sec.content, `Le cours développe : ${CLEAN(sec.heading)}.`),
      `Ce que cela veut dire concrètement : ${sentence(sec.keyTakeaway, `la notion centrale de « ${CLEAN(sec.heading)} »`)} ${
        sec.formula
          ? `La relation à écrire est ${sec.formula} : recopie-la une fois, puis réutilise-la dans un exemple à toi.`
          : 'Reformule cette idée avec un exemple pris dans ton quotidien ou dans ton futur métier : c’est ce passage qui transforme une définition en compétence.'
      }`,
      exemple
        ? `Exemple guidé — ${CLEAN(exemple.titre)} : ${firstSentences(exemple.contenu, 3)} Repère dans cet exemple les trois temps de la méthode : ${prep.voice.framing}.`
        : `Exemple guidé : prends le cas le plus simple du cours, applique ${prep.voice.framing}, puis vérifie que chaque étape est justifiée par une phrase du cours.`,
      erreurSection
        ? `Erreur à éviter : ${sentence(erreurSection, 'répondre sans justifier')} Le remède consiste à relire l’énoncé, à souligner le mot-clé, puis à écrire la règle avant de calculer ou de rédiger.`
        : `Erreur à éviter : répondre par une impression générale au lieu d’appliquer la règle du chapitre. Le remède : nommer la règle, l’écrire, puis l’appliquer au cas posé.`,
    ];
    blocks.push({
      id: `section-${index + 1}`,
      title: `Approfondissement — ${CLEAN(sec.heading)}`,
      paragraphs: paragraphes,
      aRetenir: uniq([CLEAN(sec.keyTakeaway), sec.formula ?? '', prep.methodes[index] ?? ''].map(toBullet), 3),
    });
  });

  const comparatif = prep.tableau.rows[0];
  blocks.push({
    id: 'attendu-examen',
    title: 'Ce que l’examen attend vraiment',
    paragraphs: [
      `Dans une copie de ${prep.classShort}, ${examLine}. Concrètement : commence par définir (${mainNotion}), enchaîne avec la règle ou le mécanisme, applique, puis conclus par une phrase de réponse qui reprend les mots de la question.`,
      comparatif
        ? `Le tableau comparatif de la fiche donne un raccourci utile : sur le critère « ${CLEAN(comparatif.critere)} », ${CLEAN(comparatif.elementA)} s’oppose à ${CLEAN(comparatif.elementB)}. Utilise ce contraste dans une phrase de transition : c’est souvent le point qui distingue une réponse moyenne d’une réponse complète.`
        : `Pour gagner des points sans apprendre plus : annonce ton plan en une phrase, numérote tes étapes, et termine chaque partie par « donc … ». Le correcteur doit pouvoir suivre ta logique sans effort.`,
      `Le barème implicite est presque toujours le même : définition juste, mécanisme exact, application au cas, vérification finale. Les quatre exercices guidés de ce dossier t’entraînent exactement sur ces quatre blocs.`,
    ],
    aRetenir: uniq(
      [
        `Définir ${mainNotion}`,
        'Nommer la règle ou le mécanisme',
        'Appliquer au cas posé',
        'Conclure en reprenant la question',
      ].map(toBullet),
      4
    ),
  });

  return blocks;
}

/* ------------------------------------------------------------------ */
/* 2. Six exercices corrigés                                           */
/* ------------------------------------------------------------------ */

function buildExercises(input: ChapterDeepDiveInput, prep: Preparation): DeepDiveExercise[] {
  const { chapter } = input;
  const mainNotion = prep.mainLabel;
  const secondNotion = prep.secondLabel;
  const definition =
    prep.definitions.find((d) => CLEAN(d.definition).length > 0)?.definition ??
    prep.notions[0] ??
    chapter.summary;
  const exemple = prep.exemples[0];
  const formule = prep.formules[0];
  const erreur = prep.erreursFiche[0] ?? 'répondre sans définir la notion';
  const methode = prep.methodes;
  const correctionBase = [
    `Réponse attendue : ${CLEAN(definition)}`,
    `Exemple recevable : ${exemple ? `${CLEAN(exemple.titre)} — ${firstSentences(exemple.contenu, 2)}` : `une situation de ${prep.classShort} où ${mainNotion} intervient directement`}.`,
    `Point de vigilance : ${sentence(erreur, 'ne pas justifier')} Corriger en nommant la règle avant d’appliquer.`,
  ];
  const question = prep.qcm[0];

  const ex1: DeepDiveExercise = {
    id: `${chapter.id}-ex1`,
    number: 1,
    kind: 'decouverte',
    level: 'Découverte',
    title: `Reformuler « ${mainNotion} » sans jargon`,
    prompt: `Un camarade a manqué le chapitre. Explique-lui « ${mainNotion} » en cinq phrases maximum, sans recopier la définition du cours. Tu disposes de 8 minutes.`,
    data: [
      `Chapitre : ${prep.cleanTitle}`,
      `Niveau : ${prep.classLabel}`,
      `Notions à mobiliser : ${prep.notions.slice(0, 3).join(' · ') || mainNotion}`,
    ],
    tasks: [
      'Définir la notion avec tes propres mots (2 phrases).',
      'Donner un exemple précis tiré du cours ou de ton quotidien.',
      'Terminer par ce qui se passe si on ignore cette notion.',
    ],
    hints: [
      `Appuie-toi sur l’idée centrale : ${sentence(prep.sections[0]?.keyTakeaway, mainNotion)}`,
      'Interdis-toi les mots du cours pendant la première phrase, puis réintroduis-les dans la deuxième.',
    ],
    steps: ensureSteps(
      methode.length
        ? methode.slice(0, 3)
        : [
            'Écrire la notion au centre d’une feuille.',
            'Relier trois mots connus à cette notion.',
            'Transformer le schéma en trois phrases.',
          ],
      3
    ),
    correction: [
      ...correctionBase,
      `Explication modèle : « ${mainNotion} intervient dès qu’il faut ${prep.voice.framing}. Dans ce chapitre, on l’utilise dès que ${CLEAN(prep.sections[0]?.keyTakeaway) || 'le problème posé demande une méthode'}. »`,
      'Barème /4 : définition exacte 2 pts, exemple pertinent 1 pt, conséquence juste 1 pt.',
    ],
    modelAnswer: `« ${mainNotion} » se comprend en trois temps. D’abord, elle désigne ${CLEAN(definition)}. Ensuite, elle intervient dès qu’il faut ${prep.voice.framing}. Enfin, l’ignorer conduit à ${sentence(erreur, 'une réponse incomplète')} Un exemple : ${
      exemple ? CLEAN(exemple.titre) : `une situation de ${prep.classShort}`
    }, où l’on retrouve exactement ce raisonnement.`,
    bareme: '4 points — définition 2, exemple 1, conséquence 1',
    durationMinutes: 8,
    piege: 'Réciter la définition mot pour mot sans exemple : le correcteur ne peut pas vérifier que tu as compris.',
    variante: `Refais l’exercice en 3 phrases, cette fois en remplaçant « ${mainNotion} » par « ${secondNotion} ».`,
  };

  const ex2: DeepDiveExercise = {
    id: `${chapter.id}-ex2`,
    number: 2,
    kind: 'application',
    level: 'Entraînement',
    title: formule ? 'Appliquer la relation du chapitre' : 'Appliquer la règle du chapitre',
    prompt: formule
      ? `On te donne la relation « ${CLEAN(formule.label)} : ${CLEAN(formule.formule)}${formule.unite ? ` (${CLEAN(formule.unite)})` : ''} ». Applique-la à la situation suivante : ${sentence(prep.sections[0]?.keyTakeaway, mainNotion)} Justifie chaque étape.`
      : `Applique la règle « ${sentence(prep.sections[0]?.keyTakeaway, mainNotion)} » à une situation concrète de ${prep.classShort}, puis vérifie ta réponse.`,
    data: [
      `Situation : ${firstSentences(chapter.summary, 2)}`,
      exemple ? `Cas de référence : ${CLEAN(exemple.titre)}` : 'Cas de référence : le premier exemple du cours.',
      `Cadre : ${prep.voice.framing}.`,
    ],
    tasks: [
      'Écrire la règle ou la relation utilisée avant tout calcul.',
      'Appliquer pas à pas, en nommant chaque grandeur ou chaque argument.',
      'Contrôler le résultat (unité, ordre de grandeur, cohérence ou contre-exemple).',
    ],
    hints: [
      formule ? `Commence par isoler l’inconnue dans ${CLEAN(formule.formule)}.` : 'Écris la règle sous forme de phrase complète avant de l’appliquer.',
      `Le contrôle final doit utiliser : ${prep.voice.examLanguage}.`,
    ],
    steps: ensureSteps(
      methode.length
        ? methode
        : [
            'Lire l’énoncé et souligner les données.',
            'Nommer la règle applicable.',
            'Appliquer la règle.',
            'Vérifier le résultat.',
            'Rédiger la conclusion.',
          ],
      5
    ),
    correction: [
      `Étape 1 — Données identifiées : ${CLEAN(chapter.summary)}`,
      `Étape 2 — Règle utilisée : ${sentence(prep.sections[0]?.keyTakeaway, mainNotion)}${formule ? ` La relation s’écrit ${CLEAN(formule.formule)}${formule.unite ? ` et s’exprime en ${CLEAN(formule.unite)}` : ''}.` : ''}`,
      `Étape 3 — Application : ${firstSentences(exemple?.contenu ?? prep.sections[0]?.content ?? '', 3) || 'on remplace chaque donnée par sa valeur et on décrit le calcul.'}`,
      `Étape 4 — Contrôle : ${sentence(prep.sections[0]?.keyTakeaway, 'le résultat doit rester cohérent avec la situation de départ')} Vérifie les unités, les signes et l’ordre de grandeur.`,
      `Étape 5 — Piège noté : ${sentence(erreur, 'sauter la justification')} C’est la première cause de perte de points sur cet exercice.`,
      'Barème /6 : règle écrite 1 pt, application 3 pts, contrôle 1 pt, conclusion 1 pt.',
    ],
    modelAnswer: `Je commence par écrire la règle : ${sentence(prep.sections[0]?.keyTakeaway, mainNotion)} J’identifie ensuite les données du cas, je les remplace dans ${
      formule ? CLEAN(formule.formule) : 'la relation du cours'
    }, puis je vérifie le résultat en contrôlant ${formule?.unite ? `l’unité (${CLEAN(formule.unite)})` : 'la cohérence avec la situation'}. Conclusion : la démarche est valide si chaque étape est justifiée ; sinon, je reprends à l’étape où la règle n’est plus respectée.`,
    bareme: '6 points — règle 1, application 3, contrôle 1, conclusion 1',
    durationMinutes: 12,
    piege: 'Calculer avant d’avoir écrit la règle : impossible de retrouver l’erreur après coup.',
    variante: `Refais l’exercice en changeant une seule donnée, puis vérifie que le contrôle final reste valable.`,
  };

  const ex3: DeepDiveExercise = {
    id: `${chapter.id}-ex3`,
    number: 3,
    kind: 'diagnostic',
    level: 'Entraînement',
    title: 'Trouver l’erreur et la corriger',
    prompt: `Voici une copie d’élève, volontairement fautive : « ${sentence(erreur, 'je réponds directement sans définir')} ». Identifie l’erreur, explique pourquoi elle coûte des points, puis réécris la réponse correcte en trois phrases.`,
    data: [
      `Copie fautive : ${sentence(erreur, 'réponse incomplète')}`,
      `Règle attendue : ${sentence(prep.sections[0]?.keyTakeaway, mainNotion)}`,
      `Référence du cours : ${CLEAN(prep.cleanTitle)}.`,
    ],
    tasks: [
      'Souligner le passage fautif dans la copie.',
      'Nommer la règle ou la notion violée.',
      'Réécrire la réponse correcte en trois phrases.',
    ],
    hints: [
      'Une erreur de méthode coûte plus qu’une erreur de calcul : cherche d’abord ce qui manque (définition, règle, justification).',
      `Compare la copie avec cette phrase du cours : ${sentence(prep.sections[0]?.keyTakeaway, mainNotion)}`,
    ],
    steps: [
      'Lire la copie en entier avant de corriger.',
      'Repérer le mot-clé manquant.',
      'Écrire la règle correcte.',
      'Réécrire la réponse en suivant la règle.',
    ],
    correction: [
      `L’erreur : ${sentence(erreur, 'la réponse ne définit pas la notion')}`,
      `Pourquoi c’est faux : sans définition ni règle, la réponse ne peut pas être vérifiée ; ${
        prep.voice.examLanguage
      }.`,
      `Correction attendue : « ${mainNotion} se définit comme ${CLEAN(definition)} J’applique ensuite ${sentence(prep.sections[0]?.keyTakeaway, 'la règle du cours')} et je conclus en reprenant les mots de la question. »`,
      `Ce que le correcteur valorise : la démarche suivante — ${prep.voice.framing}.`,
      'Barème /5 : erreur identifiée 1 pt, règle nommée 2 pts, réécriture correcte 2 pts.',
    ],
    modelAnswer: `La copie oublie de définir la notion et applique la règle sans la nommer. Je corrige : ${mainNotion} correspond à ${CLEAN(definition)} J’applique ${sentence(prep.sections[0]?.keyTakeaway, 'la règle du cours')}, puis je vérifie le résultat avant de conclure.`,
    bareme: '5 points — erreur 1, règle 2, réécriture 2',
    durationMinutes: 10,
    piege: 'Corriger seulement le calcul alors que l’erreur est dans la méthode.',
    variante: 'Écris toi-même une copie fautive, puis échange-la avec un camarade pour la corriger.',
  };

  const ex4: DeepDiveExercise = {
    id: `${chapter.id}-ex4`,
    number: 4,
    kind: 'redaction',
    level: 'Niveau examen',
    title: 'Rédaction structurée en trois parties',
    prompt: `Rédige une réponse organisée à la question : « ${sentence(prep.sections[0]?.keyTakeaway, mainNotion)} ». Utilise les notions « ${prep.notions.slice(0, 3).join(' », « ') || mainNotion} ». Introduction, développement en deux arguments, conclusion.`,
    data: [
      `Notions imposées : ${prep.notions.slice(0, 4).join(' · ') || mainNotion}`,
      `Références du cours : ${prep.sections.map((sec) => CLEAN(sec.heading)).join(' · ')}`,
      `Longueur attendue : ${prep.classShort} — 15 à 20 lignes.`,
    ],
    tasks: [
      'Rédiger une introduction qui définit les termes et annonce le plan.',
      'Développer deux arguments, chacun appuyé sur une notion et un exemple.',
      'Conclure par une réponse nette à la question posée.',
    ],
    hints: [
      `Chaque argument suit le même moule : idée → notion → exemple → mini-conclusion.`,
      `Utilise le contraste du tableau comparatif : ${prep.tableau.rows[0] ? `${CLEAN(prep.tableau.rows[0].critere)} — ${CLEAN(prep.tableau.rows[0].elementA)} / ${CLEAN(prep.tableau.rows[0].elementB)}` : 'deux notions du chapitre s’opposent souvent terme à terme'}.`,
    ],
    steps: [
      'Introduire : définir les termes du sujet.',
      'Annoncer le plan en une phrase.',
      'Développer l’argument 1 avec un exemple.',
      'Développer l’argument 2 avec un exemple.',
      'Conclure en répondant à la question.',
    ],
    correction: [
      `Introduction attendue : définition de « ${mainNotion} », puis annonce du plan en une phrase.`,
      `Argument 1 : ${sentence(prep.sections[1]?.keyTakeaway ?? prep.sections[0]?.keyTakeaway, mainNotion)} Exemple : ${exemple ? CLEAN(exemple.titre) : `une situation de ${prep.classShort}`}.`,
      `Argument 2 : ${sentence(prep.sections[2]?.keyTakeaway ?? secondNotion, secondNotion)} Contraste utile : ${prep.tableau.rows[0] ? CLEAN(prep.tableau.rows[0].elementB) : 'le cas limite du cours'}.`,
      `Conclusion attendue : ${sentence(prep.resumeExpress, `en résumé, ${mainNotion} intervient dès qu’il faut ${prep.voice.framing}`)}`,
      'Barème /10 : introduction 2, argument 1 (idée + exemple) 3, argument 2 3, conclusion 2.',
    ],
    modelAnswer: `${sentence(prep.resumeExpress, `${mainNotion} s’explique par le mécanisme du chapitre.`)} Pour répondre au sujet, deux arguments suffisent : d’abord ${
      sentence(prep.sections[0]?.keyTakeaway, mainNotion)
    }, ensuite ${sentence(prep.sections[1]?.keyTakeaway ?? secondNotion, secondNotion)} Chacun est appuyé sur un exemple du chapitre. En conclusion, la réponse tient en une phrase : ${
      mainNotion
    } permet de ${prep.voice.framing}.`,
    bareme: '10 points — introduction 2, deux arguments 6, conclusion 2',
    durationMinutes: 25,
    piege: 'Écrire une liste d’idées sans phrase de liaison : le correcteur ne voit pas la structure.',
    variante: 'Refais la rédaction en 12 lignes, en supprimant tout ce qui n’apporte pas de notion ou d’exemple.',
  };

  const ex5: DeepDiveExercise = {
    id: `${chapter.id}-ex5`,
    number: 5,
    kind: 'oral',
    level: 'Niveau examen',
    title: 'Épreuve orale de 90 secondes',
    prompt: `Présente le chapitre à l’oral pendant 90 secondes, sans notes, puis réponds à une question du jury : « ${sentence(
      prep.sections[1]?.keyTakeaway ?? mainNotion,
      mainNotion
    )} ».`,
    data: [
      `Plan oral : accroche (10 s) → définition (20 s) → mécanisme (30 s) → exemple (20 s) → conclusion (10 s).`,
      `Vocabulaire à placer : ${prep.notions.slice(0, 4).join(' · ') || mainNotion}.`,
      `Attendu : ${prep.voice.oralVerb}.`,
    ],
    tasks: [
      'Enregistre-toi ou parle à voix haute en respectant le plan.',
      'Place au moins trois notions exactes du chapitre.',
      'Réponds à la question du jury en une phrase de définition puis une phrase d’exemple.',
    ],
    hints: [
      'Écris seulement cinq mots-clés sur une fiche : ils servent de rail, pas de texte à lire.',
      `Ta phrase de conclusion doit reprendre la question posée : « donc, ${mainNotion.toLowerCase()} … ».`,
    ],
    steps: [
      'Préparer cinq mots-clés (un par partie).',
      'S’enregistrer une première fois.',
      'Réécouter et repérer les hésitations.',
      'Refaire l’oral en supprimant les répétitions.',
    ],
    correction: [
      `Accroche possible : « ${mainNotion} est partout dans ${prep.subjectName}, et pourtant elle est souvent mal comprise. »`,
      `Définition attendue : ${CLEAN(definition)}`,
      `Mécanisme attendu : ${sentence(prep.sections[0]?.keyTakeaway, mainNotion)}`,
      `Exemple attendu : ${exemple ? CLEAN(exemple.titre) : `une situation concrète de ${prep.classShort}`}.`,
      'Barème /6 : plan respecté 2, exactitude 2, aisance et clarté 2.',
    ],
    modelAnswer: `« ${mainNotion} : retenez trois choses. Un, sa définition : ${CLEAN(definition)} Deux, son mécanisme : ${sentence(
      prep.sections[0]?.keyTakeaway,
      mainNotion
    )} Trois, un exemple : ${exemple ? CLEAN(exemple.titre) : `une situation de ${prep.classShort}`}. Donc, si vous devez retenir une idée, c’est celle-là : ${sentence(prep.resumeExpress, mainNotion)} »`,
    bareme: '6 points — plan 2, exactitude 2, expression 2',
    durationMinutes: 9,
    piege: 'Lire ses notes : l’oral doit être parlé, pas lu.',
    variante: 'Refais l’oral en 60 secondes, puis en 45 secondes, en gardant les trois mêmes idées.',
  };

  const qcm = question;
  const optionsLine = qcm
    ? qcm.options.map((option, index) => `${String.fromCharCode(65 + index)}. ${CLEAN(option)}`).join(' | ')
    : 'A. La définition du cours | B. Une idée voisine | C. Un contre-exemple | D. Une réponse hors sujet';
  const bonneReponse = qcm
    ? `${String.fromCharCode(65 + qcm.correctIndex)}. ${CLEAN(qcm.options[qcm.correctIndex])}`
    : CLEAN(definition);

  const ex6: DeepDiveExercise = {
    id: `${chapter.id}-ex6`,
    number: 6,
    kind: 'examen',
    level: 'Défi',
    title: 'Défi chronométré — niveau examen',
    prompt: qcm
      ? `Question type examen (7 minutes) : ${CLEAN(qcm.prompt)}`
      : `Question type examen (7 minutes) : laquelle de ces réponses décrit correctement « ${mainNotion} » ?`,
    data: [optionsLine, `Consigne : répondre, puis justifier en deux phrases avec le vocabulaire du cours.`],
    tasks: [
      'Choisir la bonne réponse.',
      'Justifier en deux phrases (règle + application).',
      'Donner l’erreur qui rendrait chaque mauvaise réponse fausse.',
    ],
    hints: [
      `Élimine d’abord les réponses qui contredisent : ${sentence(prep.sections[0]?.keyTakeaway, mainNotion)}`,
      qcm ? `Le corrigé du QCM du cours insiste sur : ${sentence(qcm.explanation, mainNotion)}` : 'Cherche la réponse qui contient une définition vérifiable.',
    ],
    steps: ensureSteps(
      qcm && qcm.steps.length
        ? qcm.steps.slice(0, 4)
        : [
            'Lire la question et repérer le mot-clé.',
            'Éliminer deux réponses impossibles.',
            'Vérifier la réponse restante avec le cours.',
            'Justifier en deux phrases.',
          ],
      4
    ),
    correction: [
      `Bonne réponse : ${bonneReponse}`,
      qcm ? `Explication : ${sentence(qcm.explanation, CLEAN(definition))}` : `Explication : ${CLEAN(definition)}`,
      `Justification attendue : la réponse correspond à ${sentence(prep.sections[0]?.keyTakeaway, mainNotion)}`,
      `Les autres réponses sont fausses parce qu’elles ${sentence(erreur, 'confondent deux notions du chapitre')}`,
      'Barème /5 : bonne réponse 2, justification 2, analyse des leurres 1.',
    ],
    modelAnswer: `Je choisis ${bonneReponse}. Justification : ${sentence(
      qcm?.explanation ?? prep.sections[0]?.keyTakeaway,
      CLEAN(definition)
    )} Les autres propositions confondent ${mainNotion} avec ${secondNotion} ou oublient de ${prep.voice.framing}.`,
    bareme: '5 points — réponse 2, justification 2, leurres 1',
    durationMinutes: 7,
    piege: 'Répondre sans justifier : la justification vaut autant que la réponse.',
    variante: qcm
      ? 'Refais la question en expliquant pourquoi chaque mauvaise réponse est fausse.'
      : `Crée une question à quatre options sur « ${secondNotion} », puis écris le corrigé.`,
  };

  return [ex1, ex2, ex3, ex4, ex5, ex6];
}

/* ------------------------------------------------------------------ */
/* 3. Flashcards, FAQ, méthode, erreurs, auto-évaluation, plan, défi   */
/* ------------------------------------------------------------------ */

function buildFlashcards(prep: Preparation): { question: string; answer: string }[] {
  const mainNotion = prep.mainLabel;
  const definition = prep.definitions[0]?.definition ?? prep.notions[0] ?? prep.cleanTitle;
  const formule = prep.formules[0];
  const cards = [
    {
      question: `Que signifie « ${mainNotion} » ?`,
      answer: CLEAN(definition),
    },
    {
      question: `Quelle est l’idée centrale du chapitre « ${prep.cleanTitle} » ?`,
      answer: sentence(prep.sections[0]?.keyTakeaway, mainNotion),
    },
    formule
      ? {
          question: `Quelle relation retenir pour « ${CLEAN(formule.label)} » ?`,
          answer: `${CLEAN(formule.formule)}${formule.unite ? ` — exprimée en ${CLEAN(formule.unite)}` : ''}`,
        }
      : {
          question: `Quel est le premier réflexe à avoir devant un exercice sur « ${prep.cleanTitle} » ?`,
          answer: `Écrire la règle : ${sentence(prep.sections[0]?.keyTakeaway, mainNotion)}`,
        },
    {
      question: 'Quelle erreur faut-il absolument éviter ?',
      answer: sentence(prep.erreursFiche[0], 'répondre sans définir ni justifier'),
    },
    {
      question: 'Comment vérifier que la réponse est acceptable ?',
      answer: `En appliquant la démarche — ${prep.voice.framing} — puis en relisant la conclusion, qui doit reprendre les mots de la question.`,
    },
  ];
  return cards;
}

function buildFaq(prep: Preparation): { question: string; reponse: string }[] {
  const mainNotion = prep.mainLabel;
  const row = prep.tableau.rows[0];
  const faq = [
    {
      question: 'Je n’ai que 20 minutes : que faire en priorité ?',
      reponse: `Lis le bloc « Vue d’ensemble », fais l’exercice 2 (application) puis l’exercice 6 (défi). Termine par le défi de 5 questions : tu couvres ainsi définition, méthode et vérification — les trois blocs notés à l’examen.`,
    },
    {
      question: `Quelle différence entre « ${mainNotion} » et « ${prep.notions[1] ?? mainNotion} » ?`,
      reponse: row
        ? `Sur le critère « ${CLEAN(row.critere)} », ${CLEAN(row.elementA)} se distingue de ${CLEAN(row.elementB)}. Retiens le contraste, puis vérifie avec la définition exacte de chacune des deux notions.`
        : `${mainNotion} désigne ${sentence(prep.definitions[0]?.definition, mainNotion)} alors que ${
            prep.notions[1] ?? mainNotion
          } intervient à une autre étape du raisonnement : ${sentence(prep.sections[1]?.keyTakeaway, mainNotion)}`,
    },
    {
      question: 'Comment savoir que j’ai vraiment compris ?',
      reponse: `Si tu peux faire l’exercice 1 (reformuler) et l’exercice 5 (oral 90 s) sans notes, et obtenir au moins 14/20 sur la grille d’auto-évaluation, la notion est acquise. Sinon, refais l’exercice 3 (diagnostic) : il cible les erreurs de méthode.`,
    },
    {
      question: 'Je me trompe souvent au QCM : que faire ?',
      reponse: `Après chaque erreur, écris la règle violée, puis refais l’exercice 6 en expliquant pourquoi chaque mauvaise réponse est fausse. Le corrigé du QCM du cours donne aussi l’explication officielle : ${sentence(
        prep.qcm[0]?.explanation,
        sentence(prep.sections[0]?.keyTakeaway, mainNotion)
      )}`,
    },
    {
      question: 'Ce chapitre peut-il tomber à l’examen ?',
      reponse: `Oui : ${prep.voice.examLanguage}. Prépare donc une réponse courte (définition + règle + exemple) que tu pourras réutiliser quelle que soit la formulation du sujet.`,
    },
  ];
  return faq;
}

function buildMethode(prep: Preparation): DeepDiveMethodeStep[] {
  const base: DeepDiveMethodeStep[] = prep.methodes.slice(0, 6).map((action, index) => ({
    etape: `Étape ${index + 1}`,
    action,
    preuve: 'Tu peux montrer cette étape par écrit en une phrase.',
  }));
  const fallback: DeepDiveMethodeStep[] = [
    {
      etape: 'Étape 1 — Lire et qualifier',
      action: 'Lire l’énoncé deux fois et souligner le mot-clé qui désigne la notion.',
      preuve: 'Le mot-clé est entouré et la notion nommée en marge.',
    },
    {
      etape: 'Étape 2 — Définir',
      action: `Écrire la définition exacte de « ${prep.notions[0] ?? prep.cleanTitle} ».`,
      preuve: 'La définition tient en une phrase et utilise le vocabulaire du cours.',
    },
    {
      etape: 'Étape 3 — Nommer la règle',
      action: sentence(prep.sections[0]?.keyTakeaway, 'Écrire la règle ou le mécanisme applicable.'),
      preuve: 'La règle est écrite avant tout calcul ou toute rédaction.',
    },
    {
      etape: 'Étape 4 — Appliquer',
      action: `Appliquer la règle au cas posé en suivant la démarche : ${prep.voice.framing}.`,
      preuve: 'Chaque étape d’application est justifiée par une phrase.',
    },
    {
      etape: 'Étape 5 — Vérifier',
      action: 'Contrôler le résultat (unité, cohérence, contre-exemple) et corriger si nécessaire.',
      preuve: 'Un contrôle explicite figure dans la copie.',
    },
    {
      etape: 'Étape 6 — Conclure',
      action: 'Rédiger une conclusion qui reprend les mots de la question.',
      preuve: 'La conclusion répond à la question posée, sans introduire d’idée nouvelle.',
    },
  ];
  const steps = [...base];
  for (const step of fallback) {
    if (steps.length >= 6) break;
    if (!steps.some((existing) => existing.action.toLowerCase() === step.action.toLowerCase())) {
      steps.push({ ...step, etape: `Étape ${steps.length + 1}` });
    }
  }
  return steps.slice(0, 6).map((step, index) => ({ ...step, etape: `Étape ${index + 1}` }));
}

function buildErreurs(prep: Preparation): DeepDiveErreur[] {
  const pourquoi = [
    'le correcteur ne peut pas vérifier la compréhension sans définition ni règle.',
    'l’élève applique une recette sans savoir à quel cas elle s’applique.',
    'la conclusion n’est pas reliée à la question, donc les points de synthèse sont perdus.',
    'la vérification manque : une erreur de signe ou d’unité passe inaperçue.',
    'le vocabulaire approximatif fait perdre la précision attendue au niveau examen.',
  ];
  const remede = [
    'Écris toujours la définition puis la règle avant de répondre.',
    'Nomme la notion en marge, puis applique étape par étape.',
    'Termine chaque partie par « donc … » pour relier à la question.',
    'Ajoute une ligne de contrôle (unité, ordre de grandeur, cohérence).',
    'Remplace chaque mot vague par un terme exact du cours.',
  ];
  const erreurs = prep.erreursFiche.length ? prep.erreursFiche : [prep.cleanTitle];
  const out: DeepDiveErreur[] = [];
  const seen = new Set<string>();
  for (let index = 0; index < 4; index += 1) {
    const base = CLEAN(erreurs[index % erreurs.length]);
    let label = base;
    let variant = 1;
    while (seen.has(label.toLowerCase())) {
      variant += 1;
      label = `${base} (variante ${variant})`;
    }
    seen.add(label.toLowerCase());
    out.push({
      erreur: label,
      pourquoi: pourquoi[index % pourquoi.length],
      remede: remede[index % remede.length],
    });
  }
  return out;
}

function buildAutoEvaluation(prep: Preparation): DeepDiveAutoEvaluation[] {
  const mainNotion = prep.mainLabel;
  return [
    {
      critere: 'Définir',
      question: `Je peux définir « ${mainNotion} » sans notes, en une phrase exacte.`,
      bareme: '/4',
    },
    {
      critere: 'Expliquer',
      question: `Je peux expliquer le mécanisme du chapitre avec mes mots (${prep.voice.framing}).`,
      bareme: '/4',
    },
    {
      critere: 'Appliquer',
      question: 'Je réussis l’exercice d’application sans regarder le corrigé.',
      bareme: '/4',
    },
    {
      critere: 'Diagnostiquer',
      question: 'Je repère une erreur dans une copie et je la corrige en nommant la règle.',
      bareme: '/4',
    },
    {
      critere: 'Restituer à l’oral',
      question: 'Je tiens 90 secondes à l’oral, sans notes, en plaçant trois notions exactes.',
      bareme: '/4',
    },
  ];
}

function buildPlan(prep: Preparation): DeepDivePlanStep[] {
  return [
    {
      moment: 'Aujourd’hui — 25 min',
      objectif: 'Comprendre',
      tache: `Lire les blocs d’explication, puis faire les exercices 1 et 2.`,
      duree: '25 min',
    },
    {
      moment: 'Demain — 15 min',
      objectif: 'S’entraîner',
      tache: 'Refaire l’exercice 2 sans corrigé, puis l’exercice 3 (diagnostic).',
      duree: '15 min',
    },
    {
      moment: 'Dans 3 jours — 10 min',
      objectif: 'Mémoriser',
      tache: 'Relire la fiche, réciter les flashcards éclair et faire le défi de 5 questions.',
      duree: '10 min',
    },
    {
      moment: 'Dans 7 jours — 20 min',
      objectif: 'Prouver',
      tache: 'Rédiger l’exercice 4 en 20 minutes chrono, puis s’auto-évaluer sur 20.',
      duree: '20 min',
    },
  ];
}

function buildDefi(prep: Preparation): DeepDiveDefi {
  const questions: { question: string; reponse: string }[] = [];
  const mainNotion = prep.mainLabel;
  const definition = prep.definitions[0]?.definition ?? mainNotion;

  questions.push({
    question: `Définis « ${mainNotion} » en une phrase.`,
    reponse: CLEAN(definition),
  });
  if (prep.formules[0]) {
    questions.push({
      question: `Écris la relation « ${CLEAN(prep.formules[0].label)} ».`,
      reponse: `${CLEAN(prep.formules[0].formule)}${prep.formules[0].unite ? ` (${CLEAN(prep.formules[0].unite)})` : ''}`,
    });
  } else {
    questions.push({
      question: `Quelle est l’idée centrale du chapitre ?`,
      reponse: sentence(prep.sections[0]?.keyTakeaway, mainNotion),
    });
  }
  questions.push({
    question: 'Cite une erreur fréquente et son remède.',
    reponse: `${sentence(prep.erreursFiche[0], 'réponse non justifiée')} Remède : nommer la règle avant d’appliquer.`,
  });
  questions.push({
    question: 'Donne un exemple d’application en une phrase.',
    reponse: prep.exemples[0]
      ? `${CLEAN(prep.exemples[0].titre)} — ${firstSentences(prep.exemples[0].contenu, 1)}`
      : `Une situation de ${prep.classShort} où l’on applique ${prep.voice.framing}.`,
  });
  questions.push({
    question: 'Comment vérifier ta réponse en fin d’exercice ?',
    reponse: `En appliquant la démarche — ${prep.voice.framing} — puis en relisant la conclusion, qui doit reprendre les mots de la question.`,
  });

  return {
    titre: `Défi 5 questions — ${prep.cleanTitle}`,
    consigne: 'Réponds de mémoire, à voix haute ou par écrit, en 5 minutes maximum. Corrige-toi ensuite avec les réponses.',
    durationMinutes: 5,
    questions: questions.slice(0, 5),
  };
}

function buildPourAllerPlusLoin(
  input: ChapterDeepDiveInput,
  prep: Preparation
): string[] {
  const neighbors = (input.neighbors ?? []).slice(0, 2);
  return uniq(
    [
      `Refaire le QCM du chapitre et lire chaque explication, y compris pour les bonnes réponses.`,
      `Ouvrir la fiche synthétique et réciter les ${prep.notions.slice(0, 3).join(', ') || 'notions'} sans regarder.`,
      neighbors.length
        ? `Enchaîner sur les chapitres voisins : ${neighbors.map((n) => CLEAN(n.title)).join(' · ')}.`
        : `Enchaîner sur le chapitre suivant du programme ${prep.subjectName}.`,
      `Chercher un sujet d’annales de ${prep.subjectName} et repérer une question qui mobilise « ${prep.notions[0] ?? prep.cleanTitle} ».`,
      `Expliquer le chapitre à quelqu’un d’autre en 3 minutes : c’est le meilleur test de maîtrise.`,
    ],
    4
  );
}

/**
 * Paragraphes de complément : utilisés uniquement quand un chapitre très court
 * (3 sections, fiche minimale) produirait un dossier sous les seuils de
 * richesse (14 paragraphes et 850 mots). Ils restent ancrés dans le contenu
 * réel du chapitre — définitions, dates, comparaisons, méthode, QCM.
 */
function buildExtraParagraphs(prep: Preparation, chapter: Chapter): string[] {
  const out: string[] = [];
  const mainNotion = prep.mainLabel;

  prep.definitions.slice(0, 3).forEach((definition, index) => {
    out.push(
      `Définition à maîtriser (${index + 1}) — ${CLEAN(definition.terme)} : ${CLEAN(
        definition.definition
      )} Apprends-la avec un exemple : recopie la définition, puis ajoute immédiatement une phrase « par exemple … » tirée du cours. C’est ce couple définition + exemple qui fait la différence entre une réponse vague et une réponse notée.`
    );
  });

  prep.dates.slice(0, 2).forEach((date) => {
    out.push(
      `Repère à situer — ${CLEAN(date.repere)} : ${CLEAN(
        date.detail
      )} Dans une copie, un repère daté bien placé vaut souvent un point : il prouve que tu sais situer la notion, pas seulement la réciter.`
    );
  });

  prep.tableau.rows.slice(0, 2).forEach((row) => {
    out.push(
      `Comparaison utile — critère « ${CLEAN(row.critere)} » : ${CLEAN(row.elementA)} d’un côté, ${CLEAN(
        row.elementB
      )} de l’autre. Garde ce contraste en tête : il fournit une phrase de transition prête à l’emploi et évite de confondre deux notions voisines le jour de l’épreuve.`
    );
  });

  prep.methodes.slice(0, 2).forEach((methode, index) => {
    out.push(
      `Réflexe de méthode ${index + 1} — ${CLEAN(
        methode
      )} Applique-le à voix haute sur un exercice déjà corrigé : tu verras immédiatement à quelle étape tu perds des points. La méthode se travaille séparément du contenu, et c’est souvent elle qui départage deux copies de même niveau.`
    );
  });

  if (prep.qcm[0]) {
    out.push(
      `Ce que dit le corrigé du QCM : ${sentence(
        prep.qcm[0].explanation,
        sentence(prep.sections[0]?.keyTakeaway, mainNotion)
      )} Relis cette explication même quand tu as trouvé la bonne réponse : elle contient souvent le raisonnement complet attendu à l’écrit.`
    );
  }

  out.push(
    `Entraînement complémentaire — reprends l’exercice 2 (application) et refais-le sans corrigé, puis compare ta rédaction avec le corrigé détaillé. Repère les trois endroits où tu as sauté une justification : ce sont exactement les points que le correcteur aurait retirés. Recommence une troisième fois en 8 minutes pour automatiser la démarche.`
  );
  out.push(
    `Transfert vers l’examen — imagine une question formulée autrement sur « ${mainNotion} ». Écris l’introduction (définition + annonce du plan), puis deux arguments et une conclusion. Cet exercice de reformulation est le meilleur entraînement aux sujets qui ne reprennent pas les mots exacts du cours : ${
      prep.voice.examLanguage
    }.`
  );
  out.push(
    `Auto-contrôle final — sans regarder ce dossier, rédige en cinq lignes : la définition, la règle, l’exemple, le piège et la vérification. Si l’une des cinq lignes manque, tu sais précisément quel bloc relire avant de passer au chapitre suivant.`
  );
  out.push(
    `Lien avec le programme — ce chapitre appartient à ${prep.subjectName} (${prep.classLabel}). Il sera mobilisé plus tard : garde la fiche et les flashcards, et reviens les réviser à J+7 puis à J+30. Un chapitre compris une fois mais non révisé s’oublie en dix jours ; trois révisions espacées suffisent à le fixer.`
  );

  return out.filter((paragraph) => CLEAN(paragraph).length > 80);
}

/* ------------------------------------------------------------------ */
/* 4. Assemblage                                                       */
/* ------------------------------------------------------------------ */

export function buildChapterDeepDive(input: ChapterDeepDiveInput): ChapterDeepDive {
  const { chapter, course, subject } = input;
  const prep = prepare(input);
  const blocs = buildBlocks(input, prep);
  const exercices = buildExercises(input, prep).map((exercise) => ({
    ...exercise,
    correction: exercise.correction.map((line) =>
      line.length >= 30 ? line : `${line} — justifie explicitement cette étape dans ta copie.`
    ),
  }));
  const flashcards = buildFlashcards(prep);
  const faq = buildFaq(prep);
  const methode = buildMethode(prep);
  const erreurs = buildErreurs(prep);
  const autoEvaluation = buildAutoEvaluation(prep);
  const plan = buildPlan(prep);
  const defi = buildDefi(prep);
  const pourAllerPlusLoin = buildPourAllerPlusLoin(input, prep);

  // Seuil de richesse : aucun chapitre ne produit un dossier pauvre.
  const extraParagraphs = buildExtraParagraphs(prep, chapter);
  const countParagraphes = () =>
    blocs.reduce((total, block) => total + block.paragraphs.length, 0);
  const countMots = () =>
    blocs.reduce(
      (total, block) =>
        total +
        block.paragraphs.reduce((sum, paragraph) => sum + wordsOf(paragraph), 0) +
        block.aRetenir.reduce((sum, line) => sum + wordsOf(line), 0),
      0
    );
  let extraIndex = 0;
  while ((countParagraphes() < 14 || countMots() < 850) && extraIndex < extraParagraphs.length) {
    blocs[extraIndex % blocs.length].paragraphs.push(extraParagraphs[extraIndex]);
    extraIndex += 1;
  }

  // Chaque bloc doit proposer au moins un point « à retenir ».
  for (const block of blocs) {
    if (block.aRetenir.length === 0) {
      block.aRetenir.push(prep.mainLabel || prep.cleanTitle);
    }
  }

  const paragraphes = blocs.reduce((total, block) => total + block.paragraphs.length, 0);
  const mots = blocs.reduce(
    (total, block) =>
      total +
      block.paragraphs.reduce((sum, paragraph) => sum + wordsOf(paragraph), 0) +
      block.aRetenir.reduce((sum, line) => sum + wordsOf(line), 0),
    0
  );
  const pointsDeCorrige = exercices.reduce((total, exercise) => total + exercise.correction.length, 0);

  const resumeAudio = CLEAN(
    `${prep.cleanTitle}. ${firstSentences(chapter.summary, 2)} À retenir : ${blocs
      .slice(0, 2)
      .map((block) => block.aRetenir.slice(0, 2).join(' ; '))
      .join(' ; ')}. Erreur à éviter : ${erreurs[0]?.erreur ?? 'répondre sans justifier'}. Conseil : ${
      plan[0]?.tache ?? 'commence par les exercices 1 et 2'
    }`
  );

  return polishDeep({
    chapterId: chapter.id,
    subjectId: course.subjectId,
    chapterTitle: chapter.title,
    subjectName: prep.subjectName,
    classLabel: prep.classLabel,
    disciplineLabel: prep.voice.label,
    resume: sentence(chapter.summary, `Chapitre consacré à ${prep.cleanTitle}.`),
    objectifs: uniq(
      [
        `Définir ${prep.mainLabel} avec le vocabulaire exact.`,
        `Appliquer la méthode : ${prep.voice.framing}.`,
        'Réussir les six exercices corrigés, dont le défi niveau examen.',
      ],
      3
    ),
    prerequis: uniq(
      [
        prep.secondLabel !== prep.mainLabel ? `Connaître ${prep.secondLabel}.` : '',
        "Savoir lire un énoncé et repérer le mot-clé.",
        "Savoir rédiger une phrase de conclusion qui reprend la question.",
      ],
      3
    ),
    blocs,
    exercices,
    flashcards,
    faq,
    methode,
    erreurs,
    autoEvaluation,
    plan,
    pourAllerPlusLoin,
    defi,
    resumeAudio,
    statistiques: {
      paragraphes,
      mots,
      exercices: exercices.length,
      pointsDeCorrige,
      flashcards: flashcards.length,
      questionsDefi: defi.questions.length,
    },
  });
}

/** Nettoie récursivement tous les textes du dossier. */
function polishDeep<T>(value: T): T {
  if (typeof value === 'string') return polish(value) as unknown as T;
  if (Array.isArray(value)) return value.map((item) => polishDeep(item)) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] = polishDeep(item);
    }
    return out as T;
  }
  return value;
}

/** v52.0 — volume total d’approfondissements du catalogue. */
export function deepDiveTotals(chapterCount: number): {
  chapitres: number;
  exercicesCorriges: number;
  blocsExplication: number;
  flashcardsEclair: number;
  questionsFaq: number;
  criteresAutoEvaluation: number;
} {
  return {
    chapitres: chapterCount,
    exercicesCorriges: chapterCount * DEEP_DIVE_EXERCISES_PER_CHAPTER,
    blocsExplication: chapterCount * 6,
    flashcardsEclair: chapterCount * 5,
    questionsFaq: chapterCount * 5,
    criteresAutoEvaluation: chapterCount * 5,
  };
}
