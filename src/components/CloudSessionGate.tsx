import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Cloud, KeyRound, Loader2, RefreshCw, ShieldCheck, Wifi } from 'lucide-react';
import { runCloudSelfTest, type CloudSelfTestResult } from '../lib/cloudDiagnostics';
import {
  cloudSessionGate,
  openCloudSession,
  peekRememberedCloudLogin,
  type CloudSessionGateStatus,
} from '../lib/cloudSessionRepair';
import { isSupabaseConfigured } from '../lib/supabaseSync';

/**
 * v80.17 — « L'écran des comptes ne marche pas » : réparer la session sur place.
 *
 * Défaut mesuré : dans l'application installée, l'écran des comptes affichait
 * « Session absente ou expirée » (Supabase) et « connecte-toi au Cloud » (Turso)
 * sans aucune action possible — les deux routes n'attendent pourtant qu'une
 * chose : le jeton de session Supabase.
 *
 * Ce panneau rend la réparation possible là où le problème se voit :
 *   • état réel (session ouverte / fermée, hors ligne, non configuré) ;
 *   • ouverture de la session avec l'e-mail et le mot de passe du compte ;
 *   • réouverture en un geste avec les identifiants de la connexion en cours
 *     (mémoire vive seulement — rien sur le disque) ;
 *   • diagnostic en quatre points (identifiants, proxy, Supabase, session)
 *     quand le réseau est en cause.
 */
