import React, { useEffect, useMemo, useState } from 'react';
import { Download, Info, Share2, Smartphone, X } from 'lucide-react';
import { APK_FILE, APK_FILE_NAME, formatApkSize } from './ApkDownloadPanel';
import { APK_MIRROR_URL, detectInAppBrowser, inAppBrowserLabel, chromeIntentUrl } from '../lib/apkDownload';
import { isInstalledApp } from '../lib/offlineAccess';
import {
  defaultInstallTab,
  detectInstallPlatform,
  dismissInstallBanner,
  isStandaloneMode,
  openInstallApp,
  shouldShowInstallBanner,
} from '../lib/pwaInstall';

/**
 * v50.2 — Proposition de téléchargement sur mobile.
 *
 * Sur Android, la carte propose directement le fichier APK (un seul geste,
 * comme un bundle de release) ; sur iPhone / iPad, elle ouvre la marche à
 * suivre « Sur l’écran d’accueil ». « Plus tard » la masque une semaine.
 */
export const MobileDownloadBanner: React.FC = () => {
  const platform = useMemo(() => detectInstallPlatform(), []);
  // v59.0 — WhatsApp / Facebook / Instagram ne savent pas enregistrer un APK.
  const inApp = useMemo(() => detectInAppBrowser(), []);
  const chromeUrl = useMemo(
    () => (typeof window === 'undefined' ? null : chromeIntentUrl(`${window.location.origin}${APK_FILE}?apk=1`)),
    []
  );
  const [installed, setInstalled] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    // v80.2 — dans l’APK, `isStandaloneMode()` est faux : sans ce test,
    // l’application installée proposait de télécharger… elle-même.
    setInstalled(isStandaloneMode() || isInstalledApp());
    const onInstalled = () => {
      setInstalled(true);
      setHidden(true);
    };
    window.addEventListener('appinstalled', onInstalled);
    return () => window.removeEventListener('appinstalled', onInstalled);
  }, []);

  if (hidden) return null;
  if (!shouldShowInstallBanner({ platform, installed })) return null;

  const isAndroid = platform === 'android';
  const isIos = platform === 'ios';

  const snooze = () => {
    dismissInstallBanner();
    setHidden(true);
  };

  return (
    <section
      className="no-print mb-3 flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/80 px-2.5 py-2 shadow-sm lg:hidden dark:border-blue-900/60 dark:bg-blue-950/40"
      aria-label="Installer l’application sur ton téléphone"
      data-testid="mobile-download-banner"
    >
      {/* v80.35 — « Réduire les bannières d'installation. » Une seule ligne :
          l'icône, ce que ça donne, un bouton. Les explications (progression,
          vérification, guide) vivent sur la page de téléchargement. */}
      <img
        src="/apk/icon-192.png"
        alt=""
        width={28}
        height={28}
        className="h-7 w-7 shrink-0 rounded-lg shadow-sm"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12px] font-extrabold leading-tight text-slate-900 dark:text-white">
          Installe l’app sur ton téléphone
        </p>
        <p className="truncate text-[10.5px] font-semibold leading-tight text-slate-600 dark:text-slate-300">
          {isAndroid ? `APK Android · ${formatApkSize()} · plein écran` : isIos ? 'Plein écran, sans le lien' : 'Icône sur l’écran d’accueil'}
        </p>
      </div>
      {isAndroid ? (
        <a
          href={APK_FILE}
          download={APK_FILE_NAME}
          className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-extrabold text-white shadow-sm transition hover:bg-emerald-700"
          data-testid="mobile-banner-apk-link"
        >
          <Download className="h-3.5 w-3.5" /> Installer
        </a>
      ) : (
        <button
          type="button"
          onClick={() => openInstallApp(defaultInstallTab(platform))}
          className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg bg-blue-700 px-2.5 text-[11px] font-extrabold text-white shadow-sm transition hover:bg-blue-800"
          data-testid="mobile-banner-install-cta"
        >
          {isIos ? <Share2 className="h-3.5 w-3.5" /> : <Smartphone className="h-3.5 w-3.5" />} Installer
        </button>
      )}
      {inApp && isAndroid && (
        <a
          href={chromeUrl ?? APK_MIRROR_URL}
          className="inline-flex min-h-[34px] shrink-0 items-center rounded-lg bg-amber-600 px-2 text-[11px] font-extrabold text-white shadow-sm"
          data-testid="mobile-banner-open-chrome"
        >
          Chrome
        </a>
      )}
      <a
        href="/telecharger"
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white/80 text-slate-600 hover:bg-white dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200"
        aria-label="Page de téléchargement : progression, vérification, guide"
        title="Page de téléchargement : progression, vérification, guide"
        data-testid="mobile-banner-full-page"
      >
        <Info className="h-3.5 w-3.5" />
      </a>
      <button
        type="button"
        onClick={snooze}
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-white/70 dark:text-slate-300 dark:hover:bg-slate-800"
        aria-label="Masquer la proposition d’installation"
        data-testid="mobile-banner-dismiss"
      >
        <X className="h-4 w-4" />
      </button>
      {/* Le détail complet reste accessible sans quitter le menu. */}
      <span className="sr-only" data-testid="mobile-banner-install-help">
        Comment installer ? Ouvre « Installer l’app (APK) » dans le menu.
      </span>
      {inApp && (
        <span className="sr-only" data-testid="mobile-banner-inapp-note">
          Tu es dans {inAppBrowserLabel(inApp)} : ce navigateur bloque les fichiers d’installation. Touche
          « Chrome » pour télécharger l’APK.
        </span>
      )}
    </section>
  );
};
