/**
 * v66.0 — Vérification des mises à jour : « les données de l’application ont
 * changé, veux-tu récupérer les nouvelles matières ? »
 *
 * Ce module contient le **magasin d’état** partagé par l’interface (bandeau,
 * fenêtre de mise à jour, carte « Version des données » de l’écran
 * Synchronisation). Il est volontairement indépendant de React :
 *
 *   • `checkForAppUpdate()` lit le manifeste **embarqué** (sa propre version),
 *     puis le manifeste **publié** (site, puis miroir jsDelivr) et compare ;
 *   • `applyAppUpdate()` fait la mise à jour réelle — installation de l’APK
 *     sur Android, activation du nouveau Service Worker sur le web/PWA ;
 *   • `dismissAppUpdate()` mémorise « Plus tard » (24 h) ou « ne plus me
 *     proposer cette version ».
 *
 * Toutes les entrées réseau sont injectables (`fetchImpl`) : les tests
 * simulent un site en retard, en avance, hors ligne ou mal formé.
 */

import {
  AppRelease,
  ReleaseChange,
  ReleaseComparison,
  StoredUpdateState,
  acknowledgeRelease,
  clearUpdateDismissal,
  compareReleases,
  parseAppRelease,
  readUpdateState,
  resolveReleaseSources,
  shouldPromptUpdate,
  snoozeRelease,
} from './appRelease';
import { isLocalBundle } from './offlineAccess';
import { EMBEDDED_RELEASE, embeddedReleaseId } from './appReleaseEmbedded';

export type AppUpdatePhase =
  | 'idle'
  | 'checking'
  | 'current'
  | 'available'
  | 'offline'
  | 'error'
  | 'applying';

export interface AppUpdateState {
  phase: AppUpdatePhase;
  /** Version embarquée dans l’application. */
  local: AppRelease | null;
  /** Dernière version publiée connue. */
  remote: AppRelease | null;
  comparison: ReleaseComparison;
  changes: ReleaseChange[];
  summary: string;
  /** La proposition est-elle visible (version ignorée ou reportée sinon) ? */
  prompt: boolean;
  lastCheckedAt: number | null;
  /** Message lisible : dernier échec, résultat de la mise à jour… */
  message: string | null;
  /** Mise à jour en cours d’application (installation / rechargement). */
  applying: boolean;
}

type FetchLike = typeof fetch;

const listeners = new Set<() => void>();

let state: AppUpdateState = {
  phase: 'idle',
  local: null,
  remote: null,
  comparison: { status: 'unknown', reason: 'unknown', changes: [], summary: '' },
  changes: [],
  summary: '',
  prompt: false,
  lastCheckedAt: null,
  message: null,
  applying: false,
};

let inFlight: Promise<AppUpdateState> | null = null;
/** Version de l’application elle-même : compilée dans le bundle. */
let localReleaseCache: AppRelease | null = EMBEDDED_RELEASE;

export function getAppUpdateSnapshot(): AppUpdateState {
  return state;
}

export function subscribeAppUpdate(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setState(patch: Partial<AppUpdateState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      /* un abonné en erreur ne doit pas bloquer les autres */
    }
  }
}

/** Réinitialise l’état (tests). */
export function resetAppUpdateStore(): void {
  inFlight = null;
  localReleaseCache = EMBEDDED_RELEASE;
  state = {
    phase: 'idle',
    local: null,
    remote: null,
    comparison: { status: 'unknown', reason: 'unknown', changes: [], summary: '' },
    changes: [],
    summary: '',
    prompt: false,
    lastCheckedAt: null,
    message: null,
    applying: false,
  };
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      /* ignoré */
    }
  }
}

async function fetchJson(url: string, fetchImpl: FetchLike, timeoutMs: number): Promise<unknown | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'omit',
      signal: controller?.signal,
    });
    if (!response.ok) return null;
    const text = await response.text();
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Version embarquée dans l’application (`app-release.json` compilé au build).
 * Aucun réseau : c’est une constante du bundle, donc toujours la version qui
 * tourne réellement — même si le site a déjà publié plus récent.
 */
