import React from 'react';
import { ArrowLeft, Home, Lock, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { gatedScreenRule } from '../lib/accessRoles';
import type { ScreenId } from '../types';

/**
 * v80.35 — Carte de refus, calme et utile.
 *
 * Bilan de Nova Éducation : « Vérifier que les élèves n'ont pas accès aux
 * espaces admin et enseignant. » Un écran réservé qui serait ouvert par erreur
 * ne doit ni planter ni afficher un message technique : il explique simplement
 * à qui l'espace est destiné, sans jamais révéler son contenu.
 *
 * Aucune donnée n'est supprimée : le compte, les cours et la progression
 * restent exactement tels quels.
 */
export const StaffGate: React.FC<{ screen: ScreenId }> = ({ screen }) => {
  const { navigate, activeProfile } = useApp();
  const rule = gatedScreenRule(screen);
  const label = rule?.label ?? 'Espace réservé';

  return (
    <div className="mx-auto max-w-xl" data-testid="staff-gate">
      <section className="hc-card rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300">
          <Lock className="h-7 w-7" />
        </span>
        <h1 className="mt-4 text-xl font-extrabold text-slate-900 dark:text-white">{label} — accès réservé</h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Cet espace est ouvert aux comptes que le Propriétaire a désignés comme{' '}
          <strong>enseignant</strong> ou <strong>administrateur</strong>. Ton compte
          {activeProfile?.name ? ` (${activeProfile.name})` : ''} reste un compte élève : rien ne change pour toi.
        </p>
        <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Tes cours, tes fiches, tes notes et ta progression sont intacts. Si tu penses avoir besoin de cet espace,
          écris au Propriétaire depuis l’écran « Confidentialité & Accès ».
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800"
            data-testid="staff-gate-home"
          >
            <Home className="h-4 w-4" /> Retour au tableau de bord
          </button>
          <button
            type="button"
            onClick={() => navigate('privacy')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            data-testid="staff-gate-owner"
          >
            <ShieldCheck className="h-4 w-4" /> Confidentialité & Accès
          </button>
        </div>

        <button
          type="button"
          onClick={() => navigate('dashboard')}
          className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:underline dark:text-slate-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Revenir en arrière
        </button>
      </section>
    </div>
  );
};
