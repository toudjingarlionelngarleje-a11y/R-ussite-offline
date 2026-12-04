import React, { useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  History,
  KeyRound,
  RefreshCw,
  Search,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { useApp, type LegacyCloudAccountPreview } from '../context/AppContext';
import type { CloudAccountPreview } from '../lib/supabaseSync';

/**
 * v63.0 — « Récupérer un compte déjà créé ».
 *
 * Le problème constaté : sur le téléphone, un compte créé ailleurs répondait
 * « e-mail ou mot de passe incorrect » parce que l’application **n’interrogeait
 * jamais le Cloud** (elle s’exécute depuis `127.0.0.1`, ce qui la faisait
 * passer pour une « version hors ligne »).
 *
 * Ce panneau rend la récupération explicite, étape par étape :
 *   1. état réel de la liaison Cloud (connecté / hors ligne / non configuré) ;
 *   2. recherche de l’adresse dans le Cloud, **sans mot de passe** ;
 *   3. aperçu du compte trouvé (nom, plan, série, sessions, notes, flashcards) ;
 *   4. mot de passe → restauration complète (profil + progression) ;
 *   5. cas des anciens comptes sans mot de passe Cloud → activation guidée.
 *
 * Aucun échec n’est silencieux : chaque cas affiche sa cause exacte.
 */
export const CloudRecoveryPanel: React.FC<{
  onNeedsActivation?: (preview: LegacyCloudAccountPreview) => void;
  defaultEmail?: string;
}> = ({ onNeedsActivation, defaultEmail = '' }) => {
  const { cloudAccess, lookupCloudAccount, loginAccount } = useApp();
  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [lookupState, setLookupState] = useState<
    { status: 'idle' } | { status: 'searching' } | { status: 'not-found' } | { status: 'error'; message: string } | { status: 'found'; preview: CloudAccountPreview }
  >({ status: 'idle' });
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const statusTone = cloudAccess.usable
    ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
    : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200';

  const preview = lookupState.status === 'found' ? lookupState.preview : null;
  const lastUpdate = useMemo(() => {
    if (!preview?.lastUpdate) return null;
    const date = new Date(preview.lastUpdate);
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
  }, [preview]);

  const checkAccount = useCallback(async () => {
    setError(null);
    setSuccess(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.includes('@')) {
      setError('Saisis l’adresse e-mail complète de ton compte (ex. nom@domaine.td).');
      return;
    }
    setBusy(true);
    setLookupState({ status: 'searching' });
    const result = await lookupCloudAccount(cleanEmail);
    setBusy(false);
    if (result.status === 'found') {
      setLookupState({ status: 'found', preview: result.preview });
      if (result.preview.requiresActivation) {
        setError(
          'Ce compte existe dans le Cloud mais n’a pas encore de mot de passe Cloud : utilise « Activer et récupérer » ci-dessous.'
        );
      }
      return;
    }
    if (result.status === 'not-found') {
      setLookupState({ status: 'not-found' });
      return;
    }
    setLookupState({ status: 'error', message: result.error });
  }, [email, lookupCloudAccount]);

  const recover = useCallback(async () => {
    setError(null);
    setSuccess(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.includes('@')) {
      setError('Saisis l’adresse e-mail complète de ton compte.');
      return;
    }
    if (password.length < 4) {
      setError('Saisis ton mot de passe (celui créé lors de l’inscription, sur n’importe quel appareil).');
      return;
    }
    setBusy(true);
    const res = await loginAccount(cleanEmail, password);
    setBusy(false);
    if (res.ok) {
      setSuccess('Compte retrouvé : profil et progression restaurés depuis le Cloud.');
      return;
    }
    if (res.requiresCloudActivation && res.legacyAccount) {
      onNeedsActivation?.(res.legacyAccount);
      setError(
        'Compte trouvé dans le Cloud : choisis un mot de passe Cloud pour l’activer (tes données seront restaurées).'
      );
      return;
    }
    setError(res.error ?? 'La récupération a échoué.');
  }, [email, password, loginAccount, onNeedsActivation]);

  return (
    <div
      className="hc-card rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm dark:border-indigo-900/60 dark:bg-slate-900"
      data-testid="cloud-recovery-panel"
    >
      <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
        <Cloud className="h-4 w-4 text-indigo-600 dark:text-indigo-300" />
        Récupérer un compte déjà créé
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
        Ton compte existe déjà (créé sur un autre téléphone ou sur le site) ? Retrouve-le ici : l’application
        cherche l’adresse dans le Cloud, puis restaure ton profil, ta série, tes notes et ta progression.
      </p>

      {/* 1. État réel de la liaison Cloud */}
      <div
        className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-[11px] leading-relaxed ${statusTone}`}
        data-testid="cloud-recovery-status"
      >
        {cloudAccess.usable ? (
          <Cloud className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        ) : (
          <CloudOff className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        )}
        <span>
          <strong>{cloudAccess.label}</strong>
          {cloudAccess.host ? ` · ${cloudAccess.host}` : ''} — {cloudAccess.hint}
        </span>
      </div>

      {/* 2. Recherche de l’adresse */}
      <div className="mt-3 space-y-2">
        <label htmlFor="cloud-recovery-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
          Adresse e-mail de ton compte
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="cloud-recovery-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setLookupState({ status: 'idle' });
              setError(null);
              setSuccess(null);
            }}
            placeholder="ex. etudiant@domaine.td"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            data-testid="cloud-recovery-email"
          />
          <button
            type="button"
            onClick={() => void checkAccount()}
            disabled={busy || !cloudAccess.usable}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-extrabold text-white hover:bg-indigo-700 disabled:opacity-60"
            data-testid="cloud-recovery-check"
          >
            {lookupState.status === 'searching' ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Search className="h-3.5 w-3.5" />
            )}
            Vérifier dans le Cloud
          </button>
        </div>
      </div>

      {lookupState.status === 'not-found' && (
        <div
          className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          data-testid="cloud-recovery-not-found"
        >
          <p className="flex items-start gap-1.5 font-bold">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Aucun compte trouvé avec cette adresse.
          </p>
          <p className="mt-1">
            Le Cloud a bien été interrogé : cette adresse n’y existe pas. Vérifie l’orthographe (point, tiret, « .com »
            au lieu de « .fr »…). Si tu t’es inscrit avec une autre adresse, essaie-la ; sinon crée ton compte
            maintenant, il sera sauvegardé dans le Cloud.
          </p>
        </div>
      )}

      {lookupState.status === 'error' && (
        <div
          className="mt-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-[11px] leading-relaxed text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
          data-testid="cloud-recovery-lookup-error"
        >
          <p className="font-bold">La recherche dans le Cloud n’a pas abouti.</p>
          <p className="mt-1">{lookupState.message}</p>
        </div>
      )}

      {/* 3. Aperçu du compte trouvé */}
      {preview && (
        <div
          className="mt-3 rounded-xl border border-emerald-300 bg-emerald-50/80 p-3 dark:border-emerald-800 dark:bg-emerald-950/30"
          data-testid="cloud-recovery-found"
        >
          <p className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
            <CheckCircle2 className="h-4 w-4" /> Compte trouvé dans le Cloud
          </p>
          <div className="mt-2 grid gap-1.5 text-[11px] text-slate-700 dark:text-slate-200">
            <p className="flex items-center gap-1.5 font-bold">
              <UserRound className="h-3.5 w-3.5" /> {preview.name} · {preview.email}
            </p>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="rounded-full bg-white px-2 py-0.5 font-semibold ring-1 ring-emerald-200 dark:bg-slate-900 dark:ring-emerald-900">
                {preview.plan === 'premium' ? 'Premium' : 'Gratuit'}
              </span>
              {preview.role === 'owner' && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-900 dark:bg-amber-900/50 dark:text-amber-200">
                  Propriétaire
                </span>
              )}
              {preview.has2fa && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold dark:bg-slate-800">
                  🔐 2FA activée
                </span>
              )}
              <span>Série : {preview.streakDays} j</span>
            </p>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{preview.sessions} session(s)</span>·
              <span>{preview.notes} note(s)</span>·
              <span>{preview.flashcards} flashcard(s)</span>·
              <span>{preview.courses} cours terminés</span>
            </p>
            {lastUpdate && (
              <p className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                <History className="h-3.5 w-3.5" /> Dernière sauvegarde : {lastUpdate}
              </p>
            )}
          </div>

          {preview.requiresActivation ? (
            <div className="mt-2 rounded-lg bg-white/80 px-2.5 py-2 text-[11px] leading-relaxed text-slate-700 dark:bg-slate-900/70 dark:text-slate-200">
              <p className="font-bold">Ancien compte sans mot de passe Cloud</p>
              <p className="mt-0.5">
                Ton compte vient d’une version précédente : choisis un mot de passe Cloud pour l’activer et restaurer
                toutes tes données.
              </p>
              <button
                type="button"
                onClick={() => {
                  onNeedsActivation?.({
                    id: preview.id,
                    name: preview.name,
                    email: preview.email,
                    isOwner: preview.role === 'owner',
                    role: preview.role ?? 'user',
                    hasMfaPin: preview.has2fa,
                    hasRecoveryCodes: preview.has2fa,
                    sessionsCount: preview.sessions,
                    notesCount: preview.notes,
                    streakDays: preview.streakDays,
                  });
                }}
                className="mt-2 inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-[11px] font-extrabold text-white"
                data-testid="cloud-recovery-activate"
              >
                <KeyRound className="h-3.5 w-3.5" /> Activer et récupérer mon compte
              </button>
            </div>
          ) : (
            <div className="mt-2">
              <label
                htmlFor="cloud-recovery-password"
                className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200"
              >
                Mot de passe de ce compte
              </label>
              <div className="mt-1 flex flex-col gap-2 sm:flex-row">
                <input
                  id="cloud-recovery-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setError(null);
                  }}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  data-testid="cloud-recovery-password"
                />
                <button
                  type="button"
                  onClick={() => void recover()}
                  disabled={busy}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                  data-testid="cloud-recovery-submit"
                >
                  {busy ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                  Récupérer mon compte
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {error && (
        <div
          className="mt-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold leading-relaxed text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200"
          data-testid="cloud-recovery-error"
        >
          {error}
        </div>
      )}
      {success && (
        <div
          className="mt-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-[11px] font-semibold leading-relaxed text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
          data-testid="cloud-recovery-success"
        >
          {success}
        </div>
      )}
    </div>
  );
};