export async function loadLocalRelease(): Promise<AppRelease | null> {
  return localReleaseCache;
}

/** Remplace la version embarquée (tests uniquement). */
export function setLocalReleaseForTests(release: AppRelease | null): void {
  localReleaseCache = release;
}

/** « v66.0 » : version des données compilée dans cette application. */
export function getEmbeddedReleaseId(): string {
  return embeddedReleaseId();
}

/** Version publiée : site officiel, puis miroir jsDelivr. */
export async function loadRemoteRelease(options?: {
  fetchImpl?: FetchLike;
  origin?: string;
  localBundle?: boolean;
  timeoutMs?: number;
  sources?: ReturnType<typeof resolveReleaseSources>;
}): Promise<{ release: AppRelease | null; reachable: boolean }> {
  const fetchImpl: FetchLike | undefined = options?.fetchImpl ?? (typeof fetch === 'function' ? fetch : undefined);
  if (!fetchImpl) return { release: null, reachable: false };
  const sources =
    options?.sources ??
    resolveReleaseSources({
      origin: options?.origin,
      localBundle: options?.localBundle ?? isLocalBundle(),
    });
  let reachable = false;
  for (const source of sources) {
    const parsed = parseAppRelease(await fetchJson(source.url, fetchImpl, options?.timeoutMs ?? 8000));
    if (parsed) {
      reachable = true;
      return { release: parsed, reachable: true };
    }
  }
  return { release: null, reachable };
}

export interface CheckOptions {
  force?: boolean;
  /** Version locale simulée (tests / diagnostic). */
  localRelease?: AppRelease | null;
  fetchImpl?: FetchLike;
  origin?: string;
  localBundle?: boolean;
  now?: number;
  /** Délai minimal entre deux vérifications automatiques (5 min). */
  minIntervalMs?: number;
}

export const AUTO_CHECK_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Vérifie si les données ont changé depuis la version installée.
 * Renvoie l’état final (pratique pour les tests et l’écran de synchronisation).
 */
export async function checkForAppUpdate(options: CheckOptions = {}): Promise<AppUpdateState> {
  const now = options.now ?? Date.now();
  const minInterval = options.minIntervalMs ?? AUTO_CHECK_INTERVAL_MS;
  if (!options.force) {
    if (inFlight) return inFlight;
    if (state.lastCheckedAt && now - state.lastCheckedAt < minInterval) return state;
    if (state.phase === 'checking') return state;
  }

  setState({ phase: 'checking', message: null });
  inFlight = (async () => {
    const local = options.localRelease !== undefined ? options.localRelease : await loadLocalRelease();
    const online =
      typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    if (!local) {
      setState({
        phase: online ? 'error' : 'offline',
        local: null,
        lastCheckedAt: now,
        prompt: false,
        message: online
          ? 'La version de tes données n’a pas pu être lue.'
          : 'Sans connexion : la vérification reprendra au retour d’Internet.',
      });
      return state;
    }

    const { release: remote } = await loadRemoteRelease({
      fetchImpl: options.fetchImpl,
      origin: options.origin,
      localBundle: options.localBundle,
    });

    if (!remote) {
      setState({
        phase: online ? 'error' : 'offline',
        local,
        remote: null,
        comparison: { status: 'unknown', reason: 'unknown', changes: [], summary: '' },
        prompt: false,
        changes: [],
        summary: '',
        lastCheckedAt: now,
        message: online
          ? 'Impossible de vérifier la dernière version pour le moment.'
          : 'Sans connexion : la vérification reprendra au retour d’Internet.',
      });
      return state;
    }

    const comparison = compareReleases(local, remote);
    const stored = readUpdateState();
    const prompt = shouldPromptUpdate(comparison, remote, stored, now);
    setState({
      phase: comparison.status === 'available' ? 'available' : 'current',
      local,
      remote,
      comparison,
      changes: comparison.changes,
      summary: comparison.summary,
      prompt,
      lastCheckedAt: now,
      message:
        comparison.status === 'available'
          ? prompt
            ? null
            : 'Mise à jour disponible — proposition reportée.'
          : 'Tes données sont à jour.',
    });
    return state;
  })();

  try {
    return await inFlight;
  } finally {
    inFlight = null;
  }
}

