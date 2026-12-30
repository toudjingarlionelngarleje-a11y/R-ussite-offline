/**
 * v56.0 — Autorisations de l’application : notifications, micro, stockage.
 *
 * Trois demandes, chacune expliquée avant d’être déclenchée :
 *  • **Notifications** — rappels de série et alertes du propriétaire ;
 *  • **Microphone** — entraînement à l’oral (jamais activé en arrière-plan) ;
 *  • **Stockage persistant** — garantit que les cours téléchargés et les
 *    progrès ne sont pas effacés par le navigateur quand le téléphone manque
 *    d’espace.
 *
 * v56.0 — correction de l’autorisation « stockage » qui échouait à chaque
 * fois : dans l’APK, les données vivent dans le bac à sable de l’application
 * (et le pont natif `ReussiteNative` le confirme) — l’autorisation est donc
 * **accordée** au lieu d’être annoncée « indisponible ». Dans le navigateur,
 * `navigator.storage.persist()` peut répondre « non » tant que l’application
 * n’est pas installée : on ne parle plus d’un refus définitif, on réessaie
 * silencieusement à chaque lancement (puis la protection est accordée).
 *
 * Aucune demande n’est faite au chargement : l’élève voit d’abord une fenêtre
 * explicative et peut tout refuser. L’état est relu à chaque ouverture.
 */

import { isLocalBundle } from './offlineAccess';

export type PermissionId = 'notifications' | 'microphone' | 'storage';

export type PermissionStatus = 'granted' | 'denied' | 'prompt' | 'unsupported';

export const PERMISSIONS_ASKED_KEY = 'reussite-offline-permissions-asked-v1';
export const PERMISSIONS_DIALOG_EVENT = 'reussite:permissions';

export interface PermissionDescriptor {
  id: PermissionId;
  emoji: string;
  title: string;
  description: string;
  grantedText: string;
  deniedText: string;
  promptText: string;
}

export const PERMISSION_DESCRIPTORS: PermissionDescriptor[] = [
  {
    id: 'notifications',
    emoji: '🔔',
    title: 'Rappels de série',
    description:
      'Un rappel doux par jour pour garder ta série, et les alertes quand ton abonnement Premium est validé. Rien d’autre, jamais de publicité.',
    grantedText: 'Rappels activés',
    deniedText: 'Bloqués dans le navigateur',
    promptText: 'Pas encore activés',
  },
  {
    id: 'microphone',
    emoji: '🎙️',
    title: 'Micro pour l’oral',
    description:
      'Le micro sert uniquement quand tu lances un exercice de prononciation. Aucun enregistrement n’est envoyé sans ton accord.',
    grantedText: 'Micro autorisé',
    deniedText: 'Micro bloqué',
    promptText: 'Demandé au premier exercice',
  },
  {
    id: 'storage',
    emoji: '💾',
    title: 'Cours gardés sur l’appareil',
    description:
      'Ton navigateur peut effacer les données quand il manque de place. Le stockage persistant protège tes chapitres téléchargés (plus de 110 000, langues comprises) et tes progrès.',
    grantedText: 'Stockage protégé',
    deniedText: 'Protection à activer',
    promptText: 'Protection possible',
  },
];

/** Pont JavaScript exposé par l’APK Android (`addJavascriptInterface`). */
interface NativeStorageBridge {
  storagePersisted?: () => boolean | string;
  requestStoragePermission?: () => boolean | string;
  storageKind?: () => string;
  /** v68.0 — état réel de l’autorisation micro côté Android. */
  microphoneStatus?: () => string;
  microphoneBlocked?: () => boolean | string;
  requestMicrophone?: () => string;
  openAppSettings?: () => boolean | string;
}

/** Callback appelé par `MainActivity` quand la fenêtre Android se referme. */
declare global {
  interface Window {
    __reussiteMicroResult?: (status: string) => void;
  }
}

function nativeStorageBridge(): NativeStorageBridge | null {
  try {
    if (typeof window === 'undefined') return null;
    const bridge = (window as unknown as { ReussiteNative?: NativeStorageBridge }).ReussiteNative;
    return bridge && typeof bridge === 'object' ? bridge : null;
  } catch {
    return null;
  }
}

function readNativeFlag(value: unknown): boolean {
  return value === true || value === 'true' || value === 1 || value === '1';
}

