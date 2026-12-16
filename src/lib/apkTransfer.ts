/**
 * v62.0 — Téléchargement de l’application DANS le site (et pas seulement par un
 * lien que le navigateur peut refuser d’ouvrir).
 *
 * Jusqu’ici, le bouton était un simple `<a download>` : le navigateur prenait
 * la main, et quand il refusait (Économiseur de données, WebView, gestionnaire
 * de téléchargement absent, avertissement jamais affiché) l’utilisateur ne
 * voyait *rien se passer*. Ici, c’est la page qui :
 *
 *   1. récupère le fichier elle-même, avec une **progression réelle** (octets) ;
 *   2. **vérifie** ce qu’elle a reçu : type MIME (jamais du HTML), taille
 *      attendue et empreinte **SHA-256** ;
 *   3. l’**enregistre** sur l’appareil (Blob + lien de téléchargement) ;
 *   4. en cas d’échec, **essaie automatiquement les autres adresses** (fichier
 *      versionné du site, puis miroir jsDelivr) avant de renvoyer vers le
 *      téléchargement classique.
 *
 * Toutes les fonctions réseau acceptent un `fetchImpl` injectable : les tests
 * peuvent donc simuler un réseau lent, un fichier tronqué ou un faux HTML.
 */

import { APP_VERSION_CODE } from './appVersion';

export const APK_SITE_PATH = '/get/reussite-offline.apk';
// v80.3 — ce chemin était figé sur la v98 alors que l’application livrait la
// v110 : la deuxième adresse de secours servait donc un APK **deux versions plus
// ancien**, et la vérification d’empreinte échouait (« empreinte différente de
// celle publiée ») — ou installait une version périmée si l’empreinte manquait.
// Il est maintenant calculé depuis le code de version, la seule source de vérité.
export const APK_VERSIONED_PATH = `/downloads/reussite-offline-${APP_VERSION_CODE}.apk`;
export const APK_MIRROR_URL =
  'https://cdn.jsdelivr.net/gh/toudjingarlionelngarleje-a11y/R-ussite-offline@v80.19/public/get/reussite-offline.apk';

/** En dessous de cette taille, ce n’est pas un APK : c’est une page d’erreur. */
export const APK_MIN_BYTES = 1_000_000;

export type ApkSourceId = 'site' | 'versioned' | 'mirror';

export interface ApkSource {
  id: ApkSourceId;
  label: string;
  url: string;
}

export interface ApkTransferProgress {
  received: number;
  total: number | null;
  ratio: number | null;
}

export type TransferReason =
  | 'ok'
  | 'network'
  | 'html'
  | 'too-small'
  | 'sha-mismatch'
  | 'aborted'
  | 'unsupported';

export interface ApkAttempt {
  sourceId: ApkSourceId;
  label: string;
  ok: boolean;
  reason: TransferReason;
  detail: string;
}

export interface ApkFileCheck {
  ok: boolean;
  reason: TransferReason;
  detail: string;
}

export interface ApkTransferResult {
  ok: boolean;
  reason: TransferReason;
  detail: string;
  bytes: number;
  sha256: string | null;
  source: ApkSource | null;
  blob: Blob | null;
  attempts: ApkAttempt[];
}

export const TRANSFER_REASON_LABELS: Record<TransferReason, string> = {
  ok: 'fichier reçu et vérifié',
  network: 'réseau bloqué ou coupé',
  html: 'une page HTML est revenue à la place du fichier',
  'too-small': 'fichier incomplet',
  'sha-mismatch': 'empreinte différente de celle publiée',
  aborted: 'téléchargement interrompu',
  unsupported: 'navigateur sans téléchargement en mémoire',
};

export function transferReasonLabel(reason: TransferReason): string {
  return TRANSFER_REASON_LABELS[reason] ?? reason;
}

