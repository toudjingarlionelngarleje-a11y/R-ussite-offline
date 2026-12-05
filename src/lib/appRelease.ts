/**
 * v66.0 — Version des **données** de l’application, pour proposer une mise à
 * jour dès que le catalogue change.
 *
 * Le problème concret : l’APK et la PWA embarquent la totalité des cours. Un
 * élève qui a installé l’application en v65.0 garde donc **son** catalogue,
 * même quand 28 nouvelles langues sont publiées. Sans signal, il ne peut pas
 * savoir qu’une version plus riche existe.
 *
 * La réponse : un petit fichier `app-release.json`, publié avec le site et
 * embarqué dans l’application. Il décrit la version courante et les volumes
 * réels du catalogue. L’application compare **son** fichier (embarqué) au
 * fichier **publié** ; si le fichier publié est plus récent — ou si les volumes
 * diffèrent — elle propose la mise à jour, en indiquant précisément ce qui
 * change (« +28 matières », « +14 560 chapitres »…).
 *
 * Toutes les fonctions de ce module sont pures : les tests peuvent comparer
 * deux versions sans réseau ni navigateur.
 */

/** Volumes du catalogue, tels qu’ils sont réellement livrés. */
export interface ReleaseCounts {
  subjects: number;
  chapters: number;
  courses: number;
  fiches: number;
  questions: number;
  flashcards: number;
  annales: number;
  exams: number;
  languages: number;
}

/** Fichier d’installation décrit par la version publiée. */
export interface ReleaseApk {
  version: string;
  versionCode: number;
  bytes: number;
  sha256: string;
  /** Chemin stable servi par le site (`/get/reussite-offline.apk`). */
  path: string;
  /** Fichier versionné (`/downloads/reussite-offline-66.apk`). */
  versionedPath: string;
}

/** Manifeste de version : ce que l’application compare. */
export interface AppRelease {
  releaseId: string;
  version: string;
  code: number;
  releasedAt: string;
  counts: ReleaseCounts;
  highlights: string[];
  apk: ReleaseApk;
}

export type ReleaseChangeKey = keyof ReleaseCounts;

export interface ReleaseChange {
  key: ReleaseChangeKey;
  label: string;
  from: number;
  to: number;
  delta: number;
  /** « +28 matières », « −120 chapitres ». */
  deltaLabel: string;
}

export type ReleaseStatus = 'unknown' | 'current' | 'available' | 'ahead';

export interface ReleaseComparison {
  status: ReleaseStatus;
  /** `new-version` : la version publiée est plus récente ; `data-changed` :
   *  même version mais volumes différents (données republiées). */
  reason: 'new-version' | 'data-changed' | 'same' | 'ahead' | 'unknown';
  changes: ReleaseChange[];
  /** « +28 matières · +14 560 chapitres » */
  summary: string;
}

/** Adresse du manifeste embarqué/publié, servie par le site et l’APK. */
export const APP_RELEASE_PATH = '/app-release.json';

/** Origine publique du site : l’APK la joint pour connaître la dernière version. */
export const APP_RELEASE_SITE_ORIGIN = 'https://reussite-offline.vercel.app';

/** Miroir indépendant de Vercel (branche `main` de jsDelivr). */
export const APP_RELEASE_MIRROR_URL =
  'https://cdn.jsdelivr.net/gh/toudjingarlionelngarleje-a11y/R-ussite-offline@main/public/app-release.json';

/** Clé de stockage local : version ignorée + report de la proposition. */
export const UPDATE_STATE_KEY = 'reussite-offline-update-state-v1';

/** Durée du report « Plus tard » : 24 h. */
export const UPDATE_SNOOZE_MS = 24 * 60 * 60 * 1000;

/** Ordre d’affichage des changements : ce que l’élève voit en premier. */
const CHANGE_LABELS: { key: ReleaseChangeKey; label: string; singular: string }[] = [
  { key: 'subjects', label: 'matières', singular: 'matière' },
  { key: 'languages', label: 'langues', singular: 'langue' },
  { key: 'chapters', label: 'chapitres', singular: 'chapitre' },
  { key: 'courses', label: 'cours', singular: 'cours' },
  { key: 'fiches', label: 'fiches', singular: 'fiche' },
  { key: 'questions', label: 'QCM', singular: 'QCM' },
  { key: 'flashcards', label: 'flashcards', singular: 'flashcard' },
  { key: 'annales', label: 'annales', singular: 'annale' },
  { key: 'exams', label: 'examens', singular: 'examen' },
];

