import React from 'react';
import { ArrowLeft, CheckCircle2, Crown, Lock, Sparkles } from 'lucide-react';
import { PREMIUM_LEVEL_RANGE_LABEL } from '../lib/premiumAccess';

interface PremiumGateProps {
  title: string;
  subtitle?: string;
  subjectName?: string;
  levelLabel?: string;
  onUnlock: () => void;
  onBack?: () => void;
  backLabel?: string;
}

const INCLUDED_ADVANTAGES = [
  'Cours détaillés en 4 sections, fiches, QCM corrigés et flashcards',
  'Ateliers d’examen et épreuves blanches de chaque matière',
  'Annales, parcours guidés et parcours express de la Terminale au Master',
  'Sauvegarde Cloud automatique de ta progression',
];

/**
 * v42.0 — Écran de blocage Réussite Plus.
 * Affiché quand un contenu de la Terminale au Master est consulté sans plan Premium.
 */
export const PremiumGate: React.FC<PremiumGateProps> = ({
  title,
  subtitle,
  subjectName,
  levelLabel,
  onUnlock,
  onBack,
  backLabel = 'Retour',
}) => (
  <div className="mx-auto max-w-3xl space-y-4" data-testid="premium-gate">
    {onBack && (
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-blue-700 dark:text-slate-300"
      >
        <ArrowLeft className="h-4 w-4" />
        {backLabel}
      </button>
    )}

    <div className="rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-white to-white p-6 shadow-sm dark:border-amber-800 dark:from-amber-950/40 dark:via-slate-900 dark:to-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-extrabold text-slate-950">
            <Crown className="h-3.5 w-3.5" />
            Réussite Plus
          </span>
          <h1 className="mt-3 text-xl font-extrabold text-slate-900 dark:text-white">{title}</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {subtitle ??
              `Ce contenu fait partie du programme ${PREMIUM_LEVEL_RANGE_LABEL} et demande un accès Réussite Plus.`}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {subjectName && (
              <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200">
                {subjectName}
              </span>
            )}
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              Niveau {levelLabel ?? PREMIUM_LEVEL_RANGE_LABEL}
            </span>
          </div>
        </div>
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-amber-300 dark:bg-slate-800">
          <Lock className="h-6 w-6" />
        </span>
      </div>

      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {INCLUDED_ADVANTAGES.map((advantage) => (
          <li
            key={advantage}
            className="flex items-start gap-1.5 text-xs text-slate-700 dark:text-slate-300"
          >
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
            {advantage}
          </li>
        ))}
      </ul>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onUnlock}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-400"
        >
          <Sparkles className="h-4 w-4" />
          Activer Réussite Plus (essai gratuit)
        </button>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Les niveaux collège, seconde et première restent 100 % gratuits.
        </span>
      </div>
    </div>
  </div>
);
