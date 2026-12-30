import React, { useMemo } from 'react';
import { COACH_KNOWLEDGE_STATS } from '../data/coachKnowledge';
import {
  AlertCircle,
  ArrowRight,
  BookMarked,
  Brain,
  Compass,
  Calendar,
  CheckCircle2,
  Clock,
  DownloadCloud,
  Flame,
  GraduationCap,
  Languages,
  Layers,
  Play,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { CHAPTERS, EXAMS, SUBJECTS, useApp } from '../context/AppContext';
// v80.22 — accès indexés : plus de balayage du catalogue par matière.
import { chapterById, countBySubject } from '../data/catalogueIndex';
import { buildAdaptiveRecommendations } from '../lib/adaptiveEngine';
import { daysUntil, formatIsoDate } from '../lib/planner';
// v80.35 — « Remplacer les « 0 » par une invitation à commencer » et
// « Préciser « Objectif : 95 % » ».
import {
  metricOrInvitation,
  notesLabel,
  targetScoreLabel,
} from '../lib/emptyStates';
import { computeStreak, hasStudiedToday, nextMilestone, STREAK_MILESTONES } from '../lib/notifications';
import { isCardDue } from '../lib/sm2';
import { FLASHCARDS, REVISION_EXPRESS_PATHS, REVISION_PATHS } from '../data';
import {
  LANGUAGE_CATALOG,
  LANGUAGE_SUBJECT_COUNT,
  NEW_LANGUAGE_COUNT,
} from '../lib/languages';

export const DashboardScreen: React.FC = () => {
  const {
    state,
    activeProfile,
    allQuestions,
    allFiches,
    navigate,
    setSelectedSubjectId,
    setSelectedFicheId,
    startPractice,
    resumeInProgressSession,
    getMistakeQuestionIds,
    notificationPermission,
    requestNotificationPermission,
  } = useApp();

  // v80.22 — compteurs de fiches par matière : un seul passage, mis en cache.
  const ficheCounts = countBySubject(allFiches);

  const exam = EXAMS.find((e) => e.id === activeProfile?.examId) ?? EXAMS[0];
  const countdown = activeProfile?.examDate ? daysUntil(activeProfile.examDate) : 45;
  const mistakeIds = getMistakeQuestionIds();
  const todayIso = formatIsoDate(new Date());
  const dailyDone = state.dailyChallengeCompletedDate === todayIso;
  // v48.0 — série de travail (streak) : régularité, pas compétition.
  const streakDays = useMemo(() => computeStreak(state.sessions), [state.sessions]);
  const workedToday = useMemo(() => hasStudiedToday(state.sessions), [state.sessions]);
  const target = nextMilestone(streakDays);
  const remaining = Math.max(0, target - streakDays);
  const isMilestone = (STREAK_MILESTONES as readonly number[]).includes(streakDays);
  const streakTone = workedToday
    ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30'
    : streakDays > 0
      ? 'border-orange-200 bg-orange-50/70 dark:border-orange-900 dark:bg-orange-950/30'
      : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';

  const adaptiveRecs = useMemo(
    () => buildAdaptiveRecommendations(state, allQuestions, activeProfile, mistakeIds.length),
    [state, allQuestions, activeProfile, mistakeIds.length]
  );

  const stats = useMemo(() => {
    const totalSessions = state.sessions.length;
    const totalSeconds = state.sessions.reduce((acc, s) => acc + s.totalTimeSeconds, 0);
    const totalQ = state.sessions.reduce((acc, s) => acc + s.totalCount, 0);
    const totalCorrect = state.sessions.reduce((acc, s) => acc + s.correctCount, 0);
    const avgRate = totalQ > 0 ? Math.round((totalCorrect / totalQ) * 100) : 0;

    // Identify weakest chapter from answered questions
    const chapterStats: Record<string, { ok: number; tot: number }> = {};
    state.sessions.forEach((s) => {
      s.answers.forEach((a) => {
        const q = allQuestions.find((qq) => qq.id === a.questionId);
        if (!q) return;
        if (!chapterStats[q.chapterId]) chapterStats[q.chapterId] = { ok: 0, tot: 0 };
        chapterStats[q.chapterId].tot += 1;
        if (a.isCorrect) chapterStats[q.chapterId].ok += 1;
      });
    });

    let weakChapterId: string | null = null;
    let lowestRate = 101;
    Object.entries(chapterStats).forEach(([chId, val]) => {
      const rate = Math.round((val.ok / val.tot) * 100);
      if (rate < lowestRate) {
        lowestRate = rate;
        weakChapterId = chId;
      }
    });

    const weakChapter = (weakChapterId ? chapterById(weakChapterId) : undefined) ?? CHAPTERS[0];
    return { totalSessions, totalMinutes: Math.max(1, Math.round(totalSeconds / 60)), avgRate, weakChapter, lowestRate };
  }, [state.sessions, allQuestions]);

  const dueFlashcardsCount = useMemo(
    () => FLASHCARDS.filter((fc) => isCardDue(state.flashcardProgress[fc.id])).length,
    [state.flashcardProgress]
  );

  const startedPathCount = Object.values(state.revisionPathProgress ?? {}).filter(
    (steps) => Array.isArray(steps) && steps.length > 0
  ).length;

  const nextPlan = state.studyPlan.find((p) => !p.completed && p.type !== 'pause');
  const downloadedCount = Object.keys(state.downloadedItems).length;
  const weakSubject = SUBJECTS.find((s) => s.id === stats.weakChapter.subjectId) ?? SUBJECTS[0];

  const handleLaunchDailyChallenge = () => {
    const subjFilter = activeProfile?.selectedSubjectIds ?? [];
    const pool = allQuestions.filter((q) => subjFilter.length === 0 || subjFilter.includes(q.subjectId));
    const chosen = (pool.length >= 5 ? pool : allQuestions).slice(0, 5).map((q) => q.id);
    startPractice({
      mode: 'defi_quotidien',
      title: 'Défi quotidien — 5 questions express',
      questionIds: chosen,
      durationMinutes: 6,
      timerMode: 'countdown',
      immediateFeedback: true,
    });
  };

  return (
    <div className="space-y-6">
      {/* Greeting & Exam Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-blue-800 via-blue-700 to-emerald-700 p-5 text-white shadow-md sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur">
              <GraduationCap className="h-3.5 w-3.5" />
              {exam.name}
            </span>
            <h1 className="mt-2.5 text-2xl font-extrabold sm:text-3xl">
              Bonjour {activeProfile?.name.split(' ')[0] ?? 'Étudiant'} 👋
            </h1>
            <p className="mt-1 text-sm font-semibold text-blue-50" data-testid="dashboard-target-score">
              {targetScoreLabel(activeProfile?.targetScore)}
            </p>
            <p className="mt-0.5 text-xs text-blue-100">
              {downloadedCount > 0
                ? `${downloadedCount} contenu${downloadedCount > 1 ? 's' : ''} prêt${downloadedCount > 1 ? 's' : ''} hors connexion`
                : 'Télécharge ta première matière pour réviser sans réseau'}
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl bg-white/15 px-4 py-3 backdrop-blur">
            <div className="text-center">
              <p className="text-2xl font-extrabold leading-none">J-{countdown}</p>
              <p className="mt-1 text-[11px] font-medium text-blue-100">avant l’épreuve</p>
            </div>
            <div className="h-9 w-px bg-white/25" />
            <div className="min-w-[78px] text-center">
              <p className="flex items-center justify-center gap-1 text-2xl font-extrabold leading-none text-amber-300">
                <Flame className="h-5 w-5 shrink-0" />
                {streakDays > 0 ? streakDays : '—'}
              </p>
              <p className="mt-1 text-[11px] font-medium text-blue-100">
                {streakDays > 0 ? 'jours réguliers' : 'lance ta série'}
              </p>
            </div>
          </div>
        </div>

        {/* Resume interrupted session alert */}
        {state.inProgressSession && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-400/20 px-4 py-3 ring-1 ring-amber-300/50">
            <div className="text-xs sm:text-sm">
              <span className="font-bold">Session interrompue sauvegardée :</span>{' '}
              {state.inProgressSession.title} (Question {state.inProgressSession.currentIndex + 1}/
              {state.inProgressSession.questionIds.length})
            </div>
            <button
              type="button"
              onClick={resumeInProgressSession}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
            >
              <Play className="h-3.5 w-3.5" />
              Reprendre maintenant
            </button>
          </div>
        )}
      </section>


      {/* v48.0 — Carte « Ma série » : un rappel doux, jamais culpabilisant */}
      <section className={`hc-card rounded-2xl border p-5 shadow-sm ${streakTone}`}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-500/15 text-orange-600 dark:text-orange-300">
              <Flame className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Ma série de travail
              </p>
              <p className="text-xl font-extrabold text-slate-900 dark:text-white">
                {streakDays === 0
                  ? 'Lance ta série aujourd’hui'
                  : `${streakDays} jour${streakDays > 1 ? 's' : ''} d’affilée${isMilestone ? ' 🏆' : ''}`}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {streakDays === 0
                  ? 'Une session de 10 minutes suffit pour démarrer la série et débloquer le premier palier (3 jours).'
                  : workedToday
                    ? `Série sécurisée pour aujourd’hui. Encore ${remaining} jour${remaining > 1 ? 's' : ''} pour atteindre le palier de ${target} jours.`
                    : `Ta série est en danger : une seule session aujourd’hui la protège. Encore ${remaining} jour${remaining > 1 ? 's' : ''} avant le palier de ${target} jours.`}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {STREAK_MILESTONES.map((milestone) => (
                  <span
                    key={milestone}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      streakDays >= milestone
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {milestone} j
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-col gap-2">
            <button
              type="button"
              onClick={() => navigate('training')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-blue-800"
            >
              <Play className="h-3.5 w-3.5" /> Session de 10 min
            </button>
            {notificationPermission === 'default' && (
              <button
                type="button"
                onClick={() => void requestNotificationPermission()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-300 px-4 py-2 text-[11px] font-bold text-blue-800 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-200 dark:hover:bg-blue-950/40"
              >
                Activer les rappels
              </button>
            )}
            {notificationPermission === 'granted' && (
              <span className="text-center text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                Rappels activés
              </span>
            )}
            {notificationPermission === 'denied' && (
              <span className="text-center text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                Rappels bloqués par le navigateur
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Pedagogical Recommendation Card (Section 11 example) */}
      <section className="hc-card rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-violet-50 to-fuchsia-50 p-5 dark:border-indigo-900/70 dark:from-indigo-950/50 dark:via-violet-950/40 dark:to-fuchsia-950/30">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Brain className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-indigo-800 dark:text-indigo-300">
                Atelier Méthode Active · Au-delà du QCM ({SUBJECTS.length} matières, {CHAPTERS.length.toLocaleString('fr-FR')} chapitres)
              </p>
              <p className="mt-1 text-sm font-medium leading-relaxed text-slate-800 dark:text-slate-100">
                Essaie la <strong>Méthode Active 4-en-1</strong> : <strong>Feynman</strong> (expliquer sans notes),{' '}
                <strong>Texte à trous actif</strong>, <strong>Séquençage logique</strong> et{' '}
                <strong>Rédaction d’examen Pomodoro + Grille /20</strong> sur tous les {CHAPTERS.length.toLocaleString('fr-FR')} chapitres.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('active-method')}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-indigo-700"
          >
            <Brain className="h-4 w-4" />
            Lancer la Méthode Active
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      <section className="hc-card rounded-2xl border border-blue-200 bg-blue-50/70 p-5 dark:border-blue-900 dark:bg-blue-950/35">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-blue-800 dark:text-blue-300">
                Prochaine action recommandée
              </p>
              <p className="mt-1 text-sm font-medium leading-relaxed text-slate-800 dark:text-slate-100">
                Tu progresses en <strong>{weakSubject.name}</strong>. Ton principal axe d’amélioration concerne{' '}
                <strong>« {stats.weakChapter.title} »</strong>
                {stats.lowestRate <= 100 ? ` (${stats.lowestRate} % de réussite)` : ''}. Nous te recommandons sa fiche synthétique suivie d’une courte série de questions ciblées.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSelectedFicheId(stats.weakChapter.ficheId);
                navigate('fiche-viewer');
              }}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800"
            >
              <BookMarked className="h-4 w-4" />
              Lire la fiche
            </button>
            <button
              type="button"
              onClick={() => {
                const qs = allQuestions
                  .filter((q) => q.chapterId === stats.weakChapter.id || q.subjectId === weakSubject.id)
                  .slice(0, 6)
                  .map((q) => q.id);
                startPractice({
                  mode: 'rapide',
                  title: `Ciblage — ${stats.weakChapter.title}`,
                  subjectId: weakSubject.id,
                  questionIds: qs,
                  immediateFeedback: true,
                });
              }}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-blue-300 bg-white px-4 py-2 text-xs font-bold text-blue-800 hover:bg-blue-50 dark:border-blue-700 dark:bg-slate-900 dark:text-blue-200"
            >
              <Play className="h-3.5 w-3.5" />
              S’entraîner
            </button>
          </div>
        </div>
      </section>

      {/* KPI Cards — v80.35 : plus de « 0 » nu, et des cartes de même hauteur.
          Chaque mesure sans donnée affiche une invitation courte ; la ligne
          d'explication occupe une hauteur fixe, donc les cinq cartes restent
          alignées même quand une valeur passe sur deux lignes. */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5" data-testid="dashboard-kpis">
        {[
          {
            label: 'Taux de réussite',
            ...metricOrInvitation({
              key: 'rate',
              realValue: `${stats.avgRate} %`,
              realSub: `${stats.totalSessions} session${stats.totalSessions > 1 ? 's' : ''} réalisée${stats.totalSessions > 1 ? 's' : ''}`,
              isEmpty: stats.totalSessions === 0,
            }),
            icon: TrendingUp,
            tone: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300',
            onClick: () => navigate('stats'),
          },
          {
            label: 'Temps de révision',
            ...metricOrInvitation({
              key: 'time',
              realValue: `${stats.totalMinutes} min`,
              realSub: `Objectif : ${activeProfile?.dailyMinutes ?? 45} min/jour`,
              isEmpty: stats.totalSessions === 0,
            }),
            icon: Clock,
            tone: 'text-blue-700 bg-blue-50 dark:bg-blue-950/60 dark:text-blue-300',
            onClick: () => navigate('stats'),
          },
          {
            label: 'Questions à revoir',
            ...metricOrInvitation({
              key: 'mistakes',
              realValue: `${mistakeIds.length}`,
              realSub: 'Erreurs & marquées difficiles',
              isEmpty: mistakeIds.length === 0,
            }),
            icon: AlertCircle,
            tone: 'text-amber-700 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300',
            onClick: () => navigate('mistakes'),
          },
          {
            label: 'Flashcards du jour',
            ...metricOrInvitation({
              key: 'cards',
              realValue: `${dueFlashcardsCount}`,
              realSub: 'Répétition espacée',
              isEmpty: dueFlashcardsCount === 0,
            }),
            icon: Layers,
            tone: 'text-purple-700 bg-purple-50 dark:bg-purple-950/60 dark:text-purple-300',
            onClick: () => navigate('flashcards'),
          },
          {
            label: 'Parcours guidés',
            ...metricOrInvitation({
              key: 'paths',
              realValue: `${startedPathCount}/${REVISION_PATHS.length + REVISION_EXPRESS_PATHS.length}`,
              realSub: 'Complet 7 j ou express 3 j',
              isEmpty: startedPathCount === 0,
            }),
            icon: Compass,
            tone: 'text-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 dark:text-indigo-300',
            onClick: () => navigate('revision-paths'),
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              data-empty={kpi.empty ? 'true' : 'false'}
              className="hc-card flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0 text-xs font-semibold leading-snug text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </span>
                <span className={`shrink-0 rounded-lg p-1.5 ${kpi.tone}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p
                className={`mt-2 min-h-[2.1rem] text-[19px] font-extrabold leading-tight ${
                  kpi.empty ? 'text-slate-700 dark:text-slate-200' : 'text-slate-900 dark:text-white'
                }`}
              >
                {kpi.value}
              </p>
              <p className="mt-auto text-[11px] leading-snug text-slate-500 dark:text-slate-400">{kpi.sub}</p>
            </button>
          );
        })}
      </section>

      {/* Explainable Adaptive AI Coach Recommendations */}
      <section className="hc-card rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50/70 via-white to-emerald-50/40 p-5 shadow-sm dark:border-blue-900 dark:from-blue-950/30 dark:via-slate-900 dark:to-emerald-950/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-bold text-blue-900 dark:bg-blue-950 dark:text-blue-200">
              <Sparkles className="h-3 w-3" />
              Coach adaptatif — Recommandations expliquées
            </span>
            <h2 className="mt-1 text-base font-extrabold text-slate-900 dark:text-white">
              Tes priorités personnalisées aujourd’hui
            </h2>
            <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {COACH_KNOWLEDGE_STATS.notions} notions détaillées · {COACH_KNOWLEDGE_STATS.methods} méthodes d’épreuve
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate('diagnostic')}
              className="rounded-xl border border-blue-300 bg-white px-3 py-1.5 text-xs font-bold text-blue-800 hover:bg-blue-50 dark:border-blue-800 dark:bg-slate-800 dark:text-blue-200"
            >
              Test de positionnement
            </button>
            <button
              type="button"
              onClick={() => navigate('coach')}
              className="rounded-xl bg-blue-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-800"
            >
              Parler au Coach IA
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {adaptiveRecs.map((rec) => (
            <div
              key={rec.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase">
                  <span
                    className={`rounded px-2 py-0.5 ${
                      rec.priority === 'haute'
                        ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
                        : 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200'
                    }`}
                  >
                    Priorité {rec.priority}
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    Difficulté : {rec.recommendedDifficulty} · {rec.recommendedMinutes} min
                  </span>
                </div>
                <p className="mt-2 text-sm font-extrabold text-slate-900 dark:text-white">
                  {rec.title}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  <strong>Pourquoi :</strong> {rec.why}
                </p>
              </div>
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => {
                    if (rec.actionType === 'diagnostic') navigate('diagnostic');
                    else if (rec.actionType === 'mistakes') navigate('mistakes');
                    else if (rec.actionType === 'open_fiche' && rec.ficheId) {
                      setSelectedFicheId(rec.ficheId);
                      navigate('fiche-viewer');
                    } else if (rec.actionType === 'mock_exam') {
                      navigate('mock-exam');
                    } else {
                      const qs = allQuestions
                        .filter((q) => (rec.chapterId ? q.chapterId === rec.chapterId : true))
                        .slice(0, rec.recommendedCount)
                        .map((q) => q.id);
                      startPractice({
                        mode: 'rapide',
                        title: rec.title,
                        subjectId: rec.subjectId,
                        questionIds: qs.length > 0 ? qs : allQuestions.slice(0, 5).map((q) => q.id),
                      });
                    }
                  }}
                  className="inline-flex items-center gap-1 text-xs font-extrabold text-blue-700 hover:underline dark:text-blue-400"
                >
                  {rec.actionLabel} <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Tableau de bord — v80.32 : « il faut que les 2 soient bien alignés ».
          Les deux colonnes ne sont plus deux piles indépendantes posées côte à
          côte : elles partagent les MÊMES rangées (`grid-rows-subgrid`). La
          rangée 1 (défi / prochaine session) a une seule hauteur pour les deux,
          la rangée 2 (langues / accès rapides) aussi, et son `1fr` étire la
          dernière carte de chaque colonne : les deux colonnes commencent et
          finissent donc exactement sur les mêmes lignes. « Tes matières
          prioritaires » quitte la colonne de gauche pour une bande pleine
          largeur sous les deux colonnes (4 fiches par rangée au lieu de 2). */}
      <div
        className="grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:grid-rows-[auto_1fr] lg:gap-6"
        data-testid="dashboard-columns"
      >
        {/* Colonne de gauche : défi quotidien + langues */}
        <div
          className="grid min-w-0 gap-5 lg:row-span-2 lg:grid-rows-subgrid lg:gap-6"
          data-testid="dashboard-column-left"
        >
          {/* Daily Challenge */}
          <div className="hc-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-200 bg-amber-50/60 p-5 dark:border-amber-900 dark:bg-amber-950/30">
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-200/80 px-2.5 py-0.5 text-[11px] font-bold text-amber-950 dark:bg-amber-900 dark:text-amber-100">
                <Target className="h-3 w-3" />
                Défi quotidien (sans pression)
              </span>
              <h2 className="mt-1.5 text-base font-bold text-slate-900 dark:text-white">
                {dailyDone
                  ? 'Bravo ! Ton défi du jour est validé'
                  : '5 minutes pour entretenir ta régularité'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                {dailyDone
                  ? 'La régularité compte plus que la vitesse. Tu peux rejouer librement ou lire une fiche.'
                  : 'Une courte série de 5 questions adaptées à ton examen, faisable dans les transports.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLaunchDailyChallenge}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold ${
                dailyDone
                  ? 'border border-emerald-400 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                  : 'bg-amber-600 text-white hover:bg-amber-700'
              }`}
            >
              {dailyDone ? <CheckCircle2 className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {dailyDone ? 'Rejouer le défi' : 'Lancer le défi (5 q.)'}
            </button>
          </div>

          {/* v51.0 — Langues à apprendre */}
          <div
            data-testid="dashboard-languages"
            className="hc-card flex h-full flex-col rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/70 to-white p-5 shadow-sm dark:border-emerald-900/60 dark:from-emerald-950/30 dark:to-slate-900"
          >
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
              <div className="flex min-w-0 items-center gap-2">
                <Languages className="h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                <h2 className="min-w-0 text-base font-bold leading-6 text-slate-900 dark:text-white">
                  Langues à apprendre
                </h2>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-full bg-emerald-700 px-2.5 py-0.5 text-[11px] font-bold leading-5 text-white">
                {LANGUAGE_SUBJECT_COUNT} langues · {NEW_LANGUAGE_COUNT} nouvelles
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
              Saluer, se présenter, négocier au marché, tenir un entretien ou passer un oral :
              chaque langue est une matière complète de 520 chapitres, du collège à la Première,
              gratuite et disponible.
            </p>
            <div className="mb-3 mt-3 flex flex-wrap gap-1.5">
              {LANGUAGE_CATALOG.map((lang) => (
                <span
                  key={lang.subjectId}
                  title={`${lang.nativeName} · ${lang.reference}`}
                  className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${
                    lang.isNew
                      ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-100'
                      : 'bg-white text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700'
                  }`}
                >
                  <span aria-hidden="true">{lang.flag}</span>
                  {lang.label}
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={() => navigate('library')}
              className="mt-auto inline-flex min-h-[40px] w-fit items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
            >
              Explorer les {LANGUAGE_SUBJECT_COUNT} langues <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Colonne de droite : prochaine session + accès rapides */}
        <div
          className="grid min-w-0 gap-5 lg:row-span-2 lg:grid-rows-subgrid lg:gap-6"
          data-testid="dashboard-column-right"
        >
          {/* Next scheduled session */}
          <div className="hc-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <h2 className="flex min-w-0 items-center gap-2 text-base font-bold leading-6 text-slate-900 dark:text-white">
                <Calendar className="h-4 w-4 shrink-0 text-blue-600" />
                <span className="min-w-0">Prochaine session prévue</span>
              </h2>
              <button
                type="button"
                onClick={() => navigate('planner')}
                className="shrink-0 text-xs font-bold text-blue-700 hover:underline dark:text-blue-400"
              >
                Planning →
              </button>
            </div>
            {nextPlan ? (
              <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/60">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-bold text-blue-700 dark:text-blue-300">
                    {nextPlan.dayLabel}
                  </span>
                  <span>{nextPlan.durationMinutes} min</span>
                </div>
                <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                  {nextPlan.title}
                </p>
                <button
                  type="button"
                  onClick={() => navigate('planner')}
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:underline dark:text-blue-400"
                >
                  Ouvrir mon programme personnalisé →
                </button>
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-500">
                Toutes tes sessions planifiées sont terminées ! Bravo.
              </p>
            )}
          </div>

          {/* Accès rapides — remplit la rangée 2 : la liste s'étire pour que son
              bas tombe pile sur le bas de la carte « Langues à apprendre ». */}
          <div className="hc-card flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Accès rapides
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-2.5 lg:flex-1 lg:grid-cols-1 lg:auto-rows-fr">
              {[
                { label: 'Examen blanc', sub: 'Chrono réel', screen: 'mock-exam' as const },
                { label: 'Annales', sub: 'Banque filtrable', screen: 'annales' as const },
                { label: 'Téléchargements', sub: downloadedCount > 0 ? `${downloadedCount} prêt${downloadedCount > 1 ? 's' : ''}` : 'À télécharger', screen: 'downloads' as const },
                { label: 'Mes notes', sub: notesLabel(state.notes.length), screen: 'notes' as const },
              ].map((qa) => (
                <button
                  key={qa.label}
                  type="button"
                  onClick={() => navigate(qa.screen)}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-left transition hover:border-blue-400 hover:bg-blue-50/40 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  <span className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{qa.label}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{qa.sub}</p>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bande pleine largeur : ses deux bords tombent sur les bords extérieurs
          des deux colonnes, donc l'ensemble reste aligné sur une seule grille. */}
      <div
        className="hc-card mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:mt-6 dark:border-slate-800 dark:bg-slate-900"
        data-testid="dashboard-subjects"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h2 className="min-w-0 text-base font-bold leading-6 text-slate-900 dark:text-white">
            Tes matières prioritaires
          </h2>
          <button
            type="button"
            onClick={() => navigate('library')}
            className="shrink-0 text-xs font-bold text-blue-700 hover:underline dark:text-blue-400"
          >
            Tout voir →
          </button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SUBJECTS.filter(
            (s) =>
              !activeProfile?.selectedSubjectIds.length ||
              activeProfile.selectedSubjectIds.includes(s.id)
          ).map((subj) => {
            const isPackDown = Boolean(state.downloadedItems[`subject:${subj.id}`]);
            const fichesCount = ficheCounts.get(subj.id) ?? 0;
            return (
              <button
                key={subj.id}
                type="button"
                onClick={() => {
                  setSelectedSubjectId(subj.id);
                  navigate('subject-detail');
                }}
                className="flex h-full items-start justify-between gap-3 rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-blue-400 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/70"
              >
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex min-w-0 items-start gap-2">
                    <span
                      className="mt-1.5 h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: subj.color }}
                    />
                    <span className="line-clamp-2 min-h-[2.5rem] min-w-0 break-words text-sm font-bold leading-5 text-slate-900 dark:text-white">
                      {subj.name}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {fichesCount} fiche(s) · {subj.sizeKb} Ko
                  </p>
                  <span
                    className={`mt-auto inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      isPackDown
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    <DownloadCloud className="h-3 w-3" />
                    {isPackDown ? 'Disponible' : 'Téléchargeable'}
                  </span>
                </div>
                <ArrowRight className="mt-1 h-4 w-4 text-slate-400" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
