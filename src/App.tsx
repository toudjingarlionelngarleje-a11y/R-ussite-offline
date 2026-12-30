import React, { Suspense, useEffect } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { LoadingScreen } from './components/LoadingScreen';
import { AppProvider, useApp } from './context/AppContext';
// v80.35 — les espaces enseignant, admin et la console Propriétaire ne sont
// plus rendus sans contrôle : le routeur vérifie le rôle du compte.
import { StaffGate } from './components/StaffGate';
import { canOpenScreen, ROLE_GATED_SCREENS } from './lib/accessRoles';

// v57.0 — écrans chargés à la demande : l’ouverture ne télécharge plus tout le catalogue.
const lazyScreen = (loader: () => Promise<any>, name: string) =>
  React.lazy(() => loader().then((mod) => ({ default: mod[name] })));

const ActiveMethodScreen = lazyScreen(() => import('./screens/ActiveMethodScreen'), 'ActiveMethodScreen');
const AdminLockScreen = lazyScreen(() => import('./screens/AdminLockScreen'), 'AdminLockScreen');
const AnnalesScreen = lazyScreen(() => import('./screens/AnnalesScreen'), 'AnnalesScreen');
const CoachScreen = lazyScreen(() => import('./screens/CoachScreen'), 'CoachScreen');
const CommunityAdminScreen = lazyScreen(() => import('./screens/CommunityAdminScreen'), 'CommunityAdminScreen');
const CorrectionScreen = lazyScreen(() => import('./screens/CorrectionScreen'), 'CorrectionScreen');
const CourseReaderScreen = lazyScreen(() => import('./screens/CourseReaderScreen'), 'CourseReaderScreen');
const DashboardScreen = lazyScreen(() => import('./screens/DashboardScreen'), 'DashboardScreen');
const DiagnosticScreen = lazyScreen(() => import('./screens/DiagnosticScreen'), 'DiagnosticScreen');
const DownloadsScreen = lazyScreen(() => import('./screens/DownloadsScreen'), 'DownloadsScreen');
// v62.0 — page de téléchargement intégrée au site (accessible sans compte).
const InstallAppScreen = lazyScreen(() => import('./screens/InstallAppScreen'), 'InstallAppScreen');
const FavoritesNotesScreen = lazyScreen(() => import('./screens/FavoritesNotesScreen'), 'FavoritesNotesScreen');
const FicheViewerScreen = lazyScreen(() => import('./screens/FicheViewerScreen'), 'FicheViewerScreen');
const FlashcardsScreen = lazyScreen(() => import('./screens/FlashcardsScreen'), 'FlashcardsScreen');
const GeneratorScreen = lazyScreen(() => import('./screens/GeneratorScreen'), 'GeneratorScreen');
const LibraryScreen = lazyScreen(() => import('./screens/LibraryScreen'), 'LibraryScreen');
const MistakesScreen = lazyScreen(() => import('./screens/MistakesScreen'), 'MistakesScreen');
const OnboardingScreen = lazyScreen(() => import('./screens/OnboardingScreen'), 'OnboardingScreen');
const OwnerHubScreen = lazyScreen(() => import('./screens/OwnerHubScreen'), 'OwnerHubScreen');
const PlannerScreen = lazyScreen(() => import('./screens/PlannerScreen'), 'PlannerScreen');
const PracticeScreen = lazyScreen(() => import('./screens/PracticeScreen'), 'PracticeScreen');
const PremiumPaymentScreen = lazyScreen(() => import('./screens/PremiumPaymentScreen'), 'PremiumPaymentScreen');
const PrivacySettingsScreen = lazyScreen(() => import('./screens/PrivacySettingsScreen'), 'PrivacySettingsScreen');
// v74.0 — politique de confidentialité et de cookies, accessible sans compte.
const PrivacyPolicyScreen = lazyScreen(() => import('./screens/PrivacyPolicyScreen'), 'PrivacyPolicyScreen');
const RevisionPathsScreen = lazyScreen(() => import('./screens/RevisionPathsScreen'), 'RevisionPathsScreen');
const SecurityCenterScreen = lazyScreen(() => import('./screens/SecurityCenterScreen'), 'SecurityCenterScreen');
const StatsScreen = lazyScreen(() => import('./screens/StatsScreen'), 'StatsScreen');
const StorageSyncScreen = lazyScreen(() => import('./screens/StorageSyncScreen'), 'StorageSyncScreen');
const TeacherScreen = lazyScreen(() => import('./screens/TeacherScreen'), 'TeacherScreen');
const TwoFactorGateScreen = lazyScreen(() => import('./screens/TwoFactorGateScreen'), 'TwoFactorGateScreen');
import { CookieConsentBanner } from './components/CookieConsentBanner';
import { AuthScreen } from './screens/AuthScreen';
import { WelcomeScreen } from './screens/WelcomeScreen';

/**
 * v74.1 — adresses publiques de la politique : `/confidentialite`, `/privacy`,
 * `/politique-de-confidentialite`. La page s’ouvre directement, sans compte,
 * pour être partageable (magasins d’applications, liens de conformité).
 */