/** Vrai quand l’APK expose l’état réel du micro (Android ≥ 23). */
export function hasNativeMicrophoneBridge(): boolean {
  const bridge = nativeBridgeSafe();
  return Boolean(bridge && typeof bridge.microphoneStatus === 'function');
}

function nativeBridgeSafe(): NativeStorageBridge | null {
  return nativeStorageBridge();
}

function mapNativeMicrophoneStatus(raw: unknown): PermissionStatus {
  if (raw === 'granted') return 'granted';
  if (raw === 'denied') return 'denied';
  if (raw === 'prompt') return 'prompt';
  return 'prompt';
}

/**
 * v68.0 — État **réel** de l’autorisation micro dans l’APK, sans jamais ouvrir
 * de fenêtre (contrairement à une sonde `getUserMedia`).
 */
export function nativeMicrophoneStatus(): PermissionStatus | null {
  const bridge = nativeBridgeSafe();
  if (!bridge?.microphoneStatus) return null;
  try {
    return mapNativeMicrophoneStatus(bridge.microphoneStatus());
  } catch {
    return null;
  }
}

/**
 * Vrai quand Android ne proposera **plus** la fenêtre (refus définitif) :
 * seule la fiche de l’application dans les réglages peut rétablir le micro.
 */
export function microphoneBlockedForever(): boolean {
  const bridge = nativeBridgeSafe();
  if (!bridge) return false;
  try {
    if (bridge.microphoneBlocked) {
      return readNativeFlag(bridge.microphoneBlocked());
    }
  } catch {
    /* pont indisponible */
  }
  return nativeMicrophoneStatus() === 'denied';
}

/** Ouvre les réglages Android de l’application (autorisations du micro). */
export function openSystemSettings(): boolean {
  const bridge = nativeBridgeSafe();
  if (!bridge?.openAppSettings) return false;
  try {
    return readNativeFlag(bridge.openAppSettings());
  } catch {
    return false;
  }
}

/**
 * Demande le micro côté Android puis attend la réponse de la fenêtre système.
 * Le pont reste la source de vérité : on ne conclut jamais « refusé » sur une
 * simple erreur de capture.
 */
export async function requestNativeMicrophone(timeoutMs = 12_000): Promise<PermissionStatus> {
  const bridge = nativeBridgeSafe();
  if (!bridge?.requestMicrophone) return 'unsupported';
  const current = nativeMicrophoneStatus();
  if (current === 'granted' || current === 'denied') return current;

  const waitForAnswer = new Promise<PermissionStatus>((resolve) => {
    let settled = false;
    const finish = (status: PermissionStatus) => {
      if (settled) return;
      settled = true;
      delete window.__reussiteMicroResult;
      resolve(status);
    };
    window.__reussiteMicroResult = (raw: string) => finish(mapNativeMicrophoneStatus(raw));
    const started = Date.now();
    const tick = () => {
      const status = nativeMicrophoneStatus();
      if (status === 'granted' || status === 'denied') {
        finish(status);
        return;
      }
      if (Date.now() - started > timeoutMs) {
        finish('prompt');
        return;
      }
      setTimeout(tick, 400);
    };
    try {
      bridge.requestMicrophone?.();
    } catch {
      finish('prompt');
      return;
    }
    setTimeout(tick, 500);
  });

  return waitForAnswer;
}

/** Sonde de capture réelle (aucun enregistrement conservé). */
export async function probeMicrophoneCapture(): Promise<{ ok: boolean; reason?: string }> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return { ok: false, reason: 'media-devices-absent' };
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    return { ok: true };
  } catch (err) {
    const name = (err as { name?: string } | null)?.name ?? '';
    if (name === 'NotAllowedError' || name === 'SecurityError') return { ok: false, reason: 'denied' };
    if (name === 'NotFoundError' || name === 'OverconstrainedError') return { ok: false, reason: 'no-device' };
    if (name === 'NotReadableError') return { ok: false, reason: 'busy' };
    return { ok: false, reason: 'unknown' };
  }
}

/** Phrase utile selon l’échec réel de la capture audio. */
export function describeMicrophoneFailure(reason?: string): string {
  switch (reason) {
    case 'no-device':
      return 'Aucun micro détecté sur cet appareil. Tu peux continuer sans l’oral.';
    case 'busy':
      return 'Le micro est déjà utilisé par une autre application. Ferme-la puis réessaie.';
    case 'media-devices-absent':
      return 'Ce navigateur ne donne pas accès au micro. Dans l’application Android, la demande est gérée directement par le téléphone.';
    case 'denied':
      return 'Le micro est refusé. Autorise-le dans les réglages du téléphone (Applications → Nova Éducation → Autorisations → Microphone).';
    default:
      return 'Le micro n’a pas pu démarrer. Réessaie dans un instant.';
  }
}

