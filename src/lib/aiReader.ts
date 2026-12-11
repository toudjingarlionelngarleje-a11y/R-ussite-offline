/**
 * v76.5 — **Mode de lecture par l’IA**.
 *
 * L’IA de l’application lit à voix haute le **cours** et les **exercices**
 * (énoncé, consignes, indice, corrigé au choix) sur un rythme de phrases
 * courtes, avec pause, reprise, vitesse réglable et progression visible.
 *
 * Principes :
 *  • **autorisation explicite d’abord** — aucune lecture n’a lieu avant que
 *    l’élève n’ait accepté (`AI_READER_CONSENT_KEY`) ; l’autorisation est
 *    horodatée, versionnée, révocable à tout moment ;
 *  • **100 % sur l’appareil** — la synthèse est confiée au moteur vocal du
 *    téléphone (`ReussiteTts` dans l’APK) ou à la voix du navigateur
 *    (`speechSynthesis`) ; aucun texte du cours ne part vers un serveur ;
 *  • **hors ligne** — la file de lecture est calculée localement, de façon
 *    déterministe, sans réseau ;
 *  • **aucune injection HTML** — le texte est uniquement transformé et
 *    prononcé, jamais interprété.
 */

export const AI_READER_CONSENT_KEY = 'reussite_ai_reader_consent_v1';
export const AI_READER_CONSENT_VERSION = '2026-11-22';

export type AiReaderBackendId = 'native' | 'web' | 'none';

export interface AiReaderBackendInfo {
  id: AiReaderBackendId;
  label: string;
  detail: string;
  /** Vrai si une voix est réellement disponible pour lire le cours. */
  canRead: boolean;
}

export type AiReaderConsentSource = 'reader' | 'settings';

export interface AiReaderConsentRecord {
  version: string;
  grantedAt: string;
  backend: AiReaderBackendId;
  source: AiReaderConsentSource;
}

interface NativeTtsBridge {
  ttsStatus?: () => string;
  speak?: (text: string, rate: number, id: string) => boolean;
  stopSpeaking?: () => void;
  /** Vrai tant que le moteur vocal prononce réellement quelque chose. */
  isSpeaking?: () => boolean;
}

interface NativeTtsEvent {
  event?: string;
  id?: string;
}

type AiReaderWindow = Window & {
  ReussiteTts?: NativeTtsBridge;
  __reussiteTtsEvent?: (event: NativeTtsEvent) => void;
};

function readerWindow(): AiReaderWindow | null {
  return typeof window === 'undefined' ? null : (window as AiReaderWindow);
}

/* ————————————————————————— Autorisation préalable ————————————————————— */

function readJson(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function isConsentRecord(value: unknown): value is AiReaderConsentRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<AiReaderConsentRecord>;
  return (
    record.version === AI_READER_CONSENT_VERSION &&
    typeof record.grantedAt === 'string' &&
    (record.backend === 'native' || record.backend === 'web') &&
    (record.source === 'reader' || record.source === 'settings')
  );
}

/** Autorisation accordée par l’élève, ou `null` s’il n’a jamais accepté. */
export function readAiReaderConsent(): AiReaderConsentRecord | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const parsed = readJson(localStorage.getItem(AI_READER_CONSENT_KEY));
    return isConsentRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function hasAiReaderConsent(): boolean {
  return readAiReaderConsent() !== null;
}

/** Accorde l’autorisation de lecture par l’IA (action explicite de l’élève). */
export function grantAiReaderConsent(
  source: AiReaderConsentSource,
  backend: AiReaderBackendId = detectAiReaderBackend().id
): AiReaderConsentRecord {
  const record: AiReaderConsentRecord = {
    version: AI_READER_CONSENT_VERSION,
    grantedAt: new Date().toISOString(),
    backend: backend === 'none' ? 'web' : backend,
    source,
  };
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(AI_READER_CONSENT_KEY, JSON.stringify(record));
    } catch {
      // Quota plein : la lecture reste possible pour la session en cours.
    }
  }
  return record;
}

/** Retire l’autorisation : la lecture s’arrête et redemandera un accord. */
export function revokeAiReaderConsent(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(AI_READER_CONSENT_KEY);
  } catch {
    // Rien à faire : l’absence d’enregistrement vaut refus.
  }
}

