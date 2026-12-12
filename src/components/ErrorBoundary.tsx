/**
 * v78.1 — barrière d’erreur.
 *
 * Avant cette version, la moindre exception dans un écran laissait une **page
 * blanche** : aucun message, aucune action, l’élève croyait l’application cassée.
 * Désormais :
 *
 *  • l’erreur est **rattrapée** et l’écran de secours s’affiche à la place ;
 *  • elle est **enregistrée localement** (`src/lib/errorLog.ts`), sans réseau et
 *    sans donnée sensible (adresses masquées, empreintes et jetons neutralisés) ;
 *  • l’élève peut recharger, revenir au tableau de bord, copier le détail
 *    technique pour le transmettre, ou effacer ce journal.
 *
 * Aucune donnée de progression n’est modifiée ici : le stockage local reste
 * intact, seule l’interface est remplacée.
 */
import React from 'react';
import { AlertTriangle, ArrowLeft, Copy, LifeBuoy, RefreshCw, Trash2 } from 'lucide-react';
import { APP_VERSION } from '../lib/appVersion';
import {
  AppErrorEntry,
  clearAppErrors,
  readAppErrors,
  recordAppError,
} from '../lib/errorLog';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  /** Nom de l’écran protégé, pour le journal (« course-reader », « dashboard »…). */
  screenName?: string;
  /**
   * Quand cette valeur change (par exemple l’identifiant de l’écran), la
   * barrière se réinitialise : une erreur sur un écran ne bloque pas les autres.
   */
  resetKey?: string;
  /** Barrière racine : propose de recharger toute l’application. */
  root?: boolean;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  stack: string;
  entries: AppErrorEntry[];
  copied: boolean;
  showDetails: boolean;
}

const initialState: ErrorBoundaryState = {
  hasError: false,
  message: '',
  stack: '',
  entries: [],
  copied: false,
  showDetails: false,
};

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = initialState;

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : String(error ?? 'Erreur inconnue'),
      stack: error instanceof Error ? String(error.stack ?? '') : '',
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    recordAppError({
      message: error instanceof Error ? error.message : String(error ?? 'Erreur inconnue'),
      stack: `${error instanceof Error ? String(error.stack ?? '') : ''}\n${info.componentStack ?? ''}`,
      screen: this.props.screenName ?? 'application',
      appVersion: APP_VERSION,
    });
    this.setState({ entries: readAppErrors() });
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState(initialState);
    }
  }

  private handleReload = (): void => {
    try {
      window.location.reload();
    } catch {
      this.setState(initialState);
    }
  };

  private handleHome = (): void => {
    try {
      window.location.assign('/');
    } catch {
      this.setState(initialState);
    }
  };

  private handleRetry = (): void => {
    this.setState({ ...initialState, entries: readAppErrors() });
  };

  private handleCopy = async (): Promise<void> => {
    const detail = [
      `Nova Éducation ${APP_VERSION}`,
      `Écran : ${this.props.screenName ?? 'application'}`,
      `Message : ${this.state.message}`,
      this.state.stack ? `Pile : ${this.state.stack}` : '',
      `Quand : ${new Date().toISOString()}`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(detail);
        this.setState({ copied: true });
        window.setTimeout(() => this.setState({ copied: false }), 2_500);
      } else {
        this.setState({ showDetails: true });
      }
    } catch {
      this.setState({ showDetails: true });
    }
  };

  private handleClearLog = (): void => {
    clearAppErrors();
    this.setState({ entries: [] });
  };

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;

    const { entries, message, stack, copied, showDetails } = this.state;
    const lastEntries = entries.slice(0, 3);

    return (
      <div
        className="mx-auto flex min-h-[60vh] max-w-2xl items-center px-4 py-8"
        data-testid="error-boundary"
        role="alert"
      >
        <div className="w-full overflow-hidden rounded-3xl border border-amber-300 bg-white shadow-sm dark:border-amber-800 dark:bg-slate-900">
          <div className="flex items-center gap-3 border-b border-amber-200 bg-amber-50 px-5 py-4 dark:border-amber-900 dark:bg-amber-950/40">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
              <AlertTriangle className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-200">
                Écran interrompu — tes données sont intactes
              </p>
              <p className="text-base font-extrabold text-slate-900 dark:text-white">
                {this.props.root ? 'L’application a rencontré un problème' : 'Cet écran n’a pas pu s’afficher'}
              </p>
            </div>
          </div>

          <div className="space-y-4 px-5 py-5">
            <p className="text-sm font-semibold leading-relaxed text-slate-700 dark:text-slate-200">
              Rien n’a été perdu : tes cours, ta progression et tes notes restent sur cet appareil. Tu peux
              revenir au tableau de bord et continuer ; le détail technique est conservé localement pour
              comprendre et corriger le problème.
            </p>

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={this.handleHome}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl bg-blue-700 px-4 text-sm font-extrabold text-white hover:bg-blue-800"
              >
                <ArrowLeft className="h-4 w-4" /> Revenir au tableau de bord
              </button>
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-300 px-4 text-sm font-extrabold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <RefreshCw className="h-4 w-4" /> Réessayer cet écran
              </button>
              {this.props.root && (
                <button
                  type="button"
                  onClick={this.handleReload}
                  className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-300 px-4 text-sm font-extrabold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <LifeBuoy className="h-4 w-4" /> Recharger l’application
                </button>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <p className="font-bold text-slate-700 dark:text-slate-200">Message reçu</p>
              <p className="mt-1 break-words font-mono text-[11px]">{message || 'Erreur inconnue'}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={this.handleCopy}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" /> {copied ? 'Détail copié' : 'Copier le détail technique'}
              </button>
              <button
                type="button"
                onClick={() => this.setState({ showDetails: !showDetails })}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {showDetails ? 'Masquer' : 'Afficher'} le détail
              </button>
              {entries.length > 0 && (
                <button
                  type="button"
                  onClick={this.handleClearLog}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Effacer ce journal
                </button>
              )}
            </div>

            {showDetails && (
              <div className="space-y-2 rounded-2xl bg-slate-900 px-3 py-3 text-[11px] leading-relaxed text-slate-100">
                <p className="font-bold text-slate-300">
                  {entries.length} erreur(s) enregistrée(s) sur cet appareil — aucune n’a été envoyée sur Internet.
                </p>
                <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words">{stack || message}</pre>
                {lastEntries.length > 1 && (
                  <ul className="space-y-1 border-t border-slate-700 pt-2 text-slate-300">
                    {lastEntries.slice(1).map((entry) => (
                      <li key={entry.id}>
                        {entry.at} · {entry.screen} · {entry.message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
