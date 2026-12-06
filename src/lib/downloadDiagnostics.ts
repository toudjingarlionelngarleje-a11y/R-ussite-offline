/**
 * v61.0 — Pourquoi un téléphone « refuse » le téléchargement de l’APK.
 *
 * Le fichier est servi correctement par le site (200, bon type MIME, pièce
 * jointe). Quand un appareil refuse quand même, c’est l’une de ces causes :
 *
 *   1. **mode Économiseur de données** de Chrome (mode Lite) : les
 *      téléchargements y sont désactivés ;
 *   2. **navigateur intégré** (WhatsApp, Facebook, Instagram, Opera Mini) qui
 *      ne sait pas enregistrer une application ;
 *   3. **iPhone / iPad** : un APK ne peut pas s’installer sur iOS ;
 *   4. **espace libre insuffisant** ;
 *   5. **hors ligne** au moment du téléchargement ;
 *   6. **avertissements à accepter** (« Télécharger quand même », Play Protect).
 *
 * Ce module détecte les causes 1 à 5 et produit des conseils concrets.
 */

export type IssueLevel = 'ok' | 'warning' | 'blocked';

export interface DownloadIssue {
  id: string;
  level: IssueLevel;
  title: string;
  detail: string;
}

export interface DownloadEnvironment {
  platform: 'android' | 'ios' | 'desktop';
  inAppBrowser: string | null;
  saveData: boolean;
  effectiveType: string | null;
  online: boolean;
  freeBytes: number | null;
  standalone: boolean;
  serviceWorker: boolean;
}

interface ConnectionLike {
  saveData?: boolean;
  effectiveType?: string;
  type?: string;
}

function nav(): (Navigator & { connection?: ConnectionLike; standalone?: boolean }) | null {
  return typeof navigator !== 'undefined' ? (navigator as any) : null;
}

export function readPlatform(userAgent?: string): DownloadEnvironment['platform'] {
  const ua = (userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')) || '';
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipod|ipad/i.test(ua)) return 'ios';
  if (/macintosh/i.test(ua) && /mobile/i.test(ua)) return 'ios';
  return 'desktop';
}

/** Mode Économiseur de données / Lite de Chrome : les téléchargements y sont bloqués. */
export function readSaveData(connection?: ConnectionLike | null): boolean {
  const conn = connection ?? nav()?.connection ?? null;
  return Boolean(conn && conn.saveData);
}

export function detectInAppBrowserName(userAgent?: string): string | null {
  const ua = ((userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')) || '').toLowerCase();
  if (ua.includes('whatsapp')) return 'WhatsApp';
  if (ua.includes('fban') || ua.includes('fbav') || ua.includes('fb_iab')) return 'Facebook';
  if (ua.includes('instagram')) return 'Instagram';
  if (ua.includes('opera mini')) return 'Opera Mini';
  return null;
}

export function isStandalone(win?: Window | null): boolean {
  if (typeof window === 'undefined' && !win) return false;
  const w = win ?? (window as Window);
  try {
    return (
      window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
      Boolean((w.navigator as any)?.standalone)
    );
  } catch {
    return false;
  }
}

export async function readFreeBytes(): Promise<number | null> {
  try {
    const storage = navigator.storage as StorageManager & { estimate?: () => Promise<StorageEstimate> };
    if (!storage?.estimate) return null;
    const estimate = await storage.estimate();
    if (typeof estimate.quota !== 'number' || typeof estimate.usage !== 'number') return null;
    return Math.max(0, estimate.quota - estimate.usage);
  } catch {
    return null;
  }
}

export const MIN_FREE_BYTES = 30 * 1024 * 1024;

export async function collectEnvironment(): Promise<DownloadEnvironment> {
  const connection = nav()?.connection ?? null;
  return {
    platform: readPlatform(),
    inAppBrowser: detectInAppBrowserName(),
    saveData: readSaveData(connection),
    effectiveType: connection?.effectiveType ?? null,
    online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
    freeBytes: await readFreeBytes(),
    standalone: isStandalone(),
    serviceWorker: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
  };
}

/** Traduit l’environnement en causes lisibles, avec le geste exact à faire. */
export function diagnoseEnvironment(env: DownloadEnvironment): DownloadIssue[] {
  const issues: DownloadIssue[] = [];

  if (env.platform === 'ios') {
    issues.push({
      id: 'ios',
      level: 'blocked',
      title: 'iPhone / iPad : l’APK ne peut pas s’installer',
      detail:
        'Apple n’accepte pas les fichiers Android. Ouvre le site dans Safari → bouton Partager → « Sur l’écran d’accueil ». L’application reste alors accessible en plein écran.',
    });
  }

  if (env.inAppBrowser) {
    issues.push({
      id: 'in-app',
      level: 'blocked',
      title: `Ouvre la page dans Chrome, pas dans ${env.inAppBrowser}`,
      detail:
        'Les navigateurs intégrés des messageries ne savent pas enregistrer un fichier d’installation. Touche « Ouvrir dans Chrome » ou copie l’adresse dans Chrome.',
    });
  }

  if (env.saveData) {
    issues.push({
      id: 'save-data',
      level: 'blocked',
      title: 'Mode « Économiseur de données » activé',
      detail:
        'Chrome bloque tous les téléchargements dans ce mode (c’est la cause n°1 des « rien ne se passe »). Désactive-le : Chrome ⋮ → Paramètres → Économiseur de données → Désactivé, puis recharge la page.',
    });
  }

  if (!env.online) {
    issues.push({
      id: 'offline',
      level: 'blocked',
      title: 'Tu es sans connexion',
      detail: 'Le téléchargement a besoin d’Internet une seule fois. Reconnecte-toi puis relance.',
    });
  }

  if (env.freeBytes !== null && env.freeBytes < MIN_FREE_BYTES) {
    issues.push({
      id: 'storage',
      level: 'warning',
      title: 'Espace libre faible',
      detail: `Il reste environ ${Math.round(env.freeBytes / (1024 * 1024))} Mo. Libère au moins 30 Mo avant d’installer.`,
    });
  }

  if (!env.serviceWorker) {
    issues.push({
      id: 'sw',
      level: 'warning',
      title: 'Mode sans connexion indisponible dans ce navigateur',
      detail: 'Utilise Chrome ou Samsung Internet pour installer l’application sur ton écran d’accueil.',
    });
  }

  if (issues.length === 0) {
    issues.push({
      id: 'ready',
      level: 'ok',
      title: 'Rien ne bloque le téléchargement sur cet appareil',
      detail:
        'Si Chrome demande « Télécharger quand même ? », accepte. Si Play Protect prévient, choisis « Plus de détails » puis « Installer quand même ».',
    });
  }

  return issues;
}

/** Résumé court pour l’interface (évite les longues listes). */
export function blockingIssue(issues: DownloadIssue[]): DownloadIssue | null {
  return issues.find((issue) => issue.level === 'blocked') ?? null;
}
