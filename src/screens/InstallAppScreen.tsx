import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wifi,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  APK_FILE,
  APK_FILE_NAME,
  APK_SHA256,
  APK_SIZE_BYTES,
  APK_VERSION,
  formatApkSize,
} from '../components/ApkDownloadPanel';
import {
  fetchPublishedApkSha256,
  formatMegaBytes,
  formatPercent,
  resolveApkSources,
  saveBlobToDevice,
  transferApk,
  transferReasonLabel,
  type ApkAttempt,
  type ApkTransferProgress,
  type ApkTransferResult,
} from '../lib/apkTransfer';
import {
  collectEnvironment,
  diagnoseEnvironment,
  type DownloadEnvironment,
  type DownloadIssue,
} from '../lib/downloadDiagnostics';
import { APK_MIRROR_URL, chromeIntentUrl, detectInAppBrowser, inAppBrowserLabel } from '../lib/apkDownload';
import { getInstallSteps, isStandaloneMode, type BeforeInstallPromptEvent } from '../lib/pwaInstall';

type Phase = 'idle' | 'working' | 'saved' | 'failed';

/**
 * v62.0 — Page « Télécharger l’application », intégrée au site.
 *
 * Le téléchargement se fait **ici** : la page récupère le fichier, affiche la
 * progression réelle, vérifie la taille et l’empreinte SHA-256, puis
 * l’enregistre sur l’appareil. Si une adresse échoue, les suivantes sont
 * essayées automatiquement (site → fichier versionné → miroir GitHub) et les
 * échecs sont affichés en clair. Aucun écran ne peut rester muet.
 *
 * Elle est accessible sans compte : `/telecharger` ouvre directement cette page.
 */
