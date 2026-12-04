import { Subject } from '../types';

/**
 * v51.0 — Catalogue des langues vivantes à apprendre.
 *
 * Vingt-deux langues sont proposées comme matières à part entière : dix déjà
 * présentes au catalogue (anglais, espagnol, allemand, arabe, portugais,
 * chinois, italien, russe, swahili, haoussa) et douze nouvelles matières
 * créées en v51.0 (japonais, coréen, turc, hindi, néerlandais, yoruba,
 * bambara, peul, tamazight, zoulou, vietnamien, amharique).
 *
 * Aucune dépendance réseau : ce module ne sert qu’à l’affichage et au filtrage.
 */
export interface LanguageInfo {
  subjectId: string;
  /** Nom court affiché sur les puces de filtre. */
  label: string;
  nativeName: string;
  flag: string;
  /** Écriture ou particularité majeure, affichée en info-bulle. */
  script: string;
  /** Référence d’examen international ou régional. */
  reference: string;
  /** Langue ajoutée en v51.0 (vraie nouvelle matière). */
  isNew: boolean;
}

export const LANGUAGE_CATALOG: LanguageInfo[] = [
  {
    subjectId: 'anglais',
    label: 'Anglais',
    nativeName: 'English',
    flag: '🇬🇧',
    script: 'alphabet latin',
    reference: 'TOEFL / IELTS',
    isNew: false,
  },
  {
    subjectId: 'espagnol',
    label: 'Espagnol',
    nativeName: 'Español',
    flag: '🇪🇸',
    script: 'alphabet latin',
    reference: 'DELE A1 → B2',
    isNew: false,
  },
  {
    subjectId: 'allemand',
    label: 'Allemand',
    nativeName: 'Deutsch',
    flag: '🇩🇪',
    script: 'alphabet latin',
    reference: 'Goethe A1 → B2',
    isNew: false,
  },
  {
    subjectId: 'arabe',
    label: 'Arabe',
    nativeName: 'العربية',
    flag: '🇸🇦',
    script: 'alphabet arabe',
    reference: 'ALPT / concours diplomatie',
    isNew: false,
  },
  {
    subjectId: 'portugais_lusophone',
    label: 'Portugais',
    nativeName: 'Português',
    flag: '🇵🇹',
    script: 'alphabet latin',
    reference: 'CAPLE / PALOP',
    isNew: false,
  },
  {
    subjectId: 'chinois_mandarin',
    label: 'Chinois',
    nativeName: '中文',
    flag: '🇨🇳',
    script: 'sinogrammes + pinyin',
    reference: 'HSK 1 → 4',
    isNew: false,
  },
  {
    subjectId: 'italien_lv2',
    label: 'Italien',
    nativeName: 'Italiano',
    flag: '🇮🇹',
    script: 'alphabet latin',
    reference: 'CILS / PLIDA',
    isNew: false,
  },
  {
    subjectId: 'russe_langue',
    label: 'Russe',
    nativeName: 'Русский',
    flag: '🇷🇺',
    script: 'alphabet cyrillique',
    reference: 'TORFL A1 → B1',
    isNew: false,
  },
  {
    subjectId: 'swahili_langue',
    label: 'Swahili',
    nativeName: 'Kiswahili',
    flag: '🇰🇪',
    script: 'alphabet latin',
    reference: 'Certificate of Swahili',
    isNew: false,
  },
  {
    subjectId: 'haoussa_langue',
    label: 'Haoussa',
    nativeName: 'Harshen Hausa',
    flag: '🇳🇪',
    script: 'alphabet latin (boko) + ajami',
    reference: 'Certificat de langues nationales',
    isNew: false,
  },
  {
    subjectId: 'lang_japonais',
    label: 'Japonais',
    nativeName: '日本語',
    flag: '🇯🇵',
    script: 'kanji + kana',
    reference: 'JLPT N5 → N3',
    isNew: true,
  },
  {
    subjectId: 'lang_coreen',
    label: 'Coréen',
    nativeName: '한국어',
    flag: '🇰🇷',
    script: 'hangul',
    reference: 'TOPIK I → II',
    isNew: true,
  },
  {
    subjectId: 'lang_turc',
    label: 'Turc',
    nativeName: 'Türkçe',
    flag: '🇹🇷',
    script: 'alphabet latin',
    reference: 'TYS / YDS',
    isNew: true,
  },
  {
    subjectId: 'lang_hindi',
    label: 'Hindi',
    nativeName: 'हिन्दी',
    flag: '🇮🇳',
    script: 'devanagari',
    reference: 'Hindi Ratna',
    isNew: true,
  },
  {
    subjectId: 'lang_neerlandais',
    label: 'Néerlandais',
    nativeName: 'Nederlands',
    flag: '🇳🇱',
    script: 'alphabet latin',
    reference: 'NT2-I / NT2-II',
    isNew: true,
  },
  {
    subjectId: 'lang_yoruba',
    label: 'Yoruba',
    nativeName: 'Yorùbá',
    flag: '🇳🇬',
    script: 'latin + diacritiques',
    reference: 'Certificat de langues africaines',
    isNew: true,
  },
  {
    subjectId: 'lang_bambara',
    label: 'Bambara',
    nativeName: 'Bamanankan',
    flag: '🇲🇱',
    script: 'alphabet latin',
    reference: 'Certificat de langues nationales',
    isNew: true,
  },
  {
    subjectId: 'lang_peul',
    label: 'Peul',
    nativeName: 'Fulfulde',
    flag: '🇬🇳',
    script: 'latin (ɓ, ɗ, ƴ)',
    reference: 'Certificat de langues nationales',
    isNew: true,
  },
  {
    subjectId: 'lang_tamazight',
    label: 'Tamazight',
    nativeName: 'ⵜⴰⵎⴰⵣⵉⵖⵜ',
    flag: '🇩🇿',
    script: 'tifinagh / latin',
    reference: 'Certificat de langue amazighe',
    isNew: true,
  },
  {
    subjectId: 'lang_zoulou',
    label: 'Zoulou',
    nativeName: 'isiZulu',
    flag: '🇿🇦',
    script: 'alphabet latin + clics',
    reference: 'Certificat de langues africaines',
    isNew: true,
  },
  {
    subjectId: 'lang_vietnamien',
    label: 'Vietnamien',
    nativeName: 'Tiếng Việt',
    flag: '🇻🇳',
    script: 'chữ quốc ngữ (6 tons)',
    reference: 'VSL A1 → B1',
    isNew: true,
  },
  {
    subjectId: 'lang_amharique',
    label: 'Amharique',
    nativeName: 'አማርኛ',
    flag: '🇪🇹',
    script: 'ge’ez (fidäl)',
    reference: 'Certificat de langue éthiopienne',
    isNew: true,
  },
];