/** « 3,5 Mo » — taille lisible, virgule française. */
export function formatMegaBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '—';
  // v80.19 — même unité que la page /install (Mo décimaux) : 3 807 566 octets
  // s'annoncent « 3,8 Mo » partout, et non « 3,6 Mo » ici.
  const mo = bytes / 1_000_000;
  return `${mo.toFixed(mo >= 10 ? 0 : 1).replace('.', ',')} Mo`;
}

export function formatPercent(ratio: number | null | undefined): string {
  if (ratio === null || ratio === undefined || Number.isNaN(ratio)) return '';
  return `${Math.max(0, Math.min(100, Math.round(ratio * 100)))} %`;
}

/**
 * Adresses essayées, dans l’ordre : le site d’abord (le plus rapide), puis le
 * fichier versionné, puis le miroir GitHub qui ne dépend pas de Vercel.
 */
export function resolveApkSources(options?: {
  origin?: string | null;
  versionedPath?: string;
  mirrorUrl?: string;
}): ApkSource[] {
  const rawOrigin = options?.origin ?? (typeof window !== 'undefined' ? window.location?.origin : '') ?? '';
  const origin = rawOrigin && rawOrigin !== 'null' ? rawOrigin.replace(/\/+$/, '') : '';
  const versionedPath = options?.versionedPath ?? APK_VERSIONED_PATH;
  const mirrorUrl = options?.mirrorUrl ?? APK_MIRROR_URL;
  return [
    { id: 'site', label: 'Lien du site', url: `${origin}${APK_SITE_PATH}` },
    { id: 'versioned', label: 'Fichier de la version', url: `${origin}${versionedPath}` },
    { id: 'mirror', label: 'Miroir GitHub (jsDelivr)', url: mirrorUrl },
  ];
}

/** Empreinte SHA-256 d’un Blob, ou `null` si le navigateur ne la calcule pas. */
/**
 * v64.0 — Empreinte **publiée** à côté du fichier (`/get/reussite-offline.apk.sha256`).
 *
 * L’APK embarque une constante SHA-256, mais un APK ne peut pas contenir sa
 * propre empreinte définitive (elle change à chaque recompilation). L’empreinte
 * publiée par le serveur est donc prioritaire : la vérification reste exacte
 * même pour une version installée plus ancienne.
 */
export async function fetchPublishedApkSha256(signal?: AbortSignal): Promise<string | null> {
  try {
    if (typeof fetch !== 'function') return null;
    const res = await fetch('/get/reussite-offline.apk.sha256', { cache: 'no-store', signal });
    if (!res.ok) return null;
    const text = (await res.text()).trim();
    const match = text.match(/[a-f0-9]{64}/i);
    return match ? match[0].toLowerCase() : null;
  } catch {
    return null;
  }
}

export async function sha256OfBlob(blob: Blob): Promise<string | null> {
  try {
    const cryptoApi: Crypto | undefined = typeof crypto !== 'undefined' ? crypto : undefined;
    if (!cryptoApi?.subtle) return null;
    const buffer = await blob.arrayBuffer();
    const digest = await cryptoApi.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return null;
  }
}

/**
 * Le fichier reçu est-il bien l’APK annoncé ?
 * L’absence d’empreinte n’est pas bloquante (certains navigateurs la refusent
 * hors HTTPS), mais une empreinte **différente** l’est.
 */
