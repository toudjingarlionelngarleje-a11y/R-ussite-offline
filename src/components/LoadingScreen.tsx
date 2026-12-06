import React, { useEffect, useState } from 'react';
import { APP_NAME, BRAND_LOGO } from '../lib/branding';

/**
 * v70.0 — écran d’attente aux couleurs de Nova Éducation.
 *
 * Affiché pendant l’hydratation des données puis pendant le chargement d’un
 * écran à la demande (routes `React.lazy`). Auparavant, ces deux moments
 * montraient une pastille bleu-vert avec la lettre « R » : l’élève voyait
 * l’ancienne identité à chaque ouverture.
 *
 * v70.0 — si l’attente dépasse 8 secondes (appareil lent, écran lourd), un
 * bouton « Réessayer » apparaît : plus d’écran figé sans issue.
 */
export const LoadingScreen: React.FC<{ message?: string; hint?: string }> = ({
  message = 'Ouverture de l’écran…',
  hint,
}) => {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 px-6 text-center dark:bg-slate-950"
      role="status"
      aria-live="polite"
      data-testid="loading-screen"
    >
      <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-[26px] bg-white p-2 shadow-lg ring-1 ring-slate-200 dark:bg-slate-100 dark:ring-slate-700">
        <img src={BRAND_LOGO} alt="" className="h-full w-full object-contain" />
      </div>
      <div className="space-y-1">
        <p className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">{APP_NAME}</p>
        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">{message}</p>
      </div>
      <div className="h-1.5 w-40 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" aria-hidden="true">
        <span className="block h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-blue-700 via-indigo-600 to-amber-400" />
      </div>
      {hint && <p className="max-w-xs text-[11px] font-medium text-slate-500 dark:text-slate-400">{hint}</p>}
      {slow && (
        <div className="mt-1 space-y-2" data-testid="loading-screen-slow">
          <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            C’est plus long que prévu — l’application fonctionne hors ligne, tu peux relancer l’affichage.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800"
          >
            Réessayer
          </button>
        </div>
      )}
    </div>
  );
};

export default LoadingScreen;
