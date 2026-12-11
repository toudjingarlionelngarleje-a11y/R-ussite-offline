import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Gauge,
  Pause,
  Play,
  ShieldOff,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import {
  AiReaderEngine,
  describeReadingDuration,
  detectAiReaderBackend,
  type AiReaderEngineState,
  type AiReaderScope,
  type ReadingScript,
} from '../lib/aiReader';

const RATES = [0.8, 1, 1.2, 1.4];

const SCOPES: { id: AiReaderScope; label: string }[] = [
  { id: 'course', label: 'Le cours' },
  { id: 'exercises', label: 'Les exercices' },
  { id: 'all', label: 'Cours + exercices' },
];

/**
 * v76.5 — Barre de **lecture par l’IA** : play/pause, précédent/suivant,
 * vitesse, choix de ce qui est lu et progression. La voix tourne sur
 * l’appareil (pont natif de l’APK ou `speechSynthesis`).
 */
interface AiReaderBarProps {
  open: boolean;
  script: ReadingScript;
  scope: AiReaderScope;
  includeSolutions: boolean;
  rate: number;
  onScopeChange: (scope: AiReaderScope) => void;
  onToggleSolutions: () => void;
  onRateChange: (rate: number) => void;
  onClose: () => void;
  onRevoke: () => void;
}

