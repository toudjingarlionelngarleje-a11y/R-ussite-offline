/**
 * v78.1 — préparation d’une matière sur l’appareil, dite honnêtement.
 *
 * Le contenu d’une matière (cours, schémas, fiches, flashcards, QCM, annales)
 * est **déjà embarqué** dans l’application : ce panneau ne télécharge donc rien.
 * Il demande un geste explicite, puis marque la matière comme disponible hors
 * ligne — **même sans connexion**.
 *
 * La v72.0 présentait ici une barre de progression simulée et exigeait une
 * connexion pour « télécharger » un contenu déjà présent : c’était faux, et
 * bloquant pour un élève hors réseau. Corrigé en v78.1.
 */
import React from 'react';
import { ArrowLeft, BookOpen, CheckCircle2, DownloadCloud, ShieldCheck } from 'lucide-react';
import { BRAND_LOGO } from '../lib/branding';
import { SUBJECTS, useApp } from '../context/AppContext';

interface SubjectDownloadGateProps {
  subjectId: string;
  /** Ce que l’élève voulait ouvrir : « les cours », « les fiches », « les annales »… */
  contentLabel: string;
  onBack?: () => void;
}

export const SubjectDownloadGate: React.FC<SubjectDownloadGateProps> = ({
  subjectId,
  contentLabel,
  onBack,
}) => {
  const { state, downloadSubjectBundle } = useApp();
  const subject = SUBJECTS.find((s) => s.id === subjectId);
  const key = `subject:${subjectId}`;
  const alreadyReady = Boolean(state.downloadedItems[key]);
  const name = subject?.name ?? 'cette matière';
  const sizeKb = subject?.sizeKb ?? 0;

  return (
    <div className="mx-auto max-w-2xl px-1 py-6" data-testid="subject-download-gate">
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3 border-b border-slate-100 bg-gradient-to-r from-blue-50 via-white to-emerald-50 px-5 py-4 dark:border-slate-800 dark:from-blue-950/40 dark:via-slate-900 dark:to-emerald-950/30">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5 shadow-sm dark:bg-slate-800">
            <img src={BRAND_LOGO} alt="" className="h-full w-full object-contain" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-blue-700 dark:text-blue-300">
              Contenu déjà embarqué
            </p>
            <p className="truncate text-base font-extrabold text-slate-900 dark:text-white">{name}</p>
          </div>
        </div>

        <div className="space-y-4 px-5 py-5">
          <p className="text-sm font-semibold leading-relaxed text-slate-700 dark:text-slate-200">
            Le contenu de {name} est déjà dans l’application : un geste suffit pour ouvrir {contentLabel}
            sans réseau — même si tu n’as aucune connexion.
          </p>

          <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
            <li className="flex items-start gap-2">
              <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-blue-300" />
              Tous les cours de la matière, leurs schémas, leurs fiches, leurs flashcards et leurs QCM.
            </li>
            <li className="flex items-start gap-2">
              <DownloadCloud className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-blue-300" />
              {sizeKb > 0
                ? `Environ ${Math.round(sizeKb / 1024)} Mo, déjà présents sur l’appareil.`
                : 'Déjà présent sur l’appareil.'}
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
              Ensuite, tout reste lisible sans connexion — même si le réseau tombe.
            </li>
          </ul>

          <button
            type="button"
            onClick={() => downloadSubjectBundle(subjectId)}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-blue-700 px-4 text-sm font-extrabold text-white hover:bg-blue-800"
            data-testid="subject-download-button"
          >
            <DownloadCloud className="h-5 w-5" />
            {alreadyReady ? 'Rouvrir hors ligne' : `Ouvrir ${contentLabel} hors ligne`}
          </button>
          <p className="text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Aucun téléchargement : rien ne sort de l’appareil, aucune donnée mobile n’est utilisée.
          </p>

          <p className="flex items-start gap-2 rounded-2xl bg-slate-50 px-3 py-2.5 text-[11px] font-medium leading-relaxed text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            Toute l’application fonctionne sans connexion : compte, planning, coach, notes, favoris, examens
            blancs, statistiques et le contenu des matières. Ce geste ne fait que confirmer que la matière est
            prête sur cet appareil.
          </p>

          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            >
              <ArrowLeft className="h-4 w-4" /> Retour
            </button>
          )}

          {alreadyReady && (
            <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400" data-testid="subject-download-offline">
              Cette matière est déjà disponible hors ligne sur cet appareil.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
