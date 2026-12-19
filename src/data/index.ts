import { ClassLevelId, Course, ExamTrack, Subject } from '../types';
import { lazyArray } from './lazyArray';
import { isSubjectInScope, scopeBySubject, scopeSubjects, setSubjectScope } from './scope';
import { getChapterIllustration } from '../lib/subjectDiagrams';
import {
  CHAPTERS as BASE_CHAPTERS,
  COUNTRIES,
  COURSES as BASE_COURSES,
  EXAMS as BASE_EXAMS,
  STUDY_LEVELS as BASE_STUDY_LEVELS,
  SUBJECTS as BASE_SUBJECTS,
  USER_CATEGORIES,
} from './metadata';
import { ANNALES as BASE_ANNALES, QUESTIONS as BASE_QUESTIONS } from './questions';
import { buildExpressRevisionPaths, buildRevisionPaths } from './revisionPaths/builder';
import { FICHES as BASE_FICHES, FLASHCARDS as BASE_FLASHCARDS } from './fichesAndCards';
import {
  EXTRA_CHAPTERS,
  EXTRA_COURSES,
  EXTRA_EXAMS,
  EXTRA_SUBJECTS,
} from './extendedMetadata';
import {
  EXTRA_ANNALES,
  EXTRA_FICHES,
  EXTRA_FLASHCARDS,
  EXTRA_QUESTIONS,
} from './extendedContent';
import {
  MEGA_ANNALES,
  MEGA_CHAPTERS,
  MEGA_COURSES,
  MEGA_EXAMS,
  MEGA_FICHES,
  MEGA_FLASHCARDS,
  MEGA_QUESTIONS,
  MEGA_SUBJECTS,
} from './megaCatalog';
import {
  ULTRA_ANNALES,
  ULTRA_CHAPTERS,
  ULTRA_COURSES,
  ULTRA_EXAMS,
  ULTRA_FICHES,
  ULTRA_FLASHCARDS,
  ULTRA_QUESTIONS,
  ULTRA_SUBJECTS,
} from './ultraCatalog';
import {
  APEX_ANNALES,
  APEX_CHAPTERS,
  APEX_COURSES,
  APEX_EXAMS,
  APEX_FICHES,
  APEX_FLASHCARDS,
  APEX_QUESTIONS,
  APEX_SUBJECTS,
} from './apexCatalog';
import {
  ZENITH_ANNALES,
  ZENITH_CHAPTERS,
  ZENITH_COURSES,
  ZENITH_EXAMS,
  ZENITH_FICHES,
  ZENITH_FLASHCARDS,
  ZENITH_QUESTIONS,
  ZENITH_SUBJECTS,
} from './zenithCatalog';
import {
  SUMMIT_ANNALES,
  SUMMIT_CHAPTERS,
  SUMMIT_COURSES,
  SUMMIT_EXAMS,
  SUMMIT_FICHES,
  SUMMIT_FLASHCARDS,
  SUMMIT_QUESTIONS,
  SUMMIT_SUBJECTS,
} from './summitCatalog';
import {
  HORIZON_ANNALES,
  HORIZON_CHAPTERS,
  HORIZON_COURSES,
  HORIZON_EXAMS,
  HORIZON_FICHES,
  HORIZON_FLASHCARDS,
  HORIZON_QUESTIONS,
  HORIZON_SUBJECTS,
} from './horizonCatalog';
import {
  EXPANDED_CHAPTERS,
  EXPANDED_COURSES,
  EXPANDED_FICHES,
} from './curriculumExpansion';
import {
  MEGA50_ANNALES,
  MEGA50_CHAPTERS,
  MEGA50_COURSES,
  MEGA50_EXAMS,
  MEGA50_FICHES,
  MEGA50_FLASHCARDS,
  MEGA50_QUESTIONS,
  buildMissingChapterExercises,
} from './megaExpansion50';
import {
  PREMIERE_ANNALES,
  PREMIERE_CHAPTERS,
  PREMIERE_COURSES,
  PREMIERE_FICHES,
  PREMIERE_FLASHCARDS,
  PREMIERE_NEW_EXAMS,
  PREMIERE_QUESTIONS,
} from './premiereStreams';
import {
  LYCEE_ANNALES,
  LYCEE_CHAPTERS,
  LYCEE_COURSES,
  LYCEE_FICHES,
  LYCEE_FLASHCARDS,
  LYCEE_NEW_EXAMS,
  LYCEE_QUESTIONS,
} from './lyceeStreams';
import {
  COLLEGE_LYCEE_ANNALES,
  COLLEGE_LYCEE_CHAPTERS,
  COLLEGE_LYCEE_COURSES,
  COLLEGE_LYCEE_FICHES,
  COLLEGE_LYCEE_FLASHCARDS,
  COLLEGE_LYCEE_NEW_SUBJECTS,
  COLLEGE_LYCEE_QUESTIONS,
} from './collegeLycee';
import {
  CLASS_LEVELS,
  HYPER72_ANNALES,
  HYPER72_CHAPTERS,
  HYPER72_COURSES,
  HYPER72_EXAMS,
  HYPER72_FICHES,
  HYPER72_FLASHCARDS,
  HYPER72_NEW_SUBJECTS,
  HYPER72_QUESTIONS,
  SCHOOL_CYCLES,
  SELECTABLE_CLASS_LEVELS,
  PREMIERE_STREAM_LEVELS,
  assignClassLevelForOrder,
  chapterMatchesLevel,
  expandPremiereStreamLevels,
  formatClassRange,
  getClassLevelMeta,
  getSubjectClassLevels,
  getSubjectClassLevelsExpanded,
} from './hyperExpansion72';
import {
  CENTURION100_ANNALES,
  CENTURION100_CHAPTERS,
  CENTURION100_COURSES,
  CENTURION100_FICHES,
  CENTURION100_FLASHCARDS,
  CENTURION100_QUESTIONS,
  CENTURION_NEW_EXAMS,
  CENTURION_NEW_SUBJECTS,
} from './centurion100';
import {
  MILLENNIUM_ANNALES,
  MILLENNIUM_CHAPTERS,
  MILLENNIUM_COURSES,
  MILLENNIUM_FICHES,
  MILLENNIUM_FLASHCARDS,
  MILLENNIUM_NEW_EXAMS,
  MILLENNIUM_NEW_SUBJECTS,
  MILLENNIUM_QUESTIONS,
} from './millennium100';
import {
  buildExtensionV19,
  extensionCoverage,
  ALL_X19_MODULES,
} from './extensionV19';
import {
  buildExtensionV20,
  extensionCoverage as extensionCoverageV20,
  ALL_X20_MODULES,
} from './extensionV20';
import {
  buildExtensionV21,
  extensionCoverage as extensionCoverageV21,
  ALL_X21_MODULES,
} from './extensionV21';
import {
  buildNewSubjectsV25,
  buildBoostV25,
} from './extensionV25/builder';
import { NEW_SUBJECTS_V25 } from './newSubjectsV25/subjects';
import {
  buildNewSubjectsV26,
  buildBoostV26,
} from './extensionV26/builder';
import { NEW_SUBJECTS_V26 } from './newSubjectsV26/subjects';
import {
  buildNewSubjectsV27,
  buildBoostV27,
} from './extensionV27/builder';
import { NEW_SUBJECTS_V27 } from './newSubjectsV27/subjects';
import { buildBoostV29 } from './extensionV29/builder';
import { buildNewSubjectsV31 } from './extensionV31/builder';
import { NEW_SUBJECTS_V31 } from './newSubjectsV31/subjects';
import { buildBoostV37 } from './extensionV37/builder';
import { buildAtelierV40 } from './extensionV40';
import { buildExtensionV44 } from './extensionV44';
import { buildLyceePapersV45 } from './extensionV45';
import { buildExamPapersV46 } from './extensionV46';
import { buildExtensionV47 } from './extensionV47';
import { buildNewSubjectsV36, buildNewSubjectsV762 } from './extensionV36/builder';
import { NEW_SUBJECTS_V36 } from './newSubjectsV36/subjects';
import { buildLanguagesV51 } from './languagesV51/builder';
import { LANGUAGE_SUBJECTS } from './languagesV51/subjects';
import { buildLanguagesV65 } from './languagesV65/builder';
import { LANGUAGE_SUBJECTS_V65 } from './languagesV65/subjects';
import { NEW_SUBJECTS_V762 } from './newSubjectsV762/subjects';
import { buildBoostV30 } from './extensionV30/builder';
import { buildBoostV32 } from './extensionV32/builder';
import {
  buildNewSubjectsV24,
  buildBoostV24,
} from './extensionV24/builder';
import { NEW_SUBJECTS_V24 } from './newSubjects/subjects';
import { isPremiumClassLevel } from '../lib/premiumAccess';
import {
  buildExtensionV23,
  extensionCoverage as extensionCoverageV23,
  ALL_X23_MODULES,
} from './extensionV23';
import { V22_EXAMS, V22_EXAM_LINKS, buildAnnalesV22 } from './extensionV22';
import { V38_EXAMS, V38_EXAM_LINKS, buildAnnalesV38 } from './extensionV38';
import { V39_ANNALES, V39_EXAMS, V39_EXAM_LINKS } from './extensionV39';
import { V763_EXAMS, V763_EXAM_LINKS, buildAnnalesV763 } from './extensionV763';
import { buildProgrammeFirstS } from './extensionV764';
import {
  buildLyceeCompanionsFor,
  buildLyceeVagueChapters,
  LYCEE_VAGUE_CHAPTERS_PER_SUBJECT,
} from './lyceeVague';
import {
  TRADING_ANNALES,
  TRADING_CHAPTERS,
  TRADING_COURSES,
  TRADING_FICHES,
  TRADING_FLASHCARDS,
  TRADING_NEW_EXAMS,
  TRADING_NEW_SUBJECTS,
  TRADING_QUESTIONS,
} from './trading100';

