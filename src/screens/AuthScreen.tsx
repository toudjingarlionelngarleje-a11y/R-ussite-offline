import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  Crown,
  KeyRound,
  Lock,
  LogIn,
  Loader2,
  ShieldCheck,
  UserPlus,
  WifiOff,
} from 'lucide-react';
import { USER_CATEGORIES } from '../data';
import { LegacyCloudAccountPreview, useApp } from '../context/AppContext';
import { isOfflineAccountEmail } from '../lib/offlineAccess';
import { CloudRecoveryPanel } from '../components/CloudRecoveryPanel';
import PasswordResetPanel from '../components/PasswordResetPanel';
// v80.21 — compte propriétaire : mot de passe Cloud oublié, clé de secours.
import OwnerPasswordRecoveryPanel from '../components/OwnerPasswordRecoveryPanel';
import { isTwoFactorMandatoryForProfile } from '../lib/twoFactor';
import { UserCategory } from '../types';
import { DEFAULT_CHOICES, readConsent, writeConsent } from '../lib/consent';
import { BRAND_LOGO } from '../lib/branding';
import { APP_VERSION } from '../lib/appVersion';
import { forceAppRefresh } from '../lib/forceRefresh';
import { diagnoseAndReportCloud, type CloudSelfTestResult } from '../lib/cloudDiagnostics';