export function checkApkFile(input: {
  bytes: number;
  sha256?: string | null;
  contentType?: string | null;
  expectedBytes?: number | null;
  expectedSha256?: string | null;
  minBytes?: number;
}): ApkFileCheck {
  const minBytes = input.minBytes ?? APK_MIN_BYTES;
  const contentType = (input.contentType ?? '').toLowerCase();
  if (contentType.includes('text/html')) {
    return { ok: false, reason: 'html', detail: 'Le serveur a renvoyé une page HTML au lieu de l’APK.' };
  }
  if (input.bytes < minBytes) {
    return {
      ok: false,
      reason: 'too-small',
      detail: `Fichier incomplet : ${input.bytes.toLocaleString('fr-FR')} octets reçus (minimum ${minBytes.toLocaleString('fr-FR')}).`,
    };
  }
  // v73.0 — l’empreinte SHA-256 fait foi. La taille exacte embarquée peut être
  // légèrement obsolète (l’APK ne peut pas contenir sa propre empreinte : chaque
  // reconstruction change de quelques octets) : une empreinte vérifiée l’emporte,
  // sinon on tolère 1 % d’écart plutôt que de refuser un fichier complet.
  const shaProvided = Boolean(input.expectedSha256 && input.sha256);
  const shaMatches =
    shaProvided &&
    (input.sha256 as string).toLowerCase() === (input.expectedSha256 as string).toLowerCase();
  if (shaProvided && !shaMatches) {
    return { ok: false, reason: 'sha-mismatch', detail: 'L’empreinte SHA-256 ne correspond pas à celle publiée.' };
  }
  if (!shaMatches && input.expectedBytes && input.expectedBytes > 0 && input.bytes !== input.expectedBytes) {
    const tolerance = Math.max(4096, Math.round(input.expectedBytes * 0.01));
    if (Math.abs(input.bytes - input.expectedBytes) > tolerance) {
      return {
        ok: false,
        reason: 'too-small',
        detail: `Taille reçue ${input.bytes.toLocaleString('fr-FR')} octets au lieu de ${input.expectedBytes.toLocaleString('fr-FR')}.`,
      };
    }
  }
  return { ok: true, reason: 'ok', detail: 'Fichier reçu au complet.' };
}

type FetchLike = typeof fetch;

/**
 * Récupère un fichier en mémoire en remontant la progression réelle.
 * Utilise `response.body.getReader()` quand il existe ; sinon retombe sur
 * `response.blob()` (progression alors inconnue, mais résultat identique).
 */
export async function fetchApkSource(
  source: ApkSource,
  options: {
    onProgress?: (progress: ApkTransferProgress) => void;
    fetchImpl?: FetchLike;
    signal?: AbortSignal;
    check?: Pick<Parameters<typeof checkApkFile>[0], 'expectedBytes' | 'expectedSha256' | 'minBytes'>;
  } = {}
): Promise<{ ok: boolean; reason: TransferReason; detail: string; blob: Blob | null; bytes: number; sha256: string | null }> {
  const fetchImpl: FetchLike | undefined = options.fetchImpl ?? (typeof fetch === 'function' ? fetch : undefined);
  if (!fetchImpl) {
    return { ok: false, reason: 'unsupported', detail: 'Ce navigateur ne sait pas télécharger en mémoire.', blob: null, bytes: 0, sha256: null };
  }

  let response: Response;
  try {
    response = await fetchImpl(source.url, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'omit',
      signal: options.signal,
    });
  } catch {
    return { ok: false, reason: 'network', detail: 'Le réseau a refusé la demande.', blob: null, bytes: 0, sha256: null };
  }

  if (!response.ok) {
    return {
      ok: false,
      reason: 'network',
      detail: `Le serveur a répondu ${response.status}.`,
      blob: null,
      bytes: 0,
      sha256: null,
    };
  }

  const contentType = response.headers.get('content-type');
  if ((contentType ?? '').toLowerCase().includes('text/html')) {
    return { ok: false, reason: 'html', detail: 'Le serveur a renvoyé une page HTML au lieu de l’APK.', blob: null, bytes: 0, sha256: null };
  }

  const announced = Number(response.headers.get('content-length') ?? '0');
  const total = Number.isFinite(announced) && announced > 0 ? announced : null;

  let bytes = 0;
  let blob: Blob;

  try {
    if (response.body && typeof response.body.getReader === 'function') {
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          bytes += value.byteLength;
          options.onProgress?.({ received: bytes, total, ratio: total ? bytes / total : null });
        }
      }
      blob = new Blob(chunks as BlobPart[], { type: 'application/vnd.android.package-archive' });
      bytes = blob.size;
    } else {
      blob = await response.blob();
      bytes = blob.size;
      options.onProgress?.({ received: bytes, total, ratio: total ? bytes / total : 1 });
    }
  } catch {
    return {
      ok: false,
      reason: options.signal?.aborted ? 'aborted' : 'network',
      detail: options.signal?.aborted ? 'Téléchargement interrompu.' : 'La connexion a été coupée pendant le transfert.',
      blob: null,
      bytes,
      sha256: null,
    };
  }

  const sha256 = await sha256OfBlob(blob);
  const check = checkApkFile({ bytes, sha256, contentType, ...(options.check ?? {}) });
  return { ok: check.ok, reason: check.reason, detail: check.detail, blob: check.ok ? blob : null, bytes, sha256 };
}

