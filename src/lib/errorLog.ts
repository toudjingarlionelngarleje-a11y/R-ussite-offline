/**
 * v78.1 — journal local des erreurs de l’application.
 *
 * Objectif : ne plus jamais laisser un élève devant un écran blanc sans recours,
 * **sans** envoyer quoi que ce soit sur le réseau. Les 20 dernières erreurs sont
 * conservées sur l’appareil (localStorage), affichables dans l’écran de secours
 * et effaçables d’un geste.
 *
 * Ce qui n’est **jamais** enregistré : mot de passe, empreinte, jeton, contenu
 * d’une réponse réseau. Le message et la pile sont nettoyés avant écriture
 * (`sanitizeMessage`) : adresses e-mail masquées, empreintes PBKDF2 et jetons
 * remplacés par une étiquette neutre.
 */

export interface AppErrorEntry {
  id: string;
  at: string;
  message: string;
  stack: string;
  screen: string;
  appVersion: string;
  platform: string;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export const ERROR_LOG_KEY = 'reussite_error_log_v1';
export const ERROR_LOG_MAX = 20;

/** Accès défensif au stockage : navigation privée, quota plein, SSR. */
export function defaultStorage(): StorageLike | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const probe = `${ERROR_LOG_KEY}__probe`;
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    return null;
  }
}

/**
 * Nettoie un message avant de le conserver.
 * - tronque à 400 caractères ;
 * - masque les adresses e-mail ;
 * - remplace empreintes, jetons et longues chaînes hexadécimales ;
 * - retire les paramètres d’URL (ils peuvent contenir un jeton).
 */
export function sanitizeMessage(input: unknown): string {
  let text = '';
  try {
    text = typeof input === 'string' ? input : String(input ?? '');
  } catch {
    text = 'Erreur inconnue';
  }
  text = text.replace(/\s+/g, ' ').trim();
  text = text.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[adresse]');
  text = text.replace(/pbkdf2\$\d+\$[^\s$]+\$[^\s$]+/gi, '[empreinte]');
  text = text.replace(/bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [jeton]');
  text = text.replace(/\b[A-Fa-f0-9]{32,}\b/g, '[empreinte]');
  text = text.replace(/[?&](token|key|apikey|access_token)=[^&\s]+/gi, (_m, name: string) => `${name}=[masqué]`);
  if (text.length > 400) text = `${text.slice(0, 397)}…`;
  return text || 'Erreur inconnue';
}

function makeId(): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `err-${Date.now().toString(36)}-${random}`;
}

export interface RecordErrorInput {
  message: unknown;
  stack?: string;
  screen?: string;
  now?: string;
  appVersion?: string;
  platform?: string;
}

/** Ajoute une erreur au journal local (au plus `ERROR_LOG_MAX` entrées). */
export function recordAppError(
  input: RecordErrorInput,
  storage: StorageLike | null = defaultStorage()
): AppErrorEntry | null {
  const entry: AppErrorEntry = {
    id: makeId(),
    at: input.now ?? new Date().toISOString(),
    message: sanitizeMessage(input.message),
    stack: sanitizeMessage(input.stack ?? '').slice(0, 1_200),
    screen: sanitizeMessage(input.screen ?? 'inconnu'),
    appVersion: input.appVersion ?? '',
    platform: typeof navigator !== 'undefined' ? String(navigator.userAgent ?? '').slice(0, 120) : '',
  };

  if (!storage) return entry;

  try {
    const existing = readAppErrors(storage);
    const next = [entry, ...existing].slice(0, ERROR_LOG_MAX);
    storage.setItem(ERROR_LOG_KEY, JSON.stringify(next));
  } catch {
    /* quota plein ou stockage refusé : l’erreur reste affichable, non persistée */
  }

  return entry;
}

export function readAppErrors(storage: StorageLike | null = defaultStorage()): AppErrorEntry[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(ERROR_LOG_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is AppErrorEntry => Boolean(item) && typeof item === 'object')
      .map((item) => ({
        id: String((item as AppErrorEntry).id ?? ''),
        at: String((item as AppErrorEntry).at ?? ''),
        message: sanitizeMessage((item as AppErrorEntry).message),
        stack: sanitizeMessage((item as AppErrorEntry).stack ?? '').slice(0, 1_200),
        screen: String((item as AppErrorEntry).screen ?? ''),
        appVersion: String((item as AppErrorEntry).appVersion ?? ''),
        platform: String((item as AppErrorEntry).platform ?? ''),
      }))
      .slice(0, ERROR_LOG_MAX);
  } catch {
    return [];
  }
}

export function clearAppErrors(storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.removeItem(ERROR_LOG_KEY);
  } catch {
    /* rien à faire */
  }
}

/** Résumé court pour l’écran de secours (aucun contenu sensible). */
export function summarizeAppErrors(entries: AppErrorEntry[]): {
  total: number;
  lastAt: string | null;
  lastMessage: string | null;
} {
  const list = Array.isArray(entries) ? entries : [];
  return {
    total: list.length,
    lastAt: list[0]?.at ?? null,
    lastMessage: list[0]?.message ?? null,
  };
}