/**
 * Vrai quand le stockage est déjà protégé par la plateforme :
 *  • **APK Android** : fichiers de l’application dans son bac à sable, que le
 *    système n’efface pas pour libérer de la place (seul « effacer les
 *    données » ou la désinstallation le fait) ;
 *  • pont natif `ReussiteNative.storagePersisted()`.
 */
export function hasNativeStorageGuarantee(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = nativeStorageBridge();
  if (bridge?.storagePersisted) {
    try {
      if (readNativeFlag(bridge.storagePersisted())) return true;
    } catch {
      /* pont indisponible : on retombe sur la détection d’URL */
    }
  }
  return isLocalBundle();
}

type StorageManagerLike = StorageManager & {
  persisted?: () => Promise<boolean>;
  persist?: () => Promise<boolean>;
};

function storageManager(): StorageManagerLike | null {
  try {
    if (typeof navigator === 'undefined') return null;
    const manager = navigator.storage as StorageManagerLike | undefined;
    return manager ?? null;
  } catch {
    return null;
  }
}

/** Vrai si les données sont déjà marquées comme persistantes par le navigateur. */
export async function isStoragePersisted(): Promise<boolean> {
  if (hasNativeStorageGuarantee()) return true;
  const manager = storageManager();
  if (!manager?.persisted) return false;
  try {
    return await manager.persisted();
  } catch {
    return false;
  }
}

/**
 * Demande silencieusement la protection anti-effacement (sans interface).
 * Appelée à chaque lancement : si le navigateur ne l’accorde pas encore, rien
 * n’est cassé et la demande sera réessayée plus tard (après installation).
 */
export async function ensurePersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined') return false;
  if (hasNativeStorageGuarantee()) return true;
  const manager = storageManager();
  if (!manager) return false;
  try {
    if (manager.persisted && (await manager.persisted())) return true;
    if (manager.persist) return await manager.persist();
  } catch {
    /* quota, mode privé ou permission bloquée : on réessaiera */
  }
  return false;
}

/** Ouvre la fenêtre d’autorisations depuis n’importe quel écran. */
export function openPermissionsDialog(): void {
  if (typeof window === 'undefined') return;
  const EventCtor = (window as unknown as { CustomEvent?: typeof CustomEvent }).CustomEvent ?? CustomEvent;
  window.dispatchEvent(new EventCtor(PERMISSIONS_DIALOG_EVENT));
}