const COUNT_KEYS: ReleaseChangeKey[] = CHANGE_LABELS.map((entry) => entry.key);

/** « 124 800 » — séparateur de milliers simple (espace), stable en test. */
export function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readNumber(source: Record<string, unknown>, key: string): number | null {
  const value = source[key];
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function readString(source: Record<string, unknown>, key: string): string | null {
  const value = source[key];
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

/**
 * Lit un manifeste de version, même partiel : un fichier incomplet ne doit pas
 * casser l’application, il devient simplement « inconnu ».
 */
export function parseAppRelease(input: unknown): AppRelease | null {
  if (!isRecord(input)) return null;
  const releaseId = readString(input, 'releaseId') ?? readString(input, 'version');
  const version = readString(input, 'version') ?? releaseId;
  if (!releaseId || !version) return null;

  const rawCounts = isRecord(input.counts) ? input.counts : input;
  const counts = {} as ReleaseCounts;
  for (const key of COUNT_KEYS) {
    const value = readNumber(rawCounts, key);
    if (value === null) return null;
    counts[key] = Math.round(value);
  }

  const codeCandidate = readNumber(input, 'code');
  const code = codeCandidate !== null ? Math.round(codeCandidate) : versionToCode(version);

  const apkSource = isRecord(input.apk) ? input.apk : {};
  const apkVersion = readString(apkSource, 'version') ?? version;
  const apkBytes = readNumber(apkSource, 'bytes') ?? 0;
  const apkCode = readNumber(apkSource, 'versionCode') ?? code;

  const highlights = Array.isArray(input.highlights)
    ? input.highlights.filter((item): item is string => typeof item === 'string' && item.trim() !== '')
    : [];

  return {
    releaseId,
    version,
    code,
    releasedAt: readString(input, 'releasedAt') ?? '',
    counts,
    highlights,
    apk: {
      version: apkVersion,
      versionCode: Math.round(apkCode),
      bytes: Math.max(0, Math.round(apkBytes)),
      sha256: readString(apkSource, 'sha256') ?? '',
      path: readString(apkSource, 'path') ?? '/get/reussite-offline.apk',
      versionedPath: readString(apkSource, 'versionedPath') ?? `/downloads/reussite-offline-${Math.round(apkCode)}.apk`,
    },
  };
}

/** « v66.0 » → 66, « 66.0 » → 66 ; 0 si illisible. */
export function versionToCode(version: string | null | undefined): number {
  const match = String(version ?? '').match(/(\d+)/);
  return match ? Number(match[1]) : 0;
}

/** Empreinte des volumes : change dès qu’une seule donnée est ajoutée. */
export function releaseFingerprint(release: AppRelease | null | undefined): string {
  if (!release) return '';
  return COUNT_KEYS.map((key) => `${key}:${release.counts[key]}`).join('|');
}

/** Liste des volumes qui changent entre deux versions (dans l’ordre d’affichage). */
export function diffReleases(local: AppRelease | null, remote: AppRelease | null): ReleaseChange[] {
  if (!local || !remote) return [];
  const changes: ReleaseChange[] = [];
  for (const entry of CHANGE_LABELS) {
    const from = local.counts[entry.key];
    const to = remote.counts[entry.key];
    if (from === to) continue;
    const delta = to - from;
    changes.push({
      key: entry.key,
      label: entry.label,
      from,
      to,
      delta,
      deltaLabel: `${delta > 0 ? '+' : '−'}${formatCount(Math.abs(delta))} ${
        Math.abs(delta) === 1 ? entry.singular : entry.label
      }`,
    });
  }
  return changes;
}

/** « +28 matières · +14 560 chapitres » */
export function summarizeChanges(changes: ReleaseChange[], max = 3): string {
  if (!changes.length) return '';
  return changes
    .slice(0, max)
    .map((change) => change.deltaLabel)
    .join(' · ');
}

/**
 * La version publiée est-elle plus récente que celle de l’application ?
 *
 * • code publié supérieur → `available` (nouvelle version) ;
 * • même code mais volumes différents → `available` (les données ont changé) ;
 * • même code et mêmes volumes → `current` ;
 * • code publié inférieur → `ahead` (l’application est en avance : rien à faire).
 */
export function compareReleases(local: AppRelease | null, remote: AppRelease | null): ReleaseComparison {
  if (!local || !remote) {
    return { status: 'unknown', reason: 'unknown', changes: [], summary: '' };
  }
  const changes = diffReleases(local, remote);
  if (remote.code > local.code) {
    return { status: 'available', reason: 'new-version', changes, summary: summarizeChanges(changes) };
  }
  if (remote.code === local.code) {
    if (releaseFingerprint(local) !== releaseFingerprint(remote)) {
      return { status: 'available', reason: 'data-changed', changes, summary: summarizeChanges(changes) };
    }
    return { status: 'current', reason: 'same', changes: [], summary: '' };
  }
  return { status: 'ahead', reason: 'ahead', changes: [], summary: '' };
}

/* ——— Mémorisation du choix de l’élève (localStorage) ————————————————— */

export interface StoredUpdateState {
  /** Version pour laquelle l’élève a dit « ne plus me proposer ». */
  acknowledgedFor?: string;
  /** Date (ms) jusqu’à laquelle la proposition est reportée. */
  snoozedUntil?: number;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readUpdateState(storage: StorageLike | null = defaultStorage()): StoredUpdateState {
  if (!storage) return {};
  try {
    const raw = storage.getItem(UPDATE_STATE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed)) return {};
    const acknowledgedFor = typeof parsed.acknowledgedFor === 'string' ? parsed.acknowledgedFor : undefined;
    const snoozedUntil = typeof parsed.snoozedUntil === 'number' ? parsed.snoozedUntil : undefined;
    return { acknowledgedFor, snoozedUntil };
  } catch {
    return {};
  }
}

export function writeUpdateState(state: StoredUpdateState, storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(UPDATE_STATE_KEY, JSON.stringify(state));
  } catch {
    /* stockage plein ou refusé : la proposition reviendra, sans bloquer l’app */
  }
}

/** Reporte la proposition de 24 h (« Plus tard »). */
export function snoozeRelease(
  release: AppRelease,
  now = Date.now(),
  storage: StorageLike | null = defaultStorage()
): StoredUpdateState {
  const previous = readUpdateState(storage);
  const state: StoredUpdateState = { ...previous, snoozedUntil: now + UPDATE_SNOOZE_MS };
  writeUpdateState(state, storage);
  return state;
}

/** Ne plus proposer cette version précise (« Ne plus me proposer »). */
export function acknowledgeRelease(
  release: AppRelease,
  storage: StorageLike | null = defaultStorage()
): StoredUpdateState {
  const previous = readUpdateState(storage);
  const state: StoredUpdateState = { ...previous, acknowledgedFor: release.releaseId, snoozedUntil: undefined };
  writeUpdateState(state, storage);
  return state;
}

export function clearUpdateDismissal(storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(UPDATE_STATE_KEY, JSON.stringify({}));
  } catch {
    /* sans effet : au pire la proposition reste reportée */
  }
}

