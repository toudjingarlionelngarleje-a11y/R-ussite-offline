import React from 'react';
import { Check, ShieldCheck, Sparkles, Volume2, X } from 'lucide-react';
import type { AiReaderBackendInfo } from '../lib/aiReader';

interface AiReaderConsentDialogProps {
  open: boolean;
  backend: AiReaderBackendInfo;
  onAccept: () => void;
  onDecline: () => void;
}

/**
 * v76.5 — **Demande d’autorisation** avant la première lecture par l’IA.
 *
 * Rien n’est lu tant que l’élève n’a pas accepté : le bouton d’accord est un
 * acte explicite, daté et révocable dans les réglages de confidentialité.
 */
export const AiReaderConsentDialog: React.FC<AiReaderConsentDialogProps> = ({
  open,
  backend,
  onAccept,
  onDecline,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/60 p-3 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-reader-consent-title"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900">
        <div className="flex items-start gap-3 border-b border-slate-100 bg-gradient-to-r from-indigo-600 to-purple-600 px-5 py-4 text-white dark:border-slate-800">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <Sparkles className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 id="ai-reader-consent-title" className="text-base font-black leading-tight">
              Autoriser la lecture par l’IA ?
            </h2>
            <p className="mt-0.5 text-xs text-indigo-100">
              Le cours et les exercices peuvent être lus à voix haute, section par section.
            </p>
          </div>
          <button
            type="button"
            onClick={onDecline}
            aria-label="Fermer sans autoriser"
            className="ml-auto rounded-lg p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4">
          <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <p className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
              <Volume2 className="h-4 w-4 text-purple-600" />
              {backend.label}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {backend.detail}
            </p>
          </div>

          <ul className="space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
            <li className="flex gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                L’IA lit le <strong>cours</strong> (sections, points clés, formules) et les{' '}
                <strong>exercices</strong> (énoncé, consignes, indice, corrigé si tu le demandes).
              </span>
            </li>
            <li className="flex gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                <strong>Aucun texte n’est envoyé sur Internet</strong> : la voix est produite sur ton
                appareil, sans compte supplémentaire, sans traqueur et sans publicité.
              </span>
            </li>
            <li className="flex gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Tu gardes le contrôle : pause, reprise, vitesse réglable, arrêt immédiat, et
                l’autorisation se retire à tout moment dans <em>Réglages → Confidentialité</em>.
              </span>
            </li>
            <li className="flex gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>La lecture fonctionne <strong>hors ligne</strong>, en classe comme à la maison.</span>
            </li>
          </ul>

          <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            En acceptant, l’application enregistre seulement la date de ton accord sur cet appareil.
          </p>
        </div>

        <div className="flex flex-col gap-2 border-t border-slate-100 px-5 py-4 dark:border-slate-800 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onDecline}
            className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Pas maintenant
          </button>
          <button
            type="button"
            onClick={onAccept}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-xs font-black text-white shadow-sm hover:bg-indigo-800"
          >
            <Sparkles className="h-4 w-4" />
            Autoriser la lecture par l’IA
          </button>
        </div>
      </div>
    </div>
  );
};