/** « Plus tard » (24 h) ou « ne plus me proposer cette version ». */
export function dismissAppUpdate(mode: 'later' | 'forever', now = Date.now()): AppUpdateState {
  const remote = state.remote;
  if (!remote) return state;
  let stored: StoredUpdateState;
  if (mode === 'forever') stored = acknowledgeRelease(remote);
  else stored = snoozeRelease(remote, now);
  setState({
    prompt: false,
    message:
      mode === 'forever'
        ? `La version ${remote.releaseId} ne te sera plus proposée.`
        : 'Mise à jour reportée à demain. Tes données actuelles restent disponibles.',
    lastCheckedAt: state.lastCheckedAt ?? now,
  });
  // Mémorisation utile pour les tests et l’écran de synchronisation.
  void stored;
  return state;
}

/** Réaffiche la proposition après un « Plus tard » / « ne plus proposer ». */
export function reopenAppUpdatePrompt(): AppUpdateState {
  clearUpdateDismissal();
  const comparison = state.comparison;
  const remote = state.remote;
  const prompt = Boolean(remote && comparison.status === 'available');
  setState({ prompt, message: null });
  return state;
}

export type AppUpdateMode = 'apk' | 'web' | 'external' | 'unavailable';

export interface AppUpdateResult {
  mode: AppUpdateMode;
  message: string;
}

export interface NativeUpdateBridge {
  /** Téléchargement par le gestionnaire Android (notification + installation). */
  downloadApkUpdate?: (url: string) => boolean | string;
  /** Secours : ouverture de la page de téléchargement dans le navigateur. */
  openUpdate?: (url: string) => boolean | string;
  appVersion?: () => string;
  appVersionCode?: () => number | string;
}

export function getNativeBridge(): NativeUpdateBridge | null {
  try {
    if (typeof window === 'undefined') return null;
    const bridge = (window as unknown as { ReussiteNative?: NativeUpdateBridge }).ReussiteNative;
    return bridge && typeof bridge === 'object' ? bridge : null;
  } catch {
    return null;
  }
}

/** Adresse absolue du fichier versionné (le site, jamais l’origine locale). */
export function buildUpdateDownloadUrl(remote: AppRelease | null, siteOrigin?: string): string {
  const base = (siteOrigin ?? 'https://reussite-offline.vercel.app').replace(/\/+$/, '');
  const path = remote?.apk.versionedPath || remote?.apk.path || '/get/reussite-offline.apk';
  const code = remote?.apk.versionCode ?? remote?.code ?? 0;
  return `${base}${path}?v=${code}`;
}

async function activateWaitingServiceWorker(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) return false;
    await registration.update().catch(() => undefined);
    const waiting = registration.waiting;
    if (!waiting) return false;
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      navigator.serviceWorker.addEventListener('controllerchange', finish, { once: true });
      try {
        waiting.postMessage({ type: 'SKIP_WAITING' });
      } catch {
        finish();
        return;
      }
      setTimeout(finish, 4000);
    });
    return true;
  } catch {
    return false;
  }
}

export interface ApplyUpdateOptions {
  reload?: () => void;
  siteOrigin?: string;
  /** Remplace l’ouverture externe (tests). */
  openExternal?: (url: string) => void;
}