export function hasAskedPermissions(storage: Storage | null = safeStorage()): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(PERMISSIONS_ASKED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markPermissionsAsked(storage: Storage | null = safeStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(PERMISSIONS_ASKED_KEY, '1');
  } catch {
    /* quota ou navigation privée : la fenêtre réapparaîtra, sans bloquer l’app */
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function mapNotificationPermission(value: string | undefined): PermissionStatus {
  if (value === 'granted' || value === 'denied' || value === 'default') {
    return value === 'default' ? 'prompt' : value;
  }
  return 'unsupported';
}

/** État actuel des trois autorisations, sans jamais en déclencher aucune. */
export async function readPermissionStatuses(): Promise<Record<PermissionId, PermissionStatus>> {
  const statuses: Record<PermissionId, PermissionStatus> = {
    notifications: 'unsupported',
    microphone: 'unsupported',
    storage: 'unsupported',
  };

  if (typeof window !== 'undefined' && typeof Notification !== 'undefined') {
    statuses.notifications = mapNotificationPermission(Notification.permission);
  }

  const nativeMic = nativeMicrophoneStatus();
  if (nativeMic) {
    // v68.0 — dans l’APK, Android est la seule source de vérité : le WebView
    // n’expose pas toujours `navigator.permissions` ni `mediaDevices`, ce qui
    // affichait un faux « micro bloqué » impossible à corriger.
    statuses.microphone = nativeMic;
  } else {
    try {
      const permissions = navigator.permissions as
        | (Permissions & { query?: (descriptor: { name: string }) => Promise<{ state: string }> })
        | undefined;
      if (permissions?.query) {
        const result = await permissions.query({ name: 'microphone' as PermissionName });
        const state = result?.state;
        statuses.microphone =
          state === 'granted' ? 'granted' : state === 'denied' ? 'denied' : 'prompt';
      } else if (typeof navigator !== 'undefined' && navigator.mediaDevices) {
        statuses.microphone = 'prompt';
      }
    } catch {
      statuses.microphone = navigator?.mediaDevices ? 'prompt' : 'unsupported';
    }
  }

  if (hasNativeStorageGuarantee()) {
    statuses.storage = 'granted';
  } else {
    try {
      const manager = storageManager();
      if (manager?.persisted) {
        statuses.storage = (await manager.persisted()) ? 'granted' : 'prompt';
      }
    } catch {
      statuses.storage = 'unsupported';
    }
  }

  return statuses;
}

/** Demande une autorisation précise et renvoie son nouvel état. */
export async function requestPermission(id: PermissionId): Promise<PermissionStatus> {
  if (typeof window === 'undefined') return 'unsupported';
  try {
    if (id === 'notifications') {
      if (typeof Notification === 'undefined') return 'unsupported';
      if (Notification.permission === 'granted') return 'granted';
      if (Notification.permission === 'denied') return 'denied';
      const permission = await Notification.requestPermission();
      return mapNotificationPermission(permission);
    }

    if (id === 'microphone') {
      // v68.0 — APK Android : on demande par le pont natif (fenêtre système),
      // puis on vérifie que la capture fonctionne vraiment.
      if (hasNativeMicrophoneBridge()) {
        const status = await requestNativeMicrophone();
        if (status !== 'granted') return status;
        const probe = await probeMicrophoneCapture();
        return probe.ok ? 'granted' : status;
      }
      const probe = await probeMicrophoneCapture();
      if (probe.ok) return 'granted';
      if (probe.reason === 'denied') return 'denied';
      if (probe.reason === 'no-device' || probe.reason === 'media-devices-absent') return 'unsupported';
      return 'prompt';
    }

    if (id === 'storage') {
      if (hasNativeStorageGuarantee()) {
        // APK Android : stockage applicatif déjà protégé par le système.
        try {
          nativeStorageBridge()?.requestStoragePermission?.();
        } catch {
          /* le pont n’a rien à demander : le bac à sable suffit */
        }
        return 'granted';
      }
      const manager = storageManager();
      if (!manager) return 'unsupported';
      if (manager.persisted && (await manager.persisted())) return 'granted';
      if (manager.persist) {
        if (await manager.persist()) return 'granted';
        if (manager.persisted && (await manager.persisted())) return 'granted';
      }
      // Le navigateur n’a pas encore accordé la protection (fréquentation
      // insuffisante, application pas encore installée) : ce n’est pas un
      // refus définitif, l’état reste « possible » et sera retenté.
      return 'prompt';
    }
  } catch (error) {
    const name = (error as { name?: string })?.name;
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') return 'denied';
    return 'denied';
  }
  return 'unsupported';
}

/** Demande les trois autorisations, l’une après l’autre (jamais en parallèle). */
export async function requestAllPermissions(): Promise<Record<PermissionId, PermissionStatus>> {
  const result = await readPermissionStatuses();
  for (const descriptor of PERMISSION_DESCRIPTORS) {
    if (result[descriptor.id] === 'granted' || result[descriptor.id] === 'unsupported') continue;
    result[descriptor.id] = await requestPermission(descriptor.id);
  }
  return result;
}

export function permissionStatusLabel(status: PermissionStatus, descriptor: PermissionDescriptor): string {
  if (status === 'granted') return descriptor.grantedText;
  if (status === 'denied') return descriptor.deniedText;
  if (status === 'unsupported') return 'Indisponible sur cet appareil';
  return descriptor.promptText;
}

/** Ce que l’APK Android déclare dans son manifeste (affiché dans l’application). */
export const APK_PERMISSIONS: { label: string; detail: string; required: boolean }[] = [
  { label: 'Notifications', detail: 'Rappels de série quotidiens et alertes Premium', required: false },
  { label: 'Microphone', detail: 'Uniquement pendant les exercices d’oral', required: false },
  { label: 'Internet', detail: 'Premier chargement et synchronisation Cloud', required: true },
  { label: 'Vibration', detail: 'Retour haptique sur les corrections', required: false },
];
