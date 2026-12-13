import React from 'react';
import {
  Shield,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  DownloadCloud,
  LogIn,
  ShieldCheck,
  Timer,
  UserPlus,
  Users,
  WifiOff,
} from 'lucide-react';
import { CHAPTERS, COURSES, EXAMS, SUBJECTS, useApp } from '../context/AppContext';
import { InstallAppButton } from '../components/InstallAppButton';
import { APK_FILE, APK_FILE_NAME, formatApkSize } from '../components/ApkDownloadPanel';
import { isInstalledApp } from '../lib/offlineAccess';
import { isAndroid } from '../lib/pwaInstall';
import { BRAND_LOGO } from '../lib/branding';
import { APK_MIRROR_URL, chromeIntentUrl, detectInAppBrowser, inAppBrowserLabel } from '../lib/apkDownload';

export const WelcomeScreen: React.FC = () => {
  const { state, navigate, switchProfile, setShowPlanModal } = useApp();

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50/70 via-slate-50 to-white dark:from-slate-950 dark:via-slate-950 dark:to-slate-900">
      {/* Compact Header */}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-white shadow ring-1 ring-slate-200 dark:bg-slate-100 dark:ring-slate-700">
            <img src={BRAND_LOGO} alt="" className="h-full w-full object-contain p-0.5" />
          </div>
          <div>
            <span className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
              Nova Éducation
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <InstallAppButton variant="compact" className="hidden sm:inline-flex" />
          <button
            type="button"
            onClick={() => setShowPlanModal(true)}
            className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Gratuit & Plus
          </button>
          <button
            type="button"
            onClick={() => navigate('auth')}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            Connexion / Inscription
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6">
        {/* Hero */}
        <section className="grid items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1.5 text-xs font-bold text-blue-800 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-200">
              <WifiOff className="h-3.5 w-3.5" />
              {SUBJECTS.length} matières · {CHAPTERS.length.toLocaleString('fr-FR')} chapitres · {COURSES.length.toLocaleString('fr-FR')} cours & fiches
            </div>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl dark:text-white">
              Prépare tes examens et concours,{' '}
              <span className="text-blue-700 dark:text-blue-400">même sans connexion</span>.
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
              Cours structurés de la 6e au Master, annales corrigées, fiches synthétiques, flashcards SM-2, examens blancs chronométrés et Atelier Méthode Active 4-en-1 — crée ton compte personnel ou connecte-toi à ton compte existant pour démarrer.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => navigate('auth')}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-sm font-bold text-white shadow-md transition hover:bg-blue-800"
              >
                <UserPlus className="h-4 w-4" />
                Créer un nouveau compte
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('auth')}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-800 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <LogIn className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                J’ai déjà un compte — Se connecter
              </button>
            </div>

            {/* v49.0 — Téléchargement de l’application sur mobile */}
            {/* v80.2 — dans l’APK, cette carte invitait à télécharger l’APK déjà installé. */}
            <div
              className={`${isInstalledApp() ? 'hidden' : ''} mt-5 rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50 via-white to-emerald-50 p-4 shadow-sm dark:border-blue-900 dark:from-blue-950/40 dark:via-slate-900 dark:to-emerald-950/30`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Télécharge l’application sur ton téléphone
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Une icône sur l’écran d’accueil, pas de lien à retenir, et tes cours s’ouvrent{' '}
                    <strong>directement depuis l’application</strong>.
                  </p>
                  {isAndroid() && (
                    <div className="mt-1.5 space-y-1">
                      <a
                        href={APK_FILE}
                        download={APK_FILE_NAME}
                        type="application/vnd.android.package-archive"
                        className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-700 underline-offset-2 hover:underline dark:text-emerald-300"
                        data-testid="welcome-apk-link"
                      >
                        Android : télécharger l’APK ({formatApkSize()}) directement
                      </a>
                      <p className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                        <a
                          href="/telecharger"
                          className="font-extrabold text-emerald-700 underline underline-offset-2 dark:text-emerald-300"
                          data-testid="welcome-download-page"
                        >
                          Page de téléchargement (progression et vérification)
                        </a>
                        {' · '}
                        <a
                          href={APK_MIRROR_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-bold text-blue-700 underline underline-offset-2 dark:text-blue-300"
                          data-testid="welcome-apk-mirror"
                        >
                          Autre lien (miroir)
                        </a>
                        {detectInAppBrowser() && (
                          <>
                            {' · '}
                            <a
                              href={
                                chromeIntentUrl(`${typeof window !== 'undefined' ? window.location.origin : ''}${APK_FILE}?apk=1`) ??
                                APK_MIRROR_URL
                              }
                              className="font-bold text-amber-700 underline underline-offset-2 dark:text-amber-300"
                              data-testid="welcome-open-chrome"
                            >
                              Ouvrir dans Chrome ({inAppBrowserLabel(detectInAppBrowser())} bloque l’installation)
                            </a>
                          </>
                        )}
                      </p>
                    </div>
                  )}
                </div>
                <InstallAppButton variant="hero" className="shrink-0 justify-center" />
              </div>
            </div>

            {/* Existing local profiles for shared family devices */}
            {state.profiles.length > 0 && (
              <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <Users className="h-3.5 w-3.5" />
                  Comptes déjà enregistrés sur cet appareil
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {state.profiles.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => switchProfile(p.id)}
                      className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-xs font-bold text-blue-900 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-100"
                    >
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-700 text-[11px] text-white">
                        {p.name.charAt(0).toUpperCase()}
                      </span>
                      <span>Continuer en tant que {p.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Highlight Card */}
          <div className="lg:col-span-5">
            <div className="hc-card rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Parcours d’examens & concours inclus
                </p>
                <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-200">
                  {EXAMS.length} examens
                </span>
              </div>
              <div className="mt-4 max-h-[440px] space-y-2.5 overflow-y-auto pr-1">
                {EXAMS.map((exam) => (
                  <button
                    key={exam.id}
                    type="button"
                    onClick={() => navigate('auth')}
                    className="group flex w-full items-start justify-between gap-3 rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-blue-400 hover:bg-blue-50/40 dark:border-slate-700 dark:hover:border-blue-500 dark:hover:bg-blue-950/30"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: exam.badgeColor }}
                        />
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {exam.shortName}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {exam.category}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                        {exam.description}
                      </p>
                    </div>
                    <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-blue-600" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Core Pillars */}
        <section className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: DownloadCloud,
              title: 'Fonctionne sans connexion',
              desc: `Compte, planning, coach, notes et examens blancs sans réseau. Les cours d’une matière se téléchargent une fois avec la connexion, puis s’ouvrent partout.`,
              tone: 'text-blue-700 bg-blue-50 dark:bg-blue-950/50 dark:text-blue-300',
            },
            {
              icon: Timer,
              title: 'Examens blancs réels',
              desc: 'Chronomètre configurable, alertes à mi-parcours, verrouillage des distractions et corrigé détaillé.',
              tone: 'text-amber-700 bg-amber-50 dark:bg-amber-950/50 dark:text-amber-300',
            },
            {
              icon: BookOpen,
              title: 'Fiches, Flashcards & Méthode Active',
              desc: 'Feynman, Texte à trous, Séquençage, Rédaction /20 et répétition espacée SM-2.',
              tone: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 dark:text-emerald-300',
            },
            {
              icon: ShieldCheck,
              title: 'Compte personnel sécurisé',
              desc: 'Données chiffrées localement et synchronisées sur ton compte — zéro pub, zéro revente.',
              tone: 'text-purple-700 bg-purple-50 dark:bg-purple-950/50 dark:text-purple-300',
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="hc-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${feat.tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                  {feat.title}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{feat.desc}</p>
              </div>
            );
          })}
        </section>

        {/* Bottom Guarantee */}
        <section className="mt-10 flex flex-wrap items-center justify-center gap-6 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-6 py-4 text-xs font-semibold text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Faible consommation de données et de batterie
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Adapté aux zones à couverture limitée
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Accessible : mode sombre, fort contraste, texte réglable & audio
          </span>
        </section>

        {/* v74.0 — transparence : politique accessible avant même de créer un compte */}
        <section className="mt-6 flex flex-col items-center gap-2 text-center">
          <button
            type="button"
            onClick={() => navigate('privacy-policy')}
            data-testid="welcome-privacy-link"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-blue-300 bg-blue-50 px-4 py-2 text-xs font-extrabold text-blue-900 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200"
          >
            <Shield className="h-4 w-4" />
            Politique de confidentialité et cookies
          </button>
          <p className="max-w-xl text-[11px] text-slate-500 dark:text-slate-400">
            Nova Éducation ne collecte que ce qui fait fonctionner ton apprentissage : ton compte, ton
            profil, ta progression et tes notes. Aucune publicité, aucune revente de données.
          </p>
        </section>
      </main>
    </div>
  );
};
