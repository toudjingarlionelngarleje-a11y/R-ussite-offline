/**
 * v59.0 — Téléchargement de l’APK : détection de l’environnement et secours.
 *
 * Sur le terrain, un APK ne se télécharge pas pour deux raisons très concrètes :
 *   1. la page est ouverte dans un **navigateur intégré** (WhatsApp, Facebook,
 *      Instagram, Opera Mini…) qui refuse les fichiers `.apk` ;
 *   2. le réseau ou le navigateur bloque le fichier servi par le site.
 *
 * Ce module fournit des détections pures (testables) et un contrôle de
 * disponibilité réel du fichier, afin que l’application puisse proposer
 * immédiatement « Ouvrir dans Chrome » et un **miroir GitHub** au lieu
 * d’échouer en silence.
 */

export const APK_MIRROR_URL =
  'https://cdn.jsdelivr.net/gh/toudjingarlionelngarleje-a11y/R-ussite-offline@v59.0/public/get/reussite-offline.apk';

export type InAppBrowser = 'whatsapp' | 'facebook' | 'instagram' | 'opera-mini' | 'other' | null;

/** Navigateur intégré (WebView d’une messagerie / réseau social) ? */
export function detectInAppBrowser(userAgent?: string): InAppBrowser {
  const ua = (userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')) || '';
  const lower = ua.toLowerCase();
  if (lower.includes('whatsapp')) return 'whatsapp';
  if (lower.includes('fban') || lower.includes('fbav') || lower.includes('fb_iab')) return 'facebook';
  if (lower.includes('instagram')) return 'instagram';
  if (lower.includes('opera mini') || lower.includes('opios') || lower.includes('opera mini/')) return 'opera-mini';
  if (lower.includes('; wv)') || lower.includes('version/4.0') && lower.includes('android')) return 'other';
  return null;
}

export function inAppBrowserLabel(browser: InAppBrowser): string {
  switch (browser) {
    case 'whatsapp':
      return 'WhatsApp';
    case 'facebook':
      return 'Facebook';
    case 'instagram':
      return 'Instagram';
    case 'opera-mini':
      return 'Opera Mini';
    case 'other':
      return 'un navigateur intégré';
    default:
      return '';
  }
}

/** Une WebView de messagerie ne sait pas enregistrer un APK : il faut Chrome. */
export function blocksApkDownload(browser: InAppBrowser): boolean {
  return browser !== null;
}

/**
 * Lien « intent » Android : ouvre l’URL dans Chrome, même depuis une WebView.
 * Renvoie `null` hors Android (iOS ne sait pas installer un APK).
 */
export function chromeIntentUrl(url: string, userAgent?: string): string | null {
  const ua = userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  if (!/android/i.test(ua || '')) return null;
  const scheme = url.startsWith('https://') ? 'https' : 'http';
  const rest = url.replace(/^https?:\/\//, '');
  return `intent://${rest}#Intent;scheme=${scheme};package=com.android.chrome;end`;
}

export interface ApkAvailability {
  /** Le fichier est joignable et ressemble bien à un APK. */
  ok: boolean;
  /** Taille annoncée en octets, si le serveur l’envoie. */
  bytes: number | null;
  /** Code HTTP ou message d’erreur lisible. */
  status: string;
}

export const APK_MIN_BYTES = 1_000_000;

/** Un APK est-il réellement téléchargeable depuis cette page ? */
export async function checkApkAvailability(
  url: string,
  timeoutMs = 5000
): Promise<ApkAvailability> {
  if (typeof fetch !== 'function') return { ok: false, bytes: null, status: 'fetch indisponible' };
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetch(url, {
      method: 'HEAD',
      cache: 'no-store',
      signal: controller ? controller.signal : undefined,
    });
    const length = Number(response.headers.get('content-length') ?? '0');
    const type = (response.headers.get('content-type') ?? '').toLowerCase();
    if (!response.ok) return { ok: false, bytes: length || null, status: `HTTP ${response.status}` };
    // Le piège historique : recevoir du HTML à la place de l’APK.
    if (type.includes('text/html')) return { ok: false, bytes: length || null, status: 'page HTML reçue' };
    if (length && length < APK_MIN_BYTES) return { ok: false, bytes: length, status: 'fichier incomplet' };
    return { ok: true, bytes: length || null, status: 'fichier prêt' };
  } catch {
    return { ok: false, bytes: null, status: 'réseau bloqué' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
