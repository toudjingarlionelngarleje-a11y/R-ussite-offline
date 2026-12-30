import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookMarked,
  BookOpen,
  Bot,
  Brain,
  Calendar,
  Compass,
  Crown,
  Download,
  FileText,
  GraduationCap,
  HardDrive,
  Heart,
  Home,
  Layers,
  LayoutGrid,
  Lock,
  Menu,
  Moon,
  PenTool,
  RefreshCw,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  StickyNote,
  Sun,
  Timer,
  Users,
  Wand2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { BRAND_LOGO } from '../lib/branding';
import { useApp } from '../context/AppContext';
import { FIREWALL_SYSTEMS, SECURITY_SYSTEMS_CATALOG } from '../lib/securityFirewall';
import { daysUntil } from '../lib/planner';
import { ScreenId } from '../types';
import { PlanModal } from './PlanModal';
import { SyncBadge } from './SyncBadge';
import { NotificationBell } from './NotificationCenter';
import { InstallAppButton } from './InstallAppButton';
import { PermissionsDialog } from './PermissionsDialog';
import { MobileDownloadBanner } from './MobileDownloadBanner';
// v66.0 — « Nouvelles données disponibles » : proposition de mise à jour intégrée.
import { AppUpdatePrompt } from './AppUpdatePrompt';
import {
  PERMISSIONS_DIALOG_EVENT,
  hasAskedPermissions,
  markPermissionsAsked,
} from '../lib/permissions';
import { openInstallApp } from '../lib/pwaInstall';
// v80.35 — « Vérifier que les élèves n'ont pas accès aux espaces admin et
// enseignant » : le menu ne propose que ce que le rôle du compte autorise.
import { capabilitiesFor } from '../lib/accessRoles';

