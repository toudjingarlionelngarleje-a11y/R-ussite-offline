import React, { useEffect, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  Smartphone,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import {
  APP_UPDATE_EVENT,
  AppUpdateState,
  applyAppUpdate,
  checkForAppUpdate,
  dismissAppUpdate,
  getAppUpdateSnapshot,
  reopenAppUpdatePrompt,
  subscribeAppUpdate,
} from '../lib/appUpdate';
import { APP_RELEASE_SITE_ORIGIN, formatCount } from '../lib/appRelease';
import { formatMegaBytes } from '../lib/apkTransfer';
import { isLocalBundle } from '../lib/offlineAccess';

export function useAppUpdate(): AppUpdateState {
  return useSyncExternalStore(subscribeAppUpdate, getAppUpdateSnapshot, getAppUpdateSnapshot);
}

const STATUS_STYLES: Record<string, { dot: string; text: string }> = {
  available: { dot: 'bg-amber-400', text: 'text-amber-900 dark:text-amber-200' },
  current: { dot: 'bg-emerald-500', text: 'text-emerald-900 dark:text-emerald-200' },
  offline: { dot: 'bg-slate-400', text: 'text-slate-700 dark:text-slate-200' },
  error: { dot: 'bg-rose-500', text: 'text-rose-900 dark:text-rose-200' },
  checking: { dot: 'bg-blue-500', text: 'text-blue-900 dark:text-blue-200' },
  idle: { dot: 'bg-slate-300', text: 'text-slate-700 dark:text-slate-200' },
  applying: { dot: 'bg-blue-500', text: 'text-blue-900 dark:text-blue-200' },
};

function statusLabel(state: AppUpdateState): string {
  switch (state.phase) {
    case 'checking':
      return 'Vérification des données…';
    case 'available':
      if (!state.remote) return 'Mise à jour disponible';
      return state.changes.length
        ? `Nouvelles données disponibles (${state.remote.releaseId})`
        : `Nouvelle version disponible (${state.remote.releaseId})`;
    case 'current':
      return 'Tes données sont à jour';
    case 'offline':
      return 'Sans connexion : vérification impossible';
    case 'error':
      return 'Vérification impossible pour le moment';
    case 'applying':
      return 'Mise à jour en cours…';
    default:
      return 'Version des données inconnue';
  }
}

/**
 * v66.0 — « Une mise à jour est disponible ».
 *
 * Bandeau discret en haut du contenu (mobile d’abord), puis fenêtre de détail :
 * ce qui change (« +28 matières », « +14 560 chapitres »…), le geste exact à
 * faire, et deux échappatoires honnêtes — « Plus tard » (24 h) et « Ne plus me
 * proposer cette version ». Sur Android, le bouton télécharge le nouvel APK et
 * Android propose « Mettre à jour » **sans perdre comptes ni progression** ;
 * sur le web / PWA, le nouveau build est activé et l’application recharge.
 */
export const AppUpdatePrompt: React.FC<{ autoCheck?: boolean }> = ({ autoCheck = true }) => {
  const state = useAppUpdate();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  /* Vérification automatique : au démarrage, au retour d’Internet, au retour
     sur l’onglet, et toutes les 15 minutes. */
  useEffect(() => {
    if (typeof window === 'undefined' || !autoCheck) return;
    const run = () => {
      void checkForAppUpdate();
    };
    const first = window.setTimeout(run, 2500);
    const interval = window.setInterval(run, 15 * 60 * 1000);
    const onOnline = () => run();
    const onVisible = () => {
      if (document.visibilityState === 'visible') run();
    };
    const onRequest = () => {
      void checkForAppUpdate({ force: true });
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener(APP_UPDATE_EVENT, onRequest);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(interval);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener(APP_UPDATE_EVENT, onRequest);
    };
  }, [autoCheck]);

  // Une vérification manuelle peut proposer une version déjà reportée : on
  // rouvre alors la fenêtre si l’élève a lui-même demandé « Vérifier ».
  useEffect(() => {
    if (!state.prompt) setOpen(false);
  }, [state.prompt]);

  if (!state.prompt || !state.remote) return null;

  const remote = state.remote;
  const local = state.local;
  const onApk = isLocalBundle();

  const runUpdate = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const result = await applyAppUpdate();
      setNotice(result.message);
    } catch {
      setNotice('La mise à jour n’a pas pu démarrer. Réessaie depuis le navigateur du téléphone.');
    } finally {
      setBusy(false);
    }
  };

  const hasDataChanges = state.changes.length > 0;

  return (
    <>
      {!open && (
        <section
          data-testid="app-update-banner"
          aria-label="Mise à jour des données disponible"
          className="no-print mb-4 rounded-2xl border border-amber-300 bg-gradient-to-br from-amber-50 via-white to-emerald-50 p-3 shadow-sm dark:border-amber-800/70 dark:from-amber-950/40 dark:via-slate-900 dark:to-emerald-950/20"
        >
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
              <Sparkles className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p
                className="text-[13px] font-extrabold leading-tight text-slate-900 dark:text-white"
                data-testid="app-update-title"
              >
                {hasDataChanges
                  ? `Nouvelles données disponibles — ${remote.releaseId}`
                  : `Nouvelle version disponible — ${remote.releaseId}`}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold leading-snug text-slate-600 dark:text-slate-300">
                {hasDataChanges
                  ? `${state.summary} : le catalogue a été enrichi.`
                  : 'Nouvelles fonctions et corrections : installe cette version pour en profiter.'}{' '}
                {onApk
                  ? 'Installe la nouvelle version : tes comptes et ta progression sont conservés.'
                  : 'Recharge l’application pour en profiter.'}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="app-update-open"
                  onClick={() => setOpen(true)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Mettre à jour
                </button>
                <button
                  type="button"
                  data-testid="app-update-later-banner"
                  onClick={() => dismissAppUpdate('later')}
                  className="inline-flex min-h-[34px] items-center rounded-xl bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700"
                >
                  Plus tard
                </button>
              </div>
            </div>
            <button
              type="button"
              data-testid="app-update-close-banner"
              aria-label="Masquer la proposition de mise à jour"
              onClick={() => dismissAppUpdate('later')}
              className="-mr-1 -mt-1 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {open && (
        <div
          className="no-print fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/60 p-3 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label="Mettre à jour les données de l’application"
          data-testid="app-update-dialog"
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl dark:bg-slate-900">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  <Sparkles className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold leading-tight text-slate-900 dark:text-white">
                    {hasDataChanges ? 'Mise à jour des données' : 'Mise à jour de l’application'} — {remote.releaseId}
                  </h2>
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {local ? `${local.releaseId} → ${remote.releaseId}` : remote.releaseId}
                    {remote.releasedAt ? ` · ${remote.releasedAt}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fermer"
                data-testid="app-update-dialog-close"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {state.changes.length > 0 && (
              <ul className="mt-3 grid gap-1.5" data-testid="app-update-changes">
                {state.changes.map((change) => (
                  <li
                    key={change.key}
                    className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800/70 dark:text-slate-200"
                  >
                    <span>
                      {formatCount(change.to)} {change.label}
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200">
                      {change.deltaLabel}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {remote.highlights.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {remote.highlights.slice(0, 5).map((item) => (
                  <li key={item} className="flex gap-2 text-[12px] leading-snug text-slate-700 dark:text-slate-200">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] font-semibold leading-snug text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
              {onApk ? (
                <span className="flex gap-2">
                  <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                  <span>
                    L’application télécharge le nouvel APK{remote.apk.bytes ? ` (${formatMegaBytes(remote.apk.bytes)})` : ''}, Android
                    propose « Mettre à jour », et <strong>tes comptes, ta progression et tes réglages sont conservés</strong> :
                    même application, même signature.
                  </span>
                </span>
              ) : (
                <span className="flex gap-2">
                  <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                  <span>
                    L’application active la nouvelle version puis recharge : tu retrouves immédiatement les nouvelles
                    matières, sans rien perdre.
                  </span>
                </span>
              )}
            </div>

            {notice && (
              <p
                className="mt-3 flex gap-2 rounded-xl bg-emerald-50 p-2.5 text-[11px] font-bold leading-snug text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200"
                data-testid="app-update-notice"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{notice}</span>
              </p>
            )}

            {state.message && !notice && (
              <p
                className="mt-3 rounded-xl bg-slate-100 p-2.5 text-[11px] font-semibold leading-snug text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                data-testid="app-update-message"
              >
                {state.message}
              </p>
            )}

            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                data-testid="app-update-now"
                disabled={busy || state.applying}
                onClick={runUpdate}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-amber-700 disabled:cursor-wait disabled:opacity-70"
              >
                <Download className="h-4 w-4" />
                {busy || state.applying ? 'Mise à jour…' : 'Mettre à jour maintenant'}
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="app-update-later"
                  onClick={() => {
                    dismissAppUpdate('later');
                    setOpen(false);
                  }}
                  className="inline-flex min-h-[38px] items-center justify-center rounded-xl bg-slate-100 px-3 py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Plus tard
                </button>
                <button
                  type="button"
                  data-testid="app-update-skip"
                  onClick={() => {
                    dismissAppUpdate('forever');
                    setOpen(false);
                  }}
                  className="inline-flex min-h-[38px] items-center justify-center rounded-xl bg-slate-100 px-3 py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Ne plus proposer
                </button>
              </div>
              <a
                href={`${APP_RELEASE_SITE_ORIGIN}${remote.apk.path}`}
                target="_blank"
                rel="noreferrer"
                data-testid="app-update-download-link"
                className="text-center text-[11px] font-bold text-blue-700 underline-offset-2 hover:underline dark:text-blue-400"
              >
                Télécharger l’APK depuis le site
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

/** Ligne compacte pour l’écran « Synchronisation » : version des données + vérification manuelle. */
export const DataVersionCard: React.FC = () => {
  const state = useAppUpdate();
  const styles = STATUS_STYLES[state.phase] ?? STATUS_STYLES.idle;
  const local = state.local;
  const remote = state.remote;

  return (
    <section
      data-testid="data-version-card"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Version des données</h2>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            L’application vérifie d’elle-même si de nouvelles matières sont publiées.
          </p>
        </div>
        <span
          className={`flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-extrabold dark:bg-slate-800 ${styles.text}`}
          data-testid="data-version-status"
        >
          <span className={`h-1.5 w-1.5 rounded-full ${styles.dot}`} aria-hidden="true" />
          {statusLabel(state)}
        </span>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl bg-slate-50 p-2.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
          <p className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Version installée
          </p>
          <p className="mt-0.5 text-[13px] font-extrabold text-slate-900 dark:text-white" data-testid="data-version-local">
            {local ? local.releaseId : '—'}
          </p>
          {local && (
            <p className="mt-0.5">
              {formatCount(local.counts.subjects)} matières · {formatCount(local.counts.chapters)} chapitres ·{' '}
              {formatCount(local.counts.languages)} langues
            </p>
          )}
        </div>
        <div className="rounded-xl bg-slate-50 p-2.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
          <p className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Dernière version publiée
          </p>
          <p className="mt-0.5 text-[13px] font-extrabold text-slate-900 dark:text-white" data-testid="data-version-remote">
            {remote ? remote.releaseId : '—'}
          </p>
          {remote && (
            <p className="mt-0.5">
              {formatCount(remote.counts.subjects)} matières · {formatCount(remote.counts.chapters)} chapitres ·{' '}
              {formatCount(remote.counts.languages)} langues
            </p>
          )}
        </div>
      </div>

      {state.summary && (
        <p className="mt-2 text-[11px] font-bold text-amber-800 dark:text-amber-200" data-testid="data-version-summary">
          Nouveautés : {state.summary}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="data-version-check"
          onClick={() => {
            void checkForAppUpdate({ force: true });
          }}
          disabled={state.phase === 'checking'}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-blue-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-blue-800 disabled:opacity-70"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${state.phase === 'checking' ? 'animate-spin' : ''}`} />
          Vérifier les mises à jour
        </button>
        {state.comparison.status === 'available' && (
          <button
            type="button"
            data-testid="data-version-reopen"
            onClick={() => reopenAppUpdatePrompt()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-700"
          >
            <Download className="h-3.5 w-3.5" />
            Voir la mise à jour
          </button>
        )}
        {state.phase === 'offline' && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <WifiOff className="h-3.5 w-3.5" /> La vérification reprendra avec Internet
          </span>
        )}
        {state.phase === 'error' && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
            <AlertTriangle className="h-3.5 w-3.5" /> Réseau indisponible
          </span>
        )}
      </div>
    </section>
  );
};
