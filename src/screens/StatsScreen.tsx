import React, { useMemo } from 'react';
import {
  AlertCircle,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  GraduationCap,
  Info,
  TrendingUp,
} from 'lucide-react';
import { ScoreLineChart, SubjectProgressBars } from '../components/Charts';
import { CHAPTERS, SUBJECTS, useApp } from '../context/AppContext';
import {
  analyzeExamComparison,
  buildCompetencyMap,
  buildHealthyBadges,
} from '../lib/adaptiveEngine';
// v80.35 — aucune mesure affichée à « 0 » : une invitation à commencer à la place.
import { metricOrInvitation, targetScoreLabel } from '../lib/emptyStates';

export const StatsScreen: React.FC = () => {
  const {
    state,
    activeProfile,
    allQuestions,
    setSelectedSessionId,
    navigate,
  } = useApp();

  const analytics = useMemo(() => {
    const sessions = state.sessions;
    const totalSessions = sessions.length;
    const totalMinutes = Math.round(
      sessions.reduce((acc, s) => acc + s.totalTimeSeconds, 0) / 60
    );
    const totalQ = sessions.reduce((acc, s) => acc + s.totalCount, 0);
    const totalOk = sessions.reduce((acc, s) => acc + s.correctCount, 0);
    const overallRate = totalQ > 0 ? Math.round((totalOk / totalQ) * 100) : 0;
    const mockExamsCompleted = sessions.filter((s) => s.mode === 'examen_blanc').length;

    const bySubj: Record<string, { ok: number; tot: number }> = {};
    const byChap: Record<string, { ok: number; tot: number }> = {};

    sessions.forEach((s) => {
      s.answers.forEach((a) => {
        const q = allQuestions.find((qq) => qq.id === a.questionId);
        if (!q) return;
        if (!bySubj[q.subjectId]) bySubj[q.subjectId] = { ok: 0, tot: 0 };
        bySubj[q.subjectId].tot += 1;
        if (a.isCorrect) bySubj[q.subjectId].ok += 1;

        if (!byChap[q.chapterId]) byChap[q.chapterId] = { ok: 0, tot: 0 };
        byChap[q.chapterId].tot += 1;
        if (a.isCorrect) byChap[q.chapterId].ok += 1;
      });
    });

    const subjectBars = Object.entries(bySubj)
      .map(([id, val]) => {
        const subj = SUBJECTS.find((s) => s.id === id);
        return {
          id,
          name: subj?.name ?? id,
          color: subj?.color ?? '#1D4ED8',
          score: Math.round((val.ok / val.tot) * 100),
          count: val.tot,
        };
      })
      .sort((a, b) => a.score - b.score);

    const masteredChapters = Object.entries(byChap)
      .filter(([, v]) => v.ok / v.tot >= 0.75)
      .map(([id, v]) => ({
        chapter: CHAPTERS.find((c) => c.id === id),
        rate: Math.round((v.ok / v.tot) * 100),
      }))
      .filter((x) => Boolean(x.chapter));

    const weakChapters = Object.entries(byChap)
      .filter(([, v]) => v.ok / v.tot < 0.75)
      .map(([id, v]) => ({
        chapter: CHAPTERS.find((c) => c.id === id),
        rate: Math.round((v.ok / v.tot) * 100),
      }))
      .filter((x) => Boolean(x.chapter))
      .sort((a, b) => a.rate - b.rate);

    const scorePoints = [...sessions]
      .reverse()
      .slice(-8)
      .map((s, idx) => ({
        label: `S${idx + 1}`,
        score: s.scorePercent,
      }));

    // Estimated readiness (pedagogical indicator only, never a guarantee)
    const readiness = Math.min(
      95,
      Math.round(overallRate * 0.65 + Math.min(25, totalSessions * 5) + Math.min(10, state.streakDays * 2))
    );

    return {
      totalSessions,
      totalMinutes,
      overallRate,
      mockExamsCompleted,
      subjectBars,
      masteredChapters,
      weakChapters,
      scorePoints,
      readiness,
    };
  }, [state.sessions, state.streakDays, allQuestions]);

  const nextPlan = state.studyPlan.find((p) => !p.completed && p.type !== 'pause');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
          Statistiques & Progression pédagogique
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Toutes tes statistiques sont calculées localement pour t’aider à cibler tes révisions.
        </p>
      </div>

      {/* Top KPI Grid — v80.35 : une invitation remplace le « 0 » nu, et les
          cinq cartes partagent la même hauteur (valeur sur deux lignes max). */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5" data-testid="stats-kpis">
        {[
          {
            label: 'Sessions réalisées',
            ...metricOrInvitation({
              key: 'sessions',
              realValue: `${analytics.totalSessions}`,
              realSub: 'Séances terminées',
              isEmpty: analytics.totalSessions === 0,
            }),
            icon: BarChart3,
          },
          {
            label: 'Temps total',
            ...metricOrInvitation({
              key: 'time',
              realValue: `${analytics.totalMinutes} min`,
              realSub: 'Temps de révision cumulé',
              isEmpty: analytics.totalSessions === 0,
            }),
            icon: Clock,
          },
          {
            label: 'Réussite globale',
            ...metricOrInvitation({
              key: 'rate',
              realValue: `${analytics.overallRate} %`,
              realSub: 'Sur toutes tes réponses',
              isEmpty: analytics.totalSessions === 0,
            }),
            icon: TrendingUp,
          },
          {
            label: 'Examens blancs',
            ...metricOrInvitation({
              key: 'mockExams',
              realValue: `${analytics.mockExamsCompleted}`,
              realSub: 'Simulations complètes',
              isEmpty: analytics.mockExamsCompleted === 0,
            }),
            icon: GraduationCap,
          },
          {
            label: 'Série active',
            ...metricOrInvitation({
              key: 'streak',
              realValue: `${state.streakDays} j.`,
              realSub: 'Jours consécutifs',
              isEmpty: state.streakDays === 0,
            }),
            icon: Flame,
          },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <div
              key={k.label}
              className="hc-card flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              data-empty={k.empty ? 'true' : 'false'}
            >
              <div className="flex items-start justify-between gap-2 text-xs font-semibold text-slate-500">
                <span className="min-w-0 leading-snug">{k.label}</span>
                <Icon className="h-4 w-4 shrink-0 text-blue-600" />
              </div>
              <p
                className={`mt-2 min-h-[2.1rem] text-[19px] font-extrabold leading-tight ${
                  k.empty ? 'text-slate-700 dark:text-slate-200' : 'text-slate-900 dark:text-white'
                }`}
              >
                {k.value}
              </p>
              <p className="mt-auto text-[11px] leading-snug text-slate-500 dark:text-slate-400">{k.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Readiness & Next Session */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="hc-card rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Évolution de tes scores
          </h2>
          <div className="mt-3">
            <ScoreLineChart
              points={analytics.scorePoints}
              targetScore={activeProfile?.targetScore ?? 75}
            />
          </div>
        </div>

        <div className="hc-card flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Niveau de préparation estimé
            </h2>
            <div className="mt-4 flex items-end gap-3">
              <span className="text-4xl font-extrabold text-blue-700 dark:text-blue-400">
                {analytics.readiness} %
              </span>
              <span
                className="pb-1 text-xs font-semibold text-slate-500"
                data-testid="stats-target-score"
              >
                ({targetScoreLabel(activeProfile?.targetScore)})
              </span>
            </div>
            <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-700 to-emerald-500"
                style={{ width: `${analytics.readiness}%` }}
              />
            </div>

            {nextPlan && (
              <div className="mt-4 flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800">
                <Calendar className="h-4 w-4 text-blue-600" />
                <span>
                  Prochaine session : <strong>{nextPlan.dayLabel}</strong> — {nextPlan.title}
                </span>
              </div>
            )}
          </div>

          <div className="mt-4 flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-[11px] text-blue-950 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
            <span>
              Indicateur pédagogique basé sur ta régularité et tes exercices récents. Il t’aide à orienter tes révisions et ne constitue jamais une garantie de résultat à l’examen officiel.
            </span>
          </div>
        </div>
      </div>

      {/* Subject Mastery & Chapters */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="hc-card rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Taux de réussite par matière
          </h2>
          <div className="mt-4">
            <SubjectProgressBars items={analytics.subjectBars} />
          </div>
        </div>

        <div className="hc-card space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              Chapitres maîtrisés ({analytics.masteredChapters.length})
            </h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {analytics.masteredChapters.length === 0 ? (
                <p className="text-xs text-slate-500">Atteins 75 % sur un chapitre pour le valider ici.</p>
              ) : (
                analytics.masteredChapters.map((c) => (
                  <span
                    key={c.chapter!.id}
                    className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
                  >
                    {c.chapter!.title} ({c.rate} %)
                  </span>
                ))
              )}
            </div>
          </div>

          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-amber-700 dark:text-amber-400">
              <AlertCircle className="h-4 w-4" />
              Chapitres à renforcer ({analytics.weakChapters.length})
            </h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {analytics.weakChapters.length === 0 ? (
                <p className="text-xs text-slate-500">Aucun chapitre faible détecté pour l’instant.</p>
              ) : (
                analytics.weakChapters.map((c) => (
                  <span
                    key={c.chapter!.id}
                    className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-950 dark:bg-amber-950 dark:text-amber-200"
                  >
                    {c.chapter!.title} ({c.rate} %)
                  </span>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Detailed 5-Level Competency Map & Reliability */}
      {(() => {
        const competencies = buildCompetencyMap(state, allQuestions, activeProfile);
        const badges = buildHealthyBadges(state);
        const mockComp = analyzeExamComparison(state.sessions);
        return (
          <>
            {mockComp && (
              <section className="hc-card rounded-2xl border border-blue-200 bg-blue-50/40 p-5 dark:border-blue-900 dark:bg-blue-950/20">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Comparaison de tes examens blancs ({mockComp.count})
                </h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl bg-white p-3.5 dark:bg-slate-900">
                    <p className="text-[11px] font-bold uppercase text-slate-500">1er examen blanc</p>
                    <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">{mockComp.firstScore} %</p>
                  </div>
                  <div className="rounded-xl bg-white p-3.5 dark:bg-slate-900">
                    <p className="text-[11px] font-bold uppercase text-slate-500">Dernier résultat</p>
                    <p className="mt-1 text-2xl font-extrabold text-blue-700 dark:text-blue-400">
                      {mockComp.latestScore} %{' '}
                      <span className="text-xs font-bold text-emerald-700">
                        ({mockComp.deltaFromFirst >= 0 ? `+${mockComp.deltaFromFirst}` : mockComp.deltaFromFirst} pts)
                      </span>
                    </p>
                  </div>
                  <div className="rounded-xl bg-white p-3.5 dark:bg-slate-900">
                    <p className="text-[11px] font-bold uppercase text-slate-500">Meilleur score</p>
                    <p className="mt-1 text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">{mockComp.bestScore} %</p>
                  </div>
                </div>
              </section>
            )}

            <section className="hc-card rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Carte détaillée des compétences (5 niveaux + fiabilité)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Distingue une maîtrise réelle confirmée d’une réponse rapide au hasard ou d’une notion à entretenir.
                  </p>
                </div>
              </div>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {competencies.map((c) => {
                  const badgeCls =
                    c.level === 'maitrise'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                      : c.level === 'presque_maitrise'
                      ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200'
                      : c.level === 'en_cours' || c.level === 'a_entretenir'
                      ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
                      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
                  return (
                    <div
                      key={c.chapterId}
                      className="rounded-xl border border-slate-200 p-3.5 text-xs dark:border-slate-800"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-500">
                            {c.subjectName}
                          </span>
                          <p className="font-extrabold text-slate-900 dark:text-white">
                            {c.chapterTitle}
                          </p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${badgeCls}`}>
                          {c.levelLabel}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                        <span>Réussite : <strong>{c.successRate} %</strong> ({c.attempts} q.)</span>
                        <span>Confiance : <strong>{c.confidencePercent} %</strong></span>
                        <span>Prochaine révision : <strong>{c.nextRecommendedAt}</strong></span>
                      </div>
                      <p className="mt-1 text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                        Analyse : {c.reliabilityLabel} · Difficulté conseillée : {c.recommendedDifficulty}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="hc-card rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Badges de motivation saine (effort, régularité & progression)
              </h2>
              <p className="text-xs text-slate-500">
                Valorise ta progression personnelle sans pression excessive ni classement humiliant.
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {badges.map((b) => (
                  <div
                    key={b.id}
                    className={`rounded-xl border p-3.5 text-xs ${
                      b.achieved
                        ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30'
                        : 'border-slate-200 bg-slate-50/60 opacity-80 dark:border-slate-800 dark:bg-slate-800/40'
                    }`}
                  >
                    <p className="font-extrabold text-slate-900 dark:text-white">
                      {b.achieved ? '★ ' : '○ '}
                      {b.title}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">{b.description}</p>
                    <p className="mt-2 text-[11px] font-bold text-blue-700 dark:text-blue-400">
                      {b.progressText}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </>
        );
      })()}

      {/* Session History */}
      <section className="hc-card rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Historique complet des sessions (disponible)
        </h2>
        <div className="mt-3 space-y-2">
          {state.sessions.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSelectedSessionId(s.id);
                navigate('correction');
              }}
              className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3.5 text-left hover:border-blue-400 dark:border-slate-800"
            >
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">{s.title}</p>
                <p className="text-xs text-slate-500">
                  {new Date(s.completedAt).toLocaleString('fr-FR')} · {Math.round(s.totalTimeSeconds / 60)} min ·{' '}
                  {s.correctCount}/{s.totalCount}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-blue-50 px-3 py-1 text-xs font-extrabold text-blue-800 dark:bg-blue-950 dark:text-blue-200">
                  {s.scorePercent} %
                </span>
                <span className="text-xs font-bold text-blue-700 dark:text-blue-400">Corrigé →</span>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