interface NavGroup {
  label: string;
  items: { id: ScreenId; label: string; icon: React.FC<{ className?: string }>; badge?: number }[];
}

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    state,
    activeProfile,
    isOwner,
    twoFactorMandatory,
    lockTwoFactorSessionNow,
    screen,
    navigate,
    isOnline,
    syncStatus,
    toggleSimulatedOffline,
    updateAccessibility,
    getMistakeQuestionIds,
    setShowPlanModal,
    switchProfile,
    logout,
    toasts,
    dismissToast,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [permissionsOpen, setPermissionsOpen] = useState(false);
  const [permissionsAutoShown, setPermissionsAutoShown] = useState(false);

  // v50.0 — ouverture depuis le panneau APK ou le bouton « Autorisations ».
  useEffect(() => {
    const handler = () => setPermissionsOpen(true);
    window.addEventListener(PERMISSIONS_DIALOG_EVENT, handler);
    return () => window.removeEventListener(PERMISSIONS_DIALOG_EVENT, handler);
  }, []);

  const isFocusLocked =
    (screen === 'mock-exam' || screen === 'training') &&
    Boolean(state.inProgressSession?.focusLock);

  // v80.35 — « Demander l'autorisation des rappels après la première session. »
  //
  // La fenêtre s'ouvrait 1,8 s après la connexion, donc avant tout usage : on
  // demandait une permission à une personne qui n'avait encore rien fait. Elle
  // attend désormais la **première session terminée**, s'ouvre une seule fois par
  // appareil, et jamais pendant un examen en mode verrouillé.
  const firstSessionDone = state.sessions.length > 0;
  useEffect(() => {
    if (permissionsAutoShown || !activeProfile || hasAskedPermissions()) return;
    if (!firstSessionDone || isFocusLocked) return;
    const timer = window.setTimeout(() => {
      setPermissionsAutoShown(true);
      setPermissionsOpen(true);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [activeProfile, firstSessionDone, isFocusLocked, permissionsAutoShown]);

  const isAuthOrWelcome =
    screen === 'welcome' ||
    screen === 'auth' ||
    screen === 'onboarding-exam' ||
    screen === 'onboarding-goals' ||
    // v62.0 — la page de téléchargement a son propre en-tête et doit rester
    // accessible même sans compte (c’est le premier geste d’un nouvel arrivant).
    screen === 'install-app';

  const mistakeCount = getMistakeQuestionIds().length;
  const pendingCount = state.syncQueue.length;
  const countdown = activeProfile?.examDate ? daysUntil(activeProfile.examDate) : null;

  // v80.35 — ce que ce compte peut ouvrir (le Propriétaire voit tout).
  const access = capabilitiesFor(activeProfile, isOwner);

  // Espaces réservés : n'apparaissent que pour les comptes désignés.
  const staffItems: { id: ScreenId; label: string; icon: React.FC<{ className?: string }> }[] = [];
  if (access.teacherSpace) staffItems.push({ id: 'teacher', label: 'Espace enseignant', icon: PenTool });
  if (access.adminSpace) staffItems.push({ id: 'admin', label: 'Admin & Qualité', icon: ShieldCheck });
  if (access.securityCenter) {
    staffItems.push({
      id: 'security',
      label: 'Centre de sécurité',
      icon: ShieldCheck,
    });
  }

  /*
   * v80.35 — « Supprimer les doublons du menu. »
   *
   * Trois doublons mesurés :
   *   • « Favoris » et « Notes personnelles » ouvraient le même écran (deux
   *     onglets du même écran) → une seule entrée « Favoris & Notes » ;
   *   • « Stockage appareil » et « Synchronisation » ouvraient le même écran
   *     « Stockage & synchronisation » → une seule entrée ;
   *   • « Espace enseignant », « Admin & Qualité » et « Pare-feu & Antivirus »
   *     étaient proposés à tous, alors qu'ils sont réservés au personnel.
   */
  const navGroups: NavGroup[] = [
    {
      label: 'Coach & Révision',
      items: [
        { id: 'dashboard', label: 'Tableau de bord', icon: Home },
        { id: 'diagnostic', label: 'Test de niveau IA', icon: Compass },
        { id: 'coach', label: 'Assistant & Vocal', icon: Bot },
        { id: 'library', label: 'Bibliothèque', icon: BookOpen },
        { id: 'revision-paths', label: 'Parcours guidés', icon: Compass },
        { id: 'annales', label: 'Banque d’annales', icon: FileText },
        { id: 'fiche-viewer', label: 'Fiches synthétiques', icon: BookMarked },
        { id: 'flashcards', label: 'Flashcards (SM-2)', icon: Layers },
      ],
    },
    {
      label: 'Entraînement',
      items: [
        { id: 'training', label: 'Modes d’entraînement', icon: Timer },
        { id: 'active-method', label: 'Méthode Active 4-en-1', icon: Brain },
        { id: 'mock-exam', label: 'Examen blanc & Officiel', icon: GraduationCap },
        { id: 'mistakes', label: 'Révision erreurs', icon: AlertCircle, badge: mistakeCount },
        { id: 'planner', label: 'Programme perso', icon: Calendar },
        { id: 'stats', label: 'Compétences & Stats', icon: BarChart3 },
      ],
    },
    {
      label: 'Personnel & appareil',
      items: [
        { id: 'install-app', label: 'Installer l’app (APK)', icon: Smartphone },
        { id: 'downloads', label: 'Téléchargements', icon: Download },
        { id: 'generator', label: 'Générateur de fiches', icon: Wand2 },
        { id: 'favorites', label: 'Favoris & Notes', icon: Heart },
        { id: 'storage', label: 'Stockage & synchronisation', icon: HardDrive, badge: pendingCount },
        { id: 'privacy', label: 'Confidentialité & Accès', icon: Shield },
        { id: 'privacy-policy', label: 'Politique de confidentialité & cookies', icon: Shield },
        { id: 'premium-payment', label: 'Abonnement Premium', icon: Crown },
      ],
    },
    {
      label: 'Communauté',
      items: [{ id: 'community', label: 'Groupes d’étude', icon: Users }],
    },
    ...(staffItems.length > 0
      ? [{ label: 'Réservé au personnel', items: staffItems }]
      : []),
    ...(isOwner
      ? [
          {
            label: '👑 Espace Propriétaire',
            items: [{ id: 'owner-hub' as ScreenId, label: 'Console Propriétaire', icon: Crown }],
          },
        ]
      : []),
  ];

  const handleNav = (id: ScreenId) => {
    navigate(id);
    setMobileMenuOpen(false);
  };

  if (isAuthOrWelcome) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        {children}
        <ToastOverlay toasts={toasts} onDismiss={dismissToast} />
        <PlanModal />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* v78.2 — lien d’évitement : au clavier, la première tabulation permet de
          sauter l’en-tête et les menus pour aller directement au contenu. */}
      {!isFocusLocked && (
        <a
          href="#contenu-principal"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-xl focus:bg-blue-700 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white focus:shadow-lg"
        >
          Aller au contenu principal
        </a>
      )}
      {/* Top Header Bar */}
      {!isFocusLocked && (
        <header
          data-testid="app-header"
          className="no-print sticky top-0 z-30 w-full max-w-full border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
          <div data-testid="app-header-inner" className="mx-auto flex h-16 w-full max-w-7xl items-center gap-2 px-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                aria-label="Ouvrir le menu de navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => handleNav('dashboard')}
                className="flex min-w-0 items-center gap-2 text-left"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200 dark:bg-slate-100 dark:ring-slate-700">
                  <img src={BRAND_LOGO} alt="" className="h-full w-full object-contain p-0.5" />
                </div>
                <div className="hidden min-w-0 sm:block">
                  <p className="truncate text-sm font-bold leading-tight text-slate-900 dark:text-white">
                    Nova Éducation
                  </p>
                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {activeProfile?.name ?? 'Mode invité'}
                  </p>
                </div>
              </button>
            </div>

            <div data-testid="header-actions" className="ml-auto flex min-w-0 shrink-0 items-center gap-1 sm:gap-2">
              {countdown !== null && (
                <button
                  type="button"
                  onClick={() => handleNav('planner')}
                  className="hidden items-center gap-1 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100 md:inline-flex dark:bg-amber-950/60 dark:text-amber-200 dark:ring-amber-800"
                  title="Jours restants avant l'examen"
                >
                  <Calendar className="h-3.5 w-3.5" />
                  <span>J-{countdown}</span>
                </button>
              )}

              {access.securityCenter && (
              <button
                type="button"
                onClick={() => handleNav('security')}
                className="hidden h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 xl:inline-flex dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                title={`Centre de Sécurité : ${FIREWALL_SYSTEMS.length} pare-feux WAF, Antivirus et ${SECURITY_SYSTEMS_CATALOG.length} systèmes actifs`}
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Bouclier {FIREWALL_SYSTEMS.length} feux</span>
              </button>
              )}

              <span className="hidden md:inline-flex">
                <SyncBadge
                  status={syncStatus}
                  pendingCount={pendingCount}
                  onClick={() => handleNav('sync')}
                  compact
                />
              </span>

              <button
                type="button"
                onClick={toggleSimulatedOffline}
                className={`hidden h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition sm:inline-flex ${
                  !isOnline
                    ? 'border-slate-700 bg-slate-800 text-white dark:border-slate-300 dark:bg-slate-200 dark:text-slate-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
                title="Simuler la coupure Internet pour tester l’application"
              >
                {isOnline ? <Wifi className="h-3.5 w-3.5 text-emerald-600" /> : <WifiOff className="h-3.5 w-3.5" />}
                <span className="hidden xl:inline">
                  {isOnline ? 'Tester sans réseau' : 'Reconnecter'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setPermissionsOpen(true)}
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 sm:inline-flex dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                aria-label="Autorisations de l’application"
                title="Autorisations : notifications, micro, stockage de l’appareil"
                data-testid="permissions-shield-button"
              >
                <ShieldCheck className="h-4 w-4" />
              </button>

              <InstallAppButton />

              <NotificationBell />

              <button
                type="button"
                onClick={() => updateAccessibility({ darkMode: !state.accessibility.darkMode })}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                aria-label="Basculer mode sombre"
                title="Mode sombre / clair"
              >
                {state.accessibility.darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              {twoFactorMandatory && (
                <button
                  type="button"
                  onClick={lockTwoFactorSessionNow}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-300"
                  aria-label="Verrouiller la session 2FA"
                  title="Verrouiller immédiatement mon compte (Double Authentification 2FA)"
                >
                  <Lock className="h-4 w-4" />
                </button>
              )}

              {isOwner ? (
                <button
                  type="button"
                  onClick={() => handleNav('owner-hub')}
                  className="hidden h-9 items-center gap-1 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-3 text-xs font-extrabold text-slate-950 shadow-sm hover:from-amber-300 hover:to-yellow-200 sm:inline-flex"
                  title="Ouvrir la Console Propriétaire (Fondateur)"
                >
                  <Crown className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">Propriétaire</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowPlanModal(true)}
                  className="hidden h-9 items-center gap-1 rounded-xl bg-amber-100 px-2.5 text-xs font-bold text-amber-900 hover:bg-amber-200 sm:inline-flex dark:bg-amber-900/50 dark:text-amber-100"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{activeProfile?.plan === 'premium' ? 'Plus' : 'Gratuit'}</span>
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      {/* Owner Global Announcement Banner */}
      {state.ownerSettings?.announcementEnabled && state.ownerSettings.announcementText && !isFocusLocked && (
        <div
          className={`no-print w-full ${
            state.ownerSettings.announcementTone === 'warning'
              ? 'bg-amber-400 text-slate-950'
              : state.ownerSettings.announcementTone === 'success'
              ? 'bg-emerald-600 text-white'
              : 'bg-blue-700 text-white'
          }`}
          data-testid="announcement-bar"
        >
          <p className="mx-auto max-w-7xl px-3 py-2 text-center text-xs font-bold sm:px-6">
            📢 Annonce officielle : {state.ownerSettings.announcementText}
          </p>
        </div>
      )}

      {/* Maintenance Notice Banner */}
      {state.ownerSettings?.maintenanceMode && !isFocusLocked && (
        <div className="no-print w-full bg-red-600" data-testid="maintenance-bar">
          <p className="mx-auto max-w-7xl px-3 py-1.5 text-center text-xs font-bold text-white sm:px-6">
            ⚠️ Mode maintenance activé par le Propriétaire — tes contenus restent lisibles.
          </p>
        </div>
      )}

      {/* Offline Banner when offline */}
      {!isOnline && !isFocusLocked && (
        <div className="no-print w-full bg-slate-900 dark:bg-slate-200" data-testid="offline-bar">
          <p className="mx-auto flex max-w-7xl items-center justify-center px-3 py-2 text-center text-xs font-medium text-slate-100 sm:px-6 dark:text-slate-900">
            <WifiOff className="mr-1.5 h-3.5 w-3.5 shrink-0" />
            <span>Sans connexion : compte, planning, coach, notes, examens blancs et matières déjà téléchargées fonctionnent. Les cours des matières non téléchargées demandent une connexion, une seule fois.</span>
          </p>
        </div>
      )}

      <div className="mx-auto flex max-w-7xl">
        {/* Desktop Sidebar */}
        {!isFocusLocked && (
          <aside className="no-print hidden w-64 shrink-0 border-r border-slate-200 bg-white/70 px-3 py-5 lg:block dark:border-slate-800 dark:bg-slate-900/40">
            <nav aria-label="Navigation principale" className="space-y-5">
              {navGroups.map((group) => (
                <div key={group.label}>
                  <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    {group.label}
                  </p>
                  <ul className="space-y-0.5">
                    {group.items.map((item) => {
                      const active =
                        screen === item.id ||
                        (item.id === 'library' && (screen === 'subject-detail' || screen === 'chapters' || screen === 'course-reader'));
                      const Icon = item.icon;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => handleNav(item.id)}
                            className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                              active
                                ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/70 dark:text-blue-200'
                                : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 truncate">
                              <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-blue-700 dark:text-blue-300' : 'text-slate-400'}`} />
                              <span className="truncate">{item.label}</span>
                            </span>
                            {item.badge !== undefined && item.badge > 0 && (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900 dark:bg-amber-900 dark:text-amber-100">
                                {item.badge}
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>

            {/* Family / Shared Device Profile Switcher */}
            {state.profiles.length > 0 && (
              <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <Users className="h-3.5 w-3.5" />
                  <span>Appareil partagé ({state.profiles.length})</span>
                </div>
                <select
                  aria-label="Changer de profil utilisateur"
                  value={activeProfile?.id ?? ''}
                  onChange={(e) => {
                    if (e.target.value === '__new__') {
                      handleNav('auth');
                    } else if (e.target.value === '__logout__') {
                      logout();
                    } else {
                      switchProfile(e.target.value);
                    }
                  }}
                  className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {state.profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                  <option value="__new__">+ Ajouter un profil</option>
                  <option value="__logout__">Se déconnecter</option>
                </select>
              </div>
            )}
          </aside>
        )}

        {/* Main Content Area */}
        <main
          id="contenu-principal"
          tabIndex={-1}
          aria-label="Contenu de l’écran"
          className={`min-w-0 flex-1 px-3 py-5 sm:px-6 ${!isFocusLocked ? 'pb-28 lg:pb-10' : 'pb-8'}`}
        >
          {/* v80.35 — « Réduire les bannières d'installation et de mise à jour. »
              Elles ne s'affichent plus sur chaque écran : seulement sur le
              tableau de bord, là où l'élève commence sa journée. */}
          {!isFocusLocked && screen === 'dashboard' && <AppUpdatePrompt />}
          {!isFocusLocked && screen === 'dashboard' && <MobileDownloadBanner />}
          {children}
        </main>
      </div>

      {/* Mobile One-Hand Bottom Navigation */}
      {!isFocusLocked && (
        <nav
          aria-label="Navigation rapide mobile"
          data-testid="bottom-nav"
          className="no-print pointer-events-none fixed inset-x-0 bottom-0 z-30 w-full max-w-full lg:hidden"
        >
          {/* Même grille que la page : px-3 / sm:px-6, largeur max-w-7xl */}
          <div
            data-testid="bottom-nav-inner"
            className="pointer-events-auto mx-auto w-full max-w-7xl px-3 pb-[calc(env(safe-area-inset-bottom,0px)+8px)] sm:px-6"
          >
            <div
              data-testid="bottom-nav-bar"
              className="grid grid-cols-5 overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-lg shadow-slate-900/10 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95"
            >
            {[
              { id: 'dashboard' as ScreenId, label: 'Accueil', icon: Home },
              { id: 'library' as ScreenId, label: 'Cours', icon: BookOpen },
              { id: 'training' as ScreenId, label: 'Quiz', icon: Timer },
              { id: 'planner' as ScreenId, label: 'Planning', icon: Calendar },
            ].map((item) => {
              const active = screen === item.id;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                    active
                      ? 'text-blue-700 dark:text-blue-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400"
            >
              <LayoutGrid className="h-5 w-5" />
              <span>Plus</span>
            </button>
            </div>
          </div>
        </nav>
      )}

      {/* Mobile Full Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Menu complet">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex h-full w-80 max-w-[85vw] flex-col overflow-y-auto bg-white p-4 shadow-2xl dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <div>
                <p className="font-bold text-slate-900 dark:text-white">Nova Éducation</p>
                <p className="text-xs text-slate-500">{activeProfile?.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Fermer le menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-5">
              {navGroups.map((group) => (
                <div key={group.label}>
                  <p className="mb-1 px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {group.label}
                  </p>
                  <div className="space-y-1">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNav(item.id)}
                          className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium ${
                            screen === item.id
                              ? 'bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200'
                              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon className="h-4 w-4" />
                            <span>{item.label}</span>
                          </span>
                          {item.badge !== undefined && item.badge > 0 && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Réglages rapides — uniquement ce qui n'est pas déjà dans le menu :
                « Installer l'app » et « Stockage & synchronisation » y figurent
                une seule fois (v80.35, doublons supprimés). */}
            <div className="mt-6 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Réglages rapides
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setPermissionsOpen(true);
                  }}
                  className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  data-testid="drawer-permissions"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  Autorisations
                </button>
                <button
                  type="button"
                  onClick={toggleSimulatedOffline}
                  className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  data-testid="drawer-offline"
                >
                  {isOnline ? <WifiOff className="h-4 w-4 shrink-0" /> : <Wifi className="h-4 w-4 shrink-0" />}
                  {isOnline ? 'Tester sans réseau' : 'Reconnecter'}
                </button>
                <button
                  type="button"
                  onClick={() => updateAccessibility({ darkMode: !state.accessibility.darkMode })}
                  className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  data-testid="drawer-darkmode"
                >
                  {state.accessibility.darkMode ? <Sun className="h-4 w-4 shrink-0" /> : <Moon className="h-4 w-4 shrink-0" />}
                  {state.accessibility.darkMode ? 'Mode clair' : 'Mode sombre'}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                logout();
              }}
              className="mt-6 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              Changer de profil / Déconnexion
            </button>
          </div>
        </div>
      )}

      <ToastOverlay toasts={toasts} onDismiss={dismissToast} />
      <PlanModal />
      <PermissionsDialog
        open={permissionsOpen}
        onClose={() => {
          markPermissionsAsked();
          setPermissionsOpen(false);
        }}
      />
    </div>
  );
};

const ToastOverlay: React.FC<{
  toasts: { id: string; text: string; tone: 'info' | 'success' | 'warning' | 'error' }[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;
  return (
    <div
      className="no-print fixed bottom-20 right-3 z-50 flex w-full max-w-[calc(100vw-1.5rem)] flex-col gap-2 sm:right-4 sm:max-w-sm lg:bottom-5"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const toneCls =
          t.tone === 'success'
            ? 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100'
            : t.tone === 'warning'
            ? 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100'
            : t.tone === 'error'
            ? 'border-red-300 bg-red-50 text-red-950 dark:border-red-800 dark:bg-red-950 dark:text-red-100'
            : 'border-blue-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';
        return (
          <div
            key={t.id}
            className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium shadow-lg ${toneCls}`}
          >
            <span>{t.text}</span>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              className="opacity-70 hover:opacity-100"
              aria-label="Fermer la notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
