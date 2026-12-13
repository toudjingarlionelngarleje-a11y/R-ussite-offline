import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Download, Share2, ShieldCheck, Smartphone, X } from 'lucide-react';
import { ApkDownloadPanel } from './ApkDownloadPanel';
import { WindowsDownloadPanel } from './WindowsDownloadPanel';
import { openPermissionsDialog } from '../lib/permissions';
import {
  BeforeInstallPromptEvent,
  INSTALL_APP_EVENT,
  InstallTab,
  defaultInstallTab,
  detectInstallPlatform,
  getInstallHint,
  getInstallSteps,
  installPlatformLabel,
  isStandaloneMode,
} from '../lib/pwaInstall';
import { useApp } from '../context/AppContext';

type Variant = 'header' | 'hero' | 'compact';

interface Props {
  variant?: Variant;
  className?: string;
}

/**
 * v49.0 — Bouton « Télécharger l’application ».
 *
 * • Chrome / Android : déclenche l’invite d’installation native du navigateur
 *   (`beforeinstallprompt`), l’application est alors épinglée sur l’écran
 *   d’accueil et s’ouvre sans lien ni barre d’adresse.
 * • iPhone / iPad et navigateurs sans invite : affiche la marche à suivre
 *   exacte (Partager → Sur l’écran d’accueil, menu ⋮ → Installer…).
 */