/* ————————————————————————— Moteur vocal disponible ——————————————— */

export function detectAiReaderBackend(): AiReaderBackendInfo {
  const win = readerWindow();
  if (!win) {
    return {
      id: 'none',
      label: 'Lecture indisponible',
      detail: 'Aucun moteur vocal détecté dans cet environnement.',
      canRead: false,
    };
  }

  const bridge = win.ReussiteTts;
  if (bridge && typeof bridge.speak === 'function') {
    let status = 'ready';
    try {
      status = typeof bridge.ttsStatus === 'function' ? String(bridge.ttsStatus()) : 'ready';
    } catch {
      status = 'ready';
    }
    if (status === 'missing') {
      return {
        id: 'none',
        label: 'Voix non installée',
        detail:
          'Ce téléphone n’a pas de moteur de synthèse vocale. Installe « Synthèse vocale Google » puis reviens : la lecture fonctionnera hors ligne.',
        canRead: false,
      };
    }
    if (status === 'missing-language') {
      return {
        id: 'native',
        label: 'Voix française à télécharger',
        detail:
          'Le moteur vocal est présent mais la voix française manque. Dans Android : Paramètres → Système → Langues → Synthèse vocale → installer le français.',
        canRead: false,
      };
    }
    return {
      id: 'native',
      label: status === 'initializing' ? 'Voix de l’IA (préparation)' : 'Voix de l’IA de l’application',
      detail:
        'La voix est fournie par le moteur vocal du téléphone : le cours est lu sur l’appareil, sans réseau et sans envoi de texte.',
      canRead: true,
    };
  }

  if ('speechSynthesis' in win && typeof win.speechSynthesis?.speak === 'function') {
    return {
      id: 'web',
      label: 'Voix de l’IA (navigateur)',
      detail:
        'La voix est fournie par le navigateur ou le système : le cours est lu sur l’appareil, sans envoi de texte.',
      canRead: true,
    };
  }

  return {
    id: 'none',
    label: 'Lecture indisponible',
    detail:
      'Ce navigateur ne fournit pas de voix. Ouvre l’application Android (APK) ou un navigateur récent pour activer la lecture.',
    canRead: false,
  };
}

/* ————————————————————————— Préparation du texte ———————————————— */