export const InstallAppScreen: React.FC = () => {
  const { navigate, activeProfile } = useApp();
  const inApp = useMemo(() => detectInAppBrowser(), []);
  const chromeUrl = useMemo(() => {
    if (typeof window === 'undefined') return null;
    return chromeIntentUrl(`${window.location.origin}${APK_FILE}?apk=1`);
  }, []);

  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState<ApkTransferProgress>({ received: 0, total: APK_SIZE_BYTES, ratio: 0 });
  const [result, setResult] = useState<ApkTransferResult | null>(null);
  const [attempts, setAttempts] = useState<ApkAttempt[]>([]);
  const [savedToDevice, setSavedToDevice] = useState(false);
  const [env, setEnv] = useState<DownloadEnvironment | null>(null);
  const [issues, setIssues] = useState<DownloadIssue[]>([]);
  const [copied, setCopied] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [pwaMessage, setPwaMessage] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const requiresPwa = env?.platform === 'ios' || env?.inAppBrowser !== null;
  const standalone = useMemo(() => isStandaloneMode(), []);

  // Diagnostic de l’appareil (v61) : affiché en clair, jamais bloquant.
  useEffect(() => {
    let mounted = true;
    void collectEnvironment().then((environment) => {
      if (!mounted) return;
      setEnv(environment);
      setIssues(diagnoseEnvironment(environment));
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Invite d’installation du navigateur (Chrome / Samsung Internet / Edge).
  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    []
  );

  const startDownload = useCallback(async () => {
    if (phase === 'working') {
      abortRef.current?.abort();
      return;
    }
    setPhase('working');
    setResult(null);
    setAttempts([]);
    setSavedToDevice(false);
    setProgress({ received: 0, total: APK_SIZE_BYTES, ratio: 0 });
    const controller = new AbortController();
    abortRef.current = controller;

    // v64.0 — l’empreinte publiée par le serveur prime sur la constante embarquée.
    const publishedSha = await fetchPublishedApkSha256();
    const outcome = await transferApk({
      sources: resolveApkSources(),
      expectedBytes: APK_SIZE_BYTES,
      expectedSha256: publishedSha ?? APK_SHA256,
      onProgress: (next) => setProgress(next),
      onAttempt: (attempt) => setAttempts((previous) => [...previous, attempt]),
      signal: controller.signal,
    });

    abortRef.current = null;
    setResult(outcome);

    if (outcome.ok && outcome.blob) {
      const saved = saveBlobToDevice(outcome.blob, APK_FILE_NAME);
      setSavedToDevice(saved);
      setPhase('saved');
      return;
    }
    setPhase(outcome.reason === 'aborted' ? 'idle' : 'failed');
  }, [phase]);

  const installPwa = useCallback(async () => {
    if (!installPrompt) {
      setPwaMessage('Ton navigateur ne propose pas l’installation directe : suis les étapes ci-dessous.');
      return;
    }
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice?.outcome === 'accepted') {
        setPwaMessage('Installation lancée : l’icône Nova Éducation apparaît sur ton écran d’accueil.');
      } else {
        setPwaMessage('Installation annulée : tu peux réessayer à tout moment.');
      }
    } catch {
      setPwaMessage('Installation impossible depuis ce navigateur : utilise le guide pas à pas.');
    } finally {
      setInstallPrompt(null);
    }
  }, [installPrompt]);

  const copyAddress = useCallback(async () => {
    const address = `${typeof window !== 'undefined' ? window.location.origin : ''}/telecharger`;
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }, []);

  const steps = useMemo(() => (env ? getInstallSteps(env.platform) : []), [env]);
  const ratio = progress.ratio ?? (progress.total ? progress.received / progress.total : null);

  return (
    <div
      className="min-h-screen bg-gradient-to-b from-blue-50/70 via-slate-50 to-white pb-16 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900"
      data-testid="install-app-screen"
    >
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center gap-2 px-3 sm:px-6">
          <button
            type="button"
            onClick={() => navigate(activeProfile ? 'dashboard' : 'welcome')}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            aria-label="Retour"
            data-testid="install-app-back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold leading-tight text-slate-900 dark:text-white">
              Télécharger l’application
            </p>
            <p className="truncate text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Version {APK_VERSION} · Android 7+ · {formatApkSize()}
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-3 pt-4 sm:px-6">
        {/* Carte principale : le téléchargement se fait ICI */}
        <section className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm dark:border-emerald-900/60 dark:bg-slate-900">
          <div className="flex items-start gap-3">
            <img
              src="/apk/icon-192.png"
              alt="Icône de l’application Nova Éducation"
              width={56}
              height={56}
              className="h-14 w-14 shrink-0 rounded-2xl shadow-md"
            />
            <div className="min-w-0">
              <h1 className="text-base font-extrabold leading-tight text-slate-900 dark:text-white">
                Nova Éducation pour Android
              </h1>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {formatApkSize()} ({formatMegaBytes(APK_SIZE_BYTES)}) · le site récupère le fichier, vérifie son
                empreinte puis l’enregistre sur ton téléphone.
              </p>
            </div>
          </div>

          {inApp && (
            <div
              className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
              data-testid="install-app-inapp-warning"
            >
              <p className="flex items-start gap-1.5 font-bold">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Tu es dans {inAppBrowserLabel(inApp)} : ce navigateur ne peut pas installer d’application.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {chromeUrl && (
                  <a
                    href={chromeUrl}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-3 text-[11px] font-extrabold text-white"
                    data-testid="install-app-open-chrome"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> Ouvrir dans Chrome
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void installPwa()}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-amber-400 bg-white/70 px-3 text-[11px] font-bold text-amber-900 dark:border-amber-700 dark:bg-slate-900/60 dark:text-amber-200"
                  data-testid="install-app-inapp-pwa"
                >
                  <Smartphone className="h-3.5 w-3.5" /> Installer sans télécharger
                </button>
              </div>
            </div>
          )}

          {standalone ? (
            <p
              className="mt-3 flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
              data-testid="install-app-standalone"
            >
              <CheckCircle2 className="h-4 w-4" /> L’application est déjà installée sur cet appareil.
            </p>
          ) : (
            <>
              <button
                type="button"
                onClick={() => void startDownload()}
                disabled={requiresPwa && phase !== 'working'}
                className="mt-3 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-extrabold text-white shadow-md transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300 dark:disabled:bg-slate-700"
                data-testid="install-app-transfer-button"
              >
                {phase === 'working' ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" /> Téléchargement… {formatPercent(ratio)}
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" /> Télécharger et enregistrer ({formatApkSize()})
                  </>
                )}
              </button>

              {phase === 'working' && (
                <div className="mt-2" data-testid="install-app-progress">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all"
                      style={{ width: `${Math.round((ratio ?? 0) * 70) + 5}%` }}
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round((ratio ?? 0) * 100)}
                    />
                  </div>
                  <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {formatMegaBytes(progress.received)} reçus
                    {progress.total ? ` sur ${formatMegaBytes(progress.total)}` : ''} — tu peux continuer à lire, le
                    téléchargement se poursuit.
                  </p>
                </div>
              )}

              {phase === 'saved' && (
                <div
                  className="mt-3 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-[11px] leading-relaxed text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                  data-testid="install-app-success"
                >
                  <p className="flex items-center gap-1.5 text-xs font-extrabold">
                    <CheckCircle2 className="h-4 w-4" /> Fichier reçu et vérifié ({formatMegaBytes(result?.bytes)}).
                  </p>
                  <p className="mt-1">
                    {savedToDevice
                      ? 'L’enregistrement a démarré : ouvre la notification de téléchargement (ou l’appli « Fichiers » → Téléchargements), touche reussite-offline.apk puis « Installer ».'
                      : 'Ton navigateur n’a pas pu enregistrer automatiquement : utilise le lien direct ci-dessous, le fichier est prêt.'}
                  </p>
                  {result?.sha256 && (
                    <p className="mt-1 break-all font-mono text-[10px] opacity-80">SHA-256 {result.sha256}</p>
                  )}
                  <p className="mt-1">
                    Source utilisée : <strong>{result?.source?.label ?? 'site'}</strong>.
                  </p>
                </div>
              )}

              {phase === 'failed' && (
                <div
                  className="mt-3 rounded-xl border border-rose-300 bg-rose-50 p-3 text-[11px] leading-relaxed text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
                  data-testid="install-app-error"
                >
                  <p className="flex items-center gap-1.5 text-xs font-extrabold">
                    <AlertTriangle className="h-4 w-4" /> Le téléchargement n’a pas abouti.
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {attempts.length === 0 && <li>Aucune adresse n’a répondu.</li>}
                    {attempts.map((attempt) => (
                      <li key={attempt.sourceId}>
                        <strong>{attempt.label}</strong> : {transferReasonLabel(attempt.reason)} — {attempt.detail}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1">
                    Utilise le lien direct ci-dessous (le navigateur prend alors le relais) ou désactive le mode
                    « Économiseur de données » de Chrome, puis réessaie.
                  </p>
                </div>
              )}
            </>
          )}

          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <a
              href={APK_FILE}
              download={APK_FILE_NAME}
              type="application/vnd.android.package-archive"
              rel="noopener"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              data-testid="install-app-direct-link"
            >
              <Download className="h-4 w-4" /> Lien direct (navigateur)
            </a>
            <a
              href={APK_MIRROR_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              data-testid="install-app-mirror-link"
            >
              <ExternalLink className="h-4 w-4" /> Miroir GitHub
            </a>
          </div>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <a
              href="/install.html"
              className="font-bold text-emerald-700 underline underline-offset-2 dark:text-emerald-300"
              data-testid="install-app-guide-link"
            >
              Guide d’installation pas à pas
            </a>
            <button
              type="button"
              onClick={() => void copyAddress()}
              className="inline-flex items-center gap-1 font-bold text-blue-700 underline underline-offset-2 dark:text-blue-300"
              data-testid="install-app-copy-address"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Adresse copiée' : 'Copier l’adresse de cette page'}
            </button>
          </p>
        </section>

        {/* Installation sans téléchargement (PWA) */}
        <section className="mt-3 rounded-2xl border border-blue-200 bg-white p-4 shadow-sm dark:border-blue-900/60 dark:bg-slate-900">
          <p className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
            <Smartphone className="h-4 w-4 text-blue-700 dark:text-blue-300" /> Installer sans télécharger
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Aucun fichier, aucune autorisation d’« applications inconnues » : l’application s’ajoute à l’écran
            d’accueil et reste à portée de main.
          </p>
          <button
            type="button"
            onClick={() => void installPwa()}
            className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-4 text-sm font-extrabold text-white shadow-sm hover:bg-blue-800 sm:w-auto"
            data-testid="install-app-pwa-button"
          >
            <Wifi className="h-4 w-4" /> Installer l’application (sans APK)
          </button>
          {pwaMessage && (
            <p className="mt-2 text-[11px] font-bold text-blue-800 dark:text-blue-200" data-testid="install-app-pwa-message">
              {pwaMessage}
            </p>
          )}
          {!installPrompt && steps.length > 0 && (
            <ol className="mt-2 space-y-1.5" data-testid="install-app-pwa-steps">
              {steps.map((step, index) => (
                <li key={step.title} className="flex gap-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                  <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-blue-700 text-[9px] font-extrabold text-white">
                    {index + 1}
                  </span>
                  <span>
                    <strong className="text-slate-900 dark:text-white">{step.title}</strong> — {step.detail}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Diagnostic de l’appareil */}
        <section className="mt-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
            <ShieldCheck className="h-4 w-4 text-emerald-600" /> Pourquoi ça peut refuser (vérifié sur ton téléphone)
          </p>
          <ul className="mt-2 space-y-1.5" data-testid="install-app-diag-list">
            {issues.length === 0 && !env && (
              <li className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Analyse de l’appareil…</li>
            )}
            {issues.map((issue) => (
              <li
                key={issue.id}
                className={`flex items-start gap-1.5 rounded-lg px-2 py-1.5 text-[11px] leading-relaxed ${
                  issue.level === 'blocked'
                    ? 'bg-rose-50 text-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
                    : issue.level === 'warning'
                    ? 'bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                    : 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                }`}
                data-testid={`install-app-diag-${issue.id}`}
              >
                {issue.level === 'ok' ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                )}
                <span>
                  <strong>{issue.title}</strong> {issue.detail}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[10px] leading-relaxed text-slate-400 dark:text-slate-500">
            Fichier {APK_FILE_NAME} · {formatApkSize()} · empreinte SHA-256 publiée · APK signé v2 + v3.
          </p>
        </section>
      </main>
    </div>
  );
};