/**
 * Essaie chaque adresse jusqu’à obtenir un fichier **vérifié**.
 * `onAttempt` est appelé pour chaque échec (l’interface les affiche), et
 * `onProgress` reflète la tentative en cours.
 */
export async function transferApk(options: {
  sources?: ApkSource[];
  expectedBytes?: number | null;
  expectedSha256?: string | null;
  minBytes?: number;
  onProgress?: (progress: ApkTransferProgress) => void;
  onAttempt?: (attempt: ApkAttempt) => void;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
} = {}): Promise<ApkTransferResult> {
  const sources = options.sources ?? resolveApkSources();
  const attempts: ApkAttempt[] = [];

  for (const source of sources) {
    const result = await fetchApkSource(source, {
      onProgress: options.onProgress,
      fetchImpl: options.fetchImpl,
      signal: options.signal,
      check: {
        expectedBytes: options.expectedBytes ?? null,
        expectedSha256: options.expectedSha256 ?? null,
        minBytes: options.minBytes,
      },
    });

    const attempt: ApkAttempt = {
      sourceId: source.id,
      label: source.label,
      ok: result.ok,
      reason: result.reason,
      detail: result.detail,
    };
    attempts.push(attempt);
    if (result.ok) {
      return {
        ok: true,
        reason: 'ok',
        detail: result.detail,
        bytes: result.bytes,
        sha256: result.sha256,
        source,
        blob: result.blob,
        attempts,
      };
    }
    options.onAttempt?.(attempt);
    if (result.reason === 'aborted') {
      return {
        ok: false,
        reason: 'aborted',
        detail: result.detail,
        bytes: result.bytes,
        sha256: null,
        source: null,
        blob: null,
        attempts,
      };
    }
  }

  return {
    ok: false,
    reason: 'network',
    detail: 'Aucune des adresses n’a livré le fichier complet.',
    bytes: 0,
    sha256: null,
    source: null,
    blob: null,
    attempts,
  };
}

/**
 * Enregistre le fichier sur l’appareil : URL temporaire + lien `download`
 * cliqué par le site. Renvoie `false` si le navigateur ne sait pas le faire
 * (l’interface proposera alors le lien direct, qui reste valable).
 */
export function saveBlobToDevice(
  blob: Blob,
  fileName: string,
  doc: Document | null = typeof document !== 'undefined' ? document : null
): boolean {
  if (!doc || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
  let url: string | null = null;
  try {
    url = URL.createObjectURL(blob);
    const anchor = doc.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    doc.body.appendChild(anchor);
    anchor.click();
    doc.body.removeChild(anchor);
    // Laisse au navigateur le temps d’ouvrir le flux avant de le libérer.
    setTimeout(() => {
      try {
        if (url) URL.revokeObjectURL(url);
      } catch {
        /* rien */
      }
    }, 60_000);
    return true;
  } catch {
    if (url) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        /* rien */
      }
    }
    return false;
  }
}