export const LANGUAGE_SUBJECT_IDS: string[] = LANGUAGE_CATALOG.map((l) => l.subjectId);

const LANGUAGE_ID_SET = new Set(LANGUAGE_SUBJECT_IDS);

/** Nombre de langues proposées comme matières (22). */
export const LANGUAGE_SUBJECT_COUNT = LANGUAGE_CATALOG.length;

/** Nombre de langues créées en v51.0 (12). */
export const NEW_LANGUAGE_COUNT = LANGUAGE_CATALOG.filter((l) => l.isNew).length;

export function isLanguageSubject(subjectId?: string | null): boolean {
  return Boolean(subjectId && LANGUAGE_ID_SET.has(subjectId));
}

export function getLanguageInfo(subjectId?: string | null): LanguageInfo | undefined {
  if (!subjectId) return undefined;
  return LANGUAGE_CATALOG.find((l) => l.subjectId === subjectId);
}

/** Puces de filtre pour la bibliothèque, limitées aux matières réellement présentes. */
export function buildLanguageFilters(subjects: Subject[]): LanguageInfo[] {
  const ids = new Set(subjects.map((s) => s.id));
  return LANGUAGE_CATALOG.filter((l) => ids.has(l.subjectId));
}

/** Total des chapitres de langues disponibles dans une liste de matières. */
export function countLanguageSubjects(subjects: Subject[]): number {
  return subjects.filter((s) => isLanguageSubject(s.id)).length;
}
