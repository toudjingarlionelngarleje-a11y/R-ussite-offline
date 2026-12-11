import { useMemo, useState } from 'react';
import { KeyRound, Loader2, MailCheck, ShieldCheck } from 'lucide-react';
import {
  completeCloudPasswordReset,
  hasPasswordResetParams,
  sendCloudPasswordReset,
} from '../lib/cloudAuth';
import { passwordResetCompleteSchema, passwordResetRequestSchema, validate } from '../lib/validation';

/**
 * v75.0 — Réinitialisation du mot de passe par lien à durée limitée.
 *
 * Le lien envoyé par le serveur (Supabase Auth) expire au bout d’une heure et
 * ne peut servir qu’une seule fois. Le nouveau mot de passe est haché en
 * bcrypt côté serveur : il ne transite jamais vers une base lisible par un
 * autre compte.
 */
export default function PasswordResetPanel() {
  const resetMode = useMemo(
    () => (typeof window === 'undefined' ? false : hasPasswordResetParams(window.location.search)),
    []
  );
  const [open, setOpen] = useState(resetMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submitRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    // v76.1 — validation stricte avant tout appel réseau.
    const checked = validate(passwordResetRequestSchema, { email });
    if (!checked.ok) {
      setBusy(false);
      setError(checked.message);
      return;
    }
    const result = await sendCloudPasswordReset(checked.data.email);
    setBusy(false);
    if (!result.ok) {
      setError(result.message ?? 'Envoi impossible pour le moment.');
      return;
    }
    setMessage(
      'Si un compte existe pour cette adresse, un lien de réinitialisation vient d’être envoyé. Il expire dans 1 heure et ne peut servir qu’une seule fois.'
    );
  };

  const submitReset = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    const checked = validate(passwordResetCompleteSchema, { password });
    if (!checked.ok) {
      setBusy(false);
      setError(checked.message);
      return;
    }
    const result = await completeCloudPasswordReset(checked.data.password);
    setBusy(false);
    if (!result.ok) {
      setError(
        result.failure === 'invalid'
          ? 'Le nouveau mot de passe doit contenir au moins 8 caractères.'
          : 'Lien invalide ou expiré. Demande un nouveau lien de réinitialisation.'
      );
      return;
    }
    setPassword('');
    setMessage('Mot de passe mis à jour. Tu peux maintenant te connecter avec le nouveau.');
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid="open-password-reset"
        className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-extrabold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
      >
        <KeyRound className="h-3.5 w-3.5" /> Mot de passe oublié ?
      </button>
    );
  }

  return (
    <div
      data-testid="password-reset-panel"
      className="rounded-xl border border-slate-300 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-slate-800/60"
    >
      <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-white">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
        {resetMode ? 'Choisir un nouveau mot de passe' : 'Réinitialiser mon mot de passe'}
      </p>

      {resetMode ? (
        <form onSubmit={submitReset} className="mt-2 space-y-2">
          <label htmlFor="reset-new-password" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Nouveau mot de passe (8 caractères minimum)
          </label>
          <input
            id="reset-new-password"
            type="password"
            minLength={8}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-3 text-xs font-extrabold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MailCheck className="h-3.5 w-3.5" />}
            Enregistrer le nouveau mot de passe
          </button>
        </form>
      ) : (
        <form onSubmit={submitRequest} className="mt-2 space-y-2">
          <label htmlFor="reset-email" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Adresse e-mail du compte
          </label>
          <input
            id="reset-email"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="ex. etudiant@domaine.td"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 text-xs font-extrabold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-white dark:text-slate-900"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MailCheck className="h-3.5 w-3.5" />}
            Recevoir un lien de réinitialisation
          </button>
        </form>
      )}

      {message && (
        <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-[11px] font-semibold text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          {message}
        </p>
      )}
      {error && (
        <p className="mt-2 rounded-lg border border-red-200 bg-red-50 p-2 text-[11px] font-semibold text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={() => setOpen(false)}
        className="mt-2 w-full text-center text-[11px] font-semibold text-slate-500 underline dark:text-slate-400"
      >
        Masquer
      </button>
    </div>
  );
}