export const InstallAppButton: React.FC<Props> = ({ variant = 'header', className = '' }) => {
  const { notify } = useApp();
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<InstallTab>(() => defaultInstallTab(detectInstallPlatform()));

  const platform = useMemo(() => detectInstallPlatform(), []);
  const steps = useMemo(() => getInstallSteps(platform), [platform]);

  useEffect(() => {
    if (isStandaloneMode()) {
      setInstalled(true);
      return;
    }
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
      setOpen(false);
      notify('Application installée : ouvre-la depuis ton écran d’accueil.', 'success');
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [notify]);

  const close = useCallback(() => setOpen(false), []);

  // v50.2 — n’importe quel écran peut demander l’ouverture de cette fenêtre.
  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<{ tab?: InstallTab }>).detail;
      setTab(detail?.tab ?? defaultInstallTab(detectInstallPlatform()));
      setOpen(true);
    };
    window.addEventListener(INSTALL_APP_EVENT, onOpen);
    return () => window.removeEventListener(INSTALL_APP_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, close]);

  // v79.6 — l’installation PWA est aussi déclenchable depuis le volet Windows.
  const runPrompt = useCallback(async () => {
    if (!promptEvent) return;
    setBusy(true);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice?.outcome === 'accepted') {
        setInstalled(true);
        notify('Installation lancée : Nova Éducation apparaît dans ton menu Démarrer.', 'success');
      } else {
        notify('Installation annulée. Tu peux réessayer quand tu veux.', 'info');
      }
    } catch {
      notify('L’installation n’a pas pu démarrer : utilise le pack de raccourcis ci-dessous.', 'info');
    } finally {
      setBusy(false);
      setPromptEvent(null);
    }
  }, [promptEvent, notify]);

  const handleClick = useCallback(async () => {
    if (installed) {
      notify('L’application est déjà installée : lance-la depuis ton écran d’accueil.', 'info');
      return;
    }
    // v62.0 — sur Android, le bouton ouvre la fenêtre de téléchargement (volet
    // APK) plutôt que d’installer silencieusement la version web : l’APK est ce
    // que l’utilisateur vient chercher, et le volet contient aussi la PWA.
    if (!promptEvent || detectInstallPlatform() === 'android') {
      setTab(defaultInstallTab(detectInstallPlatform()));
      setOpen(true);
      return;
    }
    await runPrompt();
  }, [installed, promptEvent, runPrompt]);

  const label = installed ? 'Application installée' : 'Télécharger l’app';

  const baseClasses =
    'inline-flex items-center gap-2 rounded-xl font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2';

  const variantClasses: Record<Variant, string> = {
    header:
      'h-9 border border-blue-200 bg-blue-50 px-3 text-xs text-blue-900 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-200 dark:hover:bg-blue-950',
    compact:
      'border border-blue-200 bg-white px-3 py-1.5 text-[11px] text-blue-900 hover:bg-blue-50 dark:border-blue-900 dark:bg-slate-900 dark:text-blue-200',
    hero:
      'min-h-[48px] bg-blue-700 px-5 py-3 text-sm text-white shadow-md hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500',
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        disabled={busy}
        className={`${baseClasses} ${variantClasses[variant]} ${className}`}
        aria-label={installed ? 'Application déjà installée' : 'Télécharger l’application sur mon téléphone'}
        title={installed ? 'Application installée sur cet appareil' : getInstallHint(platform)}
        data-testid="install-app-button"
      >
        {installed ? <CheckCircle2 className="h-4 w-4" /> : <Download className="h-4 w-4" />}
        <span className={variant === 'header' ? 'hidden sm:inline' : ''}>{label}</span>
        {variant === 'header' && <span className="sm:hidden">App</span>}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/60 p-3 sm:items-center"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <div
            className="max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900"
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-title"
            data-testid="install-app-modal"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-700 text-white">
                  <Smartphone className="h-5 w-5" />
                </span>
                <div>
                  <h2 id="install-title" className="text-base font-extrabold text-slate-900 dark:text-white">
                    Télécharger l’application
                  </h2>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {installPlatformLabel(platform)} · gratuite, sans le lien
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={close}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800" role="tablist">
              {(
                [
                  { id: 'pwa', label: '📱 Mobile' },
                  { id: 'apk', label: '🤖 Android' },
                  { id: 'windows', label: '🖥️ Windows' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => setTab(item.id)}
                  className={`rounded-lg px-2 py-1.5 text-[11px] font-bold transition ${
                    tab === item.id
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                  data-testid={`install-tab-${item.id}`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <p className="mt-2 text-right">
              <a
                href="/telecharger"
                className="text-[11px] font-bold text-emerald-700 underline underline-offset-2 dark:text-emerald-300"
                data-testid="install-app-full-page"
              >
                Page de téléchargement complète →
              </a>
            </p>

            {tab === 'apk' ? (
              <div className="mt-3">
                <ApkDownloadPanel />
              </div>
            ) : tab === 'windows' ? (
              <div className="mt-3">
                <WindowsDownloadPanel
                  promptEvent={promptEvent}
                  installed={installed}
                  busy={busy}
                  onInstall={() => {
                    void runPrompt();
                  }}
                />
              </div>
            ) : (
              <>

            <p className="mt-3 rounded-xl bg-blue-50 px-3 py-2 text-xs font-semibold leading-relaxed text-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
              L’application s’installe sur ton téléphone comme une application normale : icône sur l’écran
              d’accueil, ouverture en plein écran après un premier
              chargement en Wi-Fi.
            </p>

            <ol className="mt-4 space-y-3">
              {steps.map((step, index) => (
                <li key={step.title} className="flex gap-3">
                  <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-700 text-[11px] font-extrabold text-white">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{step.title}</p>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{step.detail}</p>
                  </div>
                </li>
              ))}
            </ol>

            {platform === 'ios' && (
              <p className="mt-3 flex items-start gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                <Share2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                L’icône Partager se trouve dans la barre du bas de Safari (un carré avec une flèche vers le haut).
              </p>
            )}

            <button
              type="button"
              onClick={() => {
                close();
                openPermissionsDialog();
              }}
              className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-700 underline-offset-2 hover:underline dark:text-blue-300"
            >
              <ShieldCheck className="h-3.5 w-3.5" /> Voir les autorisations demandées
            </button>
              </>
            )}

            {tab === 'pwa' && (
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={close}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800"
              >
                Compris, installer
              </button>
              {promptEvent ? (
                <button
                  type="button"
                  onClick={() => {
                    close();
                    void handleClick();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-300 px-4 py-2.5 text-sm font-bold text-blue-800 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-200 dark:hover:bg-blue-950/40"
                >
                  <Download className="h-4 w-4" /> Installer maintenant
                </button>
              ) : (
                <span className="inline-flex items-center rounded-xl bg-slate-100 px-3 py-2 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  Aucun téléchargement payant · 100 % gratuit
                </span>
              )}
            </div>
            )}

            <p className="mt-3 text-[10px] leading-relaxed text-slate-400 dark:text-slate-500">
              Astuce : une fois installée, l’application garde tes cours, fiches et annales sur l’appareil. Tu peux
              l’ouvrir en mode avion, sans passer par le lien.
            </p>
          </div>
        </div>
      )}
    </>
  );
};