export {
  COUNTRIES,
  USER_CATEGORIES,
  CLASS_LEVELS,
  SCHOOL_CYCLES,
  SELECTABLE_CLASS_LEVELS,
  PREMIERE_STREAM_LEVELS,
  chapterMatchesLevel,
  expandPremiereStreamLevels,
  getClassLevelMeta,
  getSubjectClassLevels,
  getSubjectClassLevelsExpanded,
  formatClassRange,
};

export const STUDY_LEVELS: string[] = [
  'Sixième / 6e (Collège)',
  'Cinquième / 5e (Collège)',
  'Quatrième / 4e (Collège)',
  'Troisième / 3e (BEPC / Brevet)',
  ...BASE_STUDY_LEVELS,
];

export function mapStudyLevelToClassId(
  studyLevel?: string,
  examId?: string
): ClassLevelId | null {
  if (!studyLevel) return null;
  const s = studyLevel.toLowerCase();
  if (s.includes('6e') || s.includes('sixième')) return '6e';
  if (s.includes('5e') || s.includes('cinquième')) return '5e';
  if (s.includes('4e') || s.includes('quatrième')) return '4e';
  if (s.includes('3e') || s.includes('troisième') || s.includes('bepc')) return '3e';
  if (s.includes('2nde') || s.includes('seconde')) {
    const literary =
      /littéraire|litteraire|série a|serie a|2nde l|2nde a/.test(s);
    const scientific = /scientifique|série c|serie c|2nde s|2nde c/.test(s);
    if (literary) return '2nde-l';
    if (scientific) return '2nde-s';
    if (examId === 'seconde-litteraire' || examId === 'bac-litteraire' || examId === 'bac-a4-lettres') {
      return '2nde-l';
    }
    return '2nde-s';
  }
  if (
    s.includes('première') ||
    s.includes('1ère') ||
    s.includes('1ere') ||
    s.includes('premiere')
  ) {
    const literary =
      /littéraire|litteraire|série a|serie a|1ère l|1ere l|1ère a|1ere a|a4|a5/.test(s);
    const scientific =
      /scientifique|série c|serie c|série d|serie d|1ère s|1ere s|1ère c|1ere c|1ère d|1ere d/.test(
        s
      );
    if (literary) return '1ere-l';
    if (scientific) return '1ere-s';
    if (examId === 'bac-litteraire' || examId === 'bac-a4-lettres' || examId === 'premiere-litteraire') {
      return '1ere-l';
    }
    return '1ere-s';
  }
  if (s.includes('terminale') || s.includes('baccalauréat') || s.includes('tle')) {
    const literary =
      /littéraire|litteraire|série a|serie a|série b|serie b|série g|serie g|tle l|tle a|a4|a5/.test(s);
    const scientific =
      /scientifique|série c|serie c|série d|serie d|série e|serie e|tle s|tle c|tle d|tle e/.test(s);
    if (literary) return 'terminale-l';
    if (scientific) return 'terminale-s';
    if (
      examId === 'terminale-litteraire' ||
      examId === 'bac-litteraire' ||
      examId === 'bac-a4-lettres' ||
      examId === 'bac-b-economie'
    ) {
      return 'terminale-l';
    }
    return 'terminale-s';
  }
  if (s.includes('licence 1') || s.includes('bts 1') || s.includes('l1')) return 'l1';
  if (s.includes('licence 2') || s.includes('bts 2') || s.includes('l2')) return 'l2';
  if (s.includes('licence 3') || s.includes('bachelor') || s.includes('l3')) return 'l3';
  if (s.includes('master') || s.includes('concours') || s.includes('professionnel')) return 'master';
  return null;
}

function inferExamClassLevels(exam: ExamTrack): ClassLevelId[] {
  if (exam.classLevels && exam.classLevels.length > 0) return exam.classLevels;
  const text = `${exam.id} ${exam.name} ${exam.category} ${exam.level}`.toLowerCase();
  if (text.includes('6e')) return ['6e'];
  if (text.includes('5e') || text.includes('4e')) return ['5e', '4e'];
  if (text.includes('bepc') || text.includes('brevet') || text.includes('3e')) return ['3e'];
  if (text.includes('bac')) return ['2nde', '1ere', 'terminale'];
  if (text.includes('bts') || text.includes('dut') || text.includes('l1') || text.includes('l2')) {
    return ['l1', 'l2'];
  }
  if (text.includes('l3') || text.includes('licence')) return ['l1', 'l2', 'l3'];
  if (
    text.includes('medecine') ||
    text.includes('médecine') ||
    text.includes('ingenieur') ||
    text.includes('ingénieur') ||
    text.includes('paramedical') ||
    text.includes('paramédical')
  ) {
    return ['terminale', 'l1', 'l2'];
  }
  return ['l2', 'l3', 'master'];
}

export const EXAMS: ExamTrack[] = [
  ...BASE_EXAMS,
  ...EXTRA_EXAMS,
  ...MEGA_EXAMS,
  ...ULTRA_EXAMS,
  ...APEX_EXAMS,
  ...ZENITH_EXAMS,
  ...SUMMIT_EXAMS,
  ...HORIZON_EXAMS,
  ...MEGA50_EXAMS,
  ...HYPER72_EXAMS,
  ...CENTURION_NEW_EXAMS,
  ...MILLENNIUM_NEW_EXAMS,
  ...TRADING_NEW_EXAMS,
  ...PREMIERE_NEW_EXAMS,
  ...LYCEE_NEW_EXAMS,
  // v22.0 — 6 nouveaux parcours d’examen inédits
  ...V22_EXAMS,
  // v38.0 — 10 nouveaux parcours d’examen (77 → 87)
  ...V38_EXAMS,
  // v39.0 — 13 nouveaux parcours d’examen (87 → 100)
  ...V39_EXAMS,
  // v76.3 — 15 nouveaux parcours d’examen (100 → 115), adossés aux métiers
  ...V763_EXAMS,
].map((exam) => ({
  ...exam,
  classLevels: inferExamClassLevels(exam),
}));

/**
 * v79.1 — le catalogue devient une **fabrique**.
 *
 * Le lot C″ a prouvé qu’on peut construire un sous-ensemble de matières avec un
 * contenu strictement identique (`docs/PREUVE-PERIMETRE-v79.0.md`). Il manquait
 * le moyen de le faire à la demande, sans réévaluer le module : c’est ce que
 * permet cette fonction.
 *
 *   buildCatalogue(['maths'])  → 250 objets de maths ? non : 250 matières filtrées
 *   buildCatalogue(null)       → catalogue complet
 *   buildCatalogue()           → périmètre courant (variable d’environnement le cas échéant)
 */
