/**
 * v49.0 — Installation de l’application sur mobile (PWA).
 *
 * Le bouton « Télécharger » s’appuie sur l’événement `beforeinstallprompt`
 * (Chrome / Edge / Samsung Internet / Android) et, quand il n’est pas
 * disponible (iPhone, iPad, Safari ordinateur, Firefox), affiche la marche à
 * suivre exacte pour ajouter l’application à l’écran d’accueil. Une fois
 * installée, l’application s’ouvre comme une application native, sans barre
 * d’adresse, et fonctionne hors ligne grâce au service worker.
 *
 * Toutes les détections sont pures et testables : elles prennent la chaîne
 * `navigator.userAgent` en paramètre.
 */

export type InstallPlatform = 'ios' | 'android' | 'desktop' | 'other';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface InstallStep {
  title: string;
  detail: string;
}

export const INSTALL_STORAGE_DISMISSED = 'reussite-offline-install-dismissed';

export function isIOS(userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''): boolean {
  const ua = userAgent || '';
  if (/iphone|ipod/i.test(ua)) return true;
  if (/ipad/i.test(ua)) return true;
  // iPadOS 13+ se présente comme un Macintosh tactile.
  return /macintosh/i.test(ua) && /mobile/i.test(ua);
}

export function isAndroid(userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''): boolean {
  return /android/i.test(userAgent || '');
}

/** v79.6 — PC Windows : le pack à télécharger et l’installation PWA y sont proposés. */
export function isWindows(userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''): boolean {
  const ua = userAgent || '';
  if (!ua) return false;
  if (/android/i.test(ua)) return false; // certains navigateurs Android mentionnent « Windows »
  return /windows/i.test(ua);
}

/** Plateforme d’installation, pour afficher les bonnes instructions. */
export function detectInstallPlatform(
  userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''
): InstallPlatform {
  const ua = userAgent || '';
  if (!ua) return 'other';
  if (isIOS(ua)) return 'ios';
  if (isAndroid(ua)) return 'android';
  if (/windows|macintosh|linux|cros/i.test(ua)) return 'desktop';
  return 'other';
}

/** L’application tourne-t-elle déjà comme une application installée ? */
export function isStandaloneMode(win: Window | null = typeof window !== 'undefined' ? window : null): boolean {
  if (!win) return false;
  const nav = win.navigator as Navigator & { standalone?: boolean };
  if (nav?.standalone === true) return true;
  try {
    return typeof win.matchMedia === 'function' && win.matchMedia('(display-mode: standalone)').matches;
  } catch {
    return false;
  }
}

/** Marche à suivre quand le navigateur ne propose pas d’invite automatique. */
export function getInstallSteps(platform: InstallPlatform): InstallStep[] {
  switch (platform) {
    case 'ios':
      return [
        {
          title: 'Ouvre le site dans Safari',
          detail: 'L’installation sur iPhone et iPad se fait depuis Safari (sur Chrome iOS, ouvre d’abord le site dans Safari).',
        },
        {
          title: 'Touche le bouton Partager',
          detail: 'C’est l’icône carré avec une flèche vers le haut, en bas de l’écran.',
        },
        {
          title: 'Choisis « Sur l’écran d’accueil »',
          detail: 'Fais défiler le menu puis touche « Ajouter ». L’icône Nova Éducation apparaît sur ton écran d’accueil.',
        },
        {
          title: 'Ouvre l’icône Nova Éducation',
          detail: 'L’application s’ouvre en plein écran, directement depuis ton écran d’accueil.',
        },
      ];
    case 'android':
      return [
        {
          title: 'Ouvre le menu du navigateur',
          detail: 'Touche les trois points ⋮ en haut à droite de Chrome, Edge ou Samsung Internet.',
        },
        {
          title: 'Choisis « Installer l’application »',
          detail: 'Selon le navigateur : « Installer l’application », « Ajouter à l’écran d’accueil » ou « Télécharger ».',
        },
        {
          title: 'Confirme l’installation',
          detail: 'Touche « Installer ». L’icône Nova Éducation reste sur ton écran d’accueil, sans passer par le lien.',
        },
        {
          title: 'Ouvre l’application',
          detail: 'Elle démarre en plein écran et continue de fonctionner en mode avion après le premier chargement.',
        },
      ];
    case 'desktop':
      return [
        {
          title: 'Repère l’icône d’installation',
          detail: 'Dans Chrome ou Edge, une icône d’écran avec une flèche apparaît à droite de la barre d’adresse.',
        },
        {
          title: 'Clique sur « Installer »',
          detail: 'Si l’icône est absente : menu ⋮ → « Installer Nova Éducation » (ou « Applications »).',
        },
        {
          title: 'Lance l’application installée',
          detail: 'Elle s’ouvre dans sa propre fenêtre, sans barre d’adresse, et se lance depuis le bureau.',
        },
        {
          title: 'Sur téléphone',
          detail: 'Ouvre la même adresse sur ton mobile pour l’installer directement sur l’écran d’accueil.',
        },
      ];
    default:
      return [
        {
          title: 'Ouvre le menu du navigateur',
          detail: 'Cherche « Installer l’application » ou « Ajouter à l’écran d’accueil » dans le menu.',
        },
        {
          title: 'Confirme l’ajout',
          detail: 'L’icône Nova Éducation est ajoutée à ton écran d’accueil ou à ton bureau.',
        },
        {
          title: 'Utilise-la sans le lien',
          detail: 'L’application s’ouvre ensuite directement, en plein écran, et reste à portée de main.',
        },
      ];
  }
}