export const AiReaderBar: React.FC<AiReaderBarProps> = ({
  open,
  script,
  scope,
  includeSolutions,
  rate,
  onScopeChange,
  onToggleSolutions,
  onRateChange,
  onClose,
  onRevoke,
}) => {
  const engineRef = useRef<AiReaderEngine | null>(null);
  const [state, setState] = useState<AiReaderEngineState | null>(null);
  const startedRef = useRef(false);
  const lastScriptKeyRef = useRef('');
  /** Partie en cours : permet de reprendre au même endroit si le script change. */
  const scriptRef = useRef(script);
  scriptRef.current = script;
  const segmentIdRef = useRef<string | null>(null);
  /** Cours lu : un changement de cours repart du début, pas d’une partie homonyme. */
  const courseTitleRef = useRef<string>('');

  const backend = useMemo(() => detectAiReaderBackend(), [open]);

  if (engineRef.current === null) {
    engineRef.current = new AiReaderEngine();
  }

  const scriptKey = `${script.characters}|${script.segments.length}|${script.scope}|${script.includesSolutions}`;

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return undefined;
    const unsubscribe = engine.subscribe((next) => {
      setState(next);
      if (next.status === 'playing' || next.status === 'paused') {
        const segment = scriptRef.current.segments[next.segmentIndex];
        if (segment) segmentIdRef.current = segment.id;
      }
    });
    return () => {
      unsubscribe();
      engine.destroy();
    };
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (!open) {
      engine.stop();
      startedRef.current = false;
      lastScriptKeyRef.current = '';
      segmentIdRef.current = null;
      courseTitleRef.current = '';
      return;
    }
    const courseChanged = courseTitleRef.current !== script.courseTitle;
    courseTitleRef.current = script.courseTitle;

    if (!startedRef.current || courseChanged) {
      startedRef.current = true;
      lastScriptKeyRef.current = scriptKey;
      segmentIdRef.current = null;
      engine.start(script, rate);
      return;
    }
    if (lastScriptKeyRef.current !== scriptKey) {
      lastScriptKeyRef.current = scriptKey;
      // Le périmètre change sur ordre de l’élève : on reprend à la partie en
      // cours au lieu de repartir du début (aucun saut, aucune redite).
      const currentId = segmentIdRef.current;
      const resumeIndex = currentId
        ? script.segments.findIndex((segment) => segment.id === currentId)
        : -1;
      engine.start(script, rate, {
        startAtSegmentIndex: resumeIndex === -1 ? 0 : resumeIndex,
      });
    }
  }, [open, script, scriptKey, rate]);

  if (!open) return null;

  const status = state?.status ?? 'idle';
  const playing = status === 'playing';
  const progressPct = Math.round((state?.progress ?? 0) * 100);
  const duration = describeReadingDuration(script, rate);
  const sentenceLabel =
    state && state.sentenceCount > 0
      ? `Phrase ${Math.min(state.sentenceIndex + 1, state.sentenceCount)}/${state.sentenceCount}`
      : null;

  const togglePlay = () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (playing) engine.pause();
    else if (status === 'paused' || status === 'finished' || status === 'error') engine.resume();
    else engine.start(script, rate);
  };

  const stop = () => {
    engineRef.current?.stop();
  };

  const changeRate = (next: number) => {
    onRateChange(next);
    engineRef.current?.setRate(next);
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-[70] px-2 pb-2 sm:px-4 sm:pb-4" role="region" aria-label="Lecture par l’IA">
      <div className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-indigo-200 bg-white shadow-2xl dark:border-indigo-900 dark:bg-slate-900">
        <div className="flex items-center gap-2 bg-gradient-to-r from-indigo-700 to-purple-700 px-3 py-2 text-white">
          <Sparkles className="h-4 w-4 shrink-0" />
          <p className="min-w-0 flex-1 truncate text-xs font-black">
            Lecture par l’IA — <span className="font-semibold text-indigo-100">{backend.label}</span>
          </p>
          <span className="hidden text-[10px] font-semibold text-indigo-100 sm:inline">{duration}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la lecture"
            className="rounded-lg p-1 text-white/80 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-3 py-2.5">
          <p className="truncate text-[11px] font-semibold text-slate-700 dark:text-slate-200">
            {state?.segmentLabel || 'Prêt à lire'}
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            <div
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                style={{ width: `${Math.max(2, progressPct)}%` }}
              />
            </div>
            <span className="text-[10px] font-bold tabular-nums text-slate-500 dark:text-slate-400">
              {sentenceLabel ?? `${script.segments.length} parties`}
            </span>
          </div>

          {(state?.message || status === 'error') && (
            <p
              className={`mt-2 rounded-lg px-2 py-1.5 text-[11px] font-medium ${
                status === 'error'
                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-200'
                  : 'bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {state?.message || 'La lecture s’est arrêtée.'}
            </p>
          )}

          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => engineRef.current?.skip(-1)}
              aria-label="Partie précédente (sur ta demande)" title="Partie précédente — uniquement sur ta demande"
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Mettre en pause' : 'Lire'}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 py-2 text-xs font-black text-white shadow-sm hover:bg-indigo-800"
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {playing ? 'Pause' : status === 'paused' ? 'Reprendre' : 'Lire'}
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.skip(1)}
              aria-label="Partie suivante (sur ta demande)" title="Partie suivante — uniquement sur ta demande"
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <SkipForward className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={stop}
              aria-label="Arrêter la lecture"
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Square className="h-4 w-4" />
            </button>

            <div className="ml-auto flex items-center gap-1">
              <Gauge className="mr-0.5 h-3.5 w-3.5 text-slate-400" />
              {RATES.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => changeRate(value)}
                  aria-label={`Vitesse ${value} fois`}
                  className={`rounded-lg px-1.5 py-1 text-[10px] font-bold tabular-nums ${
                    Math.abs(rate - value) < 0.01
                      ? 'bg-indigo-700 text-white'
                      : 'border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {value}×
                </button>
              ))}
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
            <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Lire</span>
            {SCOPES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onScopeChange(item.id)}
                className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
                  scope === item.id
                    ? 'bg-purple-700 text-white'
                    : 'border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={onToggleSolutions}
              aria-pressed={includeSolutions}
              className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
                includeSolutions
                  ? 'bg-emerald-700 text-white'
                  : 'border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              Corrigés {includeSolutions ? 'lus' : 'masqués'}
            </button>
            <button
              type="button"
              onClick={onRevoke}
              className="ml-auto inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[10px] font-bold text-slate-400 hover:text-rose-600"
            >
              <ShieldOff className="h-3 w-3" />
              Retirer l’autorisation
            </button>
          </div>

          <p className="mt-1.5 flex items-center gap-1 text-[10px] text-slate-400">
            <Volume2 className="h-3 w-3" />
            Lecture continue, sans saut : l’IA va jusqu’au bout et s’arrête seulement sur ta demande.
          </p>
        </div>
      </div>
    </div>
  );
};