export function buildCatalogue(subjectIds?: string[] | null) {
  if (subjectIds !== undefined) setSubjectScope(subjectIds);

const EXTRA_EXAM_LINKS: Record<string, string[]> = {
  maths: [
    'bepc',
    'concours-medecine',
    'concours-ingenieur',
    'concours-ens-enseignement',
    'concours-energie-btp',
    'concours-telecoms',
    'concours-genie-civil',
    'concours-aeronautique',
    'concours-mines-petrole',
    'concours-urbanisme-sig',
  ],
  physique: [
    'concours-medecine',
    'concours-ingenieur',
    'concours-paramedical',
    'concours-agronomie',
    'concours-energie-btp',
    'concours-genie-civil',
    'concours-aeronautique',
    'concours-mines-petrole',
  ],
  svt: [
    'bepc',
    'concours-medecine',
    'concours-paramedical',
    'concours-agronomie',
    'concours-nutrition',
    'concours-veterinaire',
  ],
  philo: ['bac-litteraire'],
  droit: [
    'bts-compta-info',
    'concours-police-douanes',
    'concours-magistrature',
    'concours-diplomatie',
    'certif-droit-numerique',
  ],
  culture_gen: [
    'concours-police-douanes',
    'concours-magistrature',
    'concours-diplomatie',
    'concours-journalisme',
  ],
  economie: [
    'bac-litteraire',
    'bts-compta-info',
    'concours-finances-banque',
    'concours-diplomatie',
    'concours-transit-maritime',
  ],
  gestion_projet: [
    'certif-entrepreneuriat',
    'concours-energie-btp',
    'certif-supply-rh',
    'concours-genie-civil',
    'concours-urbanisme-sig',
  ],
  cybersecurite: [
    'certif-entrepreneuriat',
    'certif-data-ia',
    'concours-telecoms',
    'certif-fintech-microfinance',
    'certif-droit-numerique',
  ],
  francais: [
    'concours-police-douanes',
    'concours-ens-enseignement',
    'concours-magistrature',
    'concours-paramedical',
    'concours-journalisme',
  ],
  histoire_geo: ['concours-ens-enseignement'],
  anglais: [
    'concours-ingenieur',
    'certif-data-ia',
    'concours-diplomatie',
    'concours-energie-btp',
    'concours-telecoms',
    'concours-journalisme',
    'concours-aeronautique',
    'concours-transit-maritime',
  ],
  informatique: [
    'concours-ingenieur',
    'certif-entrepreneuriat',
    'certif-data-ia',
    'concours-energie-btp',
    'concours-telecoms',
    'concours-urbanisme-sig',
  ],
  comptabilite: [
    'certif-entrepreneuriat',
    'concours-finances-banque',
    'certif-supply-rh',
    'certif-fintech-microfinance',
    'concours-transit-maritime',
  ],
  psychotechnique: ['concours-magistrature', 'concours-paramedical', 'concours-finances-banque'],
  statistiques: [
    'certif-data-ia',
    'concours-finances-banque',
    'concours-agronomie',
    'concours-nutrition',
  ],
  educ_civique: ['concours-agronomie'],
  marketing_entrep: ['certif-supply-rh'],
  droit_ohada: ['certif-supply-rh', 'certif-fintech-microfinance', 'concours-transit-maritime'],
  finances_publiques: ['certif-fintech-microfinance'],
  arabe: ['concours-diplomatie'],
  energies_renouv: ['concours-telecoms', 'concours-genie-civil', 'concours-mines-petrole'],
  relations_inter: ['concours-journalisme'],
  sante_publique: ['concours-nutrition', 'concours-sante-maternelle'],
  anatomie_physio: ['concours-nutrition', 'concours-veterinaire', 'concours-sante-maternelle'],
  pharmacologie: ['concours-veterinaire', 'concours-sante-maternelle'],
  agronomie_env: [
    'concours-nutrition',
    'concours-mines-petrole',
    'concours-veterinaire',
    'concours-urbanisme-sig',
  ],
  nutrition_sante: ['concours-veterinaire', 'concours-sante-maternelle'],
  reseaux_telecoms: ['concours-aeronautique'],
  genie_civil_btp: ['concours-urbanisme-sig'],
  logistique_ci: ['concours-transit-maritime'],
  data_ia: ['certif-droit-numerique'],
  ethique_gouvernance: ['certif-droit-numerique'],
};

const DYNAMIC_EXAM_LINKS_BY_SUBJECT: Record<string, string[]> = {};
for (const exam of [
  ...MEGA50_EXAMS,
  ...HYPER72_EXAMS,
  ...CENTURION_NEW_EXAMS,
  ...MILLENNIUM_NEW_EXAMS,
  ...TRADING_NEW_EXAMS,
]) {
  for (const sid of exam.subjectIds) {
    DYNAMIC_EXAM_LINKS_BY_SUBJECT[sid] = [
      ...(DYNAMIC_EXAM_LINKS_BY_SUBJECT[sid] ?? []),
      exam.id,
    ];
  }
}

/** v37.0 — seuls les examens réellement présents au catalogue sont référencés par une matière. */
const EXAM_ID_SET = new Set(EXAMS.map((e) => e.id));

/**
 * v78.9 — les définitions de matières sont construites une fois, puis filtrées
 * par le périmètre (catalogue complet si aucun périmètre n’est fixé).
 */
const ALL_SUBJECTS: Subject[] = [
  ...BASE_SUBJECTS,
  ...EXTRA_SUBJECTS,
  ...MEGA_SUBJECTS,
  ...ULTRA_SUBJECTS,
  ...APEX_SUBJECTS,
  ...ZENITH_SUBJECTS,
  ...SUMMIT_SUBJECTS,
  ...HORIZON_SUBJECTS,
  ...HYPER72_NEW_SUBJECTS,
  ...CENTURION_NEW_SUBJECTS,
  ...MILLENNIUM_NEW_SUBJECTS,
  ...TRADING_NEW_SUBJECTS,
  ...COLLEGE_LYCEE_NEW_SUBJECTS,
  // v24.0 — dix nouvelles matières créées (100 chapitres chacune après consolidation)
  ...NEW_SUBJECTS_V24,
  // v25.0 — huit nouvelles matières illustrées (90 chapitres chacune après consolidation)
  ...NEW_SUBJECTS_V25,
  // v26.0 — huit nouvelles matières professionnelles illustrées (90 chapitres chacune)
  ...NEW_SUBJECTS_V26,
  // v27.0 — huit nouvelles matières de métiers et de protocole (90 chapitres chacune)
  ...NEW_SUBJECTS_V27,
  // v31.0 — neuf nouvelles matières professionnelles (120 chapitres chacune)
  ...NEW_SUBJECTS_V31,
  // v36.0 — cinquante nouvelles matières (150 → 200)
  ...NEW_SUBJECTS_V36,
  // v51.0 — douze langues vivantes à apprendre (200 → 212)
  ...LANGUAGE_SUBJECTS,
  // v65.0 — vingt-huit langues vivantes supplémentaires (212 → 240, soit 50 langues)
  ...LANGUAGE_SUBJECTS_V65,
  // v76.2 — dix nouvelles matières professionnelles (240 → 250)
  ...NEW_SUBJECTS_V762,
].map((s) => ({
  ...s,
  classLevels:
    s.classLevels && s.classLevels.length > 0
      ? expandPremiereStreamLevels(s.classLevels, s.id)
      : getSubjectClassLevelsExpanded(s.id),
  examIds: Array.from(
    new Set([
      ...s.examIds,
      ...(EXTRA_EXAM_LINKS[s.id] ?? []),
      ...(V22_EXAM_LINKS[s.id] ?? []),
      ...(V38_EXAM_LINKS[s.id] ?? []),
      ...(V39_EXAM_LINKS[s.id] ?? []),
      ...(V763_EXAM_LINKS[s.id] ?? []),
      ...(DYNAMIC_EXAM_LINKS_BY_SUBJECT[s.id] ?? []),
    ])
  ).filter((examId) => EXAM_ID_SET.has(examId)),
}));

/** Les matières visibles : toutes, ou seulement celles du périmètre (lot C″). */
const SUBJECTS: Subject[] = scopeSubjects(ALL_SUBJECTS);

/**
 * v42.0 — Réussite Plus : une matière dont TOUS les niveaux vont de la Terminale au Master
 * est entièrement Premium (matière + chapitres). Les autres matières restent gratuites
 * jusqu’à la Première ; seuls leurs chapitres Terminale → Master deviennent Premium.
 */
const FULLY_PREMIUM_SUBJECT_IDS = new Set(
  SUBJECTS.filter(
    (s) => (s.classLevels?.length ?? 0) > 0 && s.classLevels!.every((level) => isPremiumClassLevel(level))
  ).map((s) => s.id)
);
for (const subject of SUBJECTS) {
  if (FULLY_PREMIUM_SUBJECT_IDS.has(subject.id)) subject.isPremium = true;
}

/**
 * v24.0 — Les vagues v19.0 à v23.0 ne couvrent que le catalogue historique (107 matières).
 * Les nouvelles matières v24.0 reçoivent leur propre programme puis la consolidation v24.0.
 */
const NEW_SUBJECT_IDS_V24 = new Set(NEW_SUBJECTS_V24.map((s) => s.id));
const NEW_SUBJECT_IDS_V25 = new Set(NEW_SUBJECTS_V25.map((s) => s.id));
const NEW_SUBJECT_IDS_V26 = new Set(NEW_SUBJECTS_V26.map((s) => s.id));
const NEW_SUBJECT_IDS_V27 = new Set(NEW_SUBJECTS_V27.map((s) => s.id));
const NEW_SUBJECT_IDS_V31 = new Set(NEW_SUBJECTS_V31.map((s) => s.id));
const NEW_SUBJECT_IDS_V36 = new Set(NEW_SUBJECTS_V36.map((s) => s.id));
const NEW_SUBJECT_IDS_V51 = new Set(LANGUAGE_SUBJECTS.map((s) => s.id));
const NEW_SUBJECT_IDS_V65 = new Set(LANGUAGE_SUBJECTS_V65.map((s) => s.id));
/** v76.2 — les dix matières professionnelles de la vague 240 → 250. */
const NEW_SUBJECT_IDS_V762 = new Set(NEW_SUBJECTS_V762.map((s) => s.id));
const LEGACY_SUBJECTS = SUBJECTS.filter(
  (s) =>
    !NEW_SUBJECT_IDS_V24.has(s.id) &&
    !NEW_SUBJECT_IDS_V25.has(s.id) &&
    !NEW_SUBJECT_IDS_V26.has(s.id) &&
    !NEW_SUBJECT_IDS_V27.has(s.id) &&
    !NEW_SUBJECT_IDS_V31.has(s.id) &&
    !NEW_SUBJECT_IDS_V36.has(s.id) &&
    !NEW_SUBJECT_IDS_V51.has(s.id) &&
    !NEW_SUBJECT_IDS_V65.has(s.id) &&
    !NEW_SUBJECT_IDS_V762.has(s.id)
);
/** Les 117 matières présentes avant v25.0 (vagues v19.0 à v24.0 incluses). */
const SUBJECTS_V24 = SUBJECTS.filter(
  (s) =>
    !NEW_SUBJECT_IDS_V25.has(s.id) &&
    !NEW_SUBJECT_IDS_V26.has(s.id) &&
    !NEW_SUBJECT_IDS_V27.has(s.id) &&
    !NEW_SUBJECT_IDS_V31.has(s.id) &&
    !NEW_SUBJECT_IDS_V36.has(s.id) &&
    !NEW_SUBJECT_IDS_V51.has(s.id) &&
    !NEW_SUBJECT_IDS_V65.has(s.id) &&
    !NEW_SUBJECT_IDS_V762.has(s.id)
);
/** Les 125 matières présentes avant v26.0 (vagues v19.0 à v25.0 incluses). */
const SUBJECTS_V25 = SUBJECTS.filter(
  (s) =>
    !NEW_SUBJECT_IDS_V26.has(s.id) &&
    !NEW_SUBJECT_IDS_V27.has(s.id) &&
    !NEW_SUBJECT_IDS_V31.has(s.id) &&
    !NEW_SUBJECT_IDS_V36.has(s.id) &&
    !NEW_SUBJECT_IDS_V51.has(s.id) &&
    !NEW_SUBJECT_IDS_V65.has(s.id) &&
    !NEW_SUBJECT_IDS_V762.has(s.id)
);
/** Les 133 matières présentes avant v27.0 (vagues v19.0 à v26.0 incluses). */
const SUBJECTS_V26 = SUBJECTS.filter(
  (s) =>
    !NEW_SUBJECT_IDS_V27.has(s.id) &&
    !NEW_SUBJECT_IDS_V31.has(s.id) &&
    !NEW_SUBJECT_IDS_V36.has(s.id) &&
    !NEW_SUBJECT_IDS_V51.has(s.id) &&
    !NEW_SUBJECT_IDS_V65.has(s.id) &&
    !NEW_SUBJECT_IDS_V762.has(s.id)
);
/** Les 141 matières présentes avant v31.0 (vagues v19.0 à v30.0 incluses). */
const SUBJECTS_V27 = SUBJECTS.filter(
  (s) =>
    !NEW_SUBJECT_IDS_V31.has(s.id) &&
    !NEW_SUBJECT_IDS_V36.has(s.id) &&
    !NEW_SUBJECT_IDS_V51.has(s.id) &&
    !NEW_SUBJECT_IDS_V65.has(s.id) &&
    !NEW_SUBJECT_IDS_V762.has(s.id)
);

const RAW_CHAPTERS_BASE = scopeBySubject([
  ...BASE_CHAPTERS,
  ...EXTRA_CHAPTERS,
  ...MEGA_CHAPTERS,
  ...ULTRA_CHAPTERS,
  ...APEX_CHAPTERS,
  ...ZENITH_CHAPTERS,
  ...SUMMIT_CHAPTERS,
  ...HORIZON_CHAPTERS,
  ...EXPANDED_CHAPTERS,
  ...MEGA50_CHAPTERS,
  ...HYPER72_CHAPTERS,
  ...CENTURION100_CHAPTERS,
  ...MILLENNIUM_CHAPTERS,
  ...TRADING_CHAPTERS,
  // v17.7 — 200 chapitres dédiés à la Première (100 scientifique + 100 littéraire)
  ...PREMIERE_CHAPTERS,
  // v17.8 — 400 chapitres dédiés à la Seconde et à la Terminale (S et L)
  ...LYCEE_CHAPTERS,
  // v17.9 — 720 chapitres scolaires (6 matières collège/lycée × 120 chapitres)
  ...COLLEGE_LYCEE_CHAPTERS,
]);

/**
 * v19.0 — Extension universelle : 10 chapitres d’approfondissement pour
 * chacune des 107 matières existantes (1 070 chapitres + cours + fiches +
 * QCM + flashcards + annales), numérotés à la suite du programme de la matière.
 */
const X19_EXTENSION = buildExtensionV19(RAW_CHAPTERS_BASE, LEGACY_SUBJECTS);
const X19_COVERAGE = extensionCoverage(ALL_X19_MODULES);

const RAW_CHAPTERS_V19 = [...RAW_CHAPTERS_BASE, ...X19_EXTENSION.chapters];

/**
 * v20.0 — Deuxième vague : 10 chapitres de plus pour chacune des 107 matières
 * (prérequis, modélisation, outils, atelier, protocole, cas de terrain,
 * remédiation, mémo express, concours blanc, ouverture), numérotés à la suite
 * de la vague v19.0.
 */
const X20_EXTENSION = buildExtensionV20(RAW_CHAPTERS_V19, LEGACY_SUBJECTS);
const X20_COVERAGE = extensionCoverageV20(ALL_X20_MODULES);

const RAW_CHAPTERS_V20 = [...RAW_CHAPTERS_V19, ...X20_EXTENSION.chapters];

/**
 * v21.0 — Troisième vague : 10 chapitres de plus pour chacune des 107 matières
 * (mise en situation, concepts, démonstration, application, atelier corrigé,
 * contexte professionnel, auto-évaluation, consolidation, épreuve type, bilan),
 * numérotés à la suite des vagues v19.0 et v20.0.
 */
const X21_EXTENSION = buildExtensionV21(RAW_CHAPTERS_V20, LEGACY_SUBJECTS);
const X21_COVERAGE = extensionCoverageV21(ALL_X21_MODULES);

const RAW_CHAPTERS_V21 = [...RAW_CHAPTERS_V20, ...X21_EXTENSION.chapters];

/** v23.0 — quatrième vague : 10 chapitres inédits dans chacune des 107 matières. */
const X23_EXTENSION = buildExtensionV23(RAW_CHAPTERS_V21, LEGACY_SUBJECTS);
const X23_COVERAGE = extensionCoverageV23(ALL_X23_MODULES);

const RAW_CHAPTERS_V23 = [...RAW_CHAPTERS_V21, ...X23_EXTENSION.chapters];

/** v24.0 — dix nouvelles matières, 80 chapitres chacune. */
const X24_NEW_SUBJECTS_EXTENSION = buildNewSubjectsV24(RAW_CHAPTERS_V23, scopeSubjects(NEW_SUBJECTS_V24));

const RAW_CHAPTERS_WITH_NEW_SUBJECTS = [
  ...RAW_CHAPTERS_V23,
  ...X24_NEW_SUBJECTS_EXTENSION.chapters,
];

/** v24.0 — consolidation : 10 chapitres supplémentaires dans les 117 matières. */
const X24_EXTENSION = buildBoostV24(RAW_CHAPTERS_WITH_NEW_SUBJECTS, SUBJECTS_V24);

const RAW_CHAPTERS_V24 = [...RAW_CHAPTERS_WITH_NEW_SUBJECTS, ...X24_EXTENSION.chapters];

/** v25.0 — huit nouvelles matières illustrées, 80 chapitres chacune. */
const X25_NEW_SUBJECTS_EXTENSION = buildNewSubjectsV25(RAW_CHAPTERS_V24, scopeSubjects(NEW_SUBJECTS_V25));

const RAW_CHAPTERS_WITH_V25_SUBJECTS = [...RAW_CHAPTERS_V24, ...X25_NEW_SUBJECTS_EXTENSION.chapters];

/** v25.0 — approfondissement illustré : 10 chapitres de plus dans les 125 matières. */
const X25_EXTENSION = buildBoostV25(RAW_CHAPTERS_WITH_V25_SUBJECTS, SUBJECTS_V25);

const RAW_CHAPTERS_V25 = [...RAW_CHAPTERS_WITH_V25_SUBJECTS, ...X25_EXTENSION.chapters];

/** v26.0 — huit nouvelles matières professionnelles illustrées, 80 chapitres chacune. */
const X26_NEW_SUBJECTS_EXTENSION = buildNewSubjectsV26(RAW_CHAPTERS_V25, scopeSubjects(NEW_SUBJECTS_V26));

const RAW_CHAPTERS_WITH_V26_SUBJECTS = [...RAW_CHAPTERS_V25, ...X26_NEW_SUBJECTS_EXTENSION.chapters];

/** v26.0 — approfondissement illustré : 10 chapitres de plus dans les 133 matières. */
const X26_EXTENSION = buildBoostV26(RAW_CHAPTERS_WITH_V26_SUBJECTS, SUBJECTS_V26);

const RAW_CHAPTERS_V26 = [...RAW_CHAPTERS_WITH_V26_SUBJECTS, ...X26_EXTENSION.chapters];

/** v27.0 — huit nouvelles matières de métiers et de protocole, 80 chapitres chacune. */
const X27_NEW_SUBJECTS_EXTENSION = buildNewSubjectsV27(RAW_CHAPTERS_V26, scopeSubjects(NEW_SUBJECTS_V27));

const RAW_CHAPTERS_WITH_V27_SUBJECTS = [...RAW_CHAPTERS_V26, ...X27_NEW_SUBJECTS_EXTENSION.chapters];

/** v27.0 — approfondissement illustré : 10 chapitres de plus dans les 141 matières. */
const X27_EXTENSION = buildBoostV27(RAW_CHAPTERS_WITH_V27_SUBJECTS, SUBJECTS_V27);

/** v31.0 — neuf nouvelles matières professionnelles, 80 chapitres chacune. */
const X31_NEW_SUBJECTS_EXTENSION = buildNewSubjectsV31(
  [...RAW_CHAPTERS_WITH_V27_SUBJECTS, ...X27_EXTENSION.chapters],
  scopeSubjects(NEW_SUBJECTS_V31)
);

const RAW_CHAPTERS_WITH_V31_SUBJECTS = [
  ...RAW_CHAPTERS_WITH_V27_SUBJECTS,
  ...X27_EXTENSION.chapters,
  ...X31_NEW_SUBJECTS_EXTENSION.chapters,
];

/** v36.0 — cinquante nouvelles matières ancrées dans le métier, 120 chapitres chacune. */
const X36_NEW_SUBJECTS_EXTENSION = buildNewSubjectsV36(
  RAW_CHAPTERS_WITH_V31_SUBJECTS,
  scopeSubjects(NEW_SUBJECTS_V36)
);

const RAW_CHAPTERS_WITH_V36_SUBJECTS = [
  ...RAW_CHAPTERS_WITH_V31_SUBJECTS,
  ...X36_NEW_SUBJECTS_EXTENSION.chapters,
];

/** v51.0 — douze langues vivantes × 12 modules × 10 étapes = 1 440 chapitres dédiés. */
const X51_LANGUAGES_EXTENSION = buildLanguagesV51(
  RAW_CHAPTERS_WITH_V36_SUBJECTS,
  scopeSubjects(LANGUAGE_SUBJECTS)
);

/**
 * v65.0 — vingt-huit langues supplémentaires, chacune avec ses 120 chapitres
 * dédiés (12 modules × 10 étapes), ses cours, fiches, QCM, flashcards et annales.
 */
const X65_LANGUAGES_EXTENSION = buildLanguagesV65(
  [...RAW_CHAPTERS_WITH_V36_SUBJECTS, ...X51_LANGUAGES_EXTENSION.chapters],
  scopeSubjects(LANGUAGE_SUBJECTS_V65)
);

/**
 * v76.2 — dix nouvelles matières professionnelles : 12 modules × 10 étapes =
 * 120 chapitres rédigés pour chacune, avant la vague de complétude v44.0 qui
 * calcule le déficit matière par matière (500) puis v47.0 (+20 → 520).
 */
const X762_NEW_SUBJECTS_EXTENSION = buildNewSubjectsV762(
  [...RAW_CHAPTERS_WITH_V36_SUBJECTS, ...X51_LANGUAGES_EXTENSION.chapters, ...X65_LANGUAGES_EXTENSION.chapters],
  scopeSubjects(NEW_SUBJECTS_V762)
);

const RAW_CHAPTERS_WITH_LANGUAGES = [
  ...RAW_CHAPTERS_WITH_V36_SUBJECTS,
  ...X51_LANGUAGES_EXTENSION.chapters,
  ...X65_LANGUAGES_EXTENSION.chapters,
  ...X762_NEW_SUBJECTS_EXTENSION.chapters,
];

/**
 * Les vagues v29.0, v30.0 et v32.0 complètent les matières déjà installées ;
 * les cinquante matières v36.0 suivent leur propre programme de 120 chapitres,
 * entièrement rédigé pour elles (aucun module recyclé).
 */
const SUBJECTS_FOR_BOOST = SUBJECTS.filter(
  (s) =>
    !NEW_SUBJECT_IDS_V36.has(s.id) &&
    !NEW_SUBJECT_IDS_V51.has(s.id) &&
    !NEW_SUBJECT_IDS_V65.has(s.id) &&
    !NEW_SUBJECT_IDS_V762.has(s.id)
);

/** v29.0 — deux modules inédits par matière : 20 chapitres de plus dans les 150 matières historiques. */
const X29_EXTENSION = buildBoostV29(RAW_CHAPTERS_WITH_LANGUAGES, SUBJECTS_FOR_BOOST);

/** v30.0 — deux modules « méthode et pratique » inédits par matière : 20 chapitres de plus. */
const X30_EXTENSION = buildBoostV30([...RAW_CHAPTERS_WITH_LANGUAGES, ...X29_EXTENSION.chapters], SUBJECTS_FOR_BOOST);

/** v32.0 — deux modules « raisonnement et transfert » inédits par matière : 20 chapitres de plus. */
const X32_EXTENSION = buildBoostV32([...RAW_CHAPTERS_WITH_LANGUAGES, ...X29_EXTENSION.chapters, ...X30_EXTENSION.chapters], SUBJECTS_FOR_BOOST);

/**
 * Les vagues v37.0 et v40.0 travaillent sur leurs propres modules (200 matières) :
 * les douze langues v51.0 rejoignent la cible de 500 chapitres par la vague v44.0,
 * qui construit ses thèmes à partir des chapitres déjà rédigés pour elles.
 */
const SUBJECTS_FOR_PROOF_BOOST = SUBJECTS.filter(
  (s) =>
    !NEW_SUBJECT_IDS_V51.has(s.id) &&
    !NEW_SUBJECT_IDS_V65.has(s.id) &&
    !NEW_SUBJECT_IDS_V762.has(s.id)
);

/** v37.0 — deux modules de consolidation « par la preuve » : 20 chapitres de plus dans chacune des 200 matières. */
const X37_EXTENSION = buildBoostV37(
  [
    ...RAW_CHAPTERS_WITH_LANGUAGES,
    ...X29_EXTENSION.chapters,
    ...X30_EXTENSION.chapters,
    ...X32_EXTENSION.chapters,
  ],
  SUBJECTS_FOR_PROOF_BOOST
);

/** v40.0 — dix ateliers d’examen et dix épreuves blanches par matière : 20 chapitres de plus. */
const X40_EXTENSION = buildAtelierV40(
  [
    ...RAW_CHAPTERS_WITH_LANGUAGES,
    ...X29_EXTENSION.chapters,
    ...X30_EXTENSION.chapters,
    ...X32_EXTENSION.chapters,
    ...X37_EXTENSION.chapters,
  ],
  SUBJECTS_FOR_PROOF_BOOST
);

/**
 * v44.0 — chacune des 200 matières atteint exactement 500 chapitres.
 * Le déficit est calculé matière par matière (jamais un nombre fixe) et comblé
 * par seize traitements pédagogiques inédits appliqués aux thèmes du programme.
 */
const X44_EXTENSION = buildExtensionV44(
  [
    ...RAW_CHAPTERS_WITH_LANGUAGES,
    ...X29_EXTENSION.chapters,
    ...X30_EXTENSION.chapters,
    ...X32_EXTENSION.chapters,
    ...X37_EXTENSION.chapters,
    ...X40_EXTENSION.chapters,
  ],
  SUBJECTS
);

const PRE_V47_CHAPTERS = [
  ...RAW_CHAPTERS_WITH_LANGUAGES,
  ...X29_EXTENSION.chapters,
  ...X30_EXTENSION.chapters,
  ...X32_EXTENSION.chapters,
  ...X37_EXTENSION.chapters,
  ...X40_EXTENSION.chapters,
  ...X44_EXTENSION.chapters,
];

// Attribuer un niveau de classe (6e → Master) à 100% des chapitres sans écraser les attributions explicites
const UNASSIGNED_BY_SUBJECT: Record<string, string[]> = {};
for (const ch of PRE_V47_CHAPTERS) {
  if (!ch.classLevel) {
    UNASSIGNED_BY_SUBJECT[ch.subjectId] = UNASSIGNED_BY_SUBJECT[ch.subjectId] ?? [];
    UNASSIGNED_BY_SUBJECT[ch.subjectId].push(ch.id);
  }
}
const ASSIGNED_CLASS_BY_CHAPTER_ID: Record<string, ClassLevelId> = {};
for (const [sid, ids] of Object.entries(UNASSIGNED_BY_SUBJECT)) {
  ids.forEach((id, idx) => {
    ASSIGNED_CLASS_BY_CHAPTER_ID[id] = assignClassLevelForOrder(sid, idx, ids.length);
  });
}

/** Chapitres existants, tous porteurs d’un niveau : socle de lecture de la vague v47.0. */
const PRE_V47_LEVELED = PRE_V47_CHAPTERS.map((ch) => ({
  ...ch,
  classLevel: ch.classLevel ?? ASSIGNED_CLASS_BY_CHAPTER_ID[ch.id] ?? getSubjectClassLevels(ch.subjectId)[0],
}));

/**
 * v47.0 — vingt chapitres de « gestes d’examen » dans chacune des 200 matières
 * (4 000 chapitres), numérotés à la suite des 500 chapitres de la vague v44.0.
 * Les thèmes sont repris de chapitres réels et conservent leur niveau de classe.
 */
const X47_EXTENSION = buildExtensionV47(PRE_V47_LEVELED, SUBJECTS);

/**
 * v76.4 — programme officiel de la classe de **1ère S** (Tchad, référence
 * Lycée Sacré-Cœur) : huit séquences × dix étapes = **80 chapitres** ajoutés à
 * chacune des 250 matières, tous au niveau `1ere-s` et numérotés à la suite
 * des 520 chapitres existants. Chaque matière atteint exactement **600
 * chapitres**, soit 150 000 chapitres au catalogue.
 */
const X764_EXTENSION = buildProgrammeFirstS(
  [...PRE_V47_CHAPTERS, ...X47_EXTENSION.chapters],
  SUBJECTS
);

/**
 * v80.16 — La vague du lycée : 400 chapitres de plus par matière (40 modules
 * × 10 étapes), tous au lycée. Chaque matière atteint exactement **1 000
 * chapitres**, soit 250 000 chapitres au catalogue.
 */
const X80L_VAGUE = buildLyceeVagueChapters(
  [...PRE_V47_CHAPTERS, ...X47_EXTENSION.chapters, ...X764_EXTENSION.chapters],
  SUBJECTS
);

const RAW_CHAPTERS = [
  ...PRE_V47_CHAPTERS,
  ...X47_EXTENSION.chapters,
  ...X764_EXTENSION.chapters,
  // v80.16 — 400 chapitres de lycée par matière
  ...X80L_VAGUE.chapters,
];

const CHAPTERS = RAW_CHAPTERS.map((ch) => {
  const classLevel =
    ch.classLevel ?? ASSIGNED_CLASS_BY_CHAPTER_ID[ch.id] ?? getSubjectClassLevels(ch.subjectId)[0];
  return {
    ...ch,
    classLevel,
    isPremium: Boolean(ch.isPremium) || FULLY_PREMIUM_SUBJECT_IDS.has(ch.subjectId) || isPremiumClassLevel(classLevel),
  };
});

// Volumes réels : chaque description de matière annonce d'abord son nombre de chapitres.
// On le recalcule ici pour que l'affichage reste exact à chaque nouvelle vague.
const CHAPTER_COUNT_BY_SUBJECT: Record<string, number> = {};
for (const ch of CHAPTERS) {
  CHAPTER_COUNT_BY_SUBJECT[ch.subjectId] = (CHAPTER_COUNT_BY_SUBJECT[ch.subjectId] ?? 0) + 1;
}
for (const subject of SUBJECTS) {
  const total = CHAPTER_COUNT_BY_SUBJECT[subject.id];
  if (!total || !subject.description) continue;
  subject.description = subject.description.replace(/^(\d+)(\s+chapitres?)/, `${total}$2`);
}

/**
 * v80.23 — tables de correspondance par identifiant de chapitre.
 *
 * Elles étaient des objets à 250 000 clés, construits par `Object.fromEntries`
 * puis par affectations : V8 bascule ces objets en mode dictionnaire, ce qui
 * coûtait du temps de démarrage et de la mémoire à chaque recherche. Une `Map`
 * donne le même résultat pour une fraction du coût.
 */
const CHAPTER_CLASS_MAP = new Map<string, ClassLevelId>();

/**
 * v28.0 — Chaque chapitre reçoit une illustration pratique : un schéma SVG choisi
 * de façon stable dans la galerie de sa matière (en complétant la galerie si besoin),
 * sur la première section du cours et sur la flashcard associée.
 */
const SUBJECT_BY_ID = new Map(SUBJECTS.map((s) => [s.id, s]));
const CHAPTER_SUBJECT_ID = new Map<string, string>();
for (const ch of CHAPTERS) {
  CHAPTER_CLASS_MAP.set(ch.id, ch.classLevel!);
  CHAPTER_SUBJECT_ID.set(ch.id, ch.subjectId);
}

const COURSES = lazyArray<Course>(() => [
  ...BASE_COURSES,
  ...EXTRA_COURSES,
  ...MEGA_COURSES,
  ...ULTRA_COURSES,
  ...APEX_COURSES,
  ...ZENITH_COURSES,
  ...SUMMIT_COURSES,
  ...HORIZON_COURSES,
  ...EXPANDED_COURSES,
  ...MEGA50_COURSES,
  ...HYPER72_COURSES,
  ...CENTURION100_COURSES,
  ...MILLENNIUM_COURSES,
  ...TRADING_COURSES,
  ...PREMIERE_COURSES,
  // v17.8 — 400 chapitres dédiés à la Seconde et à la Terminale (S et L)
  ...LYCEE_COURSES,
  // v17.9 — 720 chapitres scolaires (6 matières collège/lycée × 120 chapitres)
  ...COLLEGE_LYCEE_COURSES,
  // v19.0 — 1 070 chapitres d’approfondissement (107 matières × 10)
  ...X19_EXTENSION.courses,
  // v20.0 — 1 070 cours supplémentaires (107 matières × 10)
  ...X20_EXTENSION.courses,
  // v21.0 — 1 070 cours supplémentaires (107 matières × 10)
  ...X21_EXTENSION.courses,
  ...X23_EXTENSION.courses,
  // v24.0 — nouvelles matières + consolidation
  ...X24_NEW_SUBJECTS_EXTENSION.courses,
  ...X24_EXTENSION.courses,
  ...X25_NEW_SUBJECTS_EXTENSION.courses,
  ...X25_EXTENSION.courses,
  ...X26_NEW_SUBJECTS_EXTENSION.courses,
  ...X26_EXTENSION.courses,
  ...X27_NEW_SUBJECTS_EXTENSION.courses,
  ...X27_EXTENSION.courses,
  ...X31_NEW_SUBJECTS_EXTENSION.courses,
  ...X36_NEW_SUBJECTS_EXTENSION.courses,
  // v51.0 — cours des douze langues vivantes
  ...X51_LANGUAGES_EXTENSION.courses,
  // v65.0 — cours des vingt-huit nouvelles langues vivantes
  ...X65_LANGUAGES_EXTENSION.courses,
  // v76.2 — cours des dix nouvelles matières professionnelles
  ...X762_NEW_SUBJECTS_EXTENSION.courses,
  ...X37_EXTENSION.courses,
  ...X40_EXTENSION.courses,
  ...X29_EXTENSION.courses,
  ...X30_EXTENSION.courses,
  ...X32_EXTENSION.courses,
  ...X44_EXTENSION.courses,
  // v47.0 — vingt chapitres de gestes d’examen par matière
  ...X47_EXTENSION.courses,
  // v76.4 — courses du programme de 1ère S (Tchad) : 80 chapitres par matière
  ...X764_EXTENSION.courses,
].filter((crs) => (crs.subjectId ? isSubjectInScope(crs.subjectId) : true)).map((crs) => {
  const chapterDiagram = getChapterIllustration(SUBJECT_BY_ID.get(crs.subjectId), crs.chapterId);
  return {
    ...crs,
    classLevel: crs.classLevel ?? CHAPTER_CLASS_MAP.get(crs.chapterId) ?? getSubjectClassLevels(crs.subjectId)[0],
    sections: crs.sections.map((sec, index) =>
      index === 0 ? { ...sec, diagramId: sec.diagramId ?? chapterDiagram } : sec
    ),
    isPremium:
      Boolean(crs.isPremium) ||
      FULLY_PREMIUM_SUBJECT_IDS.has(crs.subjectId) ||
      isPremiumClassLevel(crs.classLevel ?? CHAPTER_CLASS_MAP.get(crs.chapterId)),
  };
}));


const FICHES = [
  ...BASE_FICHES,
  ...EXTRA_FICHES,
  ...MEGA_FICHES,
  ...ULTRA_FICHES,
  ...APEX_FICHES,
  ...ZENITH_FICHES,
  ...SUMMIT_FICHES,
  ...HORIZON_FICHES,
  ...EXPANDED_FICHES,
  ...MEGA50_FICHES,
  ...HYPER72_FICHES,
  ...CENTURION100_FICHES,
  ...MILLENNIUM_FICHES,
  ...TRADING_FICHES,
  ...PREMIERE_FICHES,
  // v17.8 — 400 chapitres dédiés à la Seconde et à la Terminale (S et L)
  ...LYCEE_FICHES,
  // v17.9 — 720 chapitres scolaires (6 matières collège/lycée × 120 chapitres)
  ...COLLEGE_LYCEE_FICHES,
  // v19.0 — 1 070 fiches d’approfondissement (107 matières × 10)
  ...X19_EXTENSION.fiches,
  // v20.0 — 1 070 fiches supplémentaires (107 matières × 10)
  ...X20_EXTENSION.fiches,
  // v21.0 — 1 070 fiches supplémentaires (107 matières × 10)
  ...X21_EXTENSION.fiches,
  ...X23_EXTENSION.fiches,
  // v24.0 — nouvelles matières + consolidation
  ...X24_NEW_SUBJECTS_EXTENSION.fiches,
  ...X24_EXTENSION.fiches,
  ...X25_NEW_SUBJECTS_EXTENSION.fiches,
  ...X25_EXTENSION.fiches,
  ...X26_NEW_SUBJECTS_EXTENSION.fiches,
  ...X26_EXTENSION.fiches,
  ...X27_NEW_SUBJECTS_EXTENSION.fiches,
  ...X27_EXTENSION.fiches,
  ...X31_NEW_SUBJECTS_EXTENSION.fiches,
  ...X36_NEW_SUBJECTS_EXTENSION.fiches,
  // v51.0 — fiches des douze langues vivantes
  ...X51_LANGUAGES_EXTENSION.fiches,
  // v65.0 — fiches des vingt-huit nouvelles langues vivantes
  ...X65_LANGUAGES_EXTENSION.fiches,
  // v76.2 — fiches des dix nouvelles matières professionnelles
  ...X762_NEW_SUBJECTS_EXTENSION.fiches,
  ...X37_EXTENSION.fiches,
  ...X40_EXTENSION.fiches,
  ...X29_EXTENSION.fiches,
  ...X30_EXTENSION.fiches,
  ...X32_EXTENSION.fiches,
  ...X44_EXTENSION.fiches,
  ...X47_EXTENSION.fiches,
  // v76.4 — fiches du programme de 1ère S (Tchad) : 80 chapitres par matière
  ...X764_EXTENSION.fiches,
].filter((fic) => (fic.subjectId ? isSubjectInScope(fic.subjectId) : true)).map((fic) => {
  const classLevel =
    fic.classLevel ?? CHAPTER_CLASS_MAP.get(fic.chapterId) ?? getSubjectClassLevels(fic.subjectId)[0];
  return {
    ...fic,
    classLevel,
    isPremium:
      Boolean(fic.isPremium) || FULLY_PREMIUM_SUBJECT_IDS.has(fic.subjectId) || isPremiumClassLevel(classLevel),
  };
});

const CORE_AND_MEGA_QUESTIONS = [
  ...BASE_QUESTIONS,
  ...EXTRA_QUESTIONS,
  ...MEGA_QUESTIONS,
  ...ULTRA_QUESTIONS,
  ...APEX_QUESTIONS,
  ...ZENITH_QUESTIONS,
  ...SUMMIT_QUESTIONS,
  ...HORIZON_QUESTIONS,
  ...MEGA50_QUESTIONS,
  ...HYPER72_QUESTIONS,
  ...CENTURION100_QUESTIONS,
  ...MILLENNIUM_QUESTIONS,
  ...TRADING_QUESTIONS,
  ...PREMIERE_QUESTIONS,
  // v17.8 — 400 chapitres dédiés à la Seconde et à la Terminale (S et L)
  ...LYCEE_QUESTIONS,
  // v17.9 — 720 chapitres scolaires (6 matières collège/lycée × 120 chapitres)
  ...COLLEGE_LYCEE_QUESTIONS,
  // v19.0 — 1 070 QCM d’approfondissement (107 matières × 10)
  ...X19_EXTENSION.questions,
  // v20.0 — 1 070 QCM supplémentaires (107 matières × 10)
  ...X20_EXTENSION.questions,
  // v21.0 — 1 070 QCM supplémentaires (107 matières × 10)
  ...X21_EXTENSION.questions,
  ...X23_EXTENSION.questions,
  // v24.0 — nouvelles matières + consolidation
  ...X24_NEW_SUBJECTS_EXTENSION.questions,
  ...X24_EXTENSION.questions,
  ...X25_NEW_SUBJECTS_EXTENSION.questions,
  ...X25_EXTENSION.questions,
  ...X26_NEW_SUBJECTS_EXTENSION.questions,
  ...X26_EXTENSION.questions,
  ...X27_NEW_SUBJECTS_EXTENSION.questions,
  ...X27_EXTENSION.questions,
  ...X31_NEW_SUBJECTS_EXTENSION.questions,
  ...X36_NEW_SUBJECTS_EXTENSION.questions,
  // v51.0 — QCM des douze langues vivantes
  ...X51_LANGUAGES_EXTENSION.questions,
  // v65.0 — QCM des vingt-huit nouvelles langues vivantes
  ...X65_LANGUAGES_EXTENSION.questions,
  // v76.2 — questions des dix nouvelles matières professionnelles
  ...X762_NEW_SUBJECTS_EXTENSION.questions,
  ...X37_EXTENSION.questions,
  ...X40_EXTENSION.questions,
  ...X29_EXTENSION.questions,
  ...X30_EXTENSION.questions,
  ...X32_EXTENSION.questions,
  ...X44_EXTENSION.questions,
  ...X47_EXTENSION.questions,
  // v76.4 — questions du programme de 1ère S (Tchad) : 80 chapitres par matière
  ...X764_EXTENSION.questions,
];

const SUBJECT_META_MAP: Record<string, { name: string; examIds: string[] }> = Object.fromEntries(
  SUBJECTS.map((s) => [s.id, { name: s.name, examIds: s.examIds }])
);

const CHAPTER_COVERAGE_QUESTIONS = buildMissingChapterExercises(
  CHAPTERS,
  FICHES,
  CORE_AND_MEGA_QUESTIONS,
  SUBJECT_META_MAP
);

const QUESTIONS = [...CORE_AND_MEGA_QUESTIONS, ...CHAPTER_COVERAGE_QUESTIONS].filter((q) => (q.subjectId ? isSubjectInScope(q.subjectId) : true)).map((q) => {
  const classLevel =
    q.classLevel ?? CHAPTER_CLASS_MAP.get(q.chapterId) ?? getSubjectClassLevels(q.subjectId)[0];
  return {
    ...q,
    classLevel,
    isPremium:
      Boolean(q.isPremium) || FULLY_PREMIUM_SUBJECT_IDS.has(q.subjectId) || isPremiumClassLevel(classLevel),
  };
});

const EXAM_CLASS_MAP: Record<string, ClassLevelId[]> = Object.fromEntries(
  EXAMS.map((e) => [e.id, e.classLevels ?? ['terminale']])
);

const ANNALES = [
  ...BASE_ANNALES,
  ...EXTRA_ANNALES,
  ...MEGA_ANNALES,
  ...ULTRA_ANNALES,
  ...APEX_ANNALES,
  ...ZENITH_ANNALES,
  ...SUMMIT_ANNALES,
  ...HORIZON_ANNALES,
  ...MEGA50_ANNALES,
  ...HYPER72_ANNALES,
  ...CENTURION100_ANNALES,
  ...MILLENNIUM_ANNALES,
  ...TRADING_ANNALES,
  ...PREMIERE_ANNALES,
  // v17.8 — 400 chapitres dédiés à la Seconde et à la Terminale (S et L)
  ...LYCEE_ANNALES,
  // v17.9 — 720 chapitres scolaires (6 matières collège/lycée × 120 chapitres)
  ...COLLEGE_LYCEE_ANNALES,
  // v19.0 — 321 annales d’approfondissement (107 matières × 3 sujets)
  ...X19_EXTENSION.annales,
  // v20.0 — 321 annales supplémentaires (107 matières × 3 sujets)
  ...X20_EXTENSION.annales,
  // v21.0 — 321 annales supplémentaires (107 matières × 3 sujets)
  ...X21_EXTENSION.annales,
  // v23.0 — 321 annales supplémentaires (107 matières × 3 sujets)
  ...X23_EXTENSION.annales,
  // v24.0 — 381 annales (117 matières × 3 sujets + 30 nouvelles matières)
  ...X24_NEW_SUBJECTS_EXTENSION.annales,
  ...X24_EXTENSION.annales,
  ...X25_NEW_SUBJECTS_EXTENSION.annales,
  ...X25_EXTENSION.annales,
  ...X26_NEW_SUBJECTS_EXTENSION.annales,
  ...X26_EXTENSION.annales,
  ...X27_NEW_SUBJECTS_EXTENSION.annales,
  ...X27_EXTENSION.annales,
  ...X31_NEW_SUBJECTS_EXTENSION.annales,
  ...X36_NEW_SUBJECTS_EXTENSION.annales,
  // v51.0 — annales des douze langues vivantes
  ...X51_LANGUAGES_EXTENSION.annales,
  // v65.0 — annales des vingt-huit nouvelles langues vivantes
  ...X65_LANGUAGES_EXTENSION.annales,
  // v76.2 — annales des dix nouvelles matières professionnelles
  ...X762_NEW_SUBJECTS_EXTENSION.annales,
  ...X37_EXTENSION.annales,
  ...X40_EXTENSION.annales,
  ...X29_EXTENSION.annales,
  ...X30_EXTENSION.annales,
  ...X32_EXTENSION.annales,
  // v44.0 — une annale d’approfondissement par matière (200 sujets)
  ...X44_EXTENSION.annales,
  // v47.0 — un sujet d’examen de synthèse (session 2019) par matière
  ...X47_EXTENSION.annales,
  // v76.4 — annales du programme de 1ère S (Tchad) : 80 chapitres par matière
  ...X764_EXTENSION.annales,
  // v22.0 — 24 annales inédites (6 nouveaux parcours × 4 sessions)
  ...buildAnnalesV22(QUESTIONS),
  // v38.0 — 40 annales inédites (10 nouveaux parcours × 4 sessions)
  ...buildAnnalesV38(QUESTIONS),
  // v79.0 — instantané figé : la matière d’ancrage ne dépend plus du pool chargé
  ...V39_ANNALES,
  // v76.3 — 60 annales inédites (15 parcours × 4 sessions 2023-2026)
  ...buildAnnalesV763(QUESTIONS),
  // v45.0 — trois sujets d’examen lycée (Seconde, Première, Terminale) par matière
  ...buildLyceePapersV45(SUBJECTS, QUESTIONS, EXAMS),
  // v46.0 — quatre sujets d’examen supplémentaires par matière (sessions 2020-2023)
  ...buildExamPapersV46(SUBJECTS, QUESTIONS, EXAMS),
].filter((a) => (a.subjectId ? isSubjectInScope(a.subjectId) : true)).map((a) => {
  const examClasses = EXAM_CLASS_MAP[a.examId];
  const subjectClasses = getSubjectClassLevels(a.subjectId);
  const fallbackClass =
    (examClasses && examClasses[examClasses.length - 1]) ??
    subjectClasses[subjectClasses.length - 1] ??
    'terminale';
  const classLevel = a.classLevel ?? fallbackClass;
  return {
    ...a,
    classLevel,
    isPremium:
      Boolean(a.isPremium) || FULLY_PREMIUM_SUBJECT_IDS.has(a.subjectId) || isPremiumClassLevel(classLevel),
  };
});

const FLASHCARDS = [
  ...BASE_FLASHCARDS,
  ...EXTRA_FLASHCARDS,
  ...MEGA_FLASHCARDS,
  ...ULTRA_FLASHCARDS,
  ...APEX_FLASHCARDS,
  ...ZENITH_FLASHCARDS,
  ...SUMMIT_FLASHCARDS,
  ...HORIZON_FLASHCARDS,
  ...MEGA50_FLASHCARDS,
  ...HYPER72_FLASHCARDS,
  ...CENTURION100_FLASHCARDS,
  ...MILLENNIUM_FLASHCARDS,
  ...TRADING_FLASHCARDS,
  ...PREMIERE_FLASHCARDS,
  // v17.8 — 400 chapitres dédiés à la Seconde et à la Terminale (S et L)
  ...LYCEE_FLASHCARDS,
  // v17.9 — 720 chapitres scolaires (6 matières collège/lycée × 120 chapitres)
  ...COLLEGE_LYCEE_FLASHCARDS,
  // v19.0 — 1 070 flashcards d’approfondissement (107 matières × 10)
  ...X19_EXTENSION.flashcards,
  // v20.0 — 1 070 flashcards supplémentaires (107 matières × 10)
  ...X20_EXTENSION.flashcards,
  // v21.0 — 1 070 flashcards supplémentaires (107 matières × 10)
  ...X21_EXTENSION.flashcards,
  ...X23_EXTENSION.flashcards,
  // v24.0 — nouvelles matières + consolidation
  ...X24_NEW_SUBJECTS_EXTENSION.flashcards,
  ...X24_EXTENSION.flashcards,
  ...X25_NEW_SUBJECTS_EXTENSION.flashcards,
  ...X25_EXTENSION.flashcards,
  ...X26_NEW_SUBJECTS_EXTENSION.flashcards,
  ...X26_EXTENSION.flashcards,
  ...X27_NEW_SUBJECTS_EXTENSION.flashcards,
  ...X27_EXTENSION.flashcards,
  ...X31_NEW_SUBJECTS_EXTENSION.flashcards,
  ...X36_NEW_SUBJECTS_EXTENSION.flashcards,
  // v51.0 — flashcards des douze langues vivantes
  ...X51_LANGUAGES_EXTENSION.flashcards,
  // v65.0 — flashcards des vingt-huit nouvelles langues vivantes
  ...X65_LANGUAGES_EXTENSION.flashcards,
  // v76.2 — flashcards des dix nouvelles matières professionnelles
  ...X762_NEW_SUBJECTS_EXTENSION.flashcards,
  ...X37_EXTENSION.flashcards,
  ...X40_EXTENSION.flashcards,
  ...X29_EXTENSION.flashcards,
  ...X30_EXTENSION.flashcards,
  ...X32_EXTENSION.flashcards,
  ...X44_EXTENSION.flashcards,
  ...X47_EXTENSION.flashcards,
  // v76.4 — flashcards du programme de 1ère S (Tchad) : 80 chapitres par matière
  ...X764_EXTENSION.flashcards,
].filter((fc) => (fc.subjectId ? isSubjectInScope(fc.subjectId) : true)).map((fc) => {
  const subjectId = CHAPTER_SUBJECT_ID.get(fc.chapterId) ?? (fc as { subjectId?: string }).subjectId;
  const isPremium = Boolean(fc.isPremium) || FULLY_PREMIUM_SUBJECT_IDS.has(subjectId ?? '');
  if (fc.diagramId) return { ...fc, isPremium };
  return {
    ...fc,
    isPremium,
    diagramId: getChapterIllustration(SUBJECT_BY_ID.get(subjectId ?? ''), fc.chapterId),
  };
});

/**
 * v80.16 — Deuxième temps de la vague lycée : les contenus associés à la demande.
 *
 * Les 100 000 chapitres de lycée sont présents dès le démarrage, mais leurs
 * cours, fiches, QCM et flashcards ne sont pas construits : mesuré, tout
 * charger coûtait +504 Mo de tas (1 018 → 1 522 Mo), ce que le plan de
 * démarrage v79 interdit. Ils sont donc construits **quand l’élève ouvre une
 * matière** (bibliothèque, détail de matière), puis conservés pour la session.
 *
 * Coût mesuré par matière : 400 cours + 400 fiches + 400 QCM + 400 flashcards
 * ≈ 1,5 Mo et une vingtaine de millisecondes.
 */
const LYCEE_COMPANIONS_READY = new Set<string>();

function lyceeCompanionsReady(subjectId: string): boolean {
  return LYCEE_COMPANIONS_READY.has(subjectId);
}

function premiumIfLevel(level: ClassLevelId | undefined, subjectId: string): boolean {
  return Boolean(level && isPremiumClassLevel(level)) || FULLY_PREMIUM_SUBJECT_IDS.has(subjectId);
}

function ensureLyceeCompanions(subjectId: string): number {
  if (LYCEE_COMPANIONS_READY.has(subjectId)) return 0;
  const plan = X80L_VAGUE.plans[subjectId];
  if (!plan) return 0;
  // Marqué avant la construction : un double appel ne duplique jamais le contenu.
  LYCEE_COMPANIONS_READY.add(subjectId);
  const bundle = buildLyceeCompanionsFor(plan);
  const subject = SUBJECT_BY_ID.get(subjectId);

  COURSES.push(
    ...bundle.courses.map((crs) => {
      const classLevel = crs.classLevel ?? getSubjectClassLevels(crs.subjectId)[0];
      return {
        ...crs,
        classLevel,
        isPremium: premiumIfLevel(classLevel, crs.subjectId),
        sections: crs.sections.map((section, index) =>
          index === 0
            ? { ...section, diagramId: section.diagramId ?? getChapterIllustration(subject, crs.chapterId) }
            : section
        ),
      } as (typeof COURSES)[number];
    })
  );
  FICHES.push(
    ...bundle.fiches.map((fiche) => {
      const classLevel = fiche.classLevel ?? getSubjectClassLevels(fiche.subjectId)[0];
      return { ...fiche, classLevel, isPremium: premiumIfLevel(classLevel, fiche.subjectId) } as (typeof FICHES)[number];
    })
  );
  QUESTIONS.push(
    ...bundle.questions.map((question) => {
      const classLevel = question.classLevel ?? getSubjectClassLevels(question.subjectId)[0];
      return { ...question, classLevel, isPremium: premiumIfLevel(classLevel, question.subjectId) } as (typeof QUESTIONS)[number];
    })
  );
  FLASHCARDS.push(
    ...bundle.flashcards.map((card) => ({
      ...card,
      isPremium: premiumIfLevel(CHAPTER_CLASS_MAP.get(card.chapterId), card.subjectId),
      diagramId: card.diagramId ?? getChapterIllustration(subject, card.chapterId),
    })) as (typeof FLASHCARDS)[number][]
  );
  ANNALES.push(
    ...bundle.annales.map((annale) => {
      const classLevel = annale.classLevel ?? getSubjectClassLevels(annale.subjectId)[0];
      return { ...annale, classLevel, isPremium: premiumIfLevel(classLevel, annale.subjectId) } as (typeof ANNALES)[number];
    })
  );
  return bundle.courses.length;
}

/**
 * v33.0 — Parcours de révision guidés : sept journées par matière
 * (diagnostic, fondations, cœur du programme, méthode, entraînement,
 * simulation d’examen, consolidation), adossées à de vrais chapitres,
 * fiches, QCM, flashcards et annales du catalogue hors ligne.
 */
const REVISION_PATHS = buildRevisionPaths(SUBJECTS, CHAPTERS, ANNALES);

/** v34.0 — parcours express de trois journées (J-3, J-2, J-1), un par matière. */
const REVISION_EXPRESS_PATHS = buildExpressRevisionPaths(SUBJECTS, CHAPTERS, ANNALES);

/**
 * v42.0 — Périmètre Réussite Plus mesuré sur le catalogue réel
 * (matières entièrement Premium + chapitres Premium dans les matières mixtes).
 */
const PREMIUM_SCOPE = {
  subjectCount: SUBJECTS.filter((s) => s.isPremium).length,
  chapterCount: CHAPTERS.filter((ch) => ch.isPremium).length,
  freeChapterCount: CHAPTERS.filter((ch) => !ch.isPremium).length,
  /** v80.23 — comptés seulement quand un écran les demande : une propriété
   * ordinaire aurait forcé la construction des cours au démarrage. */
  get courseCount() {
    return COURSES.filter((c) => c.isPremium).length;
  },
  ficheCount: FICHES.filter((f) => f.isPremium).length,
  questionCount: QUESTIONS.filter((q) => q.isPremium).length,
  annaleCount: ANNALES.filter((a) => a.isPremium).length,
  flashcardCount: FLASHCARDS.filter((fc) => fc.isPremium).length,
};

  return {
    SUBJECTS,
    FULLY_PREMIUM_SUBJECT_IDS,
    X19_EXTENSION,
    X19_COVERAGE,
    X20_EXTENSION,
    X20_COVERAGE,
    X21_EXTENSION,
    X21_COVERAGE,
    X23_EXTENSION,
    X23_COVERAGE,
    X24_NEW_SUBJECTS_EXTENSION,
    X24_EXTENSION,
    X25_NEW_SUBJECTS_EXTENSION,
    X25_EXTENSION,
    X26_NEW_SUBJECTS_EXTENSION,
    X26_EXTENSION,
    X27_NEW_SUBJECTS_EXTENSION,
    X27_EXTENSION,
    X31_NEW_SUBJECTS_EXTENSION,
    X36_NEW_SUBJECTS_EXTENSION,
    X51_LANGUAGES_EXTENSION,
    X65_LANGUAGES_EXTENSION,
    X762_NEW_SUBJECTS_EXTENSION,
    X29_EXTENSION,
    X30_EXTENSION,
    X32_EXTENSION,
    X37_EXTENSION,
    X40_EXTENSION,
    X44_EXTENSION,
    X47_EXTENSION,
    X764_EXTENSION,
    X80L_VAGUE,
    ensureLyceeCompanions,
    lyceeCompanionsReady,
    CHAPTERS,
    COURSES,
    FICHES,
    QUESTIONS,
    ANNALES,
    FLASHCARDS,
    REVISION_PATHS,
    REVISION_EXPRESS_PATHS,
    PREMIUM_SCOPE,
  };
}

