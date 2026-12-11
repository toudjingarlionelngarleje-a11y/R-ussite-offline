import React, { useState } from 'react';
import {
  BarChart3,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ClipboardCopy,
  Globe2,
  HelpCircle,
  ShieldAlert,
  Target,
} from 'lucide-react';
import { CourseFieldData } from '../lib/courseFieldData';

interface CourseFieldPanelProps {
  data: CourseFieldData;
}

const CARD =
  'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900';
const SUBTITLE = 'text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400';

/**
 * v76.3 — Panneau « Terrain & métiers ».
 *
 * Rend visible la nouvelle couche de données attachée à chaque cours :
 * mesures recalculées, métiers et gestes, contexte d’exercice, seuils de
 * maîtrise, risques, questions d’entretien et calendrier de consolidation.
 */
export const CourseFieldPanel: React.FC<CourseFieldPanelProps> = ({ data }) => {
  const [copied, setCopied] = useState(false);
  const [openInterview, setOpenInterview] = useState<Record<number, boolean>>({});

  const copy = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(data.exportTexte);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-5">
      <section className={CARD}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-100">
              <BarChart3 className="h-5 w-5 text-emerald-600" />
              Données de terrain — {data.totalDonnees} données vérifiables
            </h3>
            <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              {data.familyLabel} · {data.levelLabel} · mesures recalculées sur ce cours, sans réseau
            </p>
          </div>
          <button
            type="button"
            onClick={copy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ClipboardCopy className="h-4 w-4" />
            {copied ? 'Copié' : 'Copier les données'}
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {data.mesures.map((measure) => (
            <div
              key={measure.label}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60"
            >
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {measure.label}
              </p>
              <p className="mt-1 text-xl font-extrabold text-slate-900 dark:text-slate-50">
                {measure.value}
                {measure.unit ? (
                  <span className="ml-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {measure.unit}
                  </span>
                ) : null}
              </p>
              <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">{measure.how}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className={CARD}>
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
            <Briefcase className="h-4.5 w-4.5 text-indigo-600" />
            Métiers & gestes professionnels
          </h3>
          <ul className="mt-3 space-y-3">
            {data.metiers.map((job) => (
              <li key={job.title} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{job.title}</p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{job.mission}</p>
                <p className="mt-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                  Geste clé : {job.geste}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section className={CARD}>
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
            <Globe2 className="h-4.5 w-4.5 text-sky-600" />
            Contexte d’exercice
          </h3>
          <p className="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
            {data.contexte.zone} · {data.contexte.monnaie}
          </p>
          <p className={`mt-3 ${SUBTITLE}`}>Cadres et normes</p>
          <ul className="mt-1 space-y-1">
            {data.contexte.cadres.map((cadre) => (
              <li key={cadre} className="flex gap-2 text-xs text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                {cadre}
              </li>
            ))}
          </ul>
          <p className={`mt-3 ${SUBTITLE}`}>Exemples locaux</p>
          <ul className="mt-1 space-y-1">
            {data.contexte.exemples.map((exemple) => (
              <li key={exemple} className="flex gap-2 text-xs text-slate-700 dark:text-slate-300">
                <Target className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" />
                {exemple}
              </li>
            ))}
          </ul>
        </section>

        <section className={CARD}>
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
            <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
            Seuils de maîtrise
          </h3>
          <ul className="mt-3 space-y-3">
            {data.seuils.map((seuil) => (
              <li key={seuil.critere} className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-900/20">
                <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">{seuil.critere}</p>
                <p className="mt-1 text-xs text-emerald-800 dark:text-emerald-300">{seuil.seuil}</p>
                <p className="mt-1 text-[11px] italic text-emerald-700/80 dark:text-emerald-400/80">
                  Preuve : {seuil.preuve}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section className={CARD}>
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
            <ShieldAlert className="h-4.5 w-4.5 text-rose-600" />
            Risques si la notion est mal appliquée
          </h3>
          <ul className="mt-3 space-y-3">
            {data.risques.map((risk) => (
              <li key={risk.risque} className="rounded-xl bg-rose-50 p-3 dark:bg-rose-900/20">
                <p className="text-sm font-bold text-rose-900 dark:text-rose-200">{risk.risque}</p>
                <p className="mt-1 text-xs text-rose-800 dark:text-rose-300">{risk.consequence}</p>
                <p className="mt-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                  Prévention : {risk.prevention}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className={CARD}>
        <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
          <HelpCircle className="h-4.5 w-4.5 text-amber-600" />
          Questions d’entretien et réponses attendues
        </h3>
        <ul className="mt-3 space-y-2">
          {data.entretien.map((item, index) => {
            const open = openInterview[index] ?? false;
            return (
              <li key={item.question} className="rounded-xl border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setOpenInterview((prev) => ({ ...prev, [index]: !open }))}
                  className="flex w-full items-start justify-between gap-3 px-3 py-2 text-left"
                >
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {index + 1}. {item.question}
                  </span>
                  <span className="text-xs font-bold text-amber-700 dark:text-amber-400">
                    {open ? 'Masquer' : 'Réponse'}
                  </span>
                </button>
                {open ? (
                  <p className="border-t border-slate-200 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
                    {item.attendu}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <section className={CARD}>
        <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
          <CalendarClock className="h-4.5 w-4.5 text-violet-600" />
          Calendrier de consolidation
        </h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {data.calendrier.map((entry) => (
            <div
              key={`${entry.jour}-${entry.objectif}`}
              className="rounded-xl border border-slate-200 p-3 dark:border-slate-800"
            >
              <p className="text-sm font-extrabold text-violet-700 dark:text-violet-300">
                {entry.jour === 0 ? 'J0' : `J+${entry.jour}`}
              </p>
              <p className="mt-1 text-xs font-semibold text-slate-700 dark:text-slate-200">{entry.objectif}</p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Charge : {entry.charge}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