/** Symboles et notations rendus en mots, pour une lecture naturelle. */
const SPEECH_REPLACEMENTS: { pattern: RegExp; replacement: string }[] = [
  { pattern: /\*\*|__|\x60|~~/g, replacement: ' ' },
  { pattern: /^#{1,6}\s*/gm, replacement: '' },
  { pattern: /\|/g, replacement: ' ' },
  { pattern: /→|➜|➡|⇒/g, replacement: ' vers ' },
  { pattern: /←|⇐/g, replacement: ' depuis ' },
  { pattern: /[×✕]/g, replacement: ' fois ' },
  { pattern: /÷/g, replacement: ' divisé par ' },
  { pattern: /±/g, replacement: ' plus ou moins ' },
  { pattern: /≈/g, replacement: ' environ ' },
  { pattern: /≤/g, replacement: ' inférieur ou égal à ' },
  { pattern: /≥/g, replacement: ' supérieur ou égal à ' },
  { pattern: /≠/g, replacement: ' différent de ' },
  { pattern: /∞/g, replacement: ' infini ' },
  { pattern: /°/g, replacement: ' degrés ' },
  { pattern: /%/g, replacement: ' pour cent ' },
  { pattern: /€/g, replacement: ' euros ' },
  { pattern: /FCFA|F CFA/g, replacement: ' francs CFA ' },
  { pattern: /²/g, replacement: ' au carré ' },
  { pattern: /³/g, replacement: ' au cube ' },
  { pattern: /⁻¹/g, replacement: ' puissance moins un ' },
  { pattern: /√/g, replacement: ' racine carrée de ' },
  { pattern: /[•▪◦·]/g, replacement: ' ' },
  { pattern: /[_]+/g, replacement: ' ' },
  { pattern: /\s*=\s*/g, replacement: ' égale ' },
];

/**
 * Rend un texte lisible à voix haute : notation mathématique épelée, Markdown
 * retiré, espaces normalisés. Aucun HTML n’est interprété (simple texte).
 */
export function normalizeForSpeech(input: string): string {
  let text = String(input ?? '');
  if (!text) return '';
  text = text.replace(/\r/g, '\n');
  // Seules les vraies balises sont retirées : « a<b<c » reste une inégalité.
  text = text.replace(/<\/?[a-zA-Z][^>]*>/g, ' ');
  for (const { pattern, replacement } of SPEECH_REPLACEMENTS) {
    text = text.replace(pattern, replacement);
  }
  text = text.replace(/[ \t]+/g, ' ');
  text = text.replace(/\n+/g, '. ');
  text = text.replace(/\s+([.,;:!?])/g, '$1');
  text = text.replace(/([.!?])\s*\./g, '$1');
  text = text.replace(/\.{2,}/g, '.');
  return text.replace(/\s+/g, ' ').trim();
}

const SENTENCE_SPLIT = /(?<=[.!?…])\s+/;

/**
 * Découpe un texte en phrases courtes (jamais plus de `maxLength` caractères),
 * pour que la voix respire et que la pause reprenne au bon endroit.
 */
export function splitIntoSentences(input: string, maxLength = 180): string[] {
  const text = String(input ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return [];
  const limit = Math.max(60, Math.floor(maxLength));
  const sentences = text.split(SENTENCE_SPLIT);
  const chunks: string[] = [];

  const pushChunk = (chunk: string) => {
    const clean = chunk.trim();
    if (clean) chunks.push(clean);
  };

  for (const sentence of sentences) {
    if (sentence.length <= limit) {
      pushChunk(sentence);
      continue;
    }
    let rest = sentence.trim();
    while (rest.length > limit) {
      const window = rest.slice(0, limit);
      let cut = Math.max(
        window.lastIndexOf('; '),
        window.lastIndexOf(': '),
        window.lastIndexOf(', '),
        window.lastIndexOf(' ')
      );
      if (cut < Math.floor(limit * 0.4)) cut = window.lastIndexOf(' ');
      if (cut <= 0) cut = limit - 1;
      pushChunk(rest.slice(0, cut + 1));
      rest = rest.slice(cut + 1).trim();
    }
    pushChunk(rest);
  }

  // Les fragments trop courts (« 1. », « Point clé. ») sont collés à leur
  // voisin : la voix garde un débit naturel et ne saccade pas.
  const merged: string[] = [];
  for (const chunk of chunks) {
    const previous = merged[merged.length - 1];
    if (
      previous &&
      (previous.length < 30 || chunk.length < 30) &&
      previous.length + chunk.length + 1 <= limit
    ) {
      merged[merged.length - 1] = `${previous} ${chunk}`;
    } else {
      merged.push(chunk);
    }
  }
  return merged;
}

/* ————————————————————————— Script de lecture ————————————————————— */

export type AiReaderScope = 'course' | 'exercises' | 'all';

export type AiReaderSegmentKind =
  | 'intro'
  | 'objectives'
  | 'section'
  | 'formula'
  | 'case'
  | 'exercise'
  | 'solution'
  | 'recap';

export interface ReadingSegment {
  id: string;
  kind: AiReaderSegmentKind;
  label: string;
  text: string;
}

export interface ReadingScript {
  courseTitle: string;
  scope: AiReaderScope;
  segments: ReadingSegment[];
  characters: number;
  estimatedSeconds: number;
  includesSolutions: boolean;
}

export interface AiReaderSectionInput {
  heading: string;
  content: string;
  deepExplanation: string;
  keyTakeaway: string;
  formula?: string;
}

export interface AiReaderExerciseInput {
  number: number;
  title: string;
  prompt: string;
  tasks: string[];
  hint?: string;
  solutionSteps?: string[];
  modelAnswer?: string;
}

export interface AiReaderCaseStudyInput {
  title: string;
  scenario: string;
  givenData: string[];
  methodChoice: string;
  steps: { stepTitle: string; detail: string }[];
  finalAnswer: string;
  verificationCheck: string;
}

export interface AiReaderCourseInput {
  courseTitle: string;
  subjectName: string;
  classLabel: string;
  objectives: string[];
  sections: AiReaderSectionInput[];
  caseStudy?: AiReaderCaseStudyInput;
  exercises: AiReaderExerciseInput[];
  recap: string[];
}

export interface AiReaderScriptOptions {
  scope: AiReaderScope;
  includeSolutions?: boolean;
}

/** Durée approximative de lecture (≈ 14 caractères par seconde à vitesse 1). */
export function estimateReadingSeconds(characters: number, rate = 1): number {
  const speed = Math.min(2, Math.max(0.5, rate));
  return Math.max(1, Math.round(characters / (14 * speed)));
}

function humanDuration(seconds: number): string {
  const total = Math.max(1, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  if (minutes <= 0) return `${rest} s`;
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`;
}

export function describeReadingDuration(script: ReadingScript, rate = 1): string {
  return humanDuration(estimateReadingSeconds(script.characters, rate));
}

function clean(value: string | undefined): string {
  return normalizeForSpeech(value ?? '');
}

function joinParts(parts: (string | undefined)[]): string {
  return parts
    .map((part) => clean(part))
    .filter(Boolean)
    .join(' ');
}

/**
 * Construit la **file de lecture** : le cours seul, les exercices seuls, ou
 * les deux, avec les corrigés uniquement si l’élève le demande.
 */
export function buildAiReaderScript(
  input: AiReaderCourseInput,
  options: AiReaderScriptOptions
): ReadingScript {
  const scope = options.scope;
  const includeSolutions = Boolean(options.includeSolutions) && scope !== 'course';
  const segments: ReadingSegment[] = [];
  const sections = input.sections ?? [];
  const exercises = input.exercises ?? [];

  segments.push({
    id: 'intro',
    kind: 'intro',
    label: 'Présentation',
    text: joinParts([
      `Lecture par l’IA. ${input.subjectName}, niveau ${input.classLabel}.`,
      input.courseTitle,
      scope === 'exercises'
        ? 'Nous lisons maintenant les exercices.'
        : scope === 'all'
          ? 'Nous lisons le cours puis les exercices.'
          : 'Nous lisons le cours.',
    ]),
  });

  if (scope !== 'exercises' && input.objectives.length > 0) {
    segments.push({
      id: 'objectives',
      kind: 'objectives',
      label: 'Objectifs d’apprentissage',
      text: joinParts([
        'Objectifs d’apprentissage.',
        input.objectives.map((objective, index) => `${index + 1}. ${clean(objective)}`).join(' '),
      ]),
    });
  }

  if (scope !== 'exercises') {
    sections.forEach((section, index) => {
      const label = `Section ${index + 1}/${sections.length} — ${clean(section.heading)}`;
      segments.push({
        id: `section-${index + 1}`,
        kind: 'section',
        label,
        text: joinParts([
          `Section ${index + 1} sur ${sections.length}. ${section.heading}.`,
          section.content,
          section.deepExplanation,
          section.keyTakeaway ? `Point clé. ${section.keyTakeaway}.` : '',
        ]),
      });
      if (section.formula && section.formula.trim()) {
        segments.push({
          id: `formula-${index + 1}`,
          kind: 'formula',
          label: `Formule — ${clean(section.heading)}`,
          text: joinParts(['Formule à retenir.', section.formula]),
        });
      }
    });

    if (input.caseStudy) {
      const caseStudy = input.caseStudy;
      segments.push({
        id: 'case',
        kind: 'case',
        label: 'Cas concret corrigé',
        text: joinParts([
          'Cas concret corrigé.',
          caseStudy.title,
          caseStudy.scenario,
          caseStudy.givenData.length > 0 ? `Données. ${caseStudy.givenData.join('. ')}.` : '',
          caseStudy.methodChoice,
          caseStudy.steps
            .map((step, index) => `Étape ${index + 1}. ${step.stepTitle}. ${step.detail}.`)
            .join(' '),
          `Réponse finale. ${caseStudy.finalAnswer}.`,
          `Vérification. ${caseStudy.verificationCheck}.`,
        ]),
      });
    }

    if (input.recap.length > 0) {
      segments.push({
        id: 'recap',
        kind: 'recap',
        label: 'Récapitulatif',
        text: joinParts([
          'Récapitulatif de la leçon.',
          input.recap.map((item) => clean(item)).join(' '),
        ]),
      });
    }
  }

  if (scope !== 'course') {
    exercises.forEach((exercise, index) => {
      segments.push({
        id: `exercise-${exercise.number || index + 1}`,
        kind: 'exercise',
        label: `Exercice ${exercise.number || index + 1} — ${clean(exercise.title)}`,
        text: joinParts([
          `Exercice ${exercise.number || index + 1}. ${exercise.title}.`,
          exercise.prompt,
          exercise.tasks.length > 0
            ? `Consignes. ${exercise.tasks
                .map((task, taskIndex) => `${taskIndex + 1}. ${clean(task)}`)
                .join(' ')}`
            : '',
          exercise.hint ? `Indice. ${exercise.hint}.` : '',
        ]),
      });

      if (includeSolutions && (exercise.solutionSteps?.length || exercise.modelAnswer)) {
        segments.push({
          id: `solution-${exercise.number || index + 1}`,
          kind: 'solution',
          label: `Corrigé — exercice ${exercise.number || index + 1}`,
          text: joinParts([
            `Corrigé de l’exercice ${exercise.number || index + 1}.`,
            (exercise.solutionSteps ?? [])
              .map((step, stepIndex) => `Étape ${stepIndex + 1}. ${step}.`)
              .join(' '),
            exercise.modelAnswer ? `Réponse rédigée. ${exercise.modelAnswer}` : '',
          ]),
        });
      }
    });
  }

  const usable = segments.filter((segment) => segment.text.trim().length > 0);
  const characters = usable.reduce((sum, segment) => sum + segment.text.length, 0);

  return {
    courseTitle: clean(input.courseTitle),
    scope,
    segments: usable,
    characters,
    estimatedSeconds: estimateReadingSeconds(characters),
    includesSolutions: includeSolutions,
  };
}

/* ————————————————————————— Moteur de lecture ——————————————— */

export type AiReaderStatus = 'idle' | 'playing' | 'paused' | 'finished' | 'error';

export interface AiReaderEngineState {
  status: AiReaderStatus;
  backend: AiReaderBackendId;
  rate: number;
  segmentIndex: number;
  segmentCount: number;
  segmentLabel: string;
  sentenceIndex: number;
  sentenceCount: number;
  progress: number;
  message: string;
}

interface ReadingUnit {
  text: string;
  segmentIndex: number;
  sentenceIndex: number;
  sentenceCount: number;
}

const nativeListeners = new Set<(event: NativeTtsEvent) => void>();
const instrumentedWindows = new WeakSet<object>();

/** Branche l’écoute des évènements du pont natif sur la page courante. */
function installNativeListener(): void {
  const win = readerWindow();
  if (!win || instrumentedWindows.has(win)) return;
  win.__reussiteTtsEvent = (event: NativeTtsEvent) => {
    for (const listener of nativeListeners) {
      try {
        listener(event);
      } catch {
        // Un abonné fautif ne doit jamais interrompre la lecture.
      }
    }
  };
  instrumentedWindows.add(win);
}

const clampRate = (rate: number): number =>
  Math.min(1.6, Math.max(0.6, Math.round(rate * 100) / 100));

/**
 * Moteur unique de lecture : file de phrases, pause/reprise, changement de
 * section (sur ordre de l’élève) et progression. Fonctionne avec la voix
 * native de l’APK (`ReussiteTts`) ou celle du navigateur (`speechSynthesis`).
 *
 * **Règle d’or (v76.6) : la lecture suit son cours jusqu’au bout.**
 *  • une phrase n’est **jamais sautée** : si la voix tarde ou se tait, la même
 *    phrase est reprise une fois, puis la lecture se met en **pause** au même
 *    endroit — elle n’avance pas sans l’ordre de l’élève ;
 *  • changer la **vitesse** ne relit pas la phrase en cours : la nouvelle
 *    vitesse s’applique à partir de la phrase suivante ;
 *  • changer de **périmètre** (cours / exercices / corrigés) reprend à la
 *    partie en cours au lieu de repartir du début ;
 *  • un compteur de lecture (`token`) invalide les évènements en retard des
 *    moteurs vocaux, ce qui évite les doubles avancées et les redites.
 */
export interface AiReaderStartOptions {
  /** Partie (index du segment) par laquelle commencer : reprise sans saut. */
  startAtSegmentIndex?: number;
}

export class AiReaderEngine {
  private listeners = new Set<(state: AiReaderEngineState) => void>();
  private units: ReadingUnit[] = [];
  private segmentCount = 0;
  private segmentLabels: string[] = [];
  private cursor = 0;
  private state: AiReaderEngineState = {
    status: 'idle',
    backend: 'none',
    rate: 1,
    segmentIndex: 0,
    segmentCount: 0,
    segmentLabel: '',
    sentenceIndex: 0,
    sentenceCount: 0,
    progress: 0,
    message: '',
  };
  private watchdog: ReturnType<typeof setTimeout> | null = null;
  /** Jeton de la phrase en cours : tout évènement d’un ancien jeton est ignoré. */
  private token = 0;
  /** Tentatives sur la phrase courante (jamais plus d’une reprise). */
  private attempts = 0;
  private nativeCounter = 0;
  private pendingNativeId: string | null = null;

  private readonly onNativeEvent = (event: NativeTtsEvent) => {
    if (event.event === 'stopped') {
      // Application mise en arrière-plan : on garde la place exacte.
      this.clearWatchdog();
      this.pendingNativeId = null;
      this.token += 1;
      this.emit({
        status: 'paused',
        message:
          'Lecture interrompue par le téléphone. Aucune phrase n’a été sautée : appuie sur Reprendre.',
      });
      return;
    }
    if (!this.pendingNativeId) return;
    if (event.id && event.id !== this.pendingNativeId) return;
    this.pendingNativeId = null;
    this.clearWatchdog();
    if (event.event === 'error') {
      // On ne saute pas : on reprend la même phrase, puis on s’arrête en pause.
      this.retryOrPause();
      return;
    }
    this.advance();
  };

  subscribe(listener: (state: AiReaderEngineState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): AiReaderEngineState {
    return this.state;
  }

  private emit(patch: Partial<AiReaderEngineState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      try {
        listener(this.state);
      } catch {
        // L’interface ne doit jamais bloquer le moteur.
      }
    }
  }

  private clearWatchdog(): void {
    if (this.watchdog !== null) {
      clearTimeout(this.watchdog);
      this.watchdog = null;
    }
  }

  /** La voix travaille-t-elle encore ? (sinon la phrase a été perdue) */
  private voiceIsAlive(): boolean {
    const win = readerWindow();
    if (!win) return false;
    if (this.state.backend === 'native') {
      try {
        const bridge = win.ReussiteTts;
        if (!bridge || typeof bridge.isSpeaking !== 'function') return true;
        return Boolean(bridge.isSpeaking());
      } catch {
        return false;
      }
    }
    try {
      return Boolean(win.speechSynthesis?.speaking);
    } catch {
      return false;
    }
  }

  /**
   * Surveillance de la phrase : on ne passe **jamais** à la suivante par
   * minuterie. Si la voix est vivante, on attend ; sinon on reprend la même
   * phrase, et à la deuxième alerte on met en pause sans rien sauter.
   */
  private armWatchdog(unit: ReadingUnit, token: number): void {
    this.clearWatchdog();
    const budget = Math.round((8000 + unit.text.length * 160) / Math.max(0.6, this.state.rate));
    this.watchdog = setTimeout(() => {
      this.watchdog = null;
      if (this.token !== token) return;
      if (this.voiceIsAlive()) {
        this.armWatchdog(unit, token);
        return;
      }
      this.retryOrPause();
    }, budget);
  }

  private retryOrPause(): void {
    this.clearWatchdog();
    this.pendingNativeId = null;
    this.attempts += 1;
    if (this.attempts <= 1) {
      this.emit({ message: 'La voix a marqué un temps d’arrêt : reprise de la même phrase.' });
      this.speakCurrent();
      return;
    }
    this.emit({
      status: 'paused',
      message:
        'La voix s’est arrêtée. Aucune phrase n’a été sautée : appuie sur Reprendre pour continuer exactement ici.',
    });
  }

  start(script: ReadingScript, rate: number, options?: AiReaderStartOptions): void {
    this.cancelPlayback();
    const backend = detectAiReaderBackend();
    const units: ReadingUnit[] = [];
    script.segments.forEach((segment, segmentIndex) => {
      const sentences = splitIntoSentences(segment.text);
      sentences.forEach((sentence, sentenceIndex) => {
        units.push({
          text: sentence,
          segmentIndex,
          sentenceIndex,
          sentenceCount: sentences.length,
        });
      });
    });
    this.units = units;
    this.segmentCount = script.segments.length;
    this.segmentLabels = script.segments.map((segment) => segment.label);
    this.attempts = 0;

    const wanted = Math.max(0, Math.min(options?.startAtSegmentIndex ?? 0, this.segmentCount - 1));
    const startCursor = units.findIndex((unit) => unit.segmentIndex >= wanted);
    this.cursor = startCursor === -1 ? 0 : startCursor;

    if (units.length === 0) {
      this.emit({
        status: 'error',
        backend: backend.id,
        message: 'Il n’y a pas encore de texte à lire dans cette section.',
      });
      return;
    }
    if (!backend.canRead) {
      this.emit({
        status: 'error',
        backend: backend.id,
        message: backend.detail,
        segmentCount: this.segmentCount,
      });
      return;
    }

    installNativeListener();
    nativeListeners.add(this.onNativeEvent);
    const first = units[this.cursor];
    this.emit({
      status: 'playing',
      backend: backend.id,
      rate: clampRate(rate),
      segmentIndex: first.segmentIndex,
      segmentCount: this.segmentCount,
      segmentLabel: this.segmentLabels[first.segmentIndex] ?? '',
      sentenceIndex: first.sentenceIndex,
      sentenceCount: first.sentenceCount,
      progress: this.cursor / units.length,
      message: '',
    });
    this.speakCurrent();
  }

  private speakCurrent(): void {
    const unit = this.units[this.cursor];
    if (!unit) {
      this.finish();
      return;
    }
    const token = (this.token += 1);
    this.emit({
      status: 'playing',
      segmentIndex: unit.segmentIndex,
      segmentLabel: this.segmentLabels[unit.segmentIndex] ?? this.state.segmentLabel,
      sentenceIndex: unit.sentenceIndex,
      sentenceCount: unit.sentenceCount,
      progress: this.units.length === 0 ? 0 : this.cursor / this.units.length,
    });
    this.armWatchdog(unit, token);

    if (this.state.backend === 'native') {
      const bridge = readerWindow()?.ReussiteTts;
      const id = String(++this.nativeCounter);
      this.pendingNativeId = id;
      let ok = false;
      try {
        ok = Boolean(bridge?.speak?.(unit.text, this.state.rate, id));
      } catch {
        ok = false;
      }
      if (!ok) {
        this.pendingNativeId = null;
        this.clearWatchdog();
        this.emit({
          status: 'error',
          message:
            'La voix du téléphone n’a pas démarré. Vérifie que la synthèse vocale est activée dans Android, puis réessaie.',
        });
      }
      return;
    }

    this.speakWithBrowser(unit, token);
  }

  private speakWithBrowser(unit: ReadingUnit, token: number): void {
    const win = readerWindow();
    if (!win || typeof win.speechSynthesis === 'undefined') {
      this.clearWatchdog();
      this.emit({ status: 'error', message: 'Aucune voix disponible sur cet appareil.' });
      return;
    }
    try {
      win.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(unit.text);
      utterance.lang = 'fr-FR';
      utterance.rate = this.state.rate;
      utterance.pitch = 1;
      utterance.onend = () => {
        if (this.token !== token) return;
        this.clearWatchdog();
        this.advance();
      };
      utterance.onerror = () => {
        if (this.token !== token) return;
        this.retryOrPause();
      };
      win.speechSynthesis.speak(utterance);
    } catch {
      this.clearWatchdog();
      this.emit({
        status: 'error',
        message: 'Le navigateur a refusé de lire ce passage. Réessaie dans un instant.',
      });
    }
  }

  /** Passe à la phrase suivante, dans l’ordre, sans rien omettre. */
  private advance(): void {
    this.clearWatchdog();
    this.attempts = 0;
    this.cursor += 1;
    if (this.cursor >= this.units.length) {
      this.finish();
      return;
    }
    this.speakCurrent();
  }

  private finish(): void {
    nativeListeners.delete(this.onNativeEvent);
    this.cursor = this.units.length;
    this.emit({
      status: 'finished',
      progress: 1,
      message: 'Lecture terminée, du début à la fin. Tu peux relire ou passer aux exercices.',
    });
  }

  private cancelPlayback(): void {
    this.clearWatchdog();
    this.pendingNativeId = null;
    this.token += 1;
    const win = readerWindow();
    try {
      win?.ReussiteTts?.stopSpeaking?.();
    } catch {
      // Pont natif absent : rien à arrêter.
    }
    try {
      win?.speechSynthesis?.cancel();
    } catch {
      // Navigateur sans synthèse : rien à arrêter.
    }
    nativeListeners.delete(this.onNativeEvent);
  }

  pause(): void {
    if (this.state.status !== 'playing') return;
    this.token += 1;
    if (this.state.backend === 'web') {
      try {
        readerWindow()?.speechSynthesis?.pause();
      } catch {
        // La pause sera obtenue en reprenant la phrase à l’identique.
      }
    } else {
      try {
        readerWindow()?.ReussiteTts?.stopSpeaking?.();
      } catch {
        // Ignoré.
      }
    }
    this.clearWatchdog();
    this.pendingNativeId = null;
    this.emit({
      status: 'paused',
      message: 'Lecture en pause — la reprise se fera exactement ici.',
    });
  }

  resume(): void {
    if (this.state.status === 'paused') {
      if (this.state.backend === 'web') {
        const synth = readerWindow()?.speechSynthesis;
        if (synth?.paused) {
          try {
            synth.resume();
            this.attempts = 0;
            this.emit({ status: 'playing', message: '' });
            const unit = this.units[this.cursor];
            if (unit) this.armWatchdog(unit, this.token);
            return;
          } catch {
            // Repli : on reprend la phrase en cours depuis son début.
          }
        }
      }
      this.attempts = 0;
      this.emit({ status: 'playing', message: '' });
      this.speakCurrent();
      return;
    }
    if (this.state.status === 'finished' || this.state.status === 'error') {
      this.cursor = 0;
      this.attempts = 0;
      this.emit({ status: 'playing', message: '' });
      this.speakCurrent();
    }
  }

  stop(): void {
    this.cancelPlayback();
    this.cursor = 0;
    this.attempts = 0;
    this.units = [];
    this.segmentLabels = [];
    this.emit({
      status: 'idle',
      segmentIndex: 0,
      sentenceIndex: 0,
      progress: 0,
      segmentLabel: '',
      message: '',
    });
  }

  /** Ouvre la partie suivante (1) ou précédente (-1) — **ordre explicite**. */
  skip(direction: 1 | -1): void {
    if (this.units.length === 0) return;
    const current = this.units[Math.min(this.cursor, this.units.length - 1)];
    let target: number;
    if (direction === 1) {
      const nextIndex = this.units.findIndex((unit) => unit.segmentIndex > current.segmentIndex);
      target = nextIndex === -1 ? this.units.length - 1 : nextIndex;
    } else {
      if (current.sentenceIndex > 0) {
        target = this.units.findIndex(
          (unit) => unit.segmentIndex === current.segmentIndex && unit.sentenceIndex === 0
        );
        if (target === -1) target = 0;
      } else {
        const previous = [...this.units]
          .reverse()
          .find((unit) => unit.segmentIndex < current.segmentIndex);
        target = previous
          ? this.units.findIndex(
              (unit) => unit.segmentIndex === previous.segmentIndex && unit.sentenceIndex === 0
            )
          : 0;
      }
    }
    this.cancelPlayback();
    nativeListeners.add(this.onNativeEvent);
    this.cursor = Math.max(0, target);
    this.attempts = 0;
    const unit = this.units[this.cursor];
    this.emit({
      status: 'playing',
      segmentIndex: unit.segmentIndex,
      segmentLabel: this.segmentLabels[unit.segmentIndex] ?? '',
      sentenceIndex: unit.sentenceIndex,
      sentenceCount: unit.sentenceCount,
      message: '',
    });
    this.speakCurrent();
  }

  /**
   * Change la vitesse **sans interrompre** : la phrase en cours finit à
   * l’ancienne vitesse, les suivantes prennent la nouvelle.
   */
  setRate(rate: number): void {
    this.emit({ rate: clampRate(rate) });
  }

  destroy(): void {
    this.cancelPlayback();
    this.units = [];
    this.listeners.clear();
    this.emit({ status: 'idle' });
  }
}