const POLICY_PATHS = ['/confidentialite', '/privacy', '/privacy-policy', '/politique-de-confidentialite'];
const policyPathRequested = (): boolean => {
  try {
    const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    return POLICY_PATHS.includes(path);
  } catch {
    return false;
  }
};

const ScreenRouter: React.FC = () => {
  const { screen, hydrated, requiresTwoFactorGate, activeProfile, isOwner, adminLockdownUntil, navigate } = useApp();

  useEffect(() => {
    if (hydrated && policyPathRequested()) navigate('privacy-policy');
  }, [hydrated, navigate]);

  if (!hydrated) {
    return (
      <LoadingScreen
        message="Chargement de ton espace…"
        hint="Tes cours et tes progrès sont déjà dans l’appareil : rien n’est téléchargé."
      />
    );
  }

  // Garde anti-escalade « Admin__ » : blocage TOTAL de l'application (priorité absolue).
  if (adminLockdownUntil) {
    return <AdminLockScreen />;
  }

  // v74.0 — la demande de consentement accompagne toutes les pages, y compris
  // l’accueil et l’inscription : aucune collecte non nécessaire avant le choix.
  const withConsentBanner = (content: React.ReactNode) => (
    <>
      {content}
      <CookieConsentBanner />
    </>
  );

  // Hard Auth Gate: visitors without an active real account must sign in or register (no demo bypass)
  if (!activeProfile && screen !== 'welcome' && screen !== 'auth' && screen !== 'install-app' && screen !== 'privacy-policy') {
    return withConsentBanner(
      <Layout>
        <ErrorBoundary screenName="auth" resetKey="auth">
          <AuthScreen />
        </ErrorBoundary>
      </Layout>
    );
  }

  // Hard 2FA Security Gate: blocks all screens until the second factor is verified
  if (requiresTwoFactorGate) {
    return withConsentBanner(<TwoFactorGateScreen />);
  }

  // v80.35 — un écran réservé (enseignant, admin, sécurité, console Propriétaire)
  // n’est rendu que si le rôle du compte l’autorise. Le refus est une carte
  // explicative : aucune erreur, aucune donnée touchée.
  const roleBlocked =
    ROLE_GATED_SCREENS.includes(screen) && !canOpenScreen(screen, activeProfile, isOwner);

  const renderScreen = () => {
    if (roleBlocked) return <StaffGate screen={screen} />;
    switch (screen) {
      case 'welcome':
        return <WelcomeScreen />;
      case 'auth':
        return <AuthScreen />;
      case 'onboarding-exam':
      case 'onboarding-goals':
        return <OnboardingScreen />;
      case 'dashboard':
        return <DashboardScreen />;
      case 'diagnostic':
        return <DiagnosticScreen />;
      case 'coach':
        return <CoachScreen />;
      case 'generator':
        return <GeneratorScreen />;
      case 'library':
      case 'subject-detail':
      case 'chapters':
        return <LibraryScreen />;
      case 'revision-paths':
        return <RevisionPathsScreen />;
      case 'annales':
        return <AnnalesScreen />;
      case 'downloads':
        return <DownloadsScreen />;
      case 'install-app':
        return <InstallAppScreen />;
      case 'course-reader':
        return <CourseReaderScreen />;
      case 'fiche-viewer':
        return <FicheViewerScreen />;
      case 'flashcards':
        return <FlashcardsScreen />;
      case 'training':
      case 'mock-exam':
        return <PracticeScreen />;
      case 'active-method':
        return <ActiveMethodScreen />;
      case 'correction':
        return <CorrectionScreen />;
      case 'mistakes':
        return <MistakesScreen />;
      case 'planner':
        return <PlannerScreen />;
      case 'stats':
        return <StatsScreen />;
      case 'favorites':
      case 'notes':
        return <FavoritesNotesScreen />;
      case 'storage':
      case 'sync':
        return <StorageSyncScreen />;
      case 'community':
      case 'admin':
        return <CommunityAdminScreen />;
      case 'teacher':
        return <TeacherScreen />;
      case 'owner-hub':
        return <OwnerHubScreen />;
      case 'security':
        return <SecurityCenterScreen />;
      case 'privacy':
        return <PrivacySettingsScreen />;
      case 'privacy-policy':
        return <PrivacyPolicyScreen />;
      case 'premium-payment':
        return <PremiumPaymentScreen />;
      default:
        return <DashboardScreen />;
    }
  };

  // v78.1 — une erreur dans un écran ne casse plus toute l’application :
  // la barrière affiche un écran de secours et l’élève peut continuer.
  return withConsentBanner(
    <Layout>
      <ErrorBoundary screenName={screen} resetKey={screen}>
        {renderScreen()}
      </ErrorBoundary>
    </Layout>
  );
};

const ScreenFallback: React.FC = () => <LoadingScreen />;

export const App: React.FC = () => (
  // Barrière racine : même une erreur du fournisseur d’état laisse une porte de sortie.
  <ErrorBoundary root screenName="application">
    <AppProvider>
      <Suspense fallback={<ScreenFallback />}>
        <ScreenRouter />
      </Suspense>
    </AppProvider>
  </ErrorBoundary>
);

export default App;