/**
 * Faut-il montrer la proposition maintenant ?
 * `false` si l’élève a dit « ne plus me proposer » pour cette version, ou s’il
 * a choisi « Plus tard » il y a moins de 24 h.
 */
export function shouldPromptUpdate(
  comparison: ReleaseComparison,
  remote: AppRelease | null,
  state: StoredUpdateState,
  now = Date.now()
): boolean {
  if (comparison.status !== 'available' || !remote) return false;
  if (state.acknowledgedFor === remote.releaseId) return false;
  if (state.snoozedUntil && state.snoozedUntil > now) return false;
  return true;
}

/** Adresses consultées dans l’ordre pour connaître la dernière version. */
export interface ReleaseSource {
  id: 'site' | 'mirror';
  label: string;
  url: string;
}

export function resolveReleaseSources(options?: {
  origin?: string | null;
  siteOrigin?: string;
  mirrorUrl?: string;
  localBundle?: boolean;
}): ReleaseSource[] {
  const rawOrigin = options?.origin ?? (typeof window !== 'undefined' ? window.location?.origin : '') ?? '';
  const origin = rawOrigin && rawOrigin !== 'null' ? rawOrigin.replace(/\/+$/, '') : '';
  const siteOrigin = (options?.siteOrigin ?? APP_RELEASE_SITE_ORIGIN).replace(/\/+$/, '');
  // Dans l’APK, l’origine locale ne contient que la version embarquée : la
  // version publiée est celle du site. Sur le web, l’origine EST le site.
  const siteBase = options?.localBundle ? siteOrigin : origin || siteOrigin;
  return [
    { id: 'site', label: 'Site officiel', url: `${siteBase}${APP_RELEASE_PATH}` },
    { id: 'mirror', label: 'Miroir GitHub (jsDelivr)', url: options?.mirrorUrl ?? APP_RELEASE_MIRROR_URL },
  ];
}