export const CloudSessionGate: React.FC<{
  /** Adresse proposée d'office (celle du compte actif). */
  defaultEmail?: string;
  /** Appelé quand un jeton est réellement disponible : l'appelant recharge. */
  onOpened?: () => void;
  /** Détail affiché au-dessus du formulaire (message de l'écran). */
  reason?: string | null;
  /** Une session est-elle déjà ouverte (l'appelant le sait, ou l'a appris) ? */
  hasSession?: boolean;
  testId?: string;
}> = ({
  defaultEmail = '',
  onOpened,
  reason = null,
  hasSession = false,
  testId = 'cloud-session-gate',
}) => {
  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [selfTest, setSelfTest] = useState<CloudSelfTestResult | null>(null);
  const [status, setStatus] = useState<CloudSessionGateStatus>(hasSession ? 'ready' : 'login-required');
  const remembered = useMemo(() => peekRememberedCloudLogin(), []);

  useEffect(() => {
    setEmail((current) => current || defaultEmail);
  }, [defaultEmail]);

  useEffect(() => {
    if (hasSession) setStatus((current) => (current === 'ready' ? current : 'ready'));
  }, [hasSession]);

  const online =
    typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  const gate = useMemo(
    () => cloudSessionGate({ hasSession: hasSession || status === 'ready', configured: isSupabaseConfigured, online }),
    [hasSession, status, online]
  );

  const finish = useCallback(
    (message: string) => {
      setSuccess(message);
      setError(null);
      setStatus('ready');
      setPassword('');
      onOpened?.();
    },
    [onOpened]
  );

  const submit = useCallback(
    async (mail: string, pass: string) => {
      if (!mail.trim() || !pass) {
        setError('Renseigne l’e-mail et le mot de passe du compte Cloud.');
        return;
      }
      setBusy(true);
      setError(null);
      setSuccess(null);
      try {
        const result = await openCloudSession(mail, pass);
        if (result.ok) {
          finish(result.message);
        } else {
          setError(result.message);
        }
      } finally {
        setBusy(false);
      }
    },
    [finish]
  );

  const reopen = useCallback(() => {
    const credentials = peekRememberedCloudLogin();
    if (!credentials) {
      setError('Aucun identifiant récent : saisis ton mot de passe ci-dessous (une seule fois).');
      return;
    }
    void submit(credentials.email, credentials.password);
  }, [submit]);

  const runTest = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      setSelfTest(await runCloudSelfTest());
    } catch {
      setSelfTest(null);
      setError('Le diagnostic n’a pas pu s’exécuter.');
    } finally {
      setBusy(false);
    }
  }, []);

  const tone =
    status === 'ready'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
      : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200';

  return (
    <div
      className={`rounded-xl border p-3 ${tone}`}
      data-testid={testId}
      data-status={status}
    >
      <p className="flex items-center gap-1.5 text-xs font-extrabold">
        {status === 'ready' ? <ShieldCheck className="h-4 w-4" /> : <KeyRound className="h-4 w-4" />}
        {status === 'ready' ? 'Session Cloud ouverte' : 'Ouvrir la session Cloud (une seule fois)'}
      </p>
      <p className="mt-1 text-[11px] leading-relaxed">
        {status === 'ready'
          ? 'Le jeton est présent : la liste des comptes Supabase et la base Turso sont relues automatiquement.'
          : 'Le Cloud ne reconnaît pas encore ce compte dans l’application : les comptes Supabase et Turso sont donc refusés. Saisis l’e-mail et le mot de passe du compte — la session s’ouvre et tout se débloque.'}
      </p>
      {reason && status !== 'ready' && (
        <p className="mt-1 font-mono text-[10px] opacity-90" data-testid={`${testId}-reason`}>
          {reason}
        </p>
      )}

      {!gate.canOpen && gate.status !== 'ready' && (
        <p className="mt-1 text-[11px] font-bold" data-testid={`${testId}-blocked`}>
          {gate.label} — {gate.hint}
        </p>
      )}

      {status === 'ready' ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setStatus('login-required');
              setSuccess(null);
            }}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-current px-2.5 py-1.5 text-[11px] font-bold"
            data-testid={`${testId}-again`}
          >
            <KeyRound className="h-3.5 w-3.5" /> Ouvrir une autre session
          </button>
          <button
            type="button"
            onClick={() => void runTest()}
            disabled={busy}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-current px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-60"
            data-testid={`${testId}-test`}
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wifi className="h-3.5 w-3.5" />} Tester le Cloud
          </button>
        </div>
      ) : (
        <form
          className="mt-2 space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            void submit(email, password);
          }}
        >
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="E-mail du compte"
              autoComplete="username"
              inputMode="email"
              className="w-full rounded-lg border border-current/40 bg-white/80 px-2.5 py-2 text-xs font-semibold text-slate-900 placeholder:text-slate-500 dark:bg-slate-950/60 dark:text-white"
              data-testid={`${testId}-email`}
            />
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Mot de passe Cloud"
              autoComplete="current-password"
              className="w-full rounded-lg border border-current/40 bg-white/80 px-2.5 py-2 text-xs font-semibold text-slate-900 placeholder:text-slate-500 dark:bg-slate-950/60 dark:text-white"
              data-testid={`${testId}-password`}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-50"
              data-testid={`${testId}-submit`}
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Cloud className="h-3.5 w-3.5" />}
              {busy ? 'Ouverture…' : 'Ouvrir la session Cloud'}
            </button>
            {remembered && (
              <button
                type="button"
                onClick={reopen}
                disabled={busy}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-current px-3 py-2 text-xs font-bold disabled:opacity-50"
                data-testid={`${testId}-reopen`}
              >
                <RefreshCw className="h-3.5 w-3.5" /> Rouvrir avec le mot de passe de cette connexion
              </button>
            )}
            <button
              type="button"
              onClick={() => void runTest()}
              disabled={busy}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-current px-3 py-2 text-xs font-bold disabled:opacity-50"
              data-testid={`${testId}-test`}
            >
              <Wifi className="h-3.5 w-3.5" /> Tester le Cloud
            </button>
          </div>
        </form>
      )}

      {success && (
        <p className="mt-2 flex items-center gap-1 text-[11px] font-bold text-emerald-800 dark:text-emerald-300" data-testid={`${testId}-success`}>
          <CheckCircle2 className="h-3.5 w-3.5" /> {success}
        </p>
      )}
      {error && (
        <p className="mt-2 flex items-start gap-1 text-[11px] font-bold text-red-800 dark:text-red-300" data-testid={`${testId}-error`}>
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
        </p>
      )}

      {selfTest && (
        <div className="mt-2 rounded-lg border border-current/30 bg-white/70 p-2 dark:bg-slate-950/40" data-testid={`${testId}-selftest`}>
          <p className="text-[11px] font-extrabold">{selfTest.ok ? 'Cloud joignable' : 'Le Cloud n’est pas joignable'}</p>
          <p className="text-[11px] leading-relaxed">{selfTest.summary}</p>
          <ul className="mt-1 space-y-0.5 text-[10px] leading-relaxed">
            {selfTest.steps.map((step) => (
              <li key={step.key} className="flex items-start gap-1">
                <span className={step.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}>
                  {step.ok ? '✓' : '✗'}
                </span>
                <span>
                  <b>{step.label}</b> — {step.detail}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
