/**
 * v50.0 — Autorisations de l’application, dans l’esprit de Duolingo.
 *
 * Trois demandes, chacune expliquée avant d’être déclenchée :
 *  • **Notifications** — rappels de série et alertes du propriétaire ;
 *  • **Microphone** — entraînement à l’oral (jamais activé en arrière-plan) ;
 *  • **Stockage persistant** — garantit que les cours téléchargés et les
 *    progrès ne sont pas effacés par le navigateur quand le téléphone manque
 *    d’espace.
 *
 * Aucune demande n’est faite au chargement : l’élève voit d’abord une fenêtre
 * explicative et peut tout refuser. L’état est relu à chaque ouverture.
 */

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
    title: 'Cours gardés hors ligne',
    description:
      'Ton navigateur peut effacer les données quand il manque de place. Le stockage persistant protège tes chapitres téléchargés (plus de 110 000, langues comprises) et tes progrès.',
    grantedText: 'Stockage protégé',
    deniedText: 'Stockage non protégé',
    promptText: 'Protection possible',
  },
];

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

  try {
    if (navigator?.storage?.persisted) {
      statuses.storage = (await navigator.storage.persisted()) ? 'granted' : 'prompt';
    }
  } catch {
    statuses.storage = 'unsupported';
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
      if (!navigator?.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') return 'unsupported';
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      return 'granted';
    }

    if (id === 'storage') {
      if (!navigator?.storage?.persist) return 'unsupported';
      const granted = await navigator.storage.persist();
      return granted ? 'granted' : 'denied';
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
