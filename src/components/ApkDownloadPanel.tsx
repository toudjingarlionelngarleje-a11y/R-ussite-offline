import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Download, ExternalLink, Fingerprint, Share2, ShieldCheck, Smartphone } from 'lucide-react';
import { openPermissionsDialog, APK_PERMISSIONS } from '../lib/permissions';
import { readSaveData, detectInAppBrowserName } from '../lib/downloadDiagnostics';
import { EMBEDDED_RELEASE } from '../lib/appReleaseEmbedded';
import { APP_RELEASE_SITE_ORIGIN } from '../lib/appRelease';
import { isInstalledApp } from '../lib/offlineAccess';
// v62.0 — le téléchargement se fait DANS la page : progression, vérification
// de l’empreinte, puis enregistrement du fichier par le site lui-même.
import {
  fetchPublishedApkSha256,
  formatPercent,
  resolveApkSources,
  saveBlobToDevice,
  transferApk,
  transferReasonLabel,
  type ApkTransferProgress,
} from '../lib/apkTransfer';
import {
  APK_MIRROR_URL,
  blocksApkDownload,
  checkApkAvailability,
  chromeIntentUrl,
  detectInAppBrowser,
  inAppBrowserLabel,
  type ApkAvailability,
} from '../lib/apkDownload';

// v58.0 — adresse STABLE du téléchargement : elle ne change plus à chaque
// version. Les anciens liens (`/downloads/reussite-offline-5x.apk`) sont
// redirigés vers ce fichier par `vercel.json`, ce qui évite qu’un téléphone
// garde une page en cache pointant vers un APK supprimé (le serveur renvoyait
// alors la page HTML à la place du fichier).
// v80.1 — l’APK ne peut pas contenir sa propre empreinte : la calculer puis la
// recopier ici change le fichier, donc l’empreinte. Ces valeurs ne servent plus
// qu’à l’affichage indicatif ; la vérification réelle utilise l’empreinte
// **publiée**, lue à l’exécution (`/get/reussite-offline.apk.sha256`).
export const APK_VERSION = EMBEDDED_RELEASE?.version ?? '—';
export const APK_FILE = '/get/reussite-offline.apk';
export const APK_SHA256_FILE = '/get/reussite-offline.apk.sha256';
export const APK_SIZE_BYTES = 3782989;
/** Empreinte du manifeste compilé — jamais présentée comme celle du fichier servi. */
export const APK_SHA256 = EMBEDDED_RELEASE?.apk?.sha256 ?? null;

export const formatApkSize = (bytes: number = APK_SIZE_BYTES): string =>
  `${(bytes / 1024).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} Ko`;

/**
 * v50.0 — Téléchargement de la version APK Android.
 *
 * L’APK est servi directement par l’application (`/downloads/…apk`), signé
 * v2 + v3, avec sa propre icône et les demandes d’autorisation intégrées.
 */
export const APK_FILE_NAME = 'reussite-offline.apk';