/**
 * Applique la mise à jour :
 *  • **APK** : ouvre le téléchargement du nouvel APK (Android propose
 *    « Mettre à jour » ; comptes et progression sont conservés, même paquet,
 *    même signature) ;
 *  • **web / PWA** : active le nouveau Service Worker puis recharge sur le
 *    nouveau build.
 */
export async function applyAppUpdate(options: ApplyUpdateOptions = {}): Promise<AppUpdateResult> {
  const remote = state.remote;
  if (!remote || state.comparison.status !== 'available') {
    return { mode: 'unavailable', message: 'Aucune mise à jour à appliquer.' };
  }
  const url = buildUpdateDownloadUrl(remote, options.siteOrigin);
  const localBundle = isLocalBundle();
  setState({ phase: 'applying', applying: true, message: 'Mise à jour en cours…' });

  if (localBundle) {
    const bridge = getNativeBridge();
    // 1) Téléchargement par le gestionnaire du système : la notification
    //    Android propose ensuite « Installer » (mise à jour en place).
    if (bridge?.downloadApkUpdate) {
      try {
        const started = bridge.downloadApkUpdate(url);
        if (started !== false) {
          setState({
            applying: false,
            phase: 'available',
            message:
              'La nouvelle version se télécharge. Ouvre la notification « Nova Éducation — mise à jour » puis « Installer » : tes comptes, ta progression et tes réglages sont conservés.',
          });
          return {
            mode: 'apk',
            message:
              'Téléchargement lancé : à la fin, ouvre la notification puis touche « Installer ». Tes comptes, ta progression et tes réglages sont conservés.',
          };
        }
      } catch {
        /* gestionnaire indisponible : on passe au navigateur */
      }
    }
    // 2) Secours : ouverture dans le navigateur du téléphone.
    if (bridge?.openUpdate) {
      try {
        const opened = bridge.openUpdate(url);
        if (opened !== false) {
          setState({
            applying: false,
            phase: 'available',
            message:
              'Le téléchargement de la nouvelle version s’ouvre dans ton navigateur. Android propose ensuite « Mettre à jour » : tes comptes, ta progression et tes réglages sont conservés.',
          });
          return {
            mode: 'apk',
            message: 'Téléchargement de la nouvelle version lancé dans le navigateur du téléphone.',
          };
        }
      } catch {
        /* pont indisponible : on tente l’ouverture directe */
      }
    }
    const open = options.openExternal;
    if (open) open(url);
    else if (typeof window !== 'undefined') window.location.href = url;
    setState({
      applying: false,
      phase: 'available',
      message:
        'Le téléchargement s’ouvre dans ton navigateur. Android propose ensuite « Mettre à jour » : tes comptes et ta progression sont conservés.',
    });
    return { mode: 'external', message: 'Téléchargement de la nouvelle version ouvert.' };
  }

  const activated = await activateWaitingServiceWorker();
  const reload =
    options.reload ??
    (() => {
      if (typeof window !== 'undefined') window.location.reload();
    });
  setState({
    applying: false,
    phase: 'available',
    message: activated
      ? 'Nouvelle version activée : l’application recharge avec les données à jour.'
      : 'Rechargement de l’application pour récupérer les nouvelles données…',
  });
  reload();
  return {
    mode: 'web',
    message: activated ? 'Nouvelle version activée.' : 'Application rechargée.',
  };
}

/** Texte lisible pour la version embarquée : « v66.0 · 240 matières ». */
export function describeLocalRelease(local: AppRelease | null): string {
  if (!local) return 'version inconnue';
  return `${local.releaseId} · ${local.counts.subjects} matières · ${local.counts.chapters} chapitres`;
}

/** Étiquette de la version publique, telle qu’affichée dans l’interface. */
export function describeRemoteRelease(remote: AppRelease | null): string {
  if (!remote) return '';
  return remote.releaseId;
}

export const APP_UPDATE_EVENT = 'reussite-check-updates';
