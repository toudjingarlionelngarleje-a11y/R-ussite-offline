import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  Database,
  GitBranch,
  HelpCircle,
  Sigma,
  Table2,
  Timer,
} from 'lucide-react';
import { ChapterDataSheet } from '../types';

interface ChapterDataPanelProps {
  data: ChapterDataSheet;
}

const CARD =
  'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900';

const SOURCE_BADGE: Record<string, string> = {
  cours: 'bg-sky-100 text-sky-900 dark:bg-sky-900/50 dark:text-sky-100',
  fiche: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-900/50 dark:text-indigo-100',
  qcm: 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100',
  calcule: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-100',
};

/**
 * v53.0 — Panneau « Données & repères » : chiffres clés traçables, formulaire,
 * chronologie, tableaux de données, banque de questions corrigées, carte
 * mentale, statistiques réelles, calendrier de révision et export texte.
 */
export const ChapterDataPanel: React.FC<ChapterDataPanelProps> = ({ data }) => {
  const [openAnswers, setOpenAnswers] = useState<Record<number, boolean>>({});
  const [copied, setCopied] = useState(false);
  const [openNodes, setOpenNodes] = useState<Record<string, boolean>>({ centre: true });

  const branches = useMemo(
    () => data.carteMentale.nodes.filter((node) => node.kind === 'branche'),
    [data.carteMentale.nodes]
  );
  const leavesOf = (branchId: string) =>
    data.carteMentale.nodes.filter((node) => node.parentId === branchId && node.kind === 'feuille');

  const copySheet = async () => {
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
    <div data-testid="chapter-data" className="space-y-5">
      <section className="rounded-2xl border-2 border-cyan-200 bg-gradient-to-br from-cyan-50/80 to-white p-5 dark:border-cyan-900/60 dark:from-cyan-950/30 dark:to-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-cyan-950 dark:text-cyan-100">
            <Database className="h-5 w-5 text-cyan-700 dark:text-cyan-400" />
            Données & repères — {data.title}
          </h2>
          <span className="rounded-full bg-cyan-700 px-2.5 py-0.5 text-[11px] font-bold text-white">
            {data.chiffresCles.length} chiffres clés · {data.banqueQuestions.length} QCM · {data.calendrier.length} révisions
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-cyan-950/80 dark:text-cyan-200/80">
          Toutes les données sont extraites du cours, de la fiche et des QCM de ce chapitre, ou
          calculées à partir de son volume réel : aucune valeur n’est inventée. Utilise-les pour
          réviser avec des repères chiffrés, vérifier le formulaire et planifier tes révisions.
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-bold">
          {[
            `${data.formulaire.length} formules`,
            `${data.chronologie.length} repères datés`,
            `${data.tableaux.length} tableaux`,
            `${data.carteMentale.nodes.length} nœuds de carte mentale`,
            `${data.statistiques.sections} sections`,
            `${data.statistiques.motsCours.toLocaleString('fr-FR')} mots de cours`,
          ].map((label) => (
            <span
              key={label}
              className="rounded-lg bg-white px-2 py-1 text-cyan-800 ring-1 ring-cyan-200 dark:bg-slate-900 dark:text-cyan-200 dark:ring-cyan-900/60"
            >
              {label}
            </span>
          ))}
        </div>
        <button
          type="button"
          data-testid="chapter-data-copy"
          onClick={copySheet}
          className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-cyan-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-cyan-800"
        >
          <ClipboardCopy className="h-4 w-4" />
          {copied ? 'Fiche de données copiée' : 'Copier la fiche de données'}
        </button>
      </section>

      {/* Chiffres clés */}
      <section className={CARD} data-testid="chapter-data-figures">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
          <BarChart3 className="h-4 w-4 text-cyan-700 dark:text-cyan-400" />
          Chiffres clés ({data.chiffresCles.length})
        </h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {data.chiffresCles.map((point) => (
            <div
              key={point.id}
              data-testid={`chapter-data-figure-${point.id}`}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/50"
            >
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {point.valeur}
                  {point.unite ? (
                    <span className="ml-1 text-xs font-bold text-slate-500 dark:text-slate-400">
                      {point.unite}
                    </span>
                  ) : null}
                </p>
                <span
                  className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase ${
                    SOURCE_BADGE[point.source] ?? SOURCE_BADGE.calcule
                  }`}
                >
                  {point.source}
                </span>
              </div>
              <p className="mt-1 text-[11px] font-semibold leading-snug text-slate-700 dark:text-slate-200">
                {point.libelle}
              </p>
              <p className="mt-1 text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                {point.contexte}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Formulaire */}
      <section className={CARD} data-testid="chapter-data-formulas">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
          <Sigma className="h-4 w-4 text-indigo-700 dark:text-indigo-400" />
          Formulaire ({data.formulaire.length})
        </h3>
        {data.formulaire.length === 0 ? (
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
            Ce chapitre ne contient pas de relation littérale : les données utiles sont des
            définitions, des repères ou des procédures.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {data.formulaire.map((formula) => (
              <li
                key={formula.id}
                data-testid={`chapter-data-formula-${formula.id}`}
                className="rounded-xl bg-indigo-50 px-3 py-2 text-xs text-indigo-950 ring-1 ring-indigo-200 dark:bg-indigo-950/30 dark:text-indigo-100 dark:ring-indigo-900/60"
              >
                <p className="font-extrabold">{formula.label}</p>
                <p className="mt-1 font-mono text-[12px]">{formula.formule}</p>
                {formula.unite && (
                  <p className="mt-0.5 text-[11px]">
                    Unité : <span className="font-bold">{formula.unite}</span>
                  </p>
                )}
                {formula.variables.length > 0 && (
                  <p className="mt-1 text-[11px]">
                    Variables : {formula.variables.map((variable) => variable.symbole).join(' · ')}
                  </p>
                )}
                <p className="mt-1 text-[11px] italic">Contrôle : {formula.verifier}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Chronologie */}
      <section className={CARD} data-testid="chapter-data-timeline">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
          <CalendarClock className="h-4 w-4 text-amber-700 dark:text-amber-400" />
          Repères datés ({data.chronologie.length})
        </h3>
        {data.chronologie.length === 0 ? (
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
            Aucune date dans ce chapitre : les repères sont des seuils, des grandeurs ou des étapes
            de méthode.
          </p>
        ) : (
          <ol className="mt-2 space-y-1.5">
            {data.chronologie.map((entry) => (
              <li key={entry.id} className="flex gap-2 text-xs">
                <span className="shrink-0 rounded-md bg-amber-100 px-2 py-0.5 font-extrabold text-amber-900 dark:bg-amber-900/50 dark:text-amber-100">
                  {entry.date}
                </span>
                <span className="text-slate-700 dark:text-slate-300">{entry.evenement}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Tableaux */}
      <section className={CARD} data-testid="chapter-data-tables">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
          <Table2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
          Tableaux de données ({data.tableaux.length})
        </h3>
        {data.tableaux.map((table) => (
          <div key={table.id} className="mt-3 overflow-x-auto">
            <p className="mb-1.5 text-xs font-extrabold text-slate-900 dark:text-white">{table.titre}</p>
            <table className="w-full min-w-[520px] border-collapse text-left text-[11px]">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800">
                  {table.headers.map((header) => (
                    <th
                      key={header}
                      className="border border-slate-200 px-2 py-1.5 font-extrabold text-slate-900 dark:border-slate-700 dark:text-white"
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row) => (
                  <tr key={`${row.critere}-${row.elementA}`}>
                    <td className="border border-slate-200 px-2 py-1.5 font-semibold text-slate-800 dark:border-slate-700 dark:text-slate-200">
                      {row.critere}
                    </td>
                    <td className="border border-slate-200 px-2 py-1.5 text-slate-700 dark:border-slate-700 dark:text-slate-300">
                      {row.elementA}
                    </td>
                    <td className="border border-slate-200 px-2 py-1.5 text-slate-700 dark:border-slate-700 dark:text-slate-300">
                      {row.elementB}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>

      {/* Banque de questions */}
      <section className={CARD} data-testid="chapter-data-questions">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
          <HelpCircle className="h-4 w-4 text-rose-700 dark:text-rose-400" />
          Banque de questions corrigées ({data.banqueQuestions.length})
        </h3>
        <ul className="mt-2 space-y-2">
          {data.banqueQuestions.map((question, index) => (
            <li
              key={question.id}
              className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"
            >
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                {index + 1}. {question.prompt}
              </p>
              <p className="mt-1 text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                {question.notion} · {question.difficulty} · {question.seconds} s
              </p>
              <button
                type="button"
                data-testid={`chapter-data-answer-${index + 1}`}
                onClick={() =>
                  setOpenAnswers((prev) => ({ ...prev, [index]: !prev[index] }))
                }
                className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 hover:underline dark:text-rose-400"
              >
                {openAnswers[index] ? (
                  <ChevronUp className="h-3 w-3" />
                ) : (
                  <ChevronDown className="h-3 w-3" />
                )}
                {openAnswers[index] ? 'Masquer le corrigé' : 'Voir le corrigé'}
              </button>
              {openAnswers[index] && (
                <div className="mt-1.5 rounded-lg bg-emerald-50 px-2.5 py-2 text-[11px] text-emerald-950 ring-1 ring-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-100 dark:ring-emerald-900/60">
                  <p className="font-extrabold">
                    Réponse : {String.fromCharCode(65 + question.correctIndex)}.{' '}
                    {question.options[question.correctIndex]}
                  </p>
                  <p className="mt-1">{question.explanation}</p>
                  {question.steps.length > 0 && (
                    <ol className="mt-1 list-decimal pl-4">
                      {question.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* Carte mentale */}
      <section className={CARD} data-testid="chapter-data-mindmap">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
          <GitBranch className="h-4 w-4 text-purple-700 dark:text-purple-400" />
          Carte mentale ({data.carteMentale.nodes.length} nœuds · {data.carteMentale.edges.length} liens)
        </h3>
        <ul className="mt-2 space-y-1.5">
          {branches.map((branch) => {
            const open = Boolean(openNodes[branch.id]);
            const leaves = leavesOf(branch.id);
            return (
              <li key={branch.id} className="rounded-lg bg-purple-50 px-3 py-2 dark:bg-purple-950/30">
                <button
                  type="button"
                  onClick={() =>
                    setOpenNodes((prev) => ({ ...prev, [branch.id]: !prev[branch.id] }))
                  }
                  aria-expanded={open}
                  className="flex w-full items-center justify-between gap-2 text-left text-xs font-extrabold text-purple-950 dark:text-purple-100"
                >
                  {branch.label}
                  {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
                {open && leaves.length > 0 && (
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[11px] text-purple-900 dark:text-purple-200">
                    {leaves.map((leaf) => (
                      <li key={leaf.id}>{leaf.label}</li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* Statistiques */}
      <section className={CARD} data-testid="chapter-data-stats">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
          <Timer className="h-4 w-4 text-slate-700 dark:text-slate-300" />
          Statistiques réelles du chapitre
        </h3>
        <dl className="mt-2 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-3">
          {[
            ['Position', `${data.statistiques.ordre}/${data.statistiques.totalChapitresMatiere} (${data.statistiques.positionPourcent} %)`],
            ['Niveau', data.statistiques.niveau],
            ['Difficulté', data.statistiques.difficulte],
            ['Durée conseillée', `${data.statistiques.minutes} min`],
            ['Sections', String(data.statistiques.sections)],
            ['Mots du cours', data.statistiques.motsCours.toLocaleString('fr-FR')],
            ['QCM', String(data.statistiques.qcm)],
            ['Flashcards', String(data.statistiques.flashcards)],
            ['Annales liées', String(data.statistiques.annales)],
            ['Accès', data.statistiques.premium ? 'Premium' : 'Gratuit'],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg bg-slate-50 px-2.5 py-2 dark:bg-slate-800/60">
              <dt className="text-[9px] font-extrabold uppercase text-slate-500 dark:text-slate-400">
                {label}
              </dt>
              <dd className="font-bold text-slate-900 dark:text-white">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Calendrier */}
      <section className={CARD} data-testid="chapter-data-calendar">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
          <CalendarClock className="h-4 w-4 text-teal-700 dark:text-teal-400" />
          Calendrier de révision
        </h3>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {data.calendrier.map((slot) => (
            <li
              key={slot.intervalleJours}
              className="rounded-lg bg-teal-50 px-3 py-2 text-xs dark:bg-teal-950/30"
            >
              <p className="font-extrabold text-teal-950 dark:text-teal-100">
                {slot.dateLabel} · {slot.libelle} — {slot.chargeMinutes} min
              </p>
              <p className="mt-0.5 text-[11px] text-teal-900 dark:text-teal-200">{slot.objectif}</p>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
          Sources internes : cours {data.sources.courseId}
          {data.sources.ficheId ? ` · fiche ${data.sources.ficheId}` : ''} ·{' '}
          {data.sources.questionIds.length} QCM · {data.sources.annaleIds.length} annales.
        </p>
      </section>

      {copied && (
        <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4" /> Fiche de données copiée dans le presse-papiers.
        </p>
      )}
    </div>
  );
};