export const ApkDownloadPanel: React.FC = () => {
  const [showHash, setShowHash] = useState(false);
  const [shareState, setShareState] = useState<'idle' | 'copied' | 'shared' | 'error'>('idle');
  // v59.0 — vérification réelle du fichier + navigateurs intégrés
  const [availability, setAvailability] = useState<ApkAvailability | null>(null);
  // v71.0 — l’empreinte publiée par le serveur est affichée dès qu’elle est connue :
  // la constante embarquée n’est qu’un repli (un APK ne peut pas contenir sa propre empreinte).
  const [publishedSha256, setPublishedSha256] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  // v61.0 — cause n°1 des « rien ne se passe » : mode Économiseur de données.
  const [saveData, setSaveData] = useState(false);
  // v62.0 — téléchargement intégré (progression + vérification + secours).
  const [transferPhase, setTransferPhase] = useState<'idle' | 'working' | 'saved' | 'failed'>('idle');
  const [transferProgress, setTransferProgress] = useState<ApkTransferProgress>({
    received: 0,
    total: APK_SIZE_BYTES,
    ratio: 0,
  });
  const [transferDetail, setTransferDetail] = useState<string | null>(null);
  const [savedToDevice, setSavedToDevice] = useState(false);
  const inApp = useMemo(() => detectInAppBrowser(), []);
  const chromeUrl = useMemo(() => {
    if (typeof window === 'undefined') return null;
    return chromeIntentUrl(`${window.location.origin}${APK_FILE}?apk=1`);
  }, []);

  useEffect(() => {
    setSaveData(readSaveData());
  }, []);

  useEffect(() => {
    let mounted = true;
    void checkApkAvailability(APK_FILE).then((result) => {
      if (mounted) setAvailability(result);
    });
    void fetchPublishedApkSha256().then((value) => {
      if (mounted && value) setPublishedSha256(value);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const startInSiteDownload = useCallback(async () => {
    if (transferPhase === 'working') return;
    setTransferPhase('working');
    setTransferDetail(null);
    setSavedToDevice(false);
    setTransferProgress({ received: 0, total: APK_SIZE_BYTES, ratio: 0 });
    // v64.0 — l’empreinte publiée par le serveur prime sur la constante embarquée.
    const publishedSha = await fetchPublishedApkSha256();
    const outcome = await transferApk({
      sources: resolveApkSources(),
      expectedBytes: APK_SIZE_BYTES,
      // v80.1 — pas d’empreinte codée en dur : on ne vérifie que l’empreinte
      // réellement publiée, sinon la taille (tolérance de 1 % / 4 Kio).
      expectedSha256: publishedSha ?? null,
      onProgress: (next) => setTransferProgress(next),
    });
    if (outcome.ok && outcome.blob) {
      setSavedToDevice(saveBlobToDevice(outcome.blob, APK_FILE_NAME));
      setTransferPhase('saved');
      return;
    }
    setTransferDetail(
      outcome.attempts.length > 0
        ? outcome.attempts.map((attempt) => `${attempt.label} : ${transferReasonLabel(attempt.reason)}`).join(' · ')
        : transferReasonLabel(outcome.reason)
    );
    setTransferPhase('failed');
  }, [transferPhase]);

  const copyApkLink = useCallback(async () => {
    const url = `${typeof window !== 'undefined' ? window.location.origin : ''}${APK_FILE}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(false);
    }
  }, []);

  // v50.2 — envoyer le fichier sur son téléphone depuis un ordinateur.
  const shareDownload = useCallback(async () => {
    const url =
      typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}${APK_FILE}`
        : APK_FILE;
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;
    try {
      if (nav?.share) {
        await nav.share({
          title: 'Nova Éducation — application Android',
          text: `Télécharge l’application Nova Éducation (APK ${formatApkSize()}, Android 7+) :`,
          url,
        });
        setShareState('shared');
        return;
      }
      if (nav?.clipboard?.writeText) {
        await nav.clipboard.writeText(url);
        setShareState('copied');
        return;
      }
      setShareState('error');
    } catch {
      setShareState('error');
    }
  }, []);

  /*
   * v80.2 — dans l’application installée, ce panneau n’avait rien à télécharger :
   * `/get/reussite-offline.apk` est servi par le serveur local de l’APK, qui ne
   * contient pas l’APK. La vérification répondait « fichier prêt », puis le
   * téléchargement échouait sur « Le serveur a renvoyé une page HTML au lieu de
   * l’APK ». On le dit une fois, clairement, sans bouton qui ne peut pas marcher.
   */
  if (isInstalledApp()) {
    return (
      <div
        data-testid="apk-panel-installed"
        className="rounded-2xl border border-emerald-300 bg-emerald-50 p-3 dark:border-emerald-800 dark:bg-emerald-950/40"
      >
        <p className="flex items-center gap-2 text-sm font-extrabold text-emerald-900 dark:text-emerald-100">
          <Check className="h-4 w-4" /> Tu utilises déjà l’application installée
        </p>
        <p className="mt-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
          Version {APK_VERSION} · Android 7.0+ · aucune mise à jour à télécharger ici.
        </p>
        <p className="mt-2 text-[11px] leading-relaxed text-emerald-800/90 dark:text-emerald-200/90">
          Une version plus récente se trouve sur le site. Ouvre cette page dans le navigateur du téléphone :
          le fichier s’installe par-dessus celle-ci, sans rien perdre.
        </p>
        <a
          href={`${APP_RELEASE_SITE_ORIGIN}/telecharger`}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
        >
          <ExternalLink className="h-3.5 w-3.5" /> Ouvrir la page de téléchargement
        </a>
      </div>
    );
  }

  return (
    <div data-testid="apk-panel">
      <div className="flex items-start gap-3">
        <img
          src="/apk/icon-192.png"
          alt="Icône de l’application Android Nova Éducation"
          width={64}
          height={64}
          className="h-16 w-16 shrink-0 rounded-2xl shadow-md"
          data-testid="apk-icon"
        />
        <div className="min-w-0">
          <p className="text-sm font-extrabold text-slate-900 dark:text-white">Nova Éducation — APK</p>
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Version {APK_VERSION} · Android 7.0+ · {formatApkSize()}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Icône dédiée sur l’écran d’accueil, ouverture plein écran, rappels de série et micro demandés au bon
            moment.
          </p>
        </div>
      </div>

      {saveData && (
        <div
          className="mt-3 rounded-xl border border-rose-300 bg-rose-50 p-2.5 text-[11px] leading-relaxed text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
          data-testid="apk-savedata-warning"
        >
          <p className="flex items-start gap-1.5 font-bold">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Mode « Économiseur de données » activé : Chrome bloque les téléchargements.
          </p>
          <p className="mt-1">
            Désactive-le (Chrome ⋮ → Paramètres → Économiseur de données → Désactivé), recharge cette page, puis
            retélécharge.
          </p>
        </div>
      )}

      {inApp && blocksApkDownload(inApp) && (
        <div
          className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          data-testid="apk-inapp-warning"
        >
          <p className="flex items-start gap-1.5 font-bold">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Tu es dans {inAppBrowserLabel(inApp)} : ce navigateur ne peut pas enregistrer une application.
          </p>
          <p className="mt-1">
            Ouvre cette page dans <strong>Chrome</strong> pour télécharger et installer l’APK.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {chromeUrl && (
              <a
                href={chromeUrl}
                className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-3 text-[11px] font-extrabold text-white"
                data-testid="apk-open-chrome"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Ouvrir dans Chrome
              </a>
            )}
            <button
              type="button"
              onClick={() => void copyApkLink()}
              className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-amber-400 bg-white/70 px-3 text-[11px] font-bold text-amber-900 dark:border-amber-700 dark:bg-slate-900/60 dark:text-amber-200"
              data-testid="apk-copy-link"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
              {copiedLink ? 'Lien copié' : 'Copier le lien'}
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => void startInSiteDownload()}
        className="mt-3 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white shadow-md transition hover:bg-emerald-700"
        data-testid="apk-download-link"
      >
        <Download className="h-4 w-4" />
        {transferPhase === 'working'
          ? `Téléchargement… ${formatPercent(transferProgress.ratio)}`
          : `Télécharger l’APK (${formatApkSize()})`}
      </button>
      {transferPhase === 'working' && (
        <div className="mt-1.5" data-testid="apk-progress">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all"
              style={{ width: `${Math.round((transferProgress.ratio ?? 0) * 70) + 5}%` }}
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round((transferProgress.ratio ?? 0) * 100)}
            />
          </div>
        </div>
      )}
      {transferPhase === 'saved' && (
        <p
          className="mt-1.5 rounded-lg bg-emerald-50 px-2 py-1.5 text-[11px] font-bold leading-relaxed text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
          data-testid="apk-transfer-success"
        >
          <Check className="mr-1 inline h-3 w-3" /> Fichier reçu et vérifié.{' '}
          {savedToDevice
            ? 'Ouvre la notification de téléchargement, touche reussite-offline.apk puis « Installer ».'
            : 'Utilise le lien direct ci-dessous pour l’enregistrer.'}
        </p>
      )}
      {transferPhase === 'failed' && (
        <p
          className="mt-1.5 rounded-lg bg-rose-50 px-2 py-1.5 text-[11px] font-bold leading-relaxed text-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
          data-testid="apk-transfer-error"
        >
          <AlertTriangle className="mr-1 inline h-3 w-3" /> Téléchargement inachevé : {transferDetail}
        </p>
      )}
      <p className="mt-1.5 text-[10.5px] font-bold">
        <a
          href="/telecharger"
          className="text-emerald-700 underline underline-offset-2 dark:text-emerald-300"
          data-testid="apk-full-page-link"
        >
          Ouvrir la page de téléchargement (progression et vérification)
        </a>
      </p>
      <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
        Le téléchargement ne démarre pas ?{' '}
        <a
          href={APK_FILE}
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold text-blue-700 underline underline-offset-2 dark:text-blue-300"
          data-testid="apk-direct-link"
        >
          Ouvre le fichier par le lien direct
        </a>
        .
      </p>

      <p className="mt-1 text-[10.5px] font-bold">
        <a
          href="/install.html"
          className="text-emerald-700 underline underline-offset-2 dark:text-emerald-300"
          data-testid="apk-install-guide"
        >
          Guide d’installation pas à pas (Chrome, Play Protect, « Application non installée »)
        </a>
      </p>

      <p
        className="mt-1 flex items-center gap-1.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400"
        data-testid="apk-availability"
      >
        {availability === null ? (
          <>Vérification du fichier…</>
        ) : availability.ok ? (
          <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
            <Check className="h-3 w-3" /> Fichier prêt · {formatApkSize(availability.bytes ?? APK_SIZE_BYTES)}
          </span>
        ) : (
          <span className="flex items-center gap-1 text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-3 w-3" /> Téléchargement bloqué sur ce réseau ({availability.status}) — utilise
            le miroir ci-dessous.
          </span>
        )}
      </p>
      <p className="mt-1 text-[11px] font-bold">
        <a
          href={APK_MIRROR_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-700 underline underline-offset-2 dark:text-blue-300"
          data-testid="apk-mirror-link"
        >
          Autre lien de téléchargement (miroir)
        </a>
      </p>

      <div className="mt-1.5 flex items-center justify-between gap-2">
        <p className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
          Fichier {APK_FILE_NAME} · {formatApkSize()} · Android 7.0+
        </p>
        <button
          type="button"
          onClick={() => void shareDownload()}
          className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold text-blue-700 underline-offset-2 hover:underline dark:text-blue-300"
          data-testid="apk-share-link"
        >
          {shareState === 'copied' || shareState === 'shared' ? (
            <Check className="h-3 w-3 text-emerald-600" />
          ) : (
            <Share2 className="h-3 w-3" />
          )}
          {shareState === 'copied'
            ? 'Lien copié'
            : shareState === 'shared'
            ? 'Lien partagé'
            : shareState === 'error'
            ? 'Copie impossible'
            : 'Envoyer sur mon téléphone'}
        </button>
      </div>

      <ol className="mt-3 space-y-2">
        {[
          {
            title: 'Accepte les avertissements',
            detail:
              'Chrome peut afficher « Ce type de fichier peut nuire à ton appareil » → « Télécharger quand même ». Puis « Installer des applications inconnues » → autorise pour Chrome.',
          },
          {
            title: 'Ouvre le fichier téléchargé',
            detail: `Touche ${APK_FILE_NAME} dans les notifications ou dans « Téléchargements », puis « Installer ».`,
          },
          {
            title: 'Lance l’application',
            detail:
              'Si Google Play Protect prévient que l’application n’est pas connue : « Plus de détails » → « Installer quand même ». Si Android dit « Application non installée », désinstalle l’ancienne version puis réinstalle.',
          },
        ].map((step, index) => (
          <li key={step.title} className="flex gap-2.5">
            <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[10px] font-extrabold text-white dark:bg-amber-400 dark:text-slate-950">
              {index + 1}
            </span>
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">{step.title}</p>
              <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">{step.detail}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-3 rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
        <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Autorisations demandées
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {APK_PERMISSIONS.map((permission) => (
            <span
              key={permission.label}
              title={`${permission.detail}${permission.required ? ' (obligatoire)' : ' (facultatif)'}`}
              className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700"
            >
              {permission.required ? '' : 'Facultatif · '}
              {permission.label}
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => openPermissionsDialog()}
          className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-700 underline-offset-2 hover:underline dark:text-blue-300"
          data-testid="apk-manage-permissions"
        >
          <Smartphone className="h-3.5 w-3.5" /> Gérer les autorisations de l’application
        </button>
      </div>

      <button
        type="button"
        onClick={() => setShowHash((value) => !value)}
        className="mt-2 inline-flex items-center gap-1.5 text-[10px] font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
      >
        <Fingerprint className="h-3.5 w-3.5" /> {showHash ? 'Masquer' : 'Vérifier'} l’empreinte SHA-256
      </button>
      {showHash && (
        <p className="mt-1 break-all rounded-lg bg-slate-100 px-2 py-1.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {publishedSha256 ??
            'Empreinte indisponible hors connexion — compare-la sur /get/reussite-offline.apk.sha256 avant d’installer.'}
        </p>
      )}
      <p className="mt-2 text-[10px] leading-relaxed text-slate-400 dark:text-slate-500">
        APK signé (schémas v2 et v3). Les mises à jour s’installent par-dessus la version précédente. Tu peux aussi
        utiliser l’onglet « Mobile (PWA) » si tu préfères ne rien installer.
      </p>
    </div>
  );
};