/** Marche à suivre détaillée sur PC Windows (panneau « Windows »). */
export function getWindowsInstallSteps(): InstallStep[] {
  return [
    {
      title: 'Installer l’application sur ce PC',
      detail:
        'Clique sur « Installer sur cet ordinateur » : Windows ajoute Nova Éducation au menu Démarrer, avec sa propre fenêtre et sans barre d’adresse.',
    },
    {
      title: 'Ou télécharger le pack de raccourcis',
      detail:
        'Le fichier ZIP contient un lanceur et un raccourci qui ouvrent l’application en mode fenêtre, même sans installation préalable.',
    },
    {
      title: 'Travailler hors ligne',
      detail:
        'Après un premier chargement, les cours déjà ouverts restent disponibles sans réseau ; les progrès repartent vers le Cloud dès que la connexion revient.',
    },
    {
      title: 'Retrouver son compte',
      detail:
        'Le même compte qu’on téléphone : e-mail et mot de passe, ou « Continuer avec Google » une fois activé.',
    },
  ];
}

/** Phrase d’accroche adaptée à la plateforme. */
export function getInstallHint(platform: InstallPlatform): string {
  switch (platform) {
    case 'ios':
      return 'Sur iPhone / iPad : bouton Partager → « Sur l’écran d’accueil ».';
    case 'android':
      return 'Sur Android : menu ⋮ → « Installer l’application » (ou « Ajouter à l’écran d’accueil »).';
    case 'desktop':
      return 'Sur ordinateur : icône d’installation dans la barre d’adresse, ou menu ⋮ → « Installer ».';
    default:
      return 'Ajoute l’application à ton écran d’accueil pour l’ouvrir sans passer par le lien.';
  }
}

export function installPlatformLabel(
  platform: InstallPlatform,
  userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''
): string {
  switch (platform) {
    case 'ios':
      return 'iPhone / iPad';
    case 'android':
      return 'Android';
    case 'desktop':
      // v79.6 — sur PC Windows, la fenêtre parle de Windows, pas d’« ordinateur ».
      return isWindows(userAgent) ? 'PC Windows' : 'Ordinateur';
    default:
      return 'Téléphone ou tablette';
  }
}

/* ------------------------------------------------------------------ *
 * v50.2 — Téléchargement sur mobile « comme VendiAI »
 *
 * • `defaultInstallTab` ouvre directement le bon volet : APK sur Android
 *   (fichier installable, utilisable hors ligne), PWA sur iPhone / iPad.
 * • `openInstallApp` permet à n’importe quel bouton de l’application
 *   (bandeau mobile, panneau APK…) d’ouvrir la fenêtre de téléchargement.
 * • `installBannerVisible` / `dismissInstallBanner` gèrent la proposition
 *   faite sur mobile : visible tant que l’utilisateur n’a pas installé ni
 *   dit « plus tard », puis revient après sept jours.
 * ------------------------------------------------------------------ */

export type InstallTab = 'pwa' | 'apk' | 'windows';

export const INSTALL_APP_EVENT = 'reussite:install-app';
export const INSTALL_BANNER_KEY = 'reussite-offline-install-banner-v1';
export const INSTALL_BANNER_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

/** Volet ouvert par défaut selon la plateforme. */
export function defaultInstallTab(
  platform: InstallPlatform,
  userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''
): InstallTab {
  if (platform === 'android') return 'apk';
  if (platform === 'desktop' && isWindows(userAgent)) return 'windows';
  return 'pwa';
}

/** Ouvre la fenêtre « Télécharger l’application » depuis n’importe quel écran. */
export function openInstallApp(tab?: InstallTab): void {
  if (typeof window === 'undefined') return;
  const EventCtor = (window as unknown as { CustomEvent?: typeof CustomEvent }).CustomEvent ?? CustomEvent;
  window.dispatchEvent(new EventCtor(INSTALL_APP_EVENT, { detail: { tab } }));
}

interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
}

function safeStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage) return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** L’utilisateur a-t-il repoussé la proposition d’installation récemment ? */
export function isInstallBannerSnoozed(
  storage?: StorageLike | null,
  now: number = Date.now()
): boolean {
  const store = safeStorage(storage);
  if (!store) return false;
  try {
    const raw = store.getItem(INSTALL_BANNER_KEY);
    if (!raw) return false;
    const at = Number(raw);
    if (!Number.isFinite(at) || at <= 0) return true;
    return now - at < INSTALL_BANNER_SNOOZE_MS;
  } catch {
    return false;
  }
}

/** « Plus tard » : la proposition revient au bout d’une semaine. */
export function dismissInstallBanner(
  storage?: StorageLike | null,
  now: number = Date.now()
): void {
  const store = safeStorage(storage);
  if (!store) return;
  try {
    store.setItem(INSTALL_BANNER_KEY, String(now));
  } catch {
    /* stockage plein ou bloqué : la proposition reste visible */
  }
}

/** La proposition doit-elle être affichée ? */
export function shouldShowInstallBanner(options: {
  platform: InstallPlatform;
  installed: boolean;
  storage?: StorageLike | null;
  now?: number;
}): boolean {
  if (options.installed) return false;
  if (options.platform === 'desktop') return false;
  return !isInstallBannerSnoozed(options.storage, options.now ?? Date.now());
}
