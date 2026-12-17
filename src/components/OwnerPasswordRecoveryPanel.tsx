import { useState } from 'react';
import { KeyRound, Loader2, LifeBuoy } from 'lucide-react';
import {
  isOwnerRecoveryKeyShaped,
  normalizeOwnerRecoveryKey,
  ownerPasswordFailureMessage,
  recoverOwnerCloudPassword,
} from '../lib/ownerPassword';

/**
 * v80.21 — « Mot de passe Cloud oublié — compte propriétaire ».
 *
 * Aucune messagerie n’est garantie sur ce déploiement : le lien envoyé par
 * e-mail peut ne jamais arriver. Cette porte de secours n’a besoin ni de
 * session ni de courriel : la **clé de secours** créée à l’avance dans l’espace
 * Propriétaire est échangée contre un nouveau mot de passe. Le serveur vérifie
 * que l’adresse appartient bien à la liste des propriétaires, que la clé
 * correspond, et consomme la clé. La 2FA reste demandée ensuite.
 */
export default function OwnerPasswordRecoveryPanel({ defaultEmail = '' }: { defaultEmail?: string }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(defaultEmail);
  const [key, setKey] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (!isOwnerRecoveryKeyShaped(key)) {
      setError('La clé de secours compte 24 caractères, en 6 groupes de 4 (ex. 7K2M-9QX4-…).');
      return;
    }
    if (password !== confirm) {
      setError('Les deux mots de passe saisis ne sont pas identiques.');
      return;
    }
    setBusy(true);
    const result = await recoverOwnerCloudPassword({ email, key, newPassword: password });
    setBusy(false);
    if (!result.ok) {
      setError(
        result.failure === 'bad-key'
          ? 'Clé de secours incorrecte. Vérifie les 24 caractères, sans les tirets.'
          : result.message ?? ownerPasswordFailureMessage(result.failure)
      );
      return;
    }
    setKey('');
    setPassword('');
    setConfirm('');
    setMessage(
      'Mot de passe Cloud remplacé. Connecte-toi maintenant avec ce nouveau mot de passe (le code 2FA reste demandé). La clé de secours a été consommée : crée-en une nouvelle dans l’espace Propriétaire.'
    );
  };

  return (
    <details
      className="mt-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs dark:border-amber-900/40 dark:bg-amber-950/20"
      data-testid="owner-password-recovery"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer font-extrabold text-amber-900 dark:text-amber-200">
        <span className="inline-flex items-center gap-1.5">
          <LifeBuoy className="h-3.5 w-3.5" />
          Mot de passe Cloud oublié — compte propriétaire (clé de secours)
        </span>
      </summary>

      <p className="mt-2 text-[11px] leading-relaxed text-amber-900/90 dark:text-amber-200/90">
        Réservé au compte propriétaire. Saisis la clé de secours que tu as notée dans l’espace
        Propriétaire, puis choisis un nouveau mot de passe Cloud. La clé ne sert qu’une fois.
      </p>

      {open && (
        <form onSubmit={handleSubmit} className="mt-2 grid gap-2">
          <label className="text-[11px] font-bold text-amber-900 dark:text-amber-200">
            Adresse e-mail du propriétaire
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              required
              placeholder="ton.adresse@exemple.com"
              className="mt-1 w-full rounded-lg border border-amber-300 px-3 py-2 text-xs font-medium dark:border-amber-800 dark:bg-slate-950 dark:text-white"
            />
          </label>
          <label className="text-[11px] font-bold text-amber-900 dark:text-amber-200">
            Clé de secours
            <input
              type="text"
              value={key}
              onChange={(e) => setKey(normalizeOwnerRecoveryKey(e.target.value))}
              autoComplete="one-time-code"
              spellCheck={false}
              required
              maxLength={35}
              placeholder="7K2M-9QX4-ABCD-EFGH-JKLM-NPQR"
              className="mt-1 w-full rounded-lg border border-amber-300 px-3 py-2 font-mono text-xs font-bold tracking-wider dark:border-amber-800 dark:bg-slate-950 dark:text-white"
            />
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-[11px] font-bold text-amber-900 dark:text-amber-200">
              Nouveau mot de passe Cloud
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                required
                minLength={8}
                className="mt-1 w-full rounded-lg border border-amber-300 px-3 py-2 text-xs font-medium dark:border-amber-800 dark:bg-slate-950 dark:text-white"
              />
            </label>
            <label className="text-[11px] font-bold text-amber-900 dark:text-amber-200">
              Confirmation
              <input
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                required
                minLength={8}
                className="mt-1 w-full rounded-lg border border-amber-300 px-3 py-2 text-xs font-medium dark:border-amber-800 dark:bg-slate-950 dark:text-white"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={busy || !isOwnerRecoveryKeyShaped(key) || password.length < 8}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            {busy ? 'Vérification…' : 'Remplacer le mot de passe Cloud'}
          </button>
        </form>
      )}

      {error && (
        <p className="mt-2 text-[11px] font-bold text-red-700 dark:text-red-300" data-testid="owner-recovery-error">
          {error}
        </p>
      )}
      {message && (
        <p className="mt-2 text-[11px] font-bold text-emerald-700 dark:text-emerald-300" data-testid="owner-recovery-success">
          {message}
        </p>
      )}
    </details>
  );
}
