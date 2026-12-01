import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Ear,
  GraduationCap,
  Lightbulb,
  ListChecks,
  MessageCircleQuestion,
  Mic,
  PencilRuler,
  Target,
  Timer,
  Volume2,
} from 'lucide-react';
import { ChapterDeepDive } from '../types';
import { isSpeechSupported, speakFrench, stopSpeaking } from '../lib/speech';

interface ChapterDeepDivePanelProps {
  dive: ChapterDeepDive;
}

const CARD =
  'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900';

/**
 * v52.0 — Dossier d’approfondissement d’un chapitre : explications détaillées,
 * six exercices corrigés (indices, étapes, corrigé, barème, piège, variante),
 * méthode, erreurs, FAQ, flashcards, auto-évaluation sur 20, plan de révision,
 * défi chronométré et lecture audio du résumé.
 */
export const ChapterDeepDivePanel: React.FC<ChapterDeepDivePanelProps> = ({ dive }) => {
  const [openBlocks, setOpenBlocks] = useState<Record<string, boolean>>(() => ({
    [dive.blocs[0]?.id ?? 'vue-ensemble']: true,
  }));
  const [openCorriges, setOpenCorriges] = useState<Record<number, boolean>>({});
  const [openHints, setOpenHints] = useState<Record<number, boolean>>({});
  const [openSteps, setOpenSteps] = useState<Record<number, boolean>>({});
  const [openFaq, setOpenFaq] = useState<Record<number, boolean>>({ 0: true });
  const [openDefi, setOpenDefi] = useState<Record<number, boolean>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [speaking, setSpeaking] = useState(false);

  const score = useMemo(() => {
    const gained = dive.autoEvaluation.reduce(
      (total, critere) => total + (checked[critere.critere] ? 4 : 0),
      0
    );
    return { gained, total: dive.autoEvaluation.length * 4 };
  }, [checked, dive.autoEvaluation]);

  const toggleBlock = (id: string) =>
    setOpenBlocks((prev) => ({ ...prev, [id]: !prev[id] }));

  const speak = () => {
    if (!isSpeechSupported()) return;
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    speakFrench(dive.resumeAudio, 0.95, () => setSpeaking(false));
  };

  return (
    <div data-testid="chapter-deepdive" className="space-y-5">
      <section className="rounded-2xl border-2 border-fuchsia-200 bg-gradient-to-br from-fuchsia-50/80 to-white p-5 dark:border-fuchsia-900/60 dark:from-fuchsia-950/30 dark:to-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-fuchsia-950 dark:text-fuchsia-100">
            <ClipboardList className="h-5 w-5 text-fuchsia-700 dark:text-fuchsia-400" />
            Dossier d’approfondissement — {dive.chapterTitle}
          </h2>
          <span className="rounded-full bg-fuchsia-700 px-2.5 py-0.5 text-[11px] font-bold text-white">
            {dive.statistiques.exercices} exercices corrigés · {dive.statistiques.mots.toLocaleString('fr-FR')} mots
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-fuchsia-950/80 dark:text-fuchsia-200/80">
          {dive.resume} Ce dossier va plus loin que le cours : explications détaillées,
          exercices corrigés pas à pas, méthode, erreurs fréquentes, FAQ, auto-évaluation sur 20
          et plan de révision J0 → J+7.
        </p>
        <div data-testid="deepdive-stats" className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-bold">
          {[
            `${dive.blocs.length} blocs d’explication`,
            `${dive.statistiques.paragraphes} paragraphes`,
            `${dive.exercices.length} exercices corrigés`,
            `${dive.statistiques.pointsDeCorrige} points de corrigé`,
            `${dive.flashcards.length} flashcards éclair`,
            `${dive.faq.length} questions fréquentes`,
            `${dive.methode.length} étapes de méthode`,
            'Auto-évaluation /20',
          ].map((label) => (
            <span
              key={label}
              className="rounded-lg bg-white px-2 py-1 text-fuchsia-800 ring-1 ring-fuchsia-200 dark:bg-slate-900 dark:text-fuchsia-200 dark:ring-fuchsia-900/60"
            >
              {label}
            </span>
          ))}
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl bg-white/80 p-3 text-xs dark:bg-slate-900/70">
            <p className="font-extrabold text-slate-900 dark:text-white">Objectifs du chapitre</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-700 dark:text-slate-300">
              {dive.objectifs.map((objectif) => (
                <li key={objectif}>{objectif}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl bg-white/80 p-3 text-xs dark:bg-slate-900/70">
            <p className="font-extrabold text-slate-900 dark:text-white">Prérequis</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-700 dark:text-slate-300">
              {dive.prerequis.map((prerequis) => (
                <li key={prerequis}>{prerequis}</li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="deepdive-speak"
            onClick={speak}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
          >
            <Volume2 className="h-4 w-4" />
            {speaking ? 'Arrêter la lecture' : 'Écouter le résumé'}
          </button>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Lecture audio hors ligne · synthèse vocale du navigateur
          </span>
        </div>
      </section>

      {/* 1. Explications détaillées */}
      <section className={CARD} data-testid="deepdive-explications">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
          <BookOpenCheck className="h-4 w-4 text-blue-700 dark:text-blue-400" />
          Explications détaillées ({dive.blocs.length} blocs)
        </h3>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          Chaque bloc décompose une section du cours : ce qu’elle dit, ce qu’elle veut dire
          concrètement, un exemple guidé et l’erreur à éviter.
        </p>
        <div className="mt-3 space-y-2.5">
          {dive.blocs.map((block, index) => {
            const open = Boolean(openBlocks[block.id]);
            return (
              <div
                key={block.id}
                data-testid={`deepdive-block-${index + 1}`}
                className="rounded-xl border border-slate-200 dark:border-slate-700"
              >
                <button
                  type="button"
                  onClick={() => toggleBlock(block.id)}
                  aria-expanded={open}
                  className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
                >
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                    {block.title}
                  </span>
                  {open ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                  )}
                </button>
                {open && (
                  <div className="space-y-2 border-t border-slate-100 px-3.5 py-3 dark:border-slate-800">
                    {block.paragraphs.map((paragraph, pIndex) => (
                      <p
                        key={pIndex}
                        className="text-xs leading-relaxed text-slate-700 dark:text-slate-300"
                      >
                        {paragraph}
                      </p>
                    ))}
                    {block.aRetenir.length > 0 && (
                      <div className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-950 ring-1 ring-amber-200 dark:bg-amber-950/30 dark:text-amber-100 dark:ring-amber-900/60">
                        <span className="font-extrabold">À retenir : </span>
                        {block.aRetenir.join(' · ')}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Exercices corrigés */}
      <section className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/30 p-5 dark:border-emerald-900/60 dark:bg-emerald-950/20" data-testid="deepdive-exercices">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-emerald-950 dark:text-emerald-100">
          <PencilRuler className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
          Exercices corrigés ({dive.exercices.length})
        </h3>
        <p className="mt-1 text-xs text-emerald-950/80 dark:text-emerald-200/80">
          Six exercices progressifs : reformulation, application, diagnostic d’erreur, rédaction,
          oral et défi niveau examen. Chaque corrigé est détaillé, avec barème et piège à éviter.
        </p>
        <div className="mt-3 space-y-3">
          {dive.exercices.map((exercise) => (
            <article
              key={exercise.id}
              data-testid={`deepdive-exercise-${exercise.number}`}
              className="rounded-xl border border-emerald-200 bg-white p-4 dark:border-emerald-900/60 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold text-slate-900 dark:text-white">
                  {exercise.title}
                </h4>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-100">
                    {exercise.level}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <Timer className="mr-1 inline h-3 w-3" />
                    {exercise.durationMinutes} min
                  </span>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">
                    {exercise.bareme}
                  </span>
                </div>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                {exercise.prompt}
              </p>
              {exercise.data.length > 0 && (
                <ul className="mt-2 space-y-1 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                  {exercise.data.map((line, dataIndex) => (
                    <li key={dataIndex}>• {line}</li>
                  ))}
                </ul>
              )}
              <ol className="mt-2 list-decimal space-y-0.5 pl-4 text-[11px] text-slate-700 dark:text-slate-300">
                {exercise.tasks.map((task) => (
                  <li key={task}>{task}</li>
                ))}
              </ol>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  data-testid={`deepdive-hints-${exercise.number}`}
                  onClick={() =>
                    setOpenHints((prev) => ({ ...prev, [exercise.number]: !prev[exercise.number] }))
                  }
                  className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100"
                >
                  <Lightbulb className="mr-1 inline h-3 w-3" />
                  {openHints[exercise.number] ? 'Masquer les indices' : 'Indices'}
                </button>
                <button
                  type="button"
                  data-testid={`deepdive-steps-${exercise.number}`}
                  onClick={() =>
                    setOpenSteps((prev) => ({ ...prev, [exercise.number]: !prev[exercise.number] }))
                  }
                  className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100"
                >
                  <ListChecks className="mr-1 inline h-3 w-3" />
                  {openSteps[exercise.number] ? 'Masquer la méthode' : 'Méthode pas à pas'}
                </button>
                <button
                  type="button"
                  data-testid={`deepdive-toggle-corrige-${exercise.number}`}
                  onClick={() =>
                    setOpenCorriges((prev) => ({
                      ...prev,
                      [exercise.number]: !prev[exercise.number],
                    }))
                  }
                  aria-expanded={Boolean(openCorriges[exercise.number])}
                  className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-800"
                >
                  <CheckCircle2 className="mr-1 inline h-3 w-3" />
                  {openCorriges[exercise.number] ? 'Masquer le corrigé' : 'Voir le corrigé'}
                </button>
              </div>
              {openHints[exercise.number] && (
                <ul className="mt-2 space-y-1 rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-950 ring-1 ring-amber-200 dark:bg-amber-950/30 dark:text-amber-100 dark:ring-amber-900/60">
                  {exercise.hints.map((hint) => (
                    <li key={hint}>💡 {hint}</li>
                  ))}
                </ul>
              )}
              {openSteps[exercise.number] && (
                <ol className="mt-2 list-decimal space-y-0.5 rounded-lg bg-sky-50 px-6 py-2 text-[11px] text-sky-950 ring-1 ring-sky-200 dark:bg-sky-950/30 dark:text-sky-100 dark:ring-sky-900/60">
                  {exercise.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              )}
              {openCorriges[exercise.number] && (
                <div
                  data-testid={`deepdive-corrige-${exercise.number}`}
                  className="mt-2 space-y-1.5 rounded-lg bg-emerald-50 px-3 py-2.5 text-[11px] text-emerald-950 ring-1 ring-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-100 dark:ring-emerald-900/60"
                >
                  <p className="font-extrabold">Corrigé détaillé</p>
                  {exercise.correction.map((line, correctionIndex) => (
                    <p key={correctionIndex} className="leading-relaxed">
                      {correctionIndex + 1}. {line}
                    </p>
                  ))}
                  <p className="rounded-md bg-white/70 px-2 py-1.5 italic dark:bg-slate-900/60">
                    <span className="font-bold not-italic">Réponse modèle : </span>
                    {exercise.modelAnswer}
                  </p>
                  <p>
                    <span className="font-bold">Piège à éviter : </span>
                    {exercise.piege}
                  </p>
                  <p>
                    <span className="font-bold">Variante : </span>
                    {exercise.variante}
                  </p>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      {/* 3. Méthode, erreurs, FAQ */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={CARD} data-testid="deepdive-methode">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
            <Target className="h-4 w-4 text-blue-700 dark:text-blue-400" />
            Méthode en {dive.methode.length} étapes
          </h3>
          <ol className="mt-2 space-y-2">
            {dive.methode.map((step, index) => (
              <li key={`${index}-${step.etape}`} className="rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/60">
                <p className="font-extrabold text-slate-900 dark:text-white">
                  {index + 1}. {step.action}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                  Preuve attendue : {step.preuve}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section className={CARD} data-testid="deepdive-erreurs">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
            <BadgeCheck className="h-4 w-4 text-rose-700 dark:text-rose-400" />
            Erreurs fréquentes & remèdes ({dive.erreurs.length})
          </h3>
          <ul className="mt-2 space-y-2">
            {dive.erreurs.map((item, erreurIndex) => (
              <li
                key={`${erreurIndex}-${item.erreur}`}
                className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-950 ring-1 ring-rose-200 dark:bg-rose-950/30 dark:text-rose-100 dark:ring-rose-900/60"
              >
                <p className="font-extrabold">❌ {item.erreur}</p>
                <p className="mt-0.5 text-[11px] leading-relaxed">Pourquoi : {item.pourquoi}</p>
                <p className="mt-0.5 text-[11px] font-semibold">✅ Remède : {item.remede}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className={CARD} data-testid="deepdive-faq">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
          <MessageCircleQuestion className="h-4 w-4 text-indigo-700 dark:text-indigo-400" />
          Questions fréquentes ({dive.faq.length})
        </h3>
        <div className="mt-2 space-y-2">
          {dive.faq.map((item, index) => {
            const open = Boolean(openFaq[index]);
            return (
              <div
                key={`${index}-${item.question}`}
                className="rounded-lg border border-slate-200 dark:border-slate-700"
              >
                <button
                  type="button"
                  data-testid={`deepdive-faq-${index + 1}`}
                  onClick={() => setOpenFaq((prev) => ({ ...prev, [index]: !prev[index] }))}
                  aria-expanded={open}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-bold text-slate-900 dark:text-white"
                >
                  {item.question}
                  {open ? (
                    <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                  )}
                </button>
                {open && (
                  <p className="border-t border-slate-100 px-3 py-2 text-[11px] leading-relaxed text-slate-700 dark:border-slate-800 dark:text-slate-300">
                    {item.reponse}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Flashcards, auto-évaluation */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={CARD} data-testid="deepdive-flashcards">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
            <Ear className="h-4 w-4 text-purple-700 dark:text-purple-400" />
            Flashcards éclair ({dive.flashcards.length})
          </h3>
          <ul className="mt-2 space-y-2">
            {dive.flashcards.map((card, cardIndex) => (
              <li
                key={`${cardIndex}-${card.question}`}
                className="rounded-lg bg-purple-50 px-3 py-2 text-xs text-purple-950 ring-1 ring-purple-200 dark:bg-purple-950/30 dark:text-purple-100 dark:ring-purple-900/60"
              >
                <p className="font-bold">{card.question}</p>
                <p className="mt-0.5 text-[11px] leading-relaxed">{card.answer}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className={CARD} data-testid="deepdive-autoeval">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
              <GraduationCap className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              Auto-évaluation
            </h3>
            <span
              data-testid="deepdive-score"
              className="rounded-full bg-teal-700 px-2.5 py-0.5 text-[11px] font-bold text-white"
            >
              {score.gained}/{score.total}
            </span>
          </div>
          <ul className="mt-2 space-y-1.5">
            {dive.autoEvaluation.map((critere) => (
              <li key={critere.critere}>
                <label className="flex cursor-pointer items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/60">
                  <input
                    type="checkbox"
                    data-testid={`deepdive-critere-${critere.critere}`}
                    checked={Boolean(checked[critere.critere])}
                    onChange={() =>
                      setChecked((prev) => ({ ...prev, [critere.critere]: !prev[critere.critere] }))
                    }
                    className="mt-0.5 h-4 w-4 accent-teal-600"
                  />
                  <span className="text-slate-700 dark:text-slate-200">
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      {critere.critere} {critere.bareme} :
                    </span>{' '}
                    {critere.question}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            14/20 ou plus : notion acquise. En dessous, refais l’exercice 3 (diagnostic) puis
            l’exercice 4 (rédaction).
          </p>
        </section>
      </div>

      {/* 5. Plan et défi */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={CARD} data-testid="deepdive-plan">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
            <ClipboardList className="h-4 w-4 text-amber-700 dark:text-amber-400" />
            Plan de révision J0 → J+7
          </h3>
          <ol className="mt-2 space-y-2">
            {dive.plan.map((step) => (
              <li key={step.moment} className="rounded-lg bg-amber-50 px-3 py-2 text-xs dark:bg-amber-950/30">
                <p className="font-extrabold text-amber-950 dark:text-amber-100">
                  {step.moment} — {step.objectif}
                </p>
                <p className="mt-0.5 text-[11px] text-amber-900 dark:text-amber-200">
                  {step.tache} ({step.duree})
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section className={CARD} data-testid="deepdive-defi">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
              <Mic className="h-4 w-4 text-rose-700 dark:text-rose-400" />
              {dive.defi.titre}
            </h3>
            <span className="rounded-full bg-rose-700 px-2.5 py-0.5 text-[11px] font-bold text-white">
              {dive.defi.durationMinutes} min
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">{dive.defi.consigne}</p>
          <ol className="mt-2 space-y-2">
            {dive.defi.questions.map((question, index) => (
              <li key={question.question} className="rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/60">
                <p className="font-bold text-slate-900 dark:text-white">
                  {index + 1}. {question.question}
                </p>
                <button
                  type="button"
                  data-testid={`deepdive-defi-reponse-${index + 1}`}
                  onClick={() =>
                    setOpenDefi((prev) => ({ ...prev, [index]: !prev[index] }))
                  }
                  className="mt-1 text-[11px] font-bold text-rose-700 hover:underline dark:text-rose-400"
                >
                  {openDefi[index] ? 'Masquer la réponse' : 'Afficher la réponse'}
                </button>
                {openDefi[index] && (
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
                    {question.reponse}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section className={CARD} data-testid="deepdive-pour-aller-plus-loin">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
          <Lightbulb className="h-4 w-4 text-amber-600" />
          Pour aller plus loin
        </h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-700 dark:text-slate-300">
          {dive.pourAllerPlusLoin.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </div>
  );
};
