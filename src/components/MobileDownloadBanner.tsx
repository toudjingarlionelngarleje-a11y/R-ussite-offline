import React, { useEffect, useMemo, useState } from 'react';
import { Download, Share2, Smartphone, X } from 'lucide-react';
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
      className="no-print mb-4 rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50 to-emerald-50 p-3 shadow-sm lg:hidden dark:border-blue-900/60 dark:from-blue-950/50 dark:to-emerald-950/30"
      aria-label="Installer l’application sur ton téléphone"
      data-testid="mobile-download-banner"
    >
      <div className="flex items-start gap-2.5">
        <img
          src="/apk/icon-192.png"
          alt="Icône Nova Éducation"
          width={44}
          height={44}
          className="h-11 w-11 shrink-0 rounded-xl shadow-sm"
        />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-extrabold leading-tight text-slate-900 dark:text-white">
            Installe l’application sur ton téléphone
          </p>
          <p className="mt-0.5 text-[11px] font-semibold leading-snug text-slate-600 dark:text-slate-300">
            {isAndroid
              ? `APK Android · ${formatApkSize()} · s’ouvre en plein écran depuis ton écran d’accueil`
              : isIos
              ? 'Ajoute Nova Éducation sur ton écran d’accueil : plein écran, sans le lien'
              : 'Icône sur l’écran d’accueil, ouverture plein écran'}
          </p>
        </div>
        <button
          type="button"
          onClick={snooze}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-white/70 dark:text-slate-300 dark:hover:bg-slate-800"
          aria-label="Masquer la proposition d’installation"
          data-testid="mobile-banner-dismiss"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-2">
        {isAndroid ? (
          <a
            href={APK_FILE}
            download={APK_FILE_NAME}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-700"
            data-testid="mobile-banner-apk-link"
          >
            <Download className="h-4 w-4" /> Télécharger l’APK ({formatApkSize()})
          </a>
        ) : (
          <button
            type="button"
            onClick={() => openInstallApp(defaultInstallTab(platform))}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-3 text-xs font-extrabold text-white shadow-sm transition hover:bg-blue-800"
            data-testid="mobile-banner-install-cta"
          >
            {isIos ? <Share2 className="h-4 w-4" /> : <Smartphone className="h-4 w-4" />} Installer sur mon téléphone
          </button>
        )}
        {inApp && isAndroid && (
          <a
            href={chromeUrl ?? APK_MIRROR_URL}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3 text-xs font-extrabold text-white shadow-sm"
            data-testid="mobile-banner-open-chrome"
          >
            Ouvrir dans Chrome
          </a>
        )}
        <button
          type="button"
          onClick={() => openInstallApp(isAndroid ? 'apk' : 'pwa')}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white/80 px-3 text-xs font-bold text-slate-700 hover:bg-white dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200"
          data-testid="mobile-banner-install-help"
        >
          Comment installer ?
        </button>
      </div>
      <p className="mt-1.5 text-[10.5px] font-bold">
        <a
          href="/telecharger"
          className="text-emerald-700 underline underline-offset-2 dark:text-emerald-300"
          data-testid="mobile-banner-full-page"
        >
          Page de téléchargement : progression, vérification, guide
        </a>
      </p>
      {inApp && (
        <p
          className="mt-2 text-[10.5px] font-semibold leading-snug text-amber-900 dark:text-amber-200"
          data-testid="mobile-banner-inapp-note"
        >
          Tu es dans {inAppBrowserLabel(inApp)} : ce navigateur bloque les fichiers d’installation. Touche « Ouvrir
          dans Chrome » (ou copie l’adresse de cette page dans Chrome) pour télécharger l’APK.
        </p>
      )}
    </section>
  );
};