/**
 * Compatibilité : l’application consomme encore le catalogue au chargement du
 * module. Ce build par défaut suit le périmètre courant (aucun par défaut), donc
 * le comportement est strictement inchangé — la fabrique est simplement là pour
 * la suite (chargement à la demande).
 */
export const {
  SUBJECTS,
  FULLY_PREMIUM_SUBJECT_IDS,
  X19_EXTENSION,
  X19_COVERAGE,
  X20_EXTENSION,
  X20_COVERAGE,
  X21_EXTENSION,
  X21_COVERAGE,
  X23_EXTENSION,
  X23_COVERAGE,
  X24_NEW_SUBJECTS_EXTENSION,
  X24_EXTENSION,
  X25_NEW_SUBJECTS_EXTENSION,
  X25_EXTENSION,
  X26_NEW_SUBJECTS_EXTENSION,
  X26_EXTENSION,
  X27_NEW_SUBJECTS_EXTENSION,
  X27_EXTENSION,
  X31_NEW_SUBJECTS_EXTENSION,
  X36_NEW_SUBJECTS_EXTENSION,
  X51_LANGUAGES_EXTENSION,
  X65_LANGUAGES_EXTENSION,
  X762_NEW_SUBJECTS_EXTENSION,
  X29_EXTENSION,
  X30_EXTENSION,
  X32_EXTENSION,
  X37_EXTENSION,
  X40_EXTENSION,
  X44_EXTENSION,
  X47_EXTENSION,
  X764_EXTENSION,
  X80L_VAGUE,
  ensureLyceeCompanions,
  lyceeCompanionsReady,
  CHAPTERS,
  COURSES,
  FICHES,
  QUESTIONS,
  ANNALES,
  FLASHCARDS,
  REVISION_PATHS,
  REVISION_EXPRESS_PATHS,
  PREMIUM_SCOPE,
} = buildCatalogue();