export const AuthScreen: React.FC = () => {
  const {
    state,
    navigate,
    registerAccount,
    loginAccount,
    activateLegacyCloudAccount,
    switchProfile,
    isOnline,
    cloudAccess,
    resetLocalSecurityGuard,
    googleProvider,
    googleSignInPending,
    googleSignInBusy,
    startGoogleSignIn,
    refreshGoogleProvider,
    keepSignedIn,
    setKeepSignedIn,
  } = useApp();
  // If an account already exists on this device, default to 'login' so the user can reconnect directly
  const [tab, setTab] = useState<'register' | 'login'>(() =>
    state.profiles.length > 0 ? 'login' : 'register'
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [category, setCategory] = useState<UserCategory>('lyceen');
  const [error, setError] = useState<string | null>(null);
  // v80.7 — un serveur muet n'est pas un refus : l'écran le dit et propose de réessayer.
  const [networkIssue, setNetworkIssue] = useState(false);
  // v80.9 — diagnostic mesuré, affiché sur place quand le serveur ne répond pas.
  const [cloudTest, setCloudTest] = useState<(CloudSelfTestResult & { incidentId: string | null }) | null>(null);
  const [testingCloud, setTestingCloud] = useState(false);
  const runCloudTest = async () => {
    setTestingCloud(true);
    try {
      setCloudTest(await diagnoseAndReportCloud('auth-screen'));
    } finally {
      setTestingCloud(false);
    }
  };
  const [busy, setBusy] = useState(false);
  // v74.0 — le contrat de confidentialité doit être accepté avant la création du compte.
  const [policyAccepted, setPolicyAccepted] = useState(false);
  const [policyError, setPolicyError] = useState<string | null>(null);

  // Seamless Cloud activation state for legacy accounts (pre-v17 users & Owner on a new device)
  const [legacyAccount, setLegacyAccount] = useState<LegacyCloudAccountPreview | null>(null);
  const [cloudNewPassword, setCloudNewPassword] = useState('');
  const [cloudConfirmPassword, setCloudConfirmPassword] = useState('');
  const [cloudMfaInput, setCloudMfaInput] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    if (tab === 'register') {
      if (!policyAccepted) {
        setBusy(false);
        setPolicyError(
          'Lis et accepte la politique de confidentialité et des cookies pour créer ton compte : c’est la condition pour traiter tes données.'
        );
        return;
      }
      setPolicyError(null);
      const res = await registerAccount({ name, email, password, category, policyAccepted: true });
      setBusy(false);
      if (!res.ok) setError(res.error ?? 'Une erreur est survenue.');
      return;
    }

    const res = await loginAccount(email, password);
    setBusy(false);
    setNetworkIssue(Boolean(!res.ok && res.networkIssue));
    if (!res.ok) {
      if (res.requiresCloudActivation && res.legacyAccount) {
        setLegacyAccount(res.legacyAccount);
        setCloudNewPassword(password.length >= 6 ? password : '');
        setCloudConfirmPassword('');
        setCloudMfaInput('');
        setError(null);
      } else {
        setError(res.error ?? 'Une erreur est survenue.');
      }
    }
  };

  const handleLegacyActivation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!legacyAccount) return;
    setError(null);

    if (cloudNewPassword.length < 6) {
      setError('Choisis un mot de passe Cloud d’au moins 6 caractères.');
      return;
    }
    if (cloudNewPassword !== cloudConfirmPassword) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    if ((legacyAccount.hasMfaPin || legacyAccount.hasRecoveryCodes) && !cloudMfaInput.trim()) {
      setError('Saisis ton Code PIN 2FA Maître ou un code de récupération pour confirmer ton identité.');
      return;
    }

    setBusy(true);
    const res = await activateLegacyCloudAccount({
      email: legacyAccount.email,
      newPassword: cloudNewPassword,
      mfaPinOrRecovery: cloudMfaInput.trim() || undefined,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'Impossible d’activer ton compte Cloud.');
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-white shadow ring-1 ring-slate-200 dark:bg-slate-100 dark:ring-slate-700">
            <img src={BRAND_LOGO} alt="" className="h-full w-full object-contain p-0.5" />
          </div>
          <div>
            <p className="text-base font-extrabold text-slate-900 dark:text-white">Nova Éducation</p>
            {/* v80.20 — plus de compteurs de catalogue sur la première page. */}
            <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              Ton espace d’apprentissage, même hors connexion
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('welcome')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Découvrir le programme
        </button>
      </div>

      {!isOnline && (
        <div
          data-testid="offline-banner"
          className="mb-5 flex items-start gap-2.5 rounded-2xl border-2 border-amber-300 bg-amber-50/90 px-4 py-3 dark:border-amber-800 dark:bg-amber-950/50"
        >
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
          <p className="text-xs font-semibold leading-relaxed text-amber-950 dark:text-amber-100">
            <span className="font-extrabold">Aucune connexion Internet.</span> Tu peux quand même
            <strong> créer ton compte</strong> ou te connecter : l’application, le planning, le coach,
            les notes et les exercices fonctionnent sur l’appareil. Ton compte est enregistré ici puis
            <strong> sauvegardé automatiquement sur le Cloud</strong> dès que le réseau revient. Seuls les
            cours des matières non téléchargées attendent une connexion.
          </p>
        </div>
      )}

      <div className="mx-auto w-full max-w-xl">
        <div className="hc-card rounded-2xl border border-slate-200 bg-white p-6 shadow-lg dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-700 text-white">
              {tab === 'register' ? <UserPlus className="h-5 w-5" /> : <LogIn className="h-5 w-5" />}
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                {tab === 'register'
                  ? 'Créer ton compte personnel'
                  : 'Connexion à ton compte existant'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tab === 'register'
                  ? 'Nouveau sur Nova Éducation ? Crée ton compte en 30 secondes.'
                  : 'Déjà inscrit ? Connecte-toi directement avec ton e-mail et ton mot de passe (local & cloud).'}
              </p>
            </div>
          </div>

          {state.profiles.length > 0 && (
            <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/50 p-3 dark:border-blue-900/60 dark:bg-blue-950/20">
              <p className="text-[11px] font-bold uppercase tracking-wide text-blue-900/80 dark:text-blue-200/80">
                Comptes déjà enregistrés sur cet appareil
              </p>
              <div className="mt-2 space-y-1.5">
                {state.profiles.map((p) => {
                  const protected2fa = isTwoFactorMandatoryForProfile(p);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => switchProfile(p.id)}
                      className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs transition hover:border-blue-400 dark:border-slate-700 dark:bg-slate-900"
                    >
                      <span className="font-bold text-slate-900 dark:text-white">
                        {p.name}
                        {protected2fa && (
                          <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
                            2FA
                          </span>
                        )}
                      </span>
                      <span className="font-bold text-blue-700 dark:text-blue-400">
                        {protected2fa ? 'Vérifier →' : 'Ouvrir →'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setLegacyAccount(null);
                setError(null);
                setPolicyError(null);
              }}
              className={`rounded-lg py-2.5 text-sm font-bold transition ${
                tab === 'register'
                  ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-900 dark:text-blue-300'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Créer un compte
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setLegacyAccount(null);
                setError(null);
                setPolicyError(null);
              }}
              className={`rounded-lg py-2.5 text-sm font-bold transition ${
                tab === 'login'
                  ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-900 dark:text-blue-300'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              J’ai déjà un compte
            </button>
          </div>



            {tab === 'register' && !legacyAccount && (
              <div
                className="mt-4 rounded-xl border border-blue-300 bg-blue-50/70 p-3 dark:border-blue-900 dark:bg-blue-950/40"
                data-testid="policy-consent-field"
              >
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={policyAccepted}
                    onChange={(e) => {
                      setPolicyAccepted(e.target.checked);
                      if (e.target.checked) setPolicyError(null);
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                    data-testid="policy-consent-checkbox"
                  />
                  <span className="text-[11px] leading-relaxed text-slate-800 dark:text-slate-100">
                    <span className="font-bold">J’accepte la politique de confidentialité et des cookies.</span>{' '}
                    J’ai lu ce qui est collecté (compte, profil, progression, notes), pourquoi et avec
                    quels outils. Je peux retirer mon accord à tout moment.{' '}
                    <button
                      type="button"
                      onClick={() => navigate('privacy-policy')}
                      className="font-extrabold text-blue-800 underline underline-offset-2 dark:text-blue-300"
                      data-testid="policy-consent-link"
                    >
                      Lire la politique
                    </button>
                  </span>
                </label>
                {policyError ? (
                  <p
                    className="mt-2 rounded-lg bg-rose-100 px-2.5 py-1.5 text-[11px] font-bold text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
                    data-testid="policy-consent-error"
                  >
                    {policyError}
                  </p>
                ) : !policyAccepted ? (
                  <p className="mt-2 text-[11px] font-semibold text-blue-900/80 dark:text-blue-200/80" data-testid="policy-consent-hint">
                    Coche cette case pour activer la création du compte, par e-mail ou avec Google.
                  </p>
                ) : (
                  <p className="mt-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300" data-testid="policy-consent-ok">
                    Merci : ton accord est enregistré avec sa date, et tu peux le retirer plus tard.
                  </p>
                )}
              </div>
            )}

          {!legacyAccount && (
            <div className="mt-5">
              {/* v80.0 — le bouton Google n’apparaît que si le serveur accepte
                  réellement Google. Avant, un clic ouvrait une page JSON
                  « provider is not enabled » : une impasse, et rien à comprendre
                  pour l’élève. */}
              {googleProvider?.configured === true && (
              <button
                type="button"
                data-testid="google-signin-button"
                onClick={() => {
                  setError(null);
                  if (tab === 'register' && !policyAccepted) {
                    setPolicyError(
                      'Accepte d’abord la politique de confidentialité et des cookies : c’est la condition pour créer un compte, même avec Google.'
                    );
                    document
                      .querySelector('[data-testid="policy-consent-field"]')
                      ?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
                    return;
                  }
                  if (tab === 'register') {
                    // Preuve du consentement, enregistrée avant l’ouverture de Google.
                    writeConsent({
                      choices: readConsent()?.choices ?? DEFAULT_CHOICES,
                      source: 'registration',
                    });
                  }
                  void startGoogleSignIn().then((res) => {
                    if (!res.ok) setError(res.error ?? 'La connexion Google n’a pas pu démarrer.');
                  });
                }}
                disabled={googleSignInBusy}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-xl border-2 border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-800 shadow-sm transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                {googleSignInBusy ? (
                  <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
                ) : (
                  <svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5">
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59A14.5 14.5 0 0 1 9.77 24c0-1.6.27-3.14.76-4.59l-7.98-6.19A23.94 23.94 0 0 0 0 24c0 3.83.92 7.46 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                )}
                <span>{googleSignInBusy ? 'Connexion Google…' : 'Continuer avec Google'}</span>
              </button>
              )}

              {googleProvider?.configured === true && googleSignInPending && (
                <div
                  data-testid="google-pending"
                  className="mt-2 rounded-xl border border-blue-200 bg-blue-50/80 p-3 text-[11px] leading-relaxed text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200"
                >
                  <span className="font-bold">Termine dans ton navigateur.</span> Choisis ton compte
                  Google puis reviens ici : l’application se rouvre toute seule et ta session reste
                  ouverte sur cet appareil.
                </div>
              )}

              <div className="mt-3 flex items-center gap-3">
                <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  ou avec ton e-mail
                </span>
                <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
              </div>
            </div>
          )}

          {legacyAccount ? (
            <form onSubmit={handleLegacyActivation} className="mt-5 space-y-4">
              <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 p-4 dark:border-emerald-800 dark:bg-emerald-950/40">
                <div className="flex flex-wrap items-center gap-2">
                  <Cloud className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                  <p className="text-sm font-extrabold text-emerald-950 dark:text-emerald-100">
                    Ancien compte retrouvé sur le Cloud !
                  </p>
                  {legacyAccount.isOwner && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900 dark:bg-amber-900/60 dark:text-amber-200">
                      <Crown className="h-3 w-3" />
                      Propriétaire
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                  {legacyAccount.name} · <span className="font-normal">{legacyAccount.email}</span>
                </p>
                <p className="mt-1 text-[11px] text-emerald-800 dark:text-emerald-300">
                  Série : {legacyAccount.streakDays} j · {legacyAccount.sessionsCount} session(s) ·{' '}
                  {legacyAccount.notesCount} note(s) prêtes à être restaurées.
                </p>
                <p className="mt-2 text-[11px] leading-relaxed text-emerald-900/90 dark:text-emerald-200/90">
                  Ce compte a été créé avant l’activation de la synchronisation multi-appareils. Définis
                  ton mot de passe Cloud une seule fois pour te connecter ensuite sur n’importe quel appareil.
                </p>
              </div>

              {(legacyAccount.hasMfaPin || legacyAccount.hasRecoveryCodes) && (
                <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-3.5 dark:border-amber-800 dark:bg-amber-950/40">
                  <label
                    htmlFor="cloud-mfa-code"
                    className="flex items-center gap-1.5 text-xs font-bold text-amber-950 dark:text-amber-100"
                  >
                    <KeyRound className="h-4 w-4 text-amber-700 dark:text-amber-300" />
                    Vérification 2FA obligatoire (Code PIN Maître ou code de récupération)
                  </label>
                  <input
                    id="cloud-mfa-code"
                    type="password"
                    required
                    value={cloudMfaInput}
                    onChange={(e) => setCloudMfaInput(e.target.value)}
                    placeholder="Ton Code PIN 2FA ou code XXXX-XXXX"
                    className="mt-1.5 w-full rounded-xl border border-amber-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-600 dark:border-amber-700 dark:bg-slate-800 dark:text-white"
                  />
                  <p className="mt-1 text-[11px] text-amber-800 dark:text-amber-300">
                    Protection anti-usurpation : seul le titulaire authentique peut activer ce compte protégé.
                  </p>
                </div>
              )}

              <div>
                <label
                  htmlFor="cloud-new-pwd"
                  className="block text-sm font-semibold text-slate-700 dark:text-slate-200"
                >
                  Mot de passe Cloud (6 caractères min.)
                </label>
                <input
                  id="cloud-new-pwd"
                  type="password"
                  required
                  minLength={6}
                  value={cloudNewPassword}
                  onChange={(e) => setCloudNewPassword(e.target.value)}
                  placeholder="Choisis ton mot de passe Cloud sécurisé"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="cloud-confirm-pwd"
                  className="block text-sm font-semibold text-slate-700 dark:text-slate-200"
                >
                  Confirmer le mot de passe Cloud
                </label>
                <input
                  id="cloud-confirm-pwd"
                  type="password"
                  required
                  minLength={6}
                  value={cloudConfirmPassword}
                  onChange={(e) => setCloudConfirmPassword(e.target.value)}
                  placeholder="Répète le mot de passe Cloud"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200">
                  {error}
                </div>
              )}

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <Cloud className="h-4 w-4" />
                  {busy
                    ? 'Activation & restauration Cloud...'
                    : 'Activer & récupérer mon compte'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLegacyAccount(null);
                    setError(null);
                  }}
                  className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Retour
                </button>
              </div>
            </form>
          ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {tab === 'register' && (
              <>
                <div>
                  <label htmlFor="auth-name" className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Prénom et nom (ou pseudo)
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex. Moussa Idriss"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Ta catégorie d’utilisateur
                  </label>
                  <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {USER_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategory(cat.id)}
                        className={`rounded-xl border p-2.5 text-left transition ${
                          category === cat.id
                            ? 'border-blue-600 bg-blue-50 dark:border-blue-400 dark:bg-blue-950/60'
                            : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'
                        }`}
                      >
                        <p className="text-xs font-bold text-slate-900 dark:text-white">{cat.label}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{cat.description}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Adresse e-mail
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ex. etudiant@domaine.td"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label htmlFor="auth-pwd" className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Mot de passe (8 caractères min., protégé par PBKDF2-SHA256)
              </label>
              <input
                id="auth-pwd"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200">
                {error}
              </div>
            )}

            {networkIssue && (
              <div
                data-testid="auth-network-issue"
                className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
              >
                <span className="font-bold">Aucun échec n’a été compté.</span> Ton mot de passe
                n’a pas été jugé : c’est le serveur qui ne répond pas encore. Vérifie le Wi-Fi ou
                les données mobiles, puis touche de nouveau « Se connecter ».
                <button
                  type="button"
                  onClick={() => void runCloudTest()}
                  disabled={testingCloud}
                  className="mt-2 block font-bold underline decoration-dotted underline-offset-2 disabled:opacity-60"
                  data-testid="auth-cloud-selftest"
                >
                  {testingCloud ? 'Test en cours…' : 'Tester la liaison Cloud maintenant'}
                </button>
                {cloudTest && (
                  <span className="mt-1 block font-semibold" data-testid="auth-cloud-selftest-result">
                    {cloudTest.summary}
                    {cloudTest.steps.map((step) => (
                      <span key={step.key} className="mt-0.5 block">
                        {step.ok ? '✓' : '✗'} {step.label} — {step.detail}
                      </span>
                    ))}
                    {cloudTest.incidentId ? (
                      <span className="mt-1 block font-mono text-[10px]">
                        Incident : {cloudTest.incidentId}
                      </span>
                    ) : null}
                  </span>
                )}
              </div>
            )}

            {(() => {
              // v80.8 — dire, noir sur blanc, quelle protection **locale** est active.
              // Sans cela, un bannissement hérité ressemble à un refus du serveur.
              const banners: string[] = [];
              if (state.security?.adminLockdownUntil) {
                banners.push('verrouillage anti-escalade actif');
              }
              if ((state.security?.adminBlockedIdentities ?? []).length > 0) {
                banners.push('une identité est écartée par la garde locale');
              }
              if ((state.security?.failedLoginAttempts ?? 0) >= 5) {
                banners.push('5 échecs ou plus sont enregistrés sur cet appareil');
              }
              if (banners.length === 0) return null;
              return (
                <div
                  data-testid="auth-local-guard"
                  className="rounded-xl border border-slate-300 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300"
                >
                  <span className="font-bold">Protection locale de cet appareil :</span> {banners.join(' · ')}.{' '}
                  <button
                    type="button"
                    onClick={() => resetLocalSecurityGuard()}
                    className="font-bold underline decoration-dotted underline-offset-2"
                  >
                    Réinitialiser la protection locale
                  </button>{' '}
                  (tes comptes, cours et progrès restent intacts).
                </div>
              );
            })()}

            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400" data-testid="auth-build">
              Version {APP_VERSION} · {cloudAccess.label}
              {cloudAccess.host ? ` (${cloudAccess.host})` : ''} ·{' '}
              <button
                type="button"
                onClick={() => void forceAppRefresh()}
                className="underline decoration-dotted underline-offset-2 hover:text-slate-800 dark:hover:text-slate-200"
              >
                Forcer la mise à jour
              </button>
            </p>

            {tab === 'register' && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-[11px] leading-relaxed text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                <span className="inline-flex items-center gap-1 font-bold">
                  <Cloud className="h-3.5 w-3.5 text-emerald-600" />
                  Sauvegarde Cloud automatique et vérifiée :
                </span>{' '}
                chaque nouveau compte créé est envoyé au Cloud Supabase puis relu pour confirmation (ou mis en file et envoyé automatiquement dès le retour d’Internet), afin d’être accessible sur tous tes appareils. L’écran de synchronisation montre l’état réel de chaque compte.
              </div>
            )}

            {tab === 'login' && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-[11px] leading-relaxed text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200">
                <span className="font-bold">Ancien compte ou compte Propriétaire sur un nouvel appareil ?</span>{' '}
                Saisis ton adresse e-mail et ton mot de passe : si ton compte provient d’une version précédente,
                l’application te proposera immédiatement de l’activer et de restaurer toutes tes données depuis le Cloud.
              </div>
            )}

            <label
              htmlFor="keep-signed-in"
              data-testid="keep-signed-in"
              className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-slate-800/60"
            >
              <input
                id="keep-signed-in"
                type="checkbox"
                checked={keepSignedIn}
                onChange={(e) => setKeepSignedIn(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span className="text-[11px] leading-relaxed text-slate-700 dark:text-slate-200">
                <span className="font-bold">Rester connecté sur cet appareil.</span> La session
                survit à la fermeture de l’application : plus besoin de ressaisir ton mot de passe
                à chaque ouverture. Décoche-le sur un téléphone partagé.
              </span>
            </label>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {tab === 'register' ? <UserPlus className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
              {busy
                ? 'Vérification sécurisée...'
                : tab === 'register'
                ? 'Créer mon compte et choisir mon examen'
                : 'Se connecter à mon compte'}
            </button>

            {tab === 'login' && (
              <details className="rounded-xl border border-indigo-200 bg-indigo-50/60 px-3 py-2 text-xs dark:border-indigo-900 dark:bg-indigo-950/30">
                <summary className="cursor-pointer font-extrabold text-indigo-900 dark:text-indigo-200">
                  Je n’arrive pas à récupérer mon compte → chercher dans le Cloud
                </summary>
                <div className="mt-2">
                  <CloudRecoveryPanel
                    defaultEmail={email}
                    onNeedsActivation={(preview) => {
                      setLegacyAccount(preview);
                      setCloudNewPassword('');
                      setCloudConfirmPassword('');
                      setCloudMfaInput('');
                      setError(null);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  />
                </div>
              </details>
            )}

            {tab === 'login' && <PasswordResetPanel />}

            {tab === 'login' && <OwnerPasswordRecoveryPanel defaultEmail={email} />}

            <div className="pt-1 text-center text-xs text-slate-500 dark:text-slate-400">
              {tab === 'register' ? (
                <>
                  Tu as déjà un compte ?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setTab('login');
                      setError(null);
                    }}
                    className="font-bold text-blue-700 hover:underline dark:text-blue-400"
                  >
                    Connecte-toi directement ici
                  </button>
                </>
              ) : (
                <>
                  Pas encore de compte ?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setTab('register');
                      setError(null);
                    }}
                    className="font-bold text-blue-700 hover:underline dark:text-blue-400"
                  >
                    Crée ton compte gratuitement
                  </button>
                </>
              )}
            </div>
          </form>
          )}
        </div>

      </div>
    </div>
  );
};
