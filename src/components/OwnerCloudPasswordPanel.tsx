import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Copy, KeyRound, Loader2, LockKeyhole, ShieldQuestion, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isOwnerProfile } from '../lib/owner';
import {
  clearOwnerRecoveryKey,
  fetchOwnerPasswordState,
  ownerPasswordFailureMessage,
  registerOwnerRecoveryKey,
  type OwnerPasswordState,
} from '../lib/ownerPassword';

/**
 * v80.21 — « Mot de passe Cloud du Propriétaire ».
 *
 * Le propriétaire oublie son mot de passe Cloud : ici, il le remplace sans
 * connaître l’ancien (la session Cloud est ouverte sur cet appareil), et il
 * prépare une **clé de secours** pour le jour où il n’aurait plus de session
 * du tout — cas où la récupération se fait depuis l’écran de connexion.
 *
 * Aucun secret n’est conservé en clair : le mot de passe part une fois vers le
 * serveur (bcrypt + PBKDF2 réécrits là-bas), la clé de secours n’est stockée
 * que sous forme d’empreinte PBKDF2 salée. Elle est affichée une seule fois :
 * à charge du propriétaire de la noter.
 */
export default function OwnerCloudPasswordPanel() {
  const { activeProfile, changeOwnerCloudPassword, notify } = useApp();
  const owner = isOwnerProfile(activeProfile);

  const [state, setState] = useState<OwnerPasswordState | null>(null);
  const [loadingState, setLoadingState] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [freshKey, setFreshKey] = useState<string | null>(null);
  const [keyBusy, setKeyBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const refresh = useCallback(async () => {
    setLoadingState(true);
    try {
      setState(await fetchOwnerPasswordState());
    } finally {
      setLoadingState(false);
    }
  }, []);

  useEffect(() => {
    if (!owner) return;
    void refresh();
  }, [owner, refresh]);

  if (!owner) return null;

  const sessionOpen = state?.ok === true;

  const handleChange = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    if (password !== confirm) {
      setError('Les deux mots de passe saisis ne sont pas identiques.');
      return;
    }
    setBusy(true);
    const result = await changeOwnerCloudPassword(password);
    setBusy(false);
    if (!result.ok) {
      setError(result.message ?? ownerPasswordFailureMessage());
      return;
    }
    setPassword('');
    setConfirm('');
    setSuccess(
      'Mot de passe Cloud changé. Il vaut pour la connexion au Cloud et pour la connexion hors ligne sur cet appareil.'
    );
    notify('Mot de passe Cloud du Propriétaire mis à jour.', 'success');
    void refresh();
  };

  const handleCreateKey = async () => {
    setError(null);
    setSuccess(null);
    setKeyBusy(true);
    const result = await registerOwnerRecoveryKey();
    setKeyBusy(false);
    if (!result.ok || !result.key) {
      setError(result.message ?? ownerPasswordFailureMessage(result.failure));
      return;
    }
    setFreshKey(result.key);
    setSuccess('Clé de secours créée. Note-la maintenant : elle ne sera plus affichée.');
    void refresh();
  };

  const handleClearKey = async () => {
    setError(null);
    setSuccess(null);
    setKeyBusy(true);
    const result = await clearOwnerRecoveryKey();
    setKeyBusy(false);
    if (!result.ok) {
      setError(result.message ?? ownerPasswordFailureMessage(result.failure));
      return;
    }
    setFreshKey(null);
    setSuccess('Clé de secours supprimée. Plus aucune récupération sans session n’est possible.');
    void refresh();
  };

  const handleCopy = async () => {
    if (!freshKey) return;
    try {
      await navigator.clipboard.writeText(freshKey);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 4000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      className="hc-card rounded-2xl border border-amber-200 bg-white p-5 shadow-sm dark:border-amber-900/40 dark:bg-slate-900"
      data-testid="owner-cloud-password"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
          <LockKeyhole className="h-4 w-4 text-amber-500" />
          Mot de passe Cloud du Propriétaire
        </p>
        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
          {loadingState ? 'Vérification…' : sessionOpen ? 'Session Cloud ouverte' : 'Aucune session Cloud'}
        </span>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
        Tu as oublié ton mot de passe Cloud ? Remplace-le ici : l’ancien n’est pas demandé, la session
        ouverte prouve déjà que c’est bien toi. Les deux empreintes (Cloud et hors ligne) sont réécrites
        en même temps — ton compte, ta progression et ton abonnement ne bougent pas.
      </p>

      {!sessionOpen && !loadingState && (
        <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
          Sans session Cloud, le remplacement direct n’est pas possible : utilise la <strong>clé de secours</strong> ci-dessous
          depuis l’écran de connexion (lien « Mot de passe Cloud oublié — compte propriétaire »).
        </p>
      )}

      {sessionOpen && (
        <form onSubmit={handleChange} className="mt-4 grid gap-2 sm:grid-cols-2">
          <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
            Nouveau mot de passe Cloud
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              required
              minLength={8}
              placeholder="8 caractères minimum"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </label>
          <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
            Confirme le nouveau mot de passe
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              required
              minLength={8}
              placeholder="Répète le mot de passe"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </label>
          <button
            type="submit"
            disabled={busy || password.length < 8}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 sm:col-span-2"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            {busy ? 'Enregistrement…' : 'Enregistrer le nouveau mot de passe Cloud'}
          </button>
        </form>
      )}

      <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/60">
        <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
          <ShieldQuestion className="h-3.5 w-3.5 text-amber-600" />
          Clé de secours (oubli total, sans session)
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
          Une clé de 24 caractères, en 6 groupes de 4. Elle est affichée <strong>une seule fois</strong> et
          n’est conservée que sous forme d’empreinte. Elle sert une fois, puis disparaît : recrée-en une
          après chaque récupération.
        </p>

        <p className="mt-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          {loadingState
            ? 'Lecture de l’état…'
            : state?.recoveryConfigured
            ? `Clé active depuis le ${
                state.recoveryCreatedAt
                  ? new Date(state.recoveryCreatedAt).toLocaleDateString('fr-FR')
                  : '—'
              }.`
            : 'Aucune clé de secours enregistrée.'}
        </p>

        {freshKey && (
          <div className="mt-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 dark:border-emerald-800 dark:bg-emerald-950/40">
            <p className="text-[11px] font-bold text-emerald-900 dark:text-emerald-200">
              Note cette clé maintenant — elle ne sera plus affichée :
            </p>
            <p
              className="mt-1 select-all font-mono text-sm font-extrabold tracking-wider text-emerald-900 dark:text-emerald-100"
              data-testid="owner-recovery-key"
            >
              {freshKey}
            </p>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-200"
            >
              {copied ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copiée' : 'Copier la clé'}
            </button>
          </div>
        )}

        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleCreateKey()}
            disabled={keyBusy || !sessionOpen}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          >
            {keyBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
            {state?.recoveryConfigured ? 'Créer une nouvelle clé' : 'Créer une clé de secours'}
          </button>
          {state?.recoveryConfigured && (
            <button
              type="button"
              onClick={() => void handleClearKey()}
              disabled={keyBusy || !sessionOpen}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-[11px] font-bold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Supprimer la clé
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="mt-3 text-[11px] font-bold text-red-700 dark:text-red-300" data-testid="owner-password-error">
          {error}
        </p>
      )}
      {success && (
        <p className="mt-3 text-[11px] font-bold text-emerald-700 dark:text-emerald-300" data-testid="owner-password-success">
          {success}
        </p>
      )}
    </section>
  );
}
