import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ANNALES,
  CHAPTERS,
  CLASS_LEVELS,
  COURSES,
  EXAMS,
  FICHES,
  FLASHCARDS,
  QUESTIONS,
  SCHOOL_CYCLES,
  SELECTABLE_CLASS_LEVELS,
  PREMIERE_STREAM_LEVELS,
  SUBJECTS,
  chapterMatchesLevel,
  expandPremiereStreamLevels,
  formatClassRange,
  ensureLyceeCompanions,
  getClassLevelMeta,
  lyceeCompanionsReady,
  mapStudyLevelToClassId,
} from '../data';
import { COACH_KNOWLEDGE_STATS } from '../data/coachKnowledge';
import { markAppReady, markSlowBoot } from '../lib/bootSplash';
import { buildUserDataExport, buildUserDataExportFileName } from '../lib/userDataExport';
import { generateAdaptiveStudyPlan, formatIsoDate } from '../lib/planner';
import { computeNextFlashcardReview } from '../lib/sm2';
import {
  clearAllPersistedData,
  exportJsonDownload,
  hashPassword,
  loadPersistedState,
  savePersistedState,
  verifyPasswordHash,
} from '../lib/storage';
import {
  checkRateLimit,
  createInitialSecurityState,
  DEFAULT_SECURITY_CONFIG,
  evaluatePasswordStrength,
  hashPasswordPBKDF2,
  inspectCurrentUrl,
  inspectTextInput,
  runFullSecurityScan,
  startDomTamperingGuard,
} from '../lib/securityFirewall';
import {
  applyOwnerEntitlements,
  DEFAULT_OWNER_SETTINGS,
  isOwnerEmail,
  isOwnerProfile,
} from '../lib/owner';
import {
  addBannedIdentity,
  adminLockRemainingMs,
  AdminCommandHit,
  ADMIN_REHABILITATION_MS,
  computeAdminLockdown,
  detectAdminCommand,
  formatAdminDuration,
  isIdentityBanned,
  normalizeIdentityKey,
  previewAdminCommand,
} from '../lib/adminGuard';
import {
  activateLegacyCloudAccountPassword,
  buildPortableCloudSnapshot,
  checkCloudEmailExists,
  fetchCloudAccountBundleByEmail,
  fetchProfileMfaFromCloud,
  getSupabaseUrl,
  isSupabaseConfigured,
  lookupCloudAccountByEmail,
  type CloudAccountLookup,
  PortableCloudAccountData,
  publishOwnerCloudQuestion,
  registerProfileToCloudWithRetry,
  saveOwnerGlobalSettingsToCloud,
  syncStateWithSupabase,
  syncTwoFactorConfigToCloud,
  archiveAccountToCloud,
  upsertProfileToCloud,
  verifyArchiveInCloud,
  verifyProfileInCloud,
} from '../lib/supabaseSync';
// v80.17 — session Cloud : mémorisation en mémoire pour la rouvrir depuis l’écran des comptes.
import { forgetCloudLogin, rememberCloudLogin } from '../lib/cloudSessionRepair';
// v80.34 — le plan du Cloud fait foi : Premium offert par le Propriétaire, paiement validé.
import { applyAdoptedPlan, planChangeAnnouncement } from '../lib/planMerge';
// v80.35 — ouverture / fermeture d'un espace réservé, décidée par le Propriétaire.
import { accessChangeAnnouncement, capabilitiesFor } from '../lib/accessRoles';
// v80.18 — messages de synchronisation : calmes, jamais techniques, jamais répétés.
import {
  canAttemptSync,
  classifySyncFailure,
  isNetworkFailure,
  nextSyncDelayMs,
  safeSyncMessage,
  safeToastText,
  SYNC_OFFLINE_MESSAGE,
  syncOutcomeMessage,
  toastDedupeKey,
  type SyncTrigger,
} from '../lib/syncFeedback';
// v75.0 — l’identité Cloud est vérifiée par le serveur (GoTrue + PBKDF2 en base).
import {
  createCloudAccount,
  currentCloudSession,
  establishCloudSession,
  looksLikeCloudAccountData,
  profileFromServerRow,
  updateCloudPassword,
  type CloudSessionResult,
} from '../lib/cloudAuth';
import {
  countPendingRegistrations,
  forgetRegistration,
  isUnrecoverableRegistrationError,
  listPendingRegistrations,
  noteRegistrationAttempt,
  rememberRegistration,
} from '../lib/registrationResume';
import { evaluateLockout, nextLockoutUntil } from '../lib/loginLockout';
// v80.21 — mot de passe Cloud du propriétaire (session ouverte + clé de secours).
import { ownerPasswordFailureMessage, setOwnerCloudPassword } from '../lib/ownerPassword';
import { APP_VERSION } from '../lib/appVersion';
import { ADMIN_BAN_DURATION_MINUTES, adminBanRemainingMs } from '../lib/adminGuard';
import { reportCloudIncident } from '../lib/cloudReports';
import { describeCoverage, ensureCloudAccountCoverage } from '../lib/cloudCoverage';
import {
  LIMITS,
  displayNameSchema,
  emailSchema,
  loginPasswordSchema,
  noteTextSchema,
  registrationInputSchema,
  sanitizeText,
  validate,
} from '../lib/validation';
import { hasPremiumAccess } from '../lib/premiumAccess';
import { isOfflineAccountEmail } from '../lib/offlineAccess';
import { hasValidConsent, readConsent, writeConsent } from '../lib/consent';
import { AUTO_BACKUP_DELAY_MS, computeAccountSignatures, computeBackupTrigger } from '../lib/cloudBackup';
// v77.0 — réinsertion et sauvegarde Cloud de TOUS les anciens comptes.
import {
  collectLocalAccountSources,
  describeAccountRestoreResult,
  normalizeRestoredProfile,
  executeAccountRestore,
  mergeRestorableProfiles,
  planAccountRestore,
  type AccountRestorePlan,
  type AccountRestoreResult,
  type RestorableAccount,
} from '../lib/accountRestore';
// v79.8 — archivage Cloud des comptes que la réinsertion écartait (appareil,
// adresse incomplète, fiche sans identifiant) : conservés, jamais reconnectés.
import {
  ARCHIVE_QUEUE_KEY,
  buildAccountArchives,
  describeArchiveReport,
  type ArchiveCandidate,
  type ArchiveReport,
} from '../lib/accountArchive';
// v63.0 — Cloud joignable depuis l’application installée (APK / PWA), sans le
// blocage historique « isLocalBundle » qui rendait la récupération impossible.
import { cloudAccessBlockedMessage, readCloudAccess, type CloudAccess } from '../lib/cloudAccess';
import {
  buildPaymentOrderId,
  extendPremiumUntil,
  getPremiumPlan,
  isPremiumExpired,
  latestOrderForProfile,
  normalizePhoneNumber,
  PaymentOrderDraft,
  validatePaymentDraft,
} from '../lib/payments';
import {
  fetchPaymentOrdersFromCloud,
  grantPremiumInCloud,
  mergePaymentOrders,
  savePaymentOrderToCloud,
  updatePaymentOrderInCloud,
} from '../lib/paymentCloud';
import {
  applyCanonicalIds,
  buildCloudAccountReport,
  CloudAccountEntry,
  CloudAccountReport,
  markAccountAttempt,
  markAccountFailure,
  markAccountSaved,
  isProvisionedOnly,
  markAccountProvisioned,
  markTursoAttempt,
  markTursoFailure,
  markTursoSaved,
  readCloudAccountLedger,
  selectAccountsToMirrorToTurso,
  selectAccountsToSave,
  upsertProfilesIntoLedger,
  writeCloudAccountLedger,
} from '../lib/cloudAccountLedger';
import {
  describeTursoMirrorError,
  isMirrorableProfile,
  mirrorProfilesToTurso,
  profileTursoSignature,
} from '../lib/tursoAccounts';
// v80.29 — écrire dans Supabase une fiche de compte créée hors ligne.
import {
  describeProvisionError,
  isProvisionableProfile,
  provisionLocalProfile,
} from '../lib/cloudProvision';
import {
  completeGoogleOAuth,
  effectiveAutoLockMinutes,
  fetchGoogleProviderStatus,
  googlePasswordMarker,
  isGoogleAccountProfile,
  parseAuthCallback,
  readKeepSignedInPreference,
  signOutGoogleSession,
  startGoogleOAuth,
  writeKeepSignedInPreference,
  type GoogleIdentity,
  type GoogleProviderStatus,
} from '../lib/googleAuth';
import {
  clearTwoFactorSessionVerification,
  generateRecoveryCodes,
  hashRecoveryCodes,
  hashTwoFactorPin,
  isTwoFactorConfigured,
  isTwoFactorMandatoryForProfile,
  isTwoFactorSessionVerified,
  markTwoFactorSessionVerified,
  registerDeviceLockCredential,
  verifyAndConsumeRecoveryCode,
  verifyDeviceLockAssertion,
  verifyTwoFactorPin,
} from '../lib/twoFactor';
import {
  AccessibilitySettings,
  AppNotification,
  AppState,
  DiagnosticResult,
  DownloadedItem,
  ErrorReport,
  Fiche,
  Flashcard,
  HighlightItem,
  InProgressSession,
  MasteryLevel,
  OwnerGlobalSettings,
  PaymentOrder,
  PersonalNote,
  PrivacySettings,
  Question,
  RevisionPathMode,
  ScreenId,
  SecurityConfig,
  SecurityEvent,
  SecurityScanReport,
  SessionRecord,
  StudyGroup,
  StudyPlanItem,
  SyncStatus,
  TeacherDraft,
  TrainingMode,
  TwoFactorConfig,
  TwoFactorMethod,
  QuizLauncherMemory,
  UserCategory,
  UserProfile,
} from '../types';
import {
  buildOwnerPaymentNotifications,
  buildOwnerSignupNotifications,
  buildStreakNotifications,
  clearFor as clearNotificationsFor,
  markAllRead as markAllReadFor,
  markRead as markReadIn,
  mergeNotifications,
  unreadCount as countUnread,
  visibleNotifications as filterVisible,
} from '../lib/notifications';

export interface PracticeLaunchConfig {
  mode: TrainingMode;
  title: string;
  questionIds: string[];
  annaleId?: string;
  subjectId?: string;
  durationMinutes?: number;
  timerMode?: 'countdown' | 'progressive';
  allowBackNavigation?: boolean;
  focusLock?: boolean;
  immediateFeedback?: boolean;
  penaltyPerWrong?: number;
  officialSimulation?: boolean;
}

/** v34.0 — branchement d’un parcours guidé sur le programme personnalisé. */
export interface RevisionScheduleDayInput {
  index: number;
  date: string;
  dayLabel: string;
  title: string;
  minutes: number;
  stepIds: string[];
}

export interface RevisionScheduleInput {
  pathId: string;
  pathMode: RevisionPathMode;
  subjectId?: string;
  days: RevisionScheduleDayInput[];
}

const DEFAULT_ACCESSIBILITY: AccessibilitySettings = {
  darkMode: false,
  highContrast: false,
  fontSize: 'md',
  reducedMotion: false,
  audioRate: 1.0,
  wifiOnlyDownloads: true,
  localReminders: true,
  batterySaver: false,
};

const DEFAULT_PRIVACY: PrivacySettings = {
  analyticsConsent: false,
  aiAssistanceConsent: false,
  localEncryptionEnabled: true,
  syncMultiDevice: true,
  acceptedPolicyDate: '2026-11-22',
};

function isLegacyDemoProfile(profile: UserProfile): boolean {
  return (
    profile.id === 'profile-demo-amina' ||
    profile.id === 'profile-demo-moussa-enam' ||
    profile.passwordHash === 'demo_hashed_local' ||
    profile.email === 'amina.mahamat@exemple.td' ||
    profile.email === 'moussa.enam@exemple.td'
  );
}

function createCleanBaseState(): AppState {
  return {
    profiles: [],
    activeProfileId: null,
    lastQuizConfig: null,
    downloadedItems: {},
    sessions: [],
    inProgressSession: null,
    flashcardProgress: {},
    favorites: {
      annales: [],
      fiches: [],
      courses: [],
      questions: [],
    },
    notes: [],
    highlights: [],
    completedCourseIds: [],
    revisionPathProgress: {},
    studyPlan: [],
    errorReports: [],
    syncQueue: [],
    lastSyncAt: null,
    simulatedOffline: false,
    simulateSyncError: false,
    dailyChallengeCompletedDate: null,
    streakDays: 0,
    teacherDrafts: [],
    customQuestions: [],
    customFiches: [],
    customFlashcards: [],
    diagnosticResult: null,
    fatigueLevel: 'normal',
    planMode: 'standard',
    studyGroups: [
      {
        id: 'grp-bac-2026',
        name: 'Entraide Bac Scientifique & Littéraire',
        examId: 'bac-scientifique',
        inviteCode: 'BAC-2026',
        membersCount: 18,
        description: 'Partage de fiches vérifiées, entraide sur les exercices de Maths, Physique et Français.',
        moderated: true,
        minorSafe: true,
        sharedFicheIds: ['fiche-maths-second-degre', 'fiche-fr-figures'],
        messages: [
          {
            id: 'msg-1',
            author: 'Prof. Ngarleje (Modérateur)',
            role: 'enseignant',
            text: 'Bienvenue dans le groupe privé ! Pensez à relire la fiche Second Degré avant de tenter l’annale 2024.',
            createdAt: new Date(Date.now() - 86400000).toISOString(),
          },
          {
            id: 'msg-2',
            author: 'Fatima K.',
            role: 'eleve',
            text: 'Astuce qui m’a aidée : vérifier S = -b/a et P = c/a prend 10 secondes et évite les erreurs de signe !',
            createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
          },
        ],
      },
      {
        id: 'grp-enam-2026',
        name: 'Prépa Concours ENAM & Fonction Publique',
        examId: 'concours-admin',
        inviteCode: 'ENAM-PRO',
        membersCount: 12,
        description: 'Groupe de révision Droit constitutionnel, Économie publique, Histoire contemporaine et Culture générale.',
        moderated: true,
        minorSafe: true,
        sharedFicheIds: ['fiche-droit-pouvoirs', 'fiche-hg-decolonisation'],
        messages: [
          {
            id: 'msg-3',
            author: 'Moussa Oumar',
            role: 'eleve',
            text: 'Je viens de télécharger le sujet ENAM 2024 sur mon téléphone pour le traiter ce soir dans les transports.',
            createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
          },
        ],
      },
      {
        id: 'grp-sante-2026',
        name: 'Prépa Santé, Médecine & Paramédical (IDE / ENASS)',
        examId: 'concours-paramedical',
        inviteCode: 'SANTE-26',
        membersCount: 16,
        description: 'Révisions Anatomie-Physiologie, Santé Publique (R₀, hygiène OMS) et Pharmacologie (calcul de doses).',
        moderated: true,
        minorSafe: true,
        sharedFicheIds: ['fiche-anat-cardio', 'fiche-sp-epidemio', 'fiche-pharm-adme'],
        messages: [
          {
            id: 'msg-4',
            author: 'Dr. Amina Mahamat (Modératrice)',
            role: 'enseignant',
            text: 'Rappel concours IDE/Médecine : entraînez-vous chaque jour sur 3 calculs de posologie pédiatrique et sur la règle des 5 demi-vies.',
            createdAt: new Date(Date.now() - 3600000 * 14).toISOString(),
          },
        ],
      },
      {
        id: 'grp-ohada-finances-2026',
        name: 'Collectif Droit OHADA, Finances Publiques & Diplomatie',
        examId: 'concours-magistrature',
        inviteCode: 'OHADA-26',
        membersCount: 14,
        description: 'Entraide Magistrature, BEAC/BCEAO, Impôts/Trésor et Affaires Étrangères (OHADA, TVA, ONU/UA/CBLT).',
        moderated: true,
        minorSafe: true,
        sharedFicheIds: ['fiche-ohada-societes', 'fiche-fp-budget', 'fiche-ri-onu'],
        messages: [
          {
            id: 'msg-5',
            author: 'Me Idriss D. (Modérateur)',
            role: 'enseignant',
            text: 'Pensez à maîtriser l’article 10 du Traité OHADA et le circuit ELOP des dépenses publiques : ils tombent presque à chaque session !',
            createdAt: new Date(Date.now() - 3600000 * 8).toISOString(),
          },
        ],
      },
      {
        id: 'grp-tech-green-2026',
        name: 'Club Ingénieurs, Énergie Solaire, Data/IA & Agro',
        examId: 'concours-energie-btp',
        inviteCode: 'SOLAR-IA',
        membersCount: 11,
        description: 'Dimensionnement photovoltaïque, Machine Learning/RAG, agroécologie sahélienne et Supply Chain (Incoterms 2020).',
        moderated: true,
        minorSafe: true,
        sharedFicheIds: ['fiche-enr-solaire', 'fiche-ia-ml', 'fiche-agro-sols'],
        messages: [
          {
            id: 'msg-6',
            author: 'Ing. Rodrigue T.',
            role: 'enseignant',
            text: 'Astuce solaire PV : n’oubliez jamais le facteur de rendement global k ≈ 0,70 et la profondeur de décharge batterie dans vos calculs !',
            createdAt: new Date(Date.now() - 3600000 * 4).toISOString(),
          },
        ],
      },
      {
        id: 'grp-telecoms-btp-2026',
        name: 'Club Télécoms (OSI / Fibre 5G) & Génie Civil BTP',
        examId: 'concours-telecoms',
        inviteCode: 'NET-BTP',
        membersCount: 15,
        description: 'Sous-réseaux IPv4/CIDR, fibre optique, RDM (poutres en flexion PL/4), topographie et sécurité chantier.',
        moderated: true,
        minorSafe: true,
        sharedFicheIds: ['fiche-net-osi', 'fiche-gc-rdm', 'fiche-gc-topo'],
        messages: [
          {
            id: 'msg-7',
            author: 'Ing. Haroun B. (Modérateur)',
            role: 'enseignant',
            text: 'Pour ne jamais rater un calcul CIDR `/n`, retenez la formule 2^(32−n) − 2 et vérifiez toujours les adresses réseau et broadcast !',
            createdAt: new Date(Date.now() - 3600000 * 3).toISOString(),
          },
        ],
      },
      {
        id: 'grp-medias-nutri-redac-2026',
        name: 'Prépa Journalisme, Nutrition (MUAC/HACCP) & Rédaction Admin.',
        examId: 'concours-journalisme',
        inviteCode: 'REDAC-26',
        membersCount: 13,
        description: 'Note de synthèse, oral STAR, pyramide inversée 5W, dépistage nutritionnel et valorisation du patrimoine UNESCO.',
        moderated: true,
        minorSafe: true,
        sharedFicheIds: ['fiche-red-note', 'fiche-jour-redac', 'fiche-nut-haccp'],
        messages: [
          {
            id: 'msg-8',
            author: 'Clarisse N. (Modératrice)',
            role: 'enseignant',
            text: 'Règle d’or de la note de synthèse ENAM : 100 % issue des documents du dossier, plan clair en 2 parties, zéro avis personnel !',
            createdAt: new Date(Date.now() - 3600000 * 1).toISOString(),
          },
        ],
      },
      {
        id: 'grp-asecna-mines-2026',
        name: 'Prépa ASECNA / EAMAC, Mines-Pétrole & Géosciences',
        examId: 'concours-aeronautique',
        inviteCode: 'AERO-26',
        membersCount: 14,
        description: 'Mécanique du vol, météo ISA/QNH/CB, systèmes pétroliers, loi de Darcy et nappes aquifères.',
        moderated: true,
        minorSafe: true,
        sharedFicheIds: ['fiche-aero-vol', 'fiche-aero-meteo', 'fiche-geo-petrole'],
        messages: [
          {
            id: 'msg-9',
            author: 'Cmdt. Saleh M. (Modérateur)',
            role: 'enseignant',
            text: 'Pour le concours EAMAC/ASECNA, automatisez de tête 1 kt = 1,852 km/h et le gradient ISA −6,5 °C par 1 000 m !',
            createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
          },
        ],
      },
      {
        id: 'grp-vet-fintech-ethique-2026',
        name: 'Collectif Vétérinaire One Health, FinTech & Marchés Publics',
        examId: 'certif-fintech-microfinance',
        inviteCode: 'FIN-ETH',
        membersCount: 12,
        description: 'EISMV/élevage sahélien, Mobile Money (cantonnement, PAR 30, KYC), psychologie cognitive et déontologie publique.',
        moderated: true,
        minorSafe: true,
        sharedFicheIds: ['fiche-fin-mobile', 'fiche-vet-zoonoses', 'fiche-eth-marches'],
        messages: [
          {
            id: 'msg-10',
            author: 'Dr. Nadège K. (Modératrice)',
            role: 'enseignant',
            text: 'N’oubliez pas : en microfinance, le PAR 30 porte sur tout le capital restant dû des prêts en retard > 30 jours, pas uniquement la mensualité impayée.',
            createdAt: new Date(Date.now() - 1800000).toISOString(),
          },
        ],
      },
      {
        id: 'grp-sig-maritime-dnum-2026',
        name: 'Prépa Urbanisme-SIG, Transit Maritime & Droit Numérique',
        examId: 'concours-transit-maritime',
        inviteCode: 'SIG-MAR',
        membersCount: 15,
        description: 'Échelles & couches QGIS, Incoterms 2020 (FOB/CIF/DDP), connaissement B/L, RGPD/Malabo et gouvernance IA.',
        moderated: true,
        minorSafe: true,
        sharedFicheIds: ['fiche-sig-carto', 'fiche-mar-incoterms', 'fiche-dnum-rgpd'],
        messages: [
          {
            id: 'msg-11',
            author: 'M. Ibrahim T. (Modérateur)',
            role: 'enseignant',
            text: 'Rappel concours Douane/Transit : en CIF, le vendeur paie le fret et l’assurance jusqu’au port de destination, mais le risque passe à l’acheteur dès la mise à bord au port de départ !',
            createdAt: new Date(Date.now() - 2400000).toISOString(),
          },
        ],
      },
      {
        id: 'grp-sagesfemmes-bio-crises-2026',
        name: 'Collectif Sages-Femmes INFAS, Chimie Organique & Humanitaire',
        examId: 'concours-sante-maternelle',
        inviteCode: 'MAT-BIO',
        membersCount: 16,
        description: 'CPN & pré-éclampsie, score d’Apgar, calendrier PEV, fonctions chimiques, biochimie et standards humanitaires Sphère.',
        moderated: true,
        minorSafe: true,
        sharedFicheIds: ['fiche-obs-cpn', 'fiche-obs-neonat', 'fiche-chim-fonctions', 'fiche-cris-sphere'],
        messages: [
          {
            id: 'msg-12',
            author: 'Mme Aïssata B. (Modératrice)',
            role: 'enseignant',
            text: 'Astuce mémo INFAS/ENASS : Score d’Apgar évalué à 1 min et 5 min (≥ 7 normal), allaitement exclusif 6 mois sans eau, et norme Sphère ≥ 15 L d’eau/pers/jour.',
            createdAt: new Date(Date.now() - 1200000).toISOString(),
          },
        ],
      },
    ],
    accessibility: DEFAULT_ACCESSIBILITY,
    privacy: DEFAULT_PRIVACY,
    security: createInitialSecurityState(),
    ownerSettings: DEFAULT_OWNER_SETTINGS,
    paymentOrders: [],
    notifications: [],
  };
}

function createEmptyInitialState(): AppState {
  return createCleanBaseState();
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

export interface LegacyCloudAccountPreview {
  id: string;
  name: string;
  email: string;
  isOwner: boolean;
  role: UserProfile['role'];
  hasMfaPin: boolean;
  hasRecoveryCodes: boolean;
  sessionsCount: number;
  notesCount: number;
  streakDays: number;
}

export interface LoginAccountResult {
  ok: boolean;
  error?: string;
  requiresCloudActivation?: boolean;
  legacyAccount?: LegacyCloudAccountPreview;
  /** v63.0 — le Cloud a-t-il réellement été interrogé pour cette tentative ? */
  cloudChecked?: boolean;
  /** v63.0 — un compte existe-t-il dans le Cloud avec cet e-mail ? */
  cloudAccountExists?: boolean;
  /**
   * v80.7 — le serveur n’a pas répondu : ce n’est **pas** un refus du mot de
   * passe, et aucun échec n’a été compté.
   */
  networkIssue?: boolean;
}

function mergeRevisionProgress(
  local: Record<string, string[]> | undefined,
  cloud: Record<string, string[]> | undefined
): Record<string, string[]> {
  const merged: Record<string, string[]> = {};
  for (const [pathId, steps] of Object.entries(local ?? {})) {
    if (Array.isArray(steps)) merged[pathId] = [...steps];
  }
  for (const [pathId, steps] of Object.entries(cloud ?? {})) {
    if (!Array.isArray(steps)) continue;
    merged[pathId] = Array.from(new Set([...(merged[pathId] ?? []), ...steps]));
  }
  return merged;
}

function mergeCloudDataIntoState(
  prev: AppState,
  cloudData?: PortableCloudAccountData | null
): Partial<AppState> {
  if (!cloudData) return {};

  const sessionMap = new Map<string, SessionRecord>();
  for (const s of cloudData.sessions ?? []) {
    if (s?.id) sessionMap.set(s.id, s);
  }
  for (const s of prev.sessions) {
    if (s?.id) sessionMap.set(s.id, s);
  }

  const noteMap = new Map<string, PersonalNote>();
  for (const n of cloudData.notes ?? []) {
    if (n?.id) noteMap.set(n.id, n);
  }
  for (const n of prev.notes) {
    if (n?.id) noteMap.set(n.id, n);
  }

  const hlMap = new Map<string, HighlightItem>();
  for (const h of cloudData.highlights ?? []) {
    if (h?.id) hlMap.set(h.id, h);
  }
  for (const h of prev.highlights) {
    if (h?.id) hlMap.set(h.id, h);
  }

  const uniq = (a: string[] = [], b: string[] = []) => Array.from(new Set([...a, ...b]));

  return {
    completedCourseIds: uniq(cloudData.completedCourseIds, prev.completedCourseIds),
    favorites: {
      annales: uniq(cloudData.favorites?.annales, prev.favorites.annales),
      fiches: uniq(cloudData.favorites?.fiches, prev.favorites.fiches),
      courses: uniq(cloudData.favorites?.courses, prev.favorites.courses),
      questions: uniq(cloudData.favorites?.questions, prev.favorites.questions),
    },
    sessions: Array.from(sessionMap.values()).sort((a, b) =>
      b.completedAt.localeCompare(a.completedAt)
    ),
    flashcardProgress: {
      ...(cloudData.flashcardProgress ?? {}),
      ...prev.flashcardProgress,
    },
    notes: Array.from(noteMap.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    ),
    highlights: Array.from(hlMap.values()),
    revisionPathProgress: mergeRevisionProgress(prev.revisionPathProgress, cloudData.revisionPathProgress),
    studyPlan: prev.studyPlan.length > 0 ? prev.studyPlan : cloudData.studyPlan ?? [],
    streakDays: Math.max(prev.streakDays ?? 0, cloudData.streakDays ?? 1),
    dailyChallengeCompletedDate:
      prev.dailyChallengeCompletedDate ?? cloudData.dailyChallengeCompletedDate ?? null,
    diagnosticResult: prev.diagnosticResult ?? cloudData.diagnosticResult ?? null,
  };
}

interface AppContextValue {
  state: AppState;
  hydrated: boolean;
  activeProfile: UserProfile | null;
  isOwner: boolean;
  screen: ScreenId;
  navigate: (screen: ScreenId) => void;
  selectedSubjectId: string;
  setSelectedSubjectId: (id: string) => void;
  selectedCourseId: string;
  setSelectedCourseId: (id: string) => void;
  selectedFicheId: string;
  setSelectedFicheId: (id: string) => void;
  selectedSessionId: string | null;
  setSelectedSessionId: (id: string | null) => void;
  showPlanModal: boolean;
  setShowPlanModal: (show: boolean) => void;

  // Derived catalogs (base + teacher published + generated)
  allQuestions: Question[];
  allFiches: Fiche[];
  allFlashcards: Flashcard[];
  /**
   * v80.16 — construit les cours, fiches, QCM et flashcards de la vague lycée
   * pour une matière (400 objets, une seule fois), puis rafraîchit les listes
   * dérivées. Renvoie le nombre d’objets ajoutés (0 si déjà fait).
   */
  ensureLyceeCompanions: (subjectId: string) => number;
  lyceeCompanionsReady: (subjectId: string) => boolean;

  // Coach, Diagnostic, Generator, Collaboration & Admin
  saveDiagnosticResult: (result: DiagnosticResult, applyToProfile?: boolean) => void;
  addGeneratedContent: (payload: {
    fiche?: Fiche;
    questions?: Question[];
    flashcards?: Flashcard[];
  }) => void;
  setFatigueLevel: (level: AppState['fatigueLevel']) => void;
  setPlanMode: (mode: AppState['planMode']) => void;
  createStudyGroup: (input: { name: string; examId: string; description: string }) => void;
  addStudyGroupMessage: (groupId: string, text: string) => void;
  reportGroupMessage: (groupId: string, messageId: string) => void;
  updateErrorReportStatus: (reportId: string, status: ErrorReport['status']) => void;

  // Network & Sync
  isOnline: boolean;
  syncStatus: SyncStatus;
  downloadingIds: Record<string, number>; // key -> percent 0..100
  /** v72.0 — la matière (cours, fiches, quiz, annales) est-elle sur l’appareil ? */
  isSubjectDownloaded: (subjectId: string) => boolean;
  toggleSimulatedOffline: () => void;
  toggleSimulateSyncError: () => void;
  /** v80.18 — `trigger: 'auto'` = synchronisation silencieuse (pas de bandeau). */
  syncNow: (options?: { trigger?: SyncTrigger }) => Promise<void>;
  /** v42.0 — accès aux contenus Réussite Plus (Terminale → Master). */
  premiumUnlocked: boolean;
  /** v42.0 — active ou désactive Réussite Plus sur le compte actif (bouton du plan). */
  setPlan: (plan: 'gratuit' | 'premium') => { ok: boolean; reason?: string };
  /** v43.0 — demandes de paiement Mobile Money. */
  paymentOrders: PaymentOrder[];
  /** v43.0 — crée une demande de paiement (Airtel Money, Moov Money, espèces). */
  createPaymentOrder: (draft: PaymentOrderDraft) => Promise<{ ok: boolean; errors: string[]; order?: PaymentOrder }>;
  /** v43.0 — validation ou refus d’une demande par le propriétaire. */
  reviewPaymentOrder: (orderId: string, decision: 'valide' | 'refuse', ownerNote?: string) => Promise<{ ok: boolean; error?: string }>;
  /** v43.0 — recharge les demandes depuis le Cloud. */
  refreshPaymentOrders: () => Promise<void>;
  /** v41.0 — état réel de la sauvegarde Cloud de chaque compte de l’appareil. */
  cloudAccounts: CloudAccountReport;
  /**
   * v80.28 — inscriptions encore à confirmer dans Supabase (compte créé hors
   * connexion ou pendant une panne). La reprise se fait seule, sans redemander
   * le mot de passe, tant que l’application reste ouverte.
   */
  pendingRegistrations: number;
  /** v41.0 — sauvegarde (ou reprise) de tous les comptes du registre Cloud. */
  saveAllAccountsToCloud: (options?: { force?: boolean; silent?: boolean }) => Promise<{
    ok: boolean;
    saved: number;
    failed: number;
    pending: number;
  }>;
  /**
   * v77.0 — retrouve les anciens comptes écrits par les versions précédentes sur
   * cet appareil, les réinsère dans l’état courant et les sauvegarde dans le Cloud
   * (profil + progression + archivage `account_backups`).
   */
  restoreOldAccounts: (options?: { silent?: boolean }) => Promise<{
    result: AccountRestoreResult;
    plan: AccountRestorePlan;
  }>;
  /**
   * v79.8 — sauvegarde **tous** les anciens comptes dans le Cloud : ceux qui
   * peuvent se connecter (réinsertion + `account_backups`) et ceux qui ne le
   * peuvent pas (compte d’appareil, adresse incomplète, fiche sans identifiant),
   * conservés dans `account_archives` sans aucun secret. Renvoie un rapport
   * chiffré ; une archive non envoyée reste en file locale et repart seule.
   */
  archiveOldAccounts: (options?: { silent?: boolean }) => Promise<ArchiveReport>;

  // Auth & Profile (real accounts only — no demo account)
  registerAccount: (input: {
    name: string;
    email: string;
    password: string;
    category: UserCategory;
    /** v74.0 — la politique de confidentialité doit être acceptée explicitement. */
    policyAccepted?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  loginAccount: (email: string, password: string) => Promise<LoginAccountResult>;
  /* v67.0 — connexion Google et session qui reste ouverte */
  /** Vrai quand la session doit survivre à la fermeture de l’application (défaut : vrai). */
  keepSignedIn: boolean;
  setKeepSignedIn: (value: boolean) => void;
  /** Verrouille l’appareil sans fermer la session Google (déverrouillage immédiat). */
  lockSession: () => void;
  /** État réel du fournisseur Google côté serveur (`/auth/v1/settings`). */
  googleProvider: GoogleProviderStatus | null;
  /** Vrai entre l’ouverture du navigateur et le retour Google. */
  googleSignInPending: boolean;
  googleSignInBusy: boolean;
  refreshGoogleProvider: () => Promise<void>;
  startGoogleSignIn: () => Promise<{ ok: boolean; error?: string }>;
  /** Traite le retour Google (lien profond Android ou URL du site). */
  completeGoogleSignIn: (callbackUrl: string) => Promise<{ ok: boolean; error?: string }>;
  /** v63.0 — état réel de la liaison Cloud (APK, PWA, navigateur). */
  cloudAccess: CloudAccess;
  /** v63.0 — recherche d’un compte déjà créé dans le Cloud (sans mot de passe). */
  lookupCloudAccount: (email: string) => Promise<CloudAccountLookup>;
  activateLegacyCloudAccount: (input: {
    email: string;
    newPassword: string;
    mfaPinOrRecovery?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  connectAllAccountsToCloud: () => Promise<{ ok: boolean; syncedCount: number }>;
  switchProfile: (profileId: string) => void;
  logout: () => void;
  updateActiveProfile: (patch: Partial<UserProfile>) => void;
  /**
   * v80.21 — remplace le mot de passe Cloud du propriétaire depuis la session
   * ouverte (l’ancien n’est pas demandé), puis aligne l’empreinte locale pour
   * que la connexion hors ligne accepte le même mot de passe.
   */
  changeOwnerCloudPassword: (newPassword: string) => Promise<{ ok: boolean; message?: string }>;
  deleteActiveAccount: () => Promise<void>;

  // Downloads & Storage
  isDownloaded: (type: DownloadedItem['type'], id: string) => boolean;
  downloadItem: (item: Omit<DownloadedItem, 'downloadedAt' | 'version'>) => void;
  downloadSubjectBundle: (subjectId: string) => void;
  removeDownloadedItem: (key: string) => void;
  clearAllDownloads: () => void;

  // Practice & Sessions
  startPractice: (config: PracticeLaunchConfig) => void;
  /** v80.25 — retient la matière, le chapitre, le mode et le nombre de questions du Quiz (`null` efface). */
  rememberQuizConfig: (memory: QuizLauncherMemory | null) => void;
  resumeInProgressSession: () => void;
  updateInProgressSession: (updater: (prev: InProgressSession) => InProgressSession) => void;
  discardInProgressSession: () => void;
  completeSession: (record: Omit<SessionRecord, 'synced'>) => void;

  // Mistakes helper
  getMistakeQuestionIds: () => string[];

  // Flashcards
  rateFlashcard: (cardId: string, rating: MasteryLevel) => void;

  // Favorites, Notes, Highlights, Courses
  toggleFavorite: (kind: keyof AppState['favorites'], id: string) => void;
  addNote: (note: Omit<PersonalNote, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateNote: (id: string, content: string) => void;
  deleteNote: (id: string) => void;
  addHighlight: (hl: Omit<HighlightItem, 'id' | 'createdAt'>) => void;
  removeHighlight: (id: string) => void;
  toggleCourseCompleted: (courseId: string) => void;
  toggleRevisionStep: (pathId: string, stepId: string) => void;
  resetRevisionPath: (pathId: string) => void;
  scheduleRevisionPath: (input: RevisionScheduleInput) => void;
  unscheduleRevisionPath: (pathId: string) => void;
  flashcardFocusSubjectId: string | null;
  openFlashcardsForSubject: (subjectId: string) => void;
  reportQuestionError: (questionId: string, questionPrompt: string, reason: string) => void;

  // Study Plan
  regenerateStudyPlan: () => void;
  togglePlanItemComplete: (id: string) => void;
  movePlanItemDate: (id: string, newDate: string) => void;
  updatePlanItemDuration: (id: string, minutes: number) => void;
  addCustomPlanGoal: (title: string, date: string, durationMinutes: number, subjectId?: string) => void;
  toggleRestDay: (weekday: number) => void;

  // Teacher studio
  saveTeacherDraft: (draft: TeacherDraft) => void;
  publishTeacherDraft: (draftId: string) => void;
  deleteTeacherDraft: (draftId: string) => void;

  // Settings & Privacy
  updateAccessibility: (patch: Partial<AccessibilitySettings>) => void;
  updatePrivacy: (patch: Partial<PrivacySettings>) => void;
  exportUserData: () => void;
  resetAllLocalData: () => Promise<void>;

  // Security Firewall & Antivirus Center
  updateSecurityConfig: (patch: Partial<SecurityConfig>) => void;
  logSecurityEvent: (event: SecurityEvent) => void;
  runSecurityScan: () => SecurityScanReport;
  testSecurityInput: (source: string, rawText: string) => { safe: boolean; message: string };
  clearSecurityLogs: () => void;
  triggerPanicLockdown: () => void;

  // Garde anti-escalade « Admin__ » (v17.6)
  adminLockdownUntil: string | null;
  adminLockdownRemainingMs: number;
  releaseAdminLockdown: (
    email: string,
    password: string,
    options?: { clearBans?: boolean }
  ) => Promise<{ ok: boolean; error?: string }>;
  previewAdminCommand: (text: string) => { blocked: boolean; ruleId?: string; description?: string };
  /**
   * v80.8 — Sortie de secours si une protection **locale** (verrouillage,
   * bannissement, compteur) refuse un mot de passe que le serveur accepte.
   * Seul l'objet `security` est remis à zéro : comptes, cours et progrès
   * restent intacts.
   */
  resetLocalSecurityGuard: () => void;

  // Owner / Founder Exclusive Controls
  updateOwnerSettings: (patch: Partial<OwnerGlobalSettings>) => Promise<void>;
  downloadFullOfflineCatalog: () => void;
  publishOwnerQuickQuestion: (q: Question) => Promise<{ ok: boolean; error?: string }>;
  exportMasterBackup: () => void;
  purgeReportedGroupMessages: () => void;

  // Two-Factor Authentication (2FA / MFA)
  requiresTwoFactorGate: boolean;
  twoFactorConfigured: boolean;
  twoFactorMandatory: boolean;
  completeTwoFactorEnrollment: (input: {
    method: TwoFactorMethod;
    pin?: string;
    recoveryCodes: string[];
  }) => Promise<{ ok: boolean; error?: string }>;
  verifyTwoFactorChallenge: (
    code: string,
    mode: 'primary' | 'recovery',
    rememberHours?: number
  ) => Promise<{ ok: boolean; error?: string; remainingRecoveryCodes?: number }>;
  lockTwoFactorSessionNow: () => void;
  regenerateTwoFactorRecoveryCodes: (
    currentCode?: string
  ) => Promise<{ ok: boolean; codes?: string[]; error?: string }>;
  resetTwoFactorMethod: (
    currentCodeOrRecovery?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  toggleOptionalTwoFactorForUser: (enable: boolean) => void;

  // Notifications / Toasts
  toasts: ToastMessage[];
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  triggerLocalReminder: () => void;
  /** v48.0 — notifications : rappels de série (élève) et alertes propriétaire. */
  myNotifications: AppNotification[];
  ownerNotifications: AppNotification[];
  myUnreadNotificationCount: number;
  ownerUnreadNotificationCount: number;
  notificationPermission: NotificationPermission | 'unsupported';
  requestNotificationPermission: () => Promise<void>;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: (audience?: 'user' | 'owner') => void;
  clearNotifications: (audience?: 'user' | 'owner') => void;
}

/**
 * v62.0 — `/telecharger` (et `?telecharger=1`) ouvre directement la page de
 * téléchargement de l’application : une adresse courte, partageable, qui
 * fonctionne même sans compte.
 */
const DOWNLOAD_PAGE_REQUESTED = (() => {
  if (typeof window === 'undefined') return false;
  try {
    if (/^\/telecharger\/?$/i.test(window.location.pathname)) return true;
    return new URLSearchParams(window.location.search).has('telecharger');
  } catch {
    return false;
  }
})();

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppState>(() => createEmptyInitialState());
  /**
   * v80.25 — `downloadedItems` lu de façon **synchrone**.
   *
   * Choisir une matière dans le Quiz la rend disponible puis lance la session
   * dans le même geste. Le garde-fou de `startPractice` lisait l'état du rendu
   * précédent : il refusait donc une matière qui venait d'être rendue
   * disponible. Ce ref est mis à jour en même temps que l'état.
   */
  const downloadedItemsRef = useRef<Record<string, DownloadedItem>>({});
  const [hydrated, setHydrated] = useState(false);
  const [screen, setScreen] = useState<ScreenId>(DOWNLOAD_PAGE_REQUESTED ? 'install-app' : 'auth');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('maths');
  const [selectedCourseId, setSelectedCourseId] = useState<string>('course-maths-second-degre');
  const [selectedFicheId, setSelectedFicheId] = useState<string>('fiche-maths-second-degre');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [flashcardFocusSubjectId, setFlashcardFocusSubjectId] = useState<string | null>(null);
  const [browserOnline, setBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [downloadingIds, setDownloadingIds] = useState<Record<string, number>>({});
  const [syncingNow, setSyncingNow] = useState(false);
  // v41.0 — registre de sauvegarde des comptes dans le Cloud (état réel, vérifié)
  const [cloudLedger, setCloudLedger] = useState<CloudAccountEntry[]>(() => readCloudAccountLedger());
  const cloudLedgerRef = useRef<CloudAccountEntry[]>(cloudLedger);
  const cloudSaveInFlightRef = useRef(false);
  /** v80.27 — un seul envoi Turso à la fois : deux envois simultanés écriraient deux fois. */
  const tursoMirrorInFlightRef = useRef(false);
  /** v80.28 — un seul achèvement d'inscription à la fois. */
  const registrationResumeInFlightRef = useRef(false);
  /** v80.28 — nombre d'inscriptions encore à confirmer dans Supabase (affichage). */
  const [pendingRegistrations, setPendingRegistrations] = useState(() => countPendingRegistrations());
  const [syncFailed, setSyncFailed] = useState(false);
  const [twoFactorVerifiedProfileId, setTwoFactorVerifiedProfileId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const saveTimerRef = useRef<number | null>(null);

  /**
   * v80.18 — un bandeau ne s'affiche jamais deux fois de suite pour la même
   * phrase : la capture du 12 décembre montrait deux messages identiques
   * empilés (l'échec de synchronisation se répétait en boucle).
   */
  const lastToastRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });

  /**
   * v80.33 — « Pourquoi le message s'affiche, trouve la cause et élimine-la. »
   *
   * Dernier verrou avant l'écran : **aucun** texte contenant un détail technique
   * (nom de service, « Failed to fetch », « erreur réseau »…) ne peut devenir un
   * bandeau, quel que soit l'appelant. Le texte d'origine part au journal de
   * diagnostic, l'élève lit une phrase calme qui dit que rien n'est perdu.
   *
   * L'anti-doublon compare désormais une forme normalisée (casse, accents,
   * espaces, ponctuation finale) : deux échecs successifs qui ne diffèrent que
   * par le détail technique produisent un seul bandeau, pas deux empilés.
   */
  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const now = Date.now();
    const safeText = safeToastText(text);
    if (safeText !== text) {
      // Détail conservé pour le diagnostic, jamais affiché.
      console.warn('[nova] message technique masqué à l’écran :', text);
    }
    const key = toastDedupeKey(safeText);
    if (lastToastRef.current.text === key && now - lastToastRef.current.at < 8000) return;
    lastToastRef.current = { text: key, at: now };
    const id = `toast-${now}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.filter((t) => toastDedupeKey(t.text) !== key).slice(-3), { id, text: safeText, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    downloadedItemsRef.current = state.downloadedItems;
  }, [state.downloadedItems]);

  // Load persisted state from IndexedDB on mount + Integrity Seal & URL Poisoning Guard
  useEffect(() => {
    let mounted = true;
    loadPersistedState().then(({ state: saved, integrityValid }) => {
      if (!mounted) return;
      const urlThreat = inspectCurrentUrl();
      if (saved) {
        const defaults = createEmptyInitialState();
        const baseSec = saved.security ?? createInitialSecurityState();
        const extraEvents: SecurityEvent[] = [];
        if (!integrityValid) {
          extraEvents.push({
            id: `sec-integrity-${Date.now()}`,
            timestamp: new Date().toISOString(),
            category: 'STORAGE_INTEGRITY',
            severity: 'high',
            source: 'Sceau SHA-256 IndexedDB',
            ruleId: 'CRY-SEAL-MISMATCH',
            description:
              'Modification externe détectée sur le stockage local. Le sceau d’intégrité a été réinitialisé et vérifié.',
            blocked: false,
          });
        }
        if (urlThreat) extraEvents.push(urlThreat);

        const realProfiles = (saved.profiles ?? [])
          .filter((p) => !isLegacyDemoProfile(p))
          .map(applyOwnerEntitlements);
        const validActiveProfile = saved.activeProfileId
          ? realProfiles.find((p) => p.id === saved.activeProfileId) ?? null
          : null;

        setState({
          ...defaults,
          ...saved,
          profiles: realProfiles,
          activeProfileId: validActiveProfile ? validActiveProfile.id : null,
          customFlashcards: saved.customFlashcards ?? [],
          revisionPathProgress: saved.revisionPathProgress ?? {},
          diagnosticResult: saved.diagnosticResult ?? null,
          studyGroups: saved.studyGroups?.length
            ? [
                ...saved.studyGroups,
                ...defaults.studyGroups.filter(
                  (dg) => !saved.studyGroups.some((sg) => sg.id === dg.id)
                ),
              ]
            : defaults.studyGroups,
          fatigueLevel: saved.fatigueLevel ?? 'normal',
          planMode: saved.planMode ?? 'standard',
          ownerSettings: { ...DEFAULT_OWNER_SETTINGS, ...(saved.ownerSettings ?? {}) },
          paymentOrders: Array.isArray(saved.paymentOrders) ? saved.paymentOrders : [],
          security: {
            ...createInitialSecurityState(),
            ...baseSec,
            config: { ...DEFAULT_SECURITY_CONFIG, ...(baseSec.config ?? {}) },
            integrityStatus: integrityValid ? 'verified' : 'tampered',
            blockedCount: baseSec.blockedCount + (urlThreat ? 1 : 0),
            events: [...extraEvents, ...(baseSec.events ?? [])].slice(0, 60),
          },
        });
        if (validActiveProfile) {
          setScreen(
            DOWNLOAD_PAGE_REQUESTED
              ? 'install-app'
              : validActiveProfile.onboardingCompleted
              ? 'dashboard'
              : 'onboarding-exam'
          );
        } else {
          setScreen(DOWNLOAD_PAGE_REQUESTED ? 'install-app' : 'auth');
        }
      } else if (urlThreat) {
        setState((prev) => {
          const sec = prev.security ?? createInitialSecurityState();
          return {
            ...prev,
            security: {
              ...sec,
              blockedCount: sec.blockedCount + 1,
              events: [urlThreat, ...sec.events].slice(0, 60),
            },
          };
        });
      }
      setHydrated(true);
      // v57.0 — l’écran d’ouverture HTML disparaît dès que l’interface est prête.
      markAppReady();
    }).catch(() => {
      // v59.0 — même si la lecture du stockage échoue (IndexedDB absent ou en
      // erreur, quota, navigation privée), l’application s’ouvre et l’écran
      // d’ouverture disparaît : plus d’écran bloqué qui avale les appuis.
      if (!mounted) return;
      setHydrated(true);
      markAppReady();
    });
    return () => {
      mounted = false;
    };
  }, []);

  // v57.0 — si la préparation dépasse 6 s, l’écran d’ouverture explique pourquoi.
  useEffect(() => {
    const timer = window.setTimeout(() => markSlowBoot(), 6000);
    return () => window.clearTimeout(timer);
  }, []);

  // Persist to IndexedDB whenever state changes (debounced 250ms) with SHA-256 integrity seal
  useEffect(() => {
    if (!hydrated) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      savePersistedState(state);
    }, 250);
  }, [state, hydrated]);

  // Real-time DOM Tampering Guard (MutationObserver)
  const domGuardEnabled = state.security?.config.domGuardEnabled ?? true;
  useEffect(() => {
    if (!domGuardEnabled) return;
    return startDomTamperingGuard((threatEvent) => {
      setState((prev) => {
        const sec = prev.security ?? createInitialSecurityState();
        return {
          ...prev,
          security: {
            ...sec,
            blockedCount: sec.blockedCount + 1,
            quarantinedCount: sec.quarantinedCount + 1,
            events: [threatEvent, ...sec.events].slice(0, 60),
          },
        };
      });
      notify(`Pare-feu DOM : ${threatEvent.description}`, 'error');
    });
  }, [domGuardEnabled, notify]);

  // v80.8 — purger un bannissement arrivé à échéance (même si l'écran est resté
  // ouvert) : la liste et la date repartent à zéro sans intervention.
  useEffect(() => {
    const sec = state.security;
    if (!sec?.adminBanUntil) return;
    const untilMs = Date.parse(sec.adminBanUntil);
    if (Number.isNaN(untilMs) || untilMs > Date.now()) return;
    setState((prev) => {
      const pSec = prev.security;
      if (!pSec?.adminBanUntil) return prev;
      return {
        ...prev,
        security: { ...pSec, adminBlockedIdentities: [], adminBanUntil: null },
      };
    });
  }, [state.security?.adminBanUntil]);

  // Lever automatiquement le verrouillage anti-escalade arrivé à échéance (state -> re-render)
  useEffect(() => {
    const until = state.security?.adminLockdownUntil;
    if (!until) return;
    const remaining = Date.parse(until) - Date.now();
    if (Number.isNaN(remaining)) return;
    if (remaining <= 0) {
      setState((prev) => {
        const sec = prev.security;
        if (!sec?.adminLockdownUntil) return prev;
        return { ...prev, security: { ...sec, adminLockdownUntil: null, adminLockdownLevel: 0 } };
      });
      return;
    }
    const timer = window.setTimeout(() => {
      setState((prev) => {
        const sec = prev.security;
        if (!sec?.adminLockdownUntil) return prev;
        return { ...prev, security: { ...sec, adminLockdownUntil: null, adminLockdownLevel: 0 } };
      });
    }, Math.min(remaining + 400, 2_000_000_000));
    return () => window.clearTimeout(timer);
  }, [state.security?.adminLockdownUntil]);

  // Auto-lock session after prolonged inactivity
  const keepSignedIn = state.keepSignedIn ?? readKeepSignedInPreference() ?? true;
  const autoLockMinutes = effectiveAutoLockMinutes(
    keepSignedIn,
    state.security?.config.autoLockMinutes ?? 30
  );
  useEffect(() => {
    if (!autoLockMinutes || !state.activeProfileId) return;
    let timer = window.setTimeout(() => {
      clearTwoFactorSessionVerification();
      setTwoFactorVerifiedProfileId(null);
      setState((prev) => ({ ...prev, activeProfileId: null }));
      setScreen('welcome');
      notify('Session verrouillée automatiquement après inactivité (sécurité).', 'warning');
    }, autoLockMinutes * 60 * 1000);

    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        clearTwoFactorSessionVerification();
        setTwoFactorVerifiedProfileId(null);
        setState((prev) => ({ ...prev, activeProfileId: null }));
        setScreen('welcome');
        notify('Session verrouillée automatiquement après inactivité (sécurité).', 'warning');
      }, autoLockMinutes * 60 * 1000);
    };

    window.addEventListener('pointerdown', resetTimer, { passive: true });
    window.addEventListener('keydown', resetTimer, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', resetTimer);
      window.removeEventListener('keydown', resetTimer);
    };
  }, [autoLockMinutes, state.activeProfileId, notify]);

  // Apply accessibility classes to <html>
  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle('dark', state.accessibility.darkMode);
    html.classList.toggle('high-contrast', state.accessibility.highContrast);
    html.classList.toggle(
      'reduced-motion',
      state.accessibility.reducedMotion || state.accessibility.batterySaver
    );
    html.setAttribute('data-font-size', state.accessibility.fontSize);
  }, [state.accessibility]);

  // Listen to real browser online/offline transitions
  useEffect(() => {
    const onOnline = () => {
      setBrowserOnline(true);
      notify('Connexion Internet rétablie.', 'success');
    };
    const onOffline = () => {
      setBrowserOnline(false);
      notify('Coupure simulée : tous tes contenus téléchargés restent disponibles.', 'warning');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [notify]);

  const isOnline = browserOnline && !state.simulatedOffline;

  // v63.0 — liaison Cloud réelle : l’APK (127.0.0.1) n’est PLUS exclue.
  const cloudAccess = useMemo<CloudAccess>(
    () =>
      readCloudAccess({
        configured: isSupabaseConfigured,
        online: browserOnline,
        simulatedOffline: Boolean(state.simulatedOffline),
        supabaseUrl: getSupabaseUrl(),
      }),
    [browserOnline, state.simulatedOffline]
  );

  const lookupCloudAccount = useCallback(
    async (email: string): Promise<CloudAccountLookup> => {
      if (!cloudAccess.usable) {
        return {
          status: 'unavailable',
          error:
            cloudAccessBlockedMessage(cloudAccess, 'chercher ton compte') || 'Le Cloud est indisponible.',
        };
      }
      return lookupCloudAccountByEmail(email);
    },
    [cloudAccess]
  );

  const activeProfile = useMemo(() => {
    const raw = state.profiles.find((p) => p.id === state.activeProfileId) ?? null;
    return raw ? applyOwnerEntitlements(raw) : null;
  }, [state.profiles, state.activeProfileId]);

  const isOwner = useMemo(() => isOwnerProfile(activeProfile), [activeProfile]);

  /** v42.0 — accès Réussite Plus (Propriétaire, plan Premium ou événement Premium offert). */
  const premiumUnlocked = useMemo(
    () => hasPremiumAccess(activeProfile, state.ownerSettings),
    [activeProfile, state.ownerSettings]
  );
  const paymentOrders = useMemo(() => state.paymentOrders ?? [], [state.paymentOrders]);

  const twoFactorMandatory = useMemo(
    () => isTwoFactorMandatoryForProfile(activeProfile),
    [activeProfile]
  );

  const twoFactorConfigured = useMemo(
    () => isTwoFactorConfigured(activeProfile),
    [activeProfile]
  );

  const requiresTwoFactorGate = useMemo(() => {
    if (!activeProfile || !twoFactorMandatory) return false;
    if (twoFactorVerifiedProfileId === activeProfile.id) return false;
    if (twoFactorConfigured && isTwoFactorSessionVerified(activeProfile.id)) return false;
    return true;
  }, [activeProfile, twoFactorMandatory, twoFactorConfigured, twoFactorVerifiedProfileId]);

  // Pull existing 2FA config from Supabase if a protected account opens on a fresh device
  useEffect(() => {
    if (!hydrated || !activeProfile || !isOnline || !isSupabaseConfigured) return;
    if (!twoFactorMandatory || twoFactorConfigured) return;
    let cancelled = false;
    fetchProfileMfaFromCloud(activeProfile.email).then((cloudMfa) => {
      if (cancelled || !cloudMfa || !cloudMfa.enabled) return;
      setState((prev) => ({
        ...prev,
        profiles: prev.profiles.map((p) =>
          p.id === activeProfile.id
            ? {
                ...p,
                twoFactor: {
                  ...cloudMfa,
                  required: isOwnerProfile(p) ? true : cloudMfa.required,
                },
              }
            : p
        ),
      }));
    });
    return () => {
      cancelled = true;
    };
  }, [hydrated, activeProfile?.id, activeProfile?.email, isOnline, twoFactorMandatory, twoFactorConfigured]);

  // v43.0 — demandes de paiement : relecture Cloud au démarrage et à chaque retour en ligne
  useEffect(() => {
    if (!hydrated || !isOnline || !isSupabaseConfigured) return;
    void refreshPaymentOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, isOnline]);

  // v43.0 — fin d’abonnement : retour automatique au plan gratuit
  const expiredPremiumNoticeRef = useRef<string | null>(null);
  useEffect(() => {
    if (!hydrated || !activeProfile || activeProfile.role === 'owner') return;
    if (!isPremiumExpired(activeProfile)) return;
    const signature = `${activeProfile.id}:${activeProfile.premiumUntil ?? ''}`;
    if (expiredPremiumNoticeRef.current === signature) return;
    expiredPremiumNoticeRef.current = signature;
    setState((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) =>
        p.id === activeProfile.id
          ? { ...p, plan: 'gratuit', premiumUntil: undefined, planChangedAt: new Date().toISOString() }
          : p
      ),
    }));
    notify(
      'Ton abonnement Réussite Plus a expiré : les contenus de la Terminale au Master sont de nouveau verrouillés.',
      'warning'
    );
  }, [hydrated, activeProfile, notify]);

  // ——— v41.0 — Sauvegarde de TOUS les comptes dans le Cloud, avec registre et nouvelle tentative automatique
  const cloudAccounts = useMemo(
    () => buildCloudAccountReport(cloudLedger, state.profiles),
    [cloudLedger, state.profiles]
  );

  const persistCloudLedger = useCallback((entries: CloudAccountEntry[]) => {
    const clean = writeCloudAccountLedger(entries);
    cloudLedgerRef.current = clean;
    setCloudLedger(clean);
    return clean;
  }, []);

  /**
   * v80.27 — Écriture AUTOMATIQUE des comptes dans Turso.
   *
   * Avant : Turso ne recevait un profil que par le bouton « Copier vers Turso »
   * du panneau Propriétaire. Un compte créé par un élève n'y arrivait donc
   * jamais sans cette action manuelle — c'était l'écart entre « Supabase seul »
   * et « Supabase + Turso ».
   *
   * Maintenant : chaque compte créé, et chaque compte modifié, part vers Turso
   * tout seul. L'écriture est idempotente côté serveur (`on conflict (kind, id)`),
   * donc une reprise ne crée jamais de doublon. Sans session Supabase, sans
   * réseau, ou si Turso refuse, l'échec est mémorisé et repris automatiquement
   * (l'effet de reprise et la boucle de 60 s rappellent cette fonction).
   *
   * Ne bloque jamais l'interface : l'appelant peut l'appeler sans l'attendre.
   */
  const mirrorAccountsToTurso = useCallback(
    async (
      profiles: UserProfile[],
      options?: { force?: boolean }
    ): Promise<{ ok: boolean; saved: number; failed: number; skipped?: boolean }> => {
      const targets = profiles.filter(isMirrorableProfile);
      if (targets.length === 0) return { ok: true, saved: 0, failed: 0, skipped: true };
      // Turso s'écrit avec le jeton de session Supabase : sans session ni réseau,
      // inutile de marquer un échec — le compte reste simplement « à faire ».
      if (!isOnline) return { ok: false, saved: 0, failed: 0, skipped: true };
      if (tursoMirrorInFlightRef.current) return { ok: false, saved: 0, failed: 0, skipped: true };

      const now = new Date().toISOString();
      const signatures: Record<string, string> = {};
      targets.forEach((profile) => {
        signatures[profile.email.trim().toLowerCase()] = profileTursoSignature(profile, state.streakDays);
      });

      tursoMirrorInFlightRef.current = true;
      try {
        // Aucune empreinte passée ici : le registre Supabase ne doit pas être
        // remis en « à sauvegarder » à cause de la signature Turso (formats
        // différents). On crée seulement l'entrée manquante.
        let entries = persistCloudLedger(upsertProfilesIntoLedger(cloudLedgerRef.current, targets, now));
        const due = selectAccountsToMirrorToTurso(entries, targets, now, options?.force ?? false, signatures);
        if (due.length === 0) return { ok: true, saved: 0, failed: 0 };

        const dueProfiles = due
          .map((account) => targets.find((profile) => profile.email.trim().toLowerCase() === account.email))
          .filter((profile): profile is UserProfile => Boolean(profile));

        entries = due.reduce(
          (acc, account) => markTursoAttempt(acc, account.email, new Date().toISOString()),
          entries
        );
        entries = persistCloudLedger(entries);

        const result = await mirrorProfilesToTurso(dueProfiles, { streakDays: state.streakDays });
        const finishedAt = new Date().toISOString();
        if (!result.ok) {
          const reason = describeTursoMirrorError(result.error);
          entries = due.reduce((acc, account) => markTursoFailure(acc, account.email, reason, finishedAt), entries);
          persistCloudLedger(entries);
          return { ok: false, saved: result.saved, failed: dueProfiles.length - result.saved };
        }
        entries = due.reduce(
          (acc, account) => markTursoSaved(acc, account.email, finishedAt, signatures[account.email]),
          entries
        );
        persistCloudLedger(entries);
        return { ok: true, saved: dueProfiles.length, failed: 0 };
      } finally {
        tursoMirrorInFlightRef.current = false;
      }
    },
    [isOnline, persistCloudLedger, state.streakDays]
  );

  /**
   * v80.29 — Écrit dans Supabase la fiche d'un compte créé **hors ligne**.
   *
   * Le blocage était unique : `user_profiles` refuse l'insertion sans session
   * (`with check (owner_uid = auth.uid())`), et un compte créé hors connexion
   * n'a ni session ni identité. Le mot de passe n'est pourtant pas nécessaire :
   * l'empreinte PBKDF2 est déjà sur l'appareil. La route serveur
   * `provision_local_profile` écrit donc la fiche à partir de cette empreinte,
   * en insertion seule (aucun compte existant ne peut être approché) et avec
   * les privilèges forcés côté serveur.
   *
   * Conséquence : même après une fermeture de l'application, même des jours
   * plus tard, le compte part dans Supabase au premier retour du réseau.
   * L'identité Cloud, elle, se crée à la première connexion de l'élève
   * (`login_or_provision`), qui rattache la fiche (`claim_account_rows`).
   */
  const provisionPendingAccounts = useCallback(
    async (profiles: UserProfile[]): Promise<{ attempted: number; saved: number }> => {
      const targets = profiles.filter(isProvisionableProfile);
      if (targets.length === 0) return { attempted: 0, saved: 0 };
      let saved = 0;
      for (const profile of targets) {
        if (!isOnline) break;
        const email = profile.email.trim().toLowerCase();
        const entry = cloudLedgerRef.current.find((item) => item.email === email);
        // Déjà écrit (fiche ou sauvegarde complète) : rien à faire.
        if (entry?.status === 'synced') continue;

        const result = await provisionLocalProfile(profile);
        if (result.ok) {
          persistCloudLedger(
            markAccountProvisioned(cloudLedgerRef.current, email, new Date().toISOString(), result.id)
          );
          saved += 1;
          if (result.state === 'created') {
            notify(
              `Compte de ${profile.name} enregistré dans Supabase — l’identité Cloud se crée à la première connexion.`,
              'success'
            );
          }
          continue;
        }
        if (result.state === 'rejected') {
          // Adresse ou empreinte refusée : inutile d'insister, et le mot de
          // passe retenu en mémoire ne servira plus à rien.
          persistCloudLedger(
            markAccountFailure(
              cloudLedgerRef.current,
              email,
              describeProvisionError(result.error),
              new Date().toISOString()
            )
          );
          forgetRegistration(email);
        }
        // `retry` : la boucle de sauvegarde reprendra d'elle-même.
      }
      return { attempted: targets.length, saved };
    },
    [isOnline, persistCloudLedger, notify]
  );

  const saveAllAccountsToCloud = useCallback(
    async (options?: { force?: boolean; silent?: boolean }) => {
      const force = options?.force ?? false;
      const silent = options?.silent ?? false;
      // v73.0 — TOUS les comptes déjà inscrits sont sauvegardés dans le Cloud, y compris
      // ceux des anciennes versions créés sans connexion (adresse interne `@hors-ligne…`) :
      // aucun compte ne reste prisonnier de l’appareil, et la sauvegarde reprend en continu.
      const cloudProfiles = state.profiles.filter((profile) => Boolean(profile.email));
      const signatures = computeAccountSignatures(cloudProfiles, state);
      let entries = persistCloudLedger(
        upsertProfilesIntoLedger(cloudLedgerRef.current, cloudProfiles, undefined, signatures)
      );

      if (cloudProfiles.length === 0) {
        if (!silent) {
          notify(
            state.profiles.length > 0
              ? 'Ce compte n’a pas encore d’identifiant enregistrable : ouvre-le puis touche « Enregistrer tous les comptes ».'
              : 'Aucun compte à sauvegarder sur le Cloud pour le moment.',
            'info'
          );
        }
        return { ok: true, saved: 0, failed: 0, pending: 0 };
      }
      if (!isSupabaseConfigured) {
        const pending = buildCloudAccountReport(entries, cloudProfiles).pending;
        if (!silent) {
          notify(
            `Cloud non configuré sur cette installation : ${cloudProfiles.length} compte(s) conservé(s) sur l’appareil et en attente d’envoi.`,
            'warning'
          );
        }
        return { ok: false, saved: 0, failed: 0, pending };
      }
      if (!isOnline) {
        const pending = buildCloudAccountReport(entries, cloudProfiles).pending;
        if (!silent) {
          notify(
            `Sans connexion : ${pending || cloudProfiles.length} compte(s) seront sauvegardés automatiquement dès le retour d’Internet.`,
            'warning'
          );
        }
        return { ok: false, saved: 0, failed: 0, pending };
      }
      if (cloudSaveInFlightRef.current) {
        const pending = buildCloudAccountReport(entries, cloudProfiles).pending;
        return { ok: false, saved: 0, failed: 0, pending };
      }

      // v80.29 — un compte créé hors ligne n'a pas d'identité, donc pas de
      // session : l'upsert classique ne peut pas écrire sa fiche. La route
      // serveur dédiée s'en charge à partir de l'empreinte déjà stockée.
      await provisionPendingAccounts(cloudProfiles);
      entries = cloudLedgerRef.current;

      // v80.29 — si la session ouverte est celle d'un compte dont la fiche a
      // été écrite sans session, la fiche est complétée maintenant (progression
      // comprise) : l'identité vient d'être créée par la connexion.
      const session = await currentCloudSession();
      if (session?.email) {
        const sessionEmail = session.email.trim().toLowerCase();
        if (cloudLedgerRef.current.some((item) => item.email === sessionEmail && isProvisionedOnly(item))) {
          entries = persistCloudLedger(
            cloudLedgerRef.current.map((item) =>
              item.email === sessionEmail && isProvisionedOnly(item)
                ? { ...item, status: 'pending', provisionedAt: undefined }
                : item
            )
          );
        }
      }

      const due = selectAccountsToSave(entries, cloudProfiles, new Date().toISOString(), force);
      if (due.length === 0) {
        // v80.27 — Supabase est à jour : on s'assure quand même que chaque
        // compte existe dans Turso (copie automatique, idempotente).
        const mirrored = await mirrorAccountsToTurso(cloudProfiles);
        if (!silent) {
          notify(
            mirrored.ok && mirrored.failed === 0
              ? `Tous les comptes (${cloudProfiles.length}) sont déjà confirmés dans le Cloud et dans Turso.`
              : `Tous les comptes (${cloudProfiles.length}) sont déjà confirmés dans le Cloud ; copie Turso en reprise automatique.`,
            mirrored.ok ? 'success' : 'warning'
          );
        }
        return { ok: true, saved: 0, failed: 0, pending: 0 };
      }

      cloudSaveInFlightRef.current = true;
      const snapshot = buildPortableCloudSnapshot(state);
      let saved = 0;
      const failures: { email: string; error: string }[] = [];
      const canonicalIdMap: Record<string, string> = {};

      try {
        for (const account of due) {
          const profile = cloudProfiles.find(
            (p) => p.email.trim().toLowerCase() === account.email
          );
          if (!profile) continue;
          const now = new Date().toISOString();
          entries = persistCloudLedger(markAccountAttempt(entries, account.email, now));
          // v64.0 — chaque compte reçoit le profil **et** la progression : un compte
          // secondaire n’est plus sauvegardé « à moitié » (profil sans données).
          const res = await upsertProfileToCloud(profile, snapshot, state.streakDays);
          if (!res.ok) {
            failures.push({ email: account.email, error: res.error ?? 'Échec Cloud inconnu.' });
            entries = persistCloudLedger(
              markAccountFailure(entries, account.email, res.error ?? 'Échec Cloud inconnu.', new Date().toISOString())
            );
            continue;
          }
          // Écriture + relecture : un compte n’est déclaré sauvegardé que s’il est réellement relu dans le Cloud.
          const verification = await verifyProfileInCloud(account.email);
          if (!verification.present) {
            const reason = verification.error ?? 'Vérification Cloud négative.';
            failures.push({ email: account.email, error: reason });
            entries = persistCloudLedger(
              markAccountFailure(entries, account.email, reason, new Date().toISOString())
            );
            continue;
          }
          const cloudId = verification.id ?? res.canonicalId ?? profile.id;
          if (cloudId && cloudId !== profile.id) canonicalIdMap[profile.id] = cloudId;
          saved += 1;
          entries = persistCloudLedger(
            markAccountSaved(entries, account.email, cloudId, new Date().toISOString())
          );
        }
      } finally {
        cloudSaveInFlightRef.current = false;
      }

      // v80.27 — les comptes tout juste confirmés dans Supabase partent
      // aussitôt dans Turso : les deux bases restent alignées sans action.
      const mirrored = await mirrorAccountsToTurso(cloudProfiles);

      const idEntries = Object.entries(canonicalIdMap);
      if (idEntries.length > 0) {
        setState((prev) => {
          const mapped = applyCanonicalIds(prev.profiles, cloudLedgerRef.current);
          return {
            ...prev,
            profiles: mapped.profiles,
            activeProfileId:
              prev.activeProfileId && mapped.activeIdMap[prev.activeProfileId]
                ? mapped.activeIdMap[prev.activeProfileId]
                : prev.activeProfileId,
          };
        });
      }
      if (saved > 0) {
        setState((prev) => ({ ...prev, lastSyncAt: new Date().toISOString() }));
      }

      const report = buildCloudAccountReport(entries, cloudProfiles);
      if (!silent) {
        if (failures.length === 0) {
          notify(
            `${saved} compte(s) sauvegardé(s) et vérifié(s) dans le Cloud${
              mirrored.ok ? ' et dans Turso' : ''
            } — ${report.savedInCloud}/${report.totalAccounts} comptes en ligne.`,
            'success'
          );
        } else if (saved > 0) {
          notify(
            `${saved} compte(s) sauvegardé(s) dans le Cloud, ${failures.length} en échec : nouvelle tentative automatique dans quelques instants.`,
            'warning'
          );
        } else {
          notify(
            `Enregistrement Cloud impossible pour le moment (${failures[0]?.error ?? 'réseau'}). Les comptes restent sur l’appareil et l’essai sera repris automatiquement.`,
            'error'
          );
        }
      }
      return { ok: failures.length === 0, saved, failed: failures.length, pending: report.pending };
    },
    [
      state,
      isOnline,
      cloudAccess,
      notify,
      persistCloudLedger,
      mirrorAccountsToTurso,
      provisionPendingAccounts,
    ]
  );

  // ——— v77.0 — RÉINSERTION DES ANCIENS COMPTES ————————————————————————
  // Les versions précédentes de l’application ont écrit les comptes dans
  // plusieurs états (état principal, copie de secours, anciennes clés). On les
  // retrouve tous, on les fusionne par e-mail, on les réinsère dans l’état
  // courant puis on les sauvegarde dans le Cloud (l’écriture déclenche
  // l’archivage `account_backups`). Aucun compte n’est perdu, aucun n’est inventé.
  const restoreOldAccounts = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = options?.silent ?? false;
      const sources = await collectLocalAccountSources({ currentState: state });
      const plan = planAccountRestore({ existingProfiles: state.profiles, sources });
      const emptyResult: AccountRestoreResult = {
        ok: true,
        inserted: 0,
        updated: 0,
        unchanged: plan.unchanged.length,
        failed: [],
        skipped: plan.skipped.length,
        totalLocalAccounts: plan.unique,
        finishedAt: new Date().toISOString(),
      };

      if (plan.toInsert.length === 0 && plan.toUpdate.length === 0) {
        if (!silent) {
          notify(
            plan.unique === 0
              ? 'Aucun ancien compte retrouvé sur cet appareil : tout est déjà en place.'
              : `Les ${plan.unique} ancien(s) compte(s) de cet appareil sont déjà présents dans le Cloud.`,
            'success'
          );
        }
        return { plan, result: emptyResult };
      }

      // 1) Réinsertion locale : les fiches retrouvées rejoignent l’état courant.
      const usedIds = new Set(state.profiles.map((profile) => profile.id));
      const restoredProfiles: UserProfile[] = plan.toInsert.map((account) => {
        let id = account.profile.id;
        if (!id || usedIds.has(id)) {
          const base = `profile-restored-${account.profile.email.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;
          id = base;
          let suffix = 2;
          while (usedIds.has(id)) {
            id = `${base}-${suffix}`;
            suffix += 1;
          }
        }
        usedIds.add(id);
        return { ...account.profile, id };
      });

      const updatesByEmail = new Map(
        plan.toUpdate.map((account) => [account.profile.email.trim().toLowerCase(), account])
      );
      const mergedUpdates = new Map<string, UserProfile>();
      for (const existing of state.profiles) {
        const key = existing.email.trim().toLowerCase();
        const update = updatesByEmail.get(key);
        if (!update) continue;
        const merged = mergeRestorableProfiles(existing, update.profile);
        mergedUpdates.set(key, { ...merged.profile, id: existing.id });
      }

      const nextProfiles: UserProfile[] = [
        ...state.profiles.map(
          (existing) => mergedUpdates.get(existing.email.trim().toLowerCase()) ?? existing
        ),
        ...restoredProfiles,
      ];

      setState((prev) => ({ ...prev, profiles: nextProfiles }));

      // 2) Le registre Cloud suit immédiatement les comptes réinsérés.
      persistCloudLedger(
        upsertProfilesIntoLedger(
          cloudLedgerRef.current,
          nextProfiles.map((profile) => ({
            ...profile,
            ...(mergedUpdates.get(profile.email.trim().toLowerCase()) ?? {}),
          })),
          undefined,
          computeAccountSignatures(nextProfiles, state)
        )
      );

      const pushQueue: RestorableAccount[] = [
        ...plan.toInsert.map((account, index) => ({ ...account, profile: restoredProfiles[index] })),
        ...plan.toUpdate.map((account) => ({
          ...account,
          profile: mergedUpdates.get(account.profile.email.trim().toLowerCase()) ?? account.profile,
        })),
      ];

      if (!isSupabaseConfigured || !isOnline) {
        if (!silent) {
          notify(
            `${pushQueue.length} ancien(s) compte(s) réinséré(s) sur l’appareil. Envoi vers le Cloud dès le retour d’Internet.`,
            'warning'
          );
        }
        return {
          plan,
          result: {
            ...emptyResult,
            ok: false,
            inserted: plan.toInsert.length,
            updated: plan.toUpdate.length,
            failed: [],
          },
        };
      }

      // 3) Sauvegarde Cloud : chaque envoi réussi est relu dans le Cloud.
      const snapshot = buildPortableCloudSnapshot(state);
      const execution = await executeAccountRestore(
        { ...plan, toInsert: pushQueue, toUpdate: [], unchanged: plan.unchanged },
        { push: (profile) => upsertProfileToCloud(profile, snapshot, state.streakDays) }
      );

      const failedEmails = new Set(execution.failed.map((failure) => failure.email));
      let entries = cloudLedgerRef.current;
      for (const account of pushQueue) {
        const email = account.profile.email.trim().toLowerCase();
        const now = new Date().toISOString();
        if (failedEmails.has(account.profile.email) || failedEmails.has(email)) {
          entries = persistCloudLedger(
            markAccountFailure(entries, email, 'Réinsertion Cloud non confirmée.', now)
          );
          continue;
        }
        const verification = await verifyProfileInCloud(account.profile.email);
        const cloudId = verification.id ?? account.profile.id;
        entries = persistCloudLedger(markAccountSaved(entries, email, cloudId, now));
      }

      if (!silent) {
        notify(
          execution.failed.length === 0
            ? `Anciens comptes réinsérés et sauvegardés dans le Cloud — ${describeAccountRestoreResult(execution)}.`
            : `Anciens comptes réinsérés sur l’appareil ; ${execution.failed.length} sauvegarde(s) Cloud en échec, nouvelle tentative automatique.`,
          execution.failed.length === 0 ? 'success' : 'warning'
        );
      }

      return { plan, result: execution };
    },
    [state, isOnline, notify, persistCloudLedger]
  );

  // ——— v79.8 — ARCHIVAGE CLOUD DES COMPTES HORS CONNEXION ————————————
  // La réinsertion écarte, à raison, les comptes qui ne peuvent pas ouvrir de
  // session. Ceux-là sont les plus fragiles (ils n’existent que sur un
  // téléphone) : ils sont donc **archivés** dans le Cloud, sans aucun secret et
  // sans jamais réapparaître dans la liste de connexion. Une archive non
  // envoyée reste en file locale et repart seule dès qu’une session existe.
  const archiveOldAccounts = useCallback(
    async (options?: { silent?: boolean }): Promise<ArchiveReport> => {
      const silent = options?.silent ?? false;

      const readQueue = (): ArchiveCandidate[] => {
        try {
          const raw = window.localStorage.getItem(ARCHIVE_QUEUE_KEY);
          const parsed = raw ? JSON.parse(raw) : [];
          return Array.isArray(parsed) ? (parsed as ArchiveCandidate[]) : [];
        } catch {
          return [];
        }
      };
      const writeQueue = (items: ArchiveCandidate[]) => {
        try {
          window.localStorage.setItem(ARCHIVE_QUEUE_KEY, JSON.stringify(items.slice(0, 500)));
        } catch {
          /* stockage plein : la file sera reconstruite au prochain démarrage */
        }
      };

      const sources = await collectLocalAccountSources({ currentState: state });
      const plan = planAccountRestore({ existingProfiles: state.profiles, sources });
      const candidates = buildAccountArchives({ plan, sources, existingProfiles: state.profiles });

      // Les archives déjà en attente repartent avant les nouvelles.
      const byId = new Map<string, ArchiveCandidate>();
      for (const item of [...readQueue(), ...candidates]) {
        if (item?.id) byId.set(item.id, item);
      }
      const all = Array.from(byId.values());

      const report: ArchiveReport = {
        found: candidates.length,
        saved: 0,
        alreadyThere: 0,
        failed: 0,
        pending: 0,
        entries: [],
        finishedAt: new Date().toISOString(),
      };

      if (all.length === 0) {
        if (!silent) {
          notify(
            'Aucun compte hors connexion à archiver : tout ce que cet appareil contient peut se connecter.',
            'success'
          );
        }
        return report;
      }

      const remaining: ArchiveCandidate[] = [];

      for (const candidate of all) {
        const capturedAt =
          typeof candidate.payload?.capturedAt === 'string'
            ? candidate.payload.capturedAt
            : report.finishedAt;
        const record = {
          id: candidate.id,
          email: candidate.email,
          name: candidate.name,
          reason: candidate.reason,
          source_label: candidate.label,
          payload: candidate.payload,
          fingerprint: candidate.fingerprint,
          captured_at: capturedAt,
        };

        if (!isSupabaseConfigured || !isOnline) {
          remaining.push(candidate);
          report.entries.push({
            email: candidate.email,
            name: candidate.name,
            reason: candidate.reason,
            status: 'attente',
          });
          continue;
        }

        // Déjà préservée : aucun envoi inutile, l’archive n’est pas dupliquée.
        if (await verifyArchiveInCloud(candidate.id)) {
          report.alreadyThere += 1;
          report.entries.push({
            email: candidate.email,
            name: candidate.name,
            reason: candidate.reason,
            status: 'deja',
          });
          continue;
        }

        const sent = await archiveAccountToCloud(record);
        // v79.9 — sans session Cloud, l’archive n’est pas « en échec » : elle est
        // **en attente**, conservée en file, et repartira seule. Le dire autrement
        // serait faux.
        const waitingForSession = !sent.ok && /session cloud/i.test(sent.error ?? '');
        if (waitingForSession) {
          remaining.push(candidate);
          report.entries.push({
            email: candidate.email,
            name: candidate.name,
            reason: candidate.reason,
            status: 'attente',
          });
          continue;
        }

        const verified = sent.ok ? await verifyArchiveInCloud(candidate.id) : false;
        if (verified) {
          report.saved += 1;
          report.entries.push({
            email: candidate.email,
            name: candidate.name,
            reason: candidate.reason,
            status: 'cloud',
          });
          continue;
        }

        remaining.push(candidate);
        report.failed += 1;
        report.entries.push({
          email: candidate.email,
          name: candidate.name,
          reason: candidate.reason,
          status: 'echec',
        });
      }

      report.pending = remaining.length;
      writeQueue(remaining);

      if (!silent) {
        notify(
          report.failed === 0
            ? describeArchiveReport(report)
            : `${report.saved} archive(s) envoyée(s) ; ${report.failed} en attente, reprise automatique.`,
          report.failed === 0 ? 'success' : 'warning'
        );
      }

      return report;
    },
    [state, isOnline, notify]
  );

  /**
   * v80.28 — Achève une inscription interrompue par une coupure.
   *
   * Défaut mesuré en v80.27 : `createCloudAccount` (l'identité Supabase, sans
   * laquelle la RLS refuse `user_profiles_own_insert`) n'était appelée qu'à
   * l'instant de l'inscription. Un compte créé hors connexion n'avait donc
   * jamais d'identité : la reprise réessayait d'écrire la fiche, refusée à
   * chaque fois. Le compte ne partait jamais dans Supabase.
   *
   * Ici, la chaîne complète est rejouée dès le retour du réseau, **tant que
   * l'application reste ouverte** : mot de passe gardé en mémoire vive
   * (`registrationResume.ts`), identité Cloud → fiche → relecture de
   * vérification → Turso. Rien n'est écrit sur le disque.
   *
   * Deux garde-fous :
   *  - on ne remplace pas la session d'un **autre** compte ouverte sur
   *    l'appareil (sa fiche part quand même par `saveAllAccountsToCloud`) ;
   *  - un mot de passe définitivement refusé (compte déjà existant, adresse
   *    non confirmée) retire l'entrée : l'élève se connecte normalement.
   */
  const resumePendingRegistrations = useCallback(
    async (options?: { silent?: boolean }): Promise<{ pending: number; saved: number }> => {
      const pending = listPendingRegistrations();
      setPendingRegistrations(pending.length);
      if (pending.length === 0) return { pending: 0, saved: 0 };
      if (!isOnline || !isSupabaseConfigured) return { pending: pending.length, saved: 0 };
      if (registrationResumeInFlightRef.current) return { pending: pending.length, saved: 0 };

      registrationResumeInFlightRef.current = true;
      let saved = 0;
      try {
        const session = await currentCloudSession();
        const sessionEmail = session?.email ?? null;
        for (const registration of pending) {
          if (!isOnline) break;
          const profile = state.profiles.find(
            (item) => item.email.trim().toLowerCase() === registration.email
          );
          if (!profile) {
            forgetRegistration(registration.email);
            continue;
          }
          const entry = cloudLedgerRef.current.find((item) => item.email === registration.email);
          if (entry?.status === 'synced' && !entry.provisionedAt) {
            // Déjà confirmé entre-temps (autre écran, autre appareil).
            forgetRegistration(registration.email);
            continue;
          }
          if (sessionEmail && sessionEmail !== registration.email) {
            // Une autre session est ouverte : on ne la ferme pas de force.
            continue;
          }

          noteRegistrationAttempt(registration.email);
          const identity = await createCloudAccount(registration.email, registration.password);
          if (!identity.ok) {
            const reason = identity.message ?? `Identité Cloud non créée (${identity.failure ?? 'erreur'})`;
            noteRegistrationAttempt(registration.email, reason);
            persistCloudLedger(
              markAccountFailure(cloudLedgerRef.current, registration.email, reason, new Date().toISOString())
            );
            if (isUnrecoverableRegistrationError(reason) || identity.failure === 'invalid') {
              forgetRegistration(registration.email);
            }
            continue;
          }

          const target = identity.userId ? { ...profile, id: identity.userId } : profile;
          const snapshot = buildPortableCloudSnapshot(state);
          const res = await registerProfileToCloudWithRetry(target, snapshot, 2);
          if (!res.ok) {
            persistCloudLedger(
              markAccountFailure(
                cloudLedgerRef.current,
                registration.email,
                res.error ?? 'Cloud indisponible',
                new Date().toISOString()
              )
            );
            continue;
          }
          const verification = await verifyProfileInCloud(registration.email);
          if (!verification.present) {
            persistCloudLedger(
              markAccountFailure(
                cloudLedgerRef.current,
                registration.email,
                verification.error ?? 'Vérification Cloud négative',
                new Date().toISOString()
              )
            );
            continue;
          }
          const canonicalId = verification.id ?? target.id;
          persistCloudLedger(
            markAccountSaved(cloudLedgerRef.current, registration.email, canonicalId, new Date().toISOString())
          );
          if (canonicalId && canonicalId !== profile.id) {
            setState((prev) => {
              const mapped = applyCanonicalIds(prev.profiles, cloudLedgerRef.current);
              return {
                ...prev,
                profiles: mapped.profiles,
                activeProfileId:
                  prev.activeProfileId && mapped.activeIdMap[prev.activeProfileId]
                    ? mapped.activeIdMap[prev.activeProfileId]
                    : prev.activeProfileId,
              };
            });
          }
          forgetRegistration(registration.email);
          saved += 1;
          // v80.27 — la même reprise alimente Turso, sans action supplémentaire.
          await mirrorAccountsToTurso([{ ...target, id: canonicalId }], { force: true });
        }
        if (saved > 0) {
          setState((prev) => ({ ...prev, lastSyncAt: new Date().toISOString() }));
          if (!options?.silent) {
            notify(
              `${saved} compte(s) créé(s) hors connexion viennent d’être enregistrés dans le Cloud.`,
              'success'
            );
          }
        }
        return { pending: countPendingRegistrations(), saved };
      } finally {
        registrationResumeInFlightRef.current = false;
        setPendingRegistrations(countPendingRegistrations());
      }
    },
    [state, isOnline, notify, persistCloudLedger, mirrorAccountsToTurso]
  );

  // v80.28 — reprise des inscriptions interrompues : au démarrage, au retour du
  // réseau, au retour sur l'application, puis toutes les 30 s tant qu'il reste
  // un compte à confirmer. Aucun mot de passe n'est jamais écrit sur le disque.
  const resumePendingRegistrationsRef = useRef(resumePendingRegistrations);
  useEffect(() => {
    resumePendingRegistrationsRef.current = resumePendingRegistrations;
  }, [resumePendingRegistrations]);

  useEffect(() => {
    if (!hydrated || !isOnline || !isSupabaseConfigured) return undefined;
    if (pendingRegistrations === 0) return undefined;
    const first = window.setTimeout(() => {
      void resumePendingRegistrationsRef.current({ silent: true });
    }, 2_500);
    const timer = window.setInterval(() => {
      if (!isOnline) return;
      void resumePendingRegistrationsRef.current({ silent: true });
    }, 30_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [hydrated, isOnline, pendingRegistrations]);

  // Reprise automatique : tout compte non confirmé est renvoyé dès que possible.
  const unsavedAccountsSignature = useMemo(
    () =>
      cloudAccounts.entries
        // v80.27 — un compte absent de Turso compte aussi comme « à sauvegarder ».
        .filter((entry) => entry.status !== 'synced' || entry.turso?.status !== 'saved')
        .map((entry) => `${entry.email}:${entry.attempts}:${entry.turso?.status ?? 'pending'}`)
        .join('|'),
    [cloudAccounts]
  );

  useEffect(() => {
    if (!hydrated || !isOnline || !isSupabaseConfigured) return;
    if (!unsavedAccountsSignature) return;
    const timer = window.setTimeout(() => {
      void saveAllAccountsToCloud({ silent: true });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [hydrated, isOnline, unsavedAccountsSignature, saveAllAccountsToCloud]);

  // v80.5 — Couverture des comptes : une fois par jour, la session Cloud demande
  // au serveur de réparer les manques (identité sans fiche → profil, fiche
  // impossible à connecter → archive). Un ancien compte ne peut plus rester
  // prisonnier d'un appareil sans que personne ne le sache.
  useEffect(() => {
    if (!hydrated || !isOnline || !isSupabaseConfigured) return;
    const timer = window.setTimeout(() => {
      void ensureCloudAccountCoverage().then((result) => {
        const message = describeCoverage(result);
        if (message) notify(message, 'success');
      });
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [hydrated, isOnline, notify]);

  // v77.0 — au démarrage, les anciens comptes de l’appareil sont réinsérés puis
  // sauvegardés dans le Cloud, une seule fois par session, sans interrompre l’élève.
  const restoreOnceRef = useRef(false);
  const restoreOldAccountsRef = useRef(restoreOldAccounts);
  const archiveOldAccountsRef = useRef(archiveOldAccounts);
  useEffect(() => {
    restoreOldAccountsRef.current = restoreOldAccounts;
  }, [restoreOldAccounts]);
  useEffect(() => {
    archiveOldAccountsRef.current = archiveOldAccounts;
  }, [archiveOldAccounts]);

  useEffect(() => {
    if (!hydrated || !isOnline || !isSupabaseConfigured) return undefined;
    if (restoreOnceRef.current) return undefined;
    restoreOnceRef.current = true;
    const timer = window.setTimeout(() => {
      void restoreOldAccountsRef.current({ silent: true }).then(() => {
        // v79.8 — puis les comptes qui ne peuvent pas se connecter sont
        // archivés : le Cloud garde une copie de tout, pas seulement du
        // connectable.
        void archiveOldAccountsRef.current({ silent: true });
      });
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [hydrated, isOnline]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleOnline = () => {
      // v80.28 — une inscription coupée repart en premier (identité → fiche →
      // vérification), puis la sauvegarde générale.
      void resumePendingRegistrationsRef.current({ silent: true }).then(() => {
        void saveAllAccountsToCloud({ force: true });
      });
      // v79.8 — les archives laissées en attente repartent au retour du réseau.
      void archiveOldAccountsRef.current({ silent: true });
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void resumePendingRegistrationsRef.current({ silent: true });
        void saveAllAccountsToCloud({ silent: true });
        void archiveOldAccountsRef.current({ silent: true });
      }
    };
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [saveAllAccountsToCloud]);

  useEffect(() => {
    if (!hydrated) return undefined;
    const timer = window.setInterval(() => {
      if (!isOnline || !isSupabaseConfigured) return;
      // v64.0 — l’appel recalcule les empreintes : un compte modifié entre-temps
      // redevient « à sauvegarder », rien n’est renvoyé inutilement sinon.
      void saveAllAccountsToCloud({ silent: true });
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [hydrated, isOnline, saveAllAccountsToCloud]);

  // ——— v64.0 — sauvegarde Cloud automatique et continue de CHAQUE compte
  const cloudBackupTrigger = useMemo(
    () => (hydrated ? computeBackupTrigger(state.profiles, state) : ''),
    [hydrated, state]
  );

  // Référence stable : l’identité de la fonction change à chaque rendu, elle ne doit
  // pas relancer le minuteur (sinon un écran animé reporterait l’envoi indéfiniment).
  const saveAllAccountsRef = useRef(saveAllAccountsToCloud);
  useEffect(() => {
    saveAllAccountsRef.current = saveAllAccountsToCloud;
  }, [saveAllAccountsToCloud]);

  useEffect(() => {
    if (!hydrated || !cloudBackupTrigger) return undefined;
    if (!isOnline || !isSupabaseConfigured) return undefined;
    if (typeof window === 'undefined') return undefined;
    // Anti-rebond : on laisse l’élève terminer son action (QCM, fiche, note…)
    // avant d’envoyer, pour ne pas écrire dix fois par minute dans le Cloud.
    const timer = window.setTimeout(() => {
      void saveAllAccountsRef.current({ silent: true });
    }, AUTO_BACKUP_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [hydrated, cloudBackupTrigger, isOnline]);

  // v80.16 — les contenus de la vague lycée arrivent à l’ouverture d’une
  // matière : ce compteur force le recalcul des listes dérivées.
  const [catalogueVersion, setCatalogueVersion] = useState(0);
  const ensureLyceeContent = useCallback((subjectId: string) => {
    const added = ensureLyceeCompanions(subjectId);
    if (added > 0) setCatalogueVersion((version) => version + 1);
    return added;
  }, []);

  const allQuestions = useMemo(
    () => [...QUESTIONS, ...state.customQuestions],
    [state.customQuestions, catalogueVersion]
  );

  const allFiches = useMemo(
    () => [...FICHES, ...state.customFiches],
    [state.customFiches, catalogueVersion]
  );

  const allFlashcards = useMemo(
    () => [...FLASHCARDS, ...state.customFlashcards],
    [state.customFlashcards, catalogueVersion]
  );

  const syncStatus: SyncStatus = useMemo(() => {
    if (Object.keys(downloadingIds).length > 0) return 'downloading';
    if (!isOnline) return 'offline';
    if (syncFailed || state.simulateSyncError) return 'error';
    if (syncingNow || state.syncQueue.length > 0) return 'pending';
    return 'synced';
  }, [downloadingIds, isOnline, syncFailed, state.simulateSyncError, syncingNow, state.syncQueue.length]);

  const enqueueSync = useCallback((action: string, label: string, sizeKb = 4) => {
    setState((prev) => ({
      ...prev,
      syncQueue: [
        ...prev.syncQueue,
        {
          id: `sq-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          action,
          label,
          createdAt: new Date().toISOString(),
          sizeKb,
          retries: 0,
        },
      ],
    }));
  }, []);

  const logSecurityEvent = useCallback((event: SecurityEvent) => {
    setState((prev) => {
      const sec = prev.security ?? createInitialSecurityState();
      return {
        ...prev,
        security: {
          ...sec,
          blockedCount: sec.blockedCount + (event.blocked ? 1 : 0),
          quarantinedCount:
            sec.quarantinedCount +
            (event.blocked && (event.severity === 'high' || event.severity === 'critical') ? 1 : 0),
          events: [event, ...sec.events].slice(0, 60),
        },
      };
    });
  }, []);

  /**
   * Enregistre une tentative d'escalade « Admin__ » : blocage immédiat, coupure de session,
   * bannissement d'identité et verrouillage progressif de l'application.
   * Le Propriétaire n'est jamais banni automatiquement (risque de verrouillage définitif),
   * mais sa session est coupée et la tentative reste journalisée en critique.
   */
  const registerAdminEscalation = useCallback(
    (
      source: string,
      hit: AdminCommandHit,
      identityHint?: string | null
    ): { level: number; minutes: number; until: string } => {
      const sec = state.security ?? createInitialSecurityState();
      const now = Date.now();
      const lastMs = sec.adminLastAttemptAt ? Date.parse(sec.adminLastAttemptAt) : 0;
      const withinWindow =
        !Number.isNaN(lastMs) && lastMs > 0 && now - lastMs < ADMIN_REHABILITATION_MS;
      const attempts = (withinWindow ? sec.adminCommandAttempts ?? 0 : 0) + 1;
      const policy = computeAdminLockdown(attempts, now);

      const active = state.profiles.find((p) => p.id === state.activeProfileId) ?? null;
      const ownerSession = isOwnerProfile(active);
      let identities = [...(sec.adminBlockedIdentities ?? [])];
      if (!ownerSession) {
        const candidates = [identityHint, active?.email];
        for (const candidate of candidates) {
          if (!candidate) continue;
          if (isOwnerEmail(candidate)) continue;
          identities = addBannedIdentity(identities, candidate);
        }
      }

      clearTwoFactorSessionVerification();
      setTwoFactorVerifiedProfileId(null);

      setState((prev) => {
        const pSec = prev.security ?? createInitialSecurityState();
        const ev: SecurityEvent = {
          id: `sec-adm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          timestamp: new Date(now).toISOString(),
          category: 'PRIVILEGE_ESCALATION',
          severity: 'critical',
          source,
          ruleId: hit.ruleId,
          description: `${hit.description} Niveau de blocage ${policy.level} : accès verrouillé ${formatAdminDuration(policy.minutes)}.`,
          blocked: true,
          sampleSnippet: hit.excerpt.slice(0, 70),
        };
        return {
          ...prev,
          activeProfileId: null,
          security: {
            ...pSec,
            adminCommandAttempts: attempts,
            adminLockdownLevel: policy.level,
            adminLockdownUntil: policy.until,
            adminLastAttemptAt: new Date(now).toISOString(),
            adminBlockedIdentities: identities,
            // v80.8 — un bannissement local est borné : un faux positif ne peut
            // plus enfermer l'élève (ni le Propriétaire) hors de son compte.
            adminBanUntil: new Date(now + ADMIN_BAN_DURATION_MINUTES * 60_000).toISOString(),
            blockedCount: pSec.blockedCount + 1,
            quarantinedCount: pSec.quarantinedCount + 1,
            events: [ev, ...pSec.events].slice(0, 60),
          },
        };
      });

      notify(
        ownerSession
          ? `🚨 Commande « Admin__ » bloquée (${hit.ruleId}). Session Propriétaire coupée et accès verrouillé ${formatAdminDuration(policy.minutes)}.`
          : `🚨 Commande « Admin__ » bloquée (${hit.ruleId}). Accès verrouillé ${formatAdminDuration(policy.minutes)} ; l’identité est écartée ${formatAdminDuration(ADMIN_BAN_DURATION_MINUTES)} (levée automatique ensuite).`,
        'error'
      );

      return { level: policy.level, minutes: policy.minutes, until: policy.until };
    },
    [state, notify]
  );

  const guardInput = useCallback(
    (
      source: string,
      rawText: string,
      maxLength = 4000,
      identityHint?: string | null
    ): {
      allowed: boolean;
      cleanText: string;
      threat?: ReturnType<typeof inspectTextInput>;
    } => {
      const secCfg = state.security?.config ?? DEFAULT_SECURITY_CONFIG;
      const check = inspectTextInput(rawText, secCfg, maxLength);

      // Garde anti-escalade « Admin__ » : blocage + verrouillage immédiat de l'application.
      if (!check.safe && check.category === 'PRIVILEGE_ESCALATION') {
        const hit = detectAdminCommand(rawText);
        if (hit) {
          const isSecret = /mot de passe|pin|secret|jeton/i.test(source);
          const isIdentityField = /nom|e-?mail|profil|connexion|inscription/i.test(source);
          const hint = identityHint ?? (isIdentityField && !isSecret ? rawText : null);
          registerAdminEscalation(source, hit, hint);
        }
        return { allowed: false, cleanText: '', threat: check };
      }

      if (!check.safe) {
        const ev: SecurityEvent = {
          id: `sec-waf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          timestamp: new Date().toISOString(),
          category: check.category ?? 'WAF_XSS',
          severity: check.severity ?? 'high',
          source,
          ruleId: check.ruleId ?? 'WAF-BLOCK',
          description: check.description ?? 'Contenu malveillant bloqué par le pare-feu.',
          blocked: true,
          sampleSnippet: rawText.slice(0, 70),
        };
        logSecurityEvent(ev);
        notify(`🛡️ Pare-feu : ${ev.description}`, 'error');
        return { allowed: false, cleanText: check.sanitizedText, threat: check };
      }
      return { allowed: true, cleanText: check.sanitizedText, threat: check };
    },
    [state.security?.config, logSecurityEvent, notify, registerAdminEscalation]
  );

  /** Aperçu sans effet de bord (simulation à blanc dans le Centre de Sécurité). */
  const previewAdminGuard = useCallback((text: string) => previewAdminCommand(text), []);

  /** Levée du verrouillage par le seul compte Propriétaire (e-mail + mot de passe PBKDF2). */
  const releaseAdminLockdown = useCallback(
    async (
      email: string,
      password: string,
      options?: { clearBans?: boolean }
    ): Promise<{ ok: boolean; error?: string }> => {
      const emailKey = normalizeIdentityKey(email);
      const target = state.profiles.find(
        (p) => isOwnerProfile(p) && normalizeIdentityKey(p.email) === emailKey
      );
      // v80.8 — le déblocage n'est plus seulement local. Si l'empreinte de cet
      // appareil manque ou ne correspond pas (fiche ancienne, autre appareil,
      // profil absent du navigateur), c'est **le serveur** qui tranche : il
      // accepte le mot de passe enregistré dans la base. Avant, le Propriétaire
      // restait enfermé derrière « ACCÈS BLOQUÉ » alors que son mot de passe
      // était correct — la base enregistrait même des connexions réussies.
      let valid = false;
      if (target?.passwordHash) {
        valid = await verifyPasswordHash(password, target.passwordHash);
      }
      let verifiedOwnerEmail = Boolean(target);
      if (!valid && isSupabaseConfigured) {
        const server = await establishCloudSession(emailKey, password).catch(() => null);
        const serverRole =
          typeof server?.serverProfile?.role === 'string' ? String(server.serverProfile.role) : '';
        const ownerIdentity = isOwnerEmail(email) || serverRole === 'owner' || Boolean(target);
        const serverAccepted = Boolean(server && (server.ok || server.serverProfile));
        if (serverAccepted && ownerIdentity) {
          valid = true;
          verifiedOwnerEmail = true;
        }
      }
      if (!valid) {
        logSecurityEvent({
          id: `sec-adm-unlock-fail-${Date.now()}`,
          timestamp: new Date().toISOString(),
          category: 'PRIVILEGE_ESCALATION',
          severity: 'critical',
          source: 'Déblocage Propriétaire (Admin__)',
          ruleId: 'ADM-UNLOCK-FAIL',
          description: 'Tentative de levée du blocage anti-escalade refusée : mot de passe Propriétaire invalide.',
          blocked: true,
        });
        return {
          ok: false,
          error:
            target || isOwnerEmail(email)
              ? 'Mot de passe Propriétaire refusé (vérifié ici **et** sur le serveur). Le blocage est maintenu.'
              : 'Seul le compte Propriétaire vérifié peut lever un verrouillage anti-escalade.',
        };
      }

      setState((prev) => {
        const pSec = prev.security ?? createInitialSecurityState();
        const ev: SecurityEvent = {
          id: `sec-adm-unlock-${Date.now()}`,
          timestamp: new Date().toISOString(),
          category: 'SYSTEM_AUDIT',
          severity: 'info',
          source: 'Déblocage Propriétaire (Admin__)',
          ruleId: 'ADM-UNLOCK-OK',
          description: `Verrouillage anti-escalade levé par le Propriétaire (${target?.email ?? emailKey}) après vérification du mot de passe (locale ou serveur). Liste des identités bannies purgée.`,
          blocked: false,
        };
        return {
          ...prev,
          security: {
            ...pSec,
            adminCommandAttempts: 0,
            adminLockdownLevel: 0,
            adminLockdownUntil: null,
            adminLastAttemptAt: null,
            // v80.8 — le Propriétaire vérifié repart d'une ardoise nette : garder son
            // identité bannie le ré-enfermerait dès la connexion suivante.
            adminBlockedIdentities: [],
            adminBanUntil: null,
            events: [ev, ...pSec.events].slice(0, 60),
          },
        };
      });
      notify('✅ Verrouillage anti-escalade levé par le Propriétaire. Journal conservé.', 'success');
      return { ok: true };
    },
    [state.profiles, logSecurityEvent, notify]
  );

  /**
   * v80.8 — Réinitialisation de la **seule** protection locale.
   * Ne touche jamais aux comptes, aux cours, aux notes ni aux progrès : utile
   * quand un verrouillage ou un bannissement local hérité refuse une connexion
   * que le serveur accepte.
   */
  const resetLocalSecurityGuard = useCallback(() => {
    setState((prev) => ({
      ...prev,
      activeProfileId: null,
      security: createInitialSecurityState(),
    }));
    setScreen('auth');
    notify(
      'Protection locale réinitialisée : verrouillage, bannissement et compteurs remis à zéro. Tes comptes, cours et progrès sont intacts — reconnecte-toi avec ton adresse.',
      'success'
    );
  }, [notify]);

  /**
   * v80.18 — Synchronisation : silencieuse quand elle est automatique.
   *
   * Capture du 12 décembre 2026, écran d'accueil de l'application : deux bandeaux
   * rouges identiques « Erreur de synchronisation Supabase : Erreur réseau
   * Supabase. Tes données restent sauvegardées sur cet appareil. »
   *
   * Causes : (a) l'échec laissait la file pleine, donc l'effet de reprise
   * relançait un envoi toutes les 1,5 s et chaque échec ajoutait un bandeau ;
   * (b) le message exposait le nom du service et l'erreur brute.
   *
   * Désormais : reprise espacée (30 s → 10 min), message calme et unique, et
   * **aucun bandeau** pour une reprise automatique — la pastille de
   * synchronisation dit déjà l'état. Le détail technique part au diagnostic.
   */
  const syncAttemptsRef = useRef<{ failures: number; lastFailureAt: number | null }>({
    failures: 0,
    lastFailureAt: null,
  });

  const syncNow = useCallback(async (options?: { trigger?: SyncTrigger }) => {
    const trigger: SyncTrigger = options?.trigger ?? 'manual';
    /** Un échec automatique ne parle pas ; un échec demandé reste calme. */
    const announce = (text: string | null, tone: 'success' | 'warning' | 'error' | 'info') => {
      const safe = safeSyncMessage(text);
      if (safe) notify(safe, tone);
    };
    if (!isOnline) {
      announce(syncOutcomeMessage({ trigger, ok: false, offline: true }), 'warning');
      return;
    }
    const secCfg = state.security?.config ?? DEFAULT_SECURITY_CONFIG;
    if (secCfg.rateLimitEnabled) {
      const rl = checkRateLimit('sync_cloud', 6, 60_000);
      if (!rl.allowed) {
        notify(`Anti-flood actif : patiente ${rl.retryAfterSec}s avant une nouvelle synchro.`, 'warning');
        return;
      }
    }
    if (state.simulateSyncError) {
      setSyncFailed(true);
      announce('Synchronisation impossible pour le moment (erreur simulée). Nouvel essai automatique ultérieur.', 'warning');
      return;
    }
    setSyncingNow(true);
    setSyncFailed(false);

    if (isSupabaseConfigured && activeProfile) {
      const result = await syncStateWithSupabase(state, activeProfile);
      if (!result.ok) {
        setSyncingNow(false);
        const kind = classifySyncFailure(result.errorMessage);
        // v80.33 — une coupure réseau n'est pas une erreur de l'application :
        // la pastille reste « en attente » (calme) et rien ne s'affiche.
        setSyncFailed(kind !== 'network');
        // Reprise espacée : plus de boucle toutes les 1,5 s.
        syncAttemptsRef.current = {
          failures: syncAttemptsRef.current.failures + 1,
          lastFailureAt: Date.now(),
        };
        // Le détail technique reste utile — mais côté diagnostic, jamais à l'écran.
        void reportCloudIncident({
          stage: 'sync',
          code: (result.errorMessage ?? 'réseau indisponible').slice(0, 180),
          detail: { trigger, failures: syncAttemptsRef.current.failures, kind },
        });
        if (isNetworkFailure(result.errorMessage)) {
          // Rien n'est perdu : la file reste intacte, la reprise est programmée.
          if (trigger === 'manual') announce(SYNC_OFFLINE_MESSAGE, 'warning');
          return;
        }
        announce(syncOutcomeMessage({ trigger, ok: false }), 'warning');
        return;
      }

      setState((prev) => {
        const existingQIds = new Set(prev.customQuestions.map((q) => q.id));
        const newQs = result.pulledQuestions.filter((q) => !existingQIds.has(q.id));
        const existingFIds = new Set(prev.customFiches.map((f) => f.id));
        const newFs = result.pulledFiches.filter((f) => !existingFIds.has(f.id));
        const prevSec = prev.security ?? createInitialSecurityState();
        const cloudThreats = result.blockedCloudThreats ?? [];
        return {
          ...prev,
          syncQueue: [],
          sessions: prev.sessions.map((s) => ({ ...s, synced: true })),
          customQuestions: [...newQs, ...prev.customQuestions],
          customFiches: [...newFs, ...prev.customFiches],
          ownerSettings: result.pulledOwnerSettings ?? prev.ownerSettings,
          lastSyncAt: new Date().toISOString(),
          security: {
            ...prevSec,
            blockedCount: prevSec.blockedCount + cloudThreats.length,
            quarantinedCount: prevSec.quarantinedCount + cloudThreats.length,
            events: [...cloudThreats, ...prevSec.events].slice(0, 60),
          },
        };
      });
      // v80.34 — le Cloud a peut-être changé le plan (Premium offert par le
      // Propriétaire, paiement validé, retour au gratuit) : l'appareil l'adopte
      // et l'élève l'apprend en une phrase calme.
      if (result.pulledPlan?.adoptedFromCloud || result.pulledPlan?.roleAdoptedFromCloud) {
        const previousPlan = activeProfile.plan;
        const previousRole = activeProfile.role ?? 'user';
        const adopted = result.pulledPlan;
        setState((prev) => ({
          ...prev,
          profiles: prev.profiles.map((p) =>
            p.id === activeProfile.id
              ? applyAdoptedPlan(p, adopted)
              : p
          ),
        }));
        const message = planChangeAnnouncement(previousPlan, adopted.plan, adopted.premiumUntil);
        if (message) notify(message.text, message.tone);
        // v80.35 — un rôle accordé depuis la console s'annonce aussi (une fois).
        const accessMessage = accessChangeAnnouncement(previousRole, adopted.role);
        if (accessMessage) notify(accessMessage.text, accessMessage.tone);
      }
      setSyncingNow(false);
      syncAttemptsRef.current = { failures: 0, lastFailureAt: null };
      announce(syncOutcomeMessage({ trigger, ok: true }), 'success');
      return;
    }

    await new Promise((r) => window.setTimeout(r, 450));
    setState((prev) => ({
      ...prev,
      syncQueue: [],
      sessions: prev.sessions.map((s) => ({ ...s, synced: true })),
      lastSyncAt: new Date().toISOString(),
    }));
    setSyncingNow(false);
    syncAttemptsRef.current = { failures: 0, lastFailureAt: null };
    announce(syncOutcomeMessage({ trigger, ok: true }), 'success');
  }, [isOnline, state, activeProfile, notify]);

  /**
   * v80.18 — Reprise automatique **silencieuse** et **espacée**.
   *
   * Avant : file non vide + échec = nouvel envoi toutes les 1,5 s, donc un
   * bandeau d'erreur à chaque tentative (deux visibles à l'écran sur la capture).
   * Maintenant : une tentative, puis 30 s, 1 min, 2 min, 5 min, 10 min, sans
   * aucun message — c'est la pastille de synchronisation qui informe.
   */
  useEffect(() => {
    if (!isOnline || state.syncQueue.length === 0 || state.simulateSyncError || syncingNow) return;
    const { failures, lastFailureAt } = syncAttemptsRef.current;
    const now = Date.now();
    const ready = canAttemptSync({ failures, lastFailureAt, now });
    const delay = ready
      ? 1500
      : Math.max(1500, (lastFailureAt ?? now) + nextSyncDelayMs(failures) - now);
    const t = window.setTimeout(() => {
      void syncNow({ trigger: 'auto' });
    }, delay);
    return () => window.clearTimeout(t);
  }, [isOnline, state.syncQueue.length, state.simulateSyncError, syncingNow, syncNow]);

  const navigate = useCallback((next: ScreenId) => {
    setScreen(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const toggleSimulatedOffline = useCallback(() => {
    setState((prev) => {
      const nextOffline = !prev.simulatedOffline;
      notify(
        nextOffline
          ? 'Coupure réseau simulée activée — teste l’application sans connexion !'
          : 'Connexion rétablie — synchronisation prête.',
        nextOffline ? 'warning' : 'success'
      );
      return { ...prev, simulatedOffline: nextOffline };
    });
  }, [notify]);

  const toggleSimulateSyncError = useCallback(() => {
    setState((prev) => {
      const next = !prev.simulateSyncError;
      setSyncFailed(next);
      return { ...prev, simulateSyncError: next };
    });
  }, []);

  const registerAccount = useCallback(
    async (input: {
      name: string;
      email: string;
      password: string;
      category: UserCategory;
      policyAccepted?: boolean;
    }) => {
      // v74.0 — aucun compte n’est créé sans accord explicite sur la politique.
      if (!input.policyAccepted) {
        return {
          ok: false,
          error:
            'La politique de confidentialité et des cookies doit être lue et acceptée avant la création du compte.',
        };
      }
      const consentRecord = writeConsent({
        choices: readConsent()?.choices ?? { necessary: true, measurement: false, communications: false },
        source: 'registration',
      });
      const secCfg = state.security?.config ?? DEFAULT_SECURITY_CONFIG;
      if (secCfg.rateLimitEnabled) {
        const rl = checkRateLimit('auth_register', 5, 60_000);
        if (!rl.allowed) {
          logSecurityEvent({
            id: `sec-rl-reg-${Date.now()}`,
            timestamp: new Date().toISOString(),
            category: 'RATE_LIMIT',
            severity: 'medium',
            source: 'Inscription compte',
            ruleId: 'WAF-RL-REG',
            description: 'Trop de tentatives d’inscription rapprochées bloquées.',
            blocked: true,
          });
          return { ok: false, error: `Trop de tentatives. Réessaie dans ${rl.retryAfterSec} secondes.` };
        }
      }

      const secState = state.security ?? createInitialSecurityState();
      if (isIdentityBanned(secState, input.email) || isIdentityBanned(secState, input.name)) {
        logSecurityEvent({
          id: `sec-adm-ban-reg-${Date.now()}`,
          timestamp: new Date().toISOString(),
          category: 'PRIVILEGE_ESCALATION',
          severity: 'critical',
          source: 'Inscription (Identité bannie)',
          ruleId: 'ADM-BAN-002',
          description:
            'Inscription refusée : cet e-mail ou ce nom est banni définitivement après une tentative de prise de contrôle « Admin__ ».',
          blocked: true,
        });
        return {
          ok: false,
          error:
            'Inscription refusée : cette identité est bannie après une tentative de prise de contrôle. Contacte le Propriétaire.',
        };
      }

      const nameGuard = guardInput('Inscription (Nom)', input.name, 100, input.email);
      const emailGuard = guardInput('Inscription (E-mail)', input.email, 140, input.email);
      if (!nameGuard.allowed || !emailGuard.allowed) {
        if (
          nameGuard.threat?.category === 'PRIVILEGE_ESCALATION' ||
          emailGuard.threat?.category === 'PRIVILEGE_ESCALATION'
        ) {
          return {
            ok: false,
            error:
              'Commande privilégiée « Admin__ » détectée : inscription refusée, identité bannie et accès verrouillé.',
          };
        }
        return { ok: false, error: 'Entrée bloquée par le pare-feu anti-injection.' };
      }

      const pwdAdminHit = detectAdminCommand(input.password);
      if (pwdAdminHit) {
        const policy = registerAdminEscalation(
          'Inscription (Mot de passe)',
          pwdAdminHit,
          emailGuard.cleanText
        );
        return {
          ok: false,
          error: `Commande privilégiée « Admin__ » détectée dans le mot de passe : inscription refusée, accès bloqué ${formatAdminDuration(
            policy.minutes
          )} et identité bannie.`,
        };
      }

      const trimmedEmail = emailGuard.cleanText.toLowerCase();
      if (state.ownerSettings && !state.ownerSettings.registrationsOpen && trimmedEmail !== 'toudjingarlionelngarleje@gmail.com') {
        return {
          ok: false,
          error: 'Les nouvelles inscriptions sont temporairement fermées par le Propriétaire.',
        };
      }
      // v76.1 — validation stricte (zod) : nom, e-mail normalisé, mot de passe
      // de 8 caractères minimum, catégorie non vide. Message précis par champ.
      const registrationCheck = validate(registrationInputSchema, {
        name: nameGuard.cleanText,
        email: trimmedEmail,
        password: input.password,
        category: input.category,
      });
      if (!registrationCheck.ok) {
        return { ok: false, error: registrationCheck.message };
      }

      if (secCfg.bruteForceProtection) {
        const pwdAudit = evaluatePasswordStrength(input.password);
        if (pwdAudit.isCompromisedCommon) {
          logSecurityEvent({
            id: `sec-pwd-${Date.now()}`,
            timestamp: new Date().toISOString(),
            category: 'BRUTEFORCE_AUTH',
            severity: 'medium',
            source: 'Politique de mots de passe',
            ruleId: 'ZT-PWD-WEAK',
            description: 'Création de compte refusée : mot de passe compromis courant détecté.',
            blocked: true,
          });
          return {
            ok: false,
            error:
              'Mot de passe trop courant ou compromis (ex. 123456, azerty, password). Choisis un mot de passe plus sûr.',
          };
        }
      }

      const existing = state.profiles.find((p) => p.email.toLowerCase() === trimmedEmail);
      if (existing) {
        return {
          ok: false,
          error:
            'Un compte existe déjà avec cette adresse e-mail. Connecte-toi directement depuis l’onglet « Connexion ».',
        };
      }
      if (isOnline && isSupabaseConfigured) {
        // v74.2 — la vérification Cloud ne peut plus bloquer l’inscription :
        // au-delà de 5 s, on crée le compte localement et le Cloud est repris derrière.
        const existsInCloud = await Promise.race<boolean>([
          checkCloudEmailExists(trimmedEmail).catch(() => false),
          new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 5000)),
        ]);
        if (existsInCloud) {
          return {
            ok: false,
            error:
              'Un compte existe déjà avec cette adresse e-mail. Passe sur l’onglet « Connexion » pour te connecter directement sans recréer de compte.',
          };
        }
      }
      const passwordHash = await hashPassword(input.password);
      const examDate = new Date();
      examDate.setDate(examDate.getDate() + 60);

      const newProfile: UserProfile = applyOwnerEntitlements({
        id: `profile-${Date.now()}`,
        name: nameGuard.cleanText,
        email: trimmedEmail,
        passwordHash,
        category: input.category,
        country: 'Tchad',
        studyLevel: 'Terminale (Baccalauréat)',
        examId: 'bac-scientifique',
        selectedSubjectIds: ['maths', 'physique', 'svt'],
        examDate: formatIsoDate(examDate),
        currentLevel: 'intermediaire',
        dailyMinutes: 45,
        restDays: [0],
        targetScore: 70,
        plan: state.ownerSettings?.freePremiumEvent ? 'premium' : 'gratuit',
        createdAt: new Date().toISOString(),
        onboardingCompleted: false,
        consent: {
          policyVersion: consentRecord.policyVersion,
          acceptedAt: consentRecord.decidedAt,
          measurement: consentRecord.choices.measurement,
          communications: consentRecord.choices.communications,
        },
      });

      const finalProfile: UserProfile = newProfile;

      // v41.0 — tout nouveau compte entre IMMÉDIATEMENT dans le registre de sauvegarde Cloud
      // (il reste « en attente » tant que le Cloud ne l’a pas relu et confirmé).
      persistCloudLedger(upsertProfilesIntoLedger(cloudLedgerRef.current, [...state.profiles, newProfile]));

      // v80.28 — le mot de passe reste EN MÉMOIRE VIVE le temps que Supabase
      // confirme le compte : sans lui, l'identité Cloud ne peut plus être créée
      // après une coupure, et la fiche est refusée par la RLS indéfiniment.
      // Rien n'est écrit sur le disque (cf. `registrationResume.ts`).
      rememberRegistration({
        email: trimmedEmail,
        password: input.password,
        profileId: newProfile.id,
        name: newProfile.name,
      });
      setPendingRegistrations(countPendingRegistrations());

      // v74.2 — le compte est créé TOUT DE SUITE sur l’appareil. L’envoi au Cloud
      // se fait juste après, en arrière-plan : le bouton ne reste plus bloqué sur
      // « Vérification sécurisée… » quand le réseau est lent ou absent.
      setState((prev) => ({
        ...prev,
        profiles: [...prev.profiles, finalProfile],
        activeProfileId: finalProfile.id,
      }));
      setScreen('onboarding-exam');
      notify(
        cloudAccess.usable
          ? `Compte créé pour ${finalProfile.name} — enregistrement dans le Cloud en cours.`
          : `Compte créé sur cet appareil pour ${finalProfile.name} — enregistrement automatique sur le Cloud dès le retour d’Internet.`,
        'success'
      );

      if (cloudAccess.usable) {
        const initialSnapshot = buildPortableCloudSnapshot(state);
        void (async () => {
          persistCloudLedger(
            markAccountAttempt(cloudLedgerRef.current, newProfile.email, new Date().toISOString())
          );
          // v75.0 — l’identité Cloud (bcrypt côté serveur) est créée AVANT l’envoi
          // du profil : sans elle, la RLS refuse légitimement l’écriture.
          const cloudIdentity = await createCloudAccount(trimmedEmail, input.password);
          if (!cloudIdentity.ok) {
            persistCloudLedger(
              markAccountFailure(
                cloudLedgerRef.current,
                newProfile.email,
                `Identité Cloud non créée (${cloudIdentity.failure ?? 'erreur'})`,
                new Date().toISOString()
              )
            );
            enqueueSync(
              'register_cloud_pending',
              `Sécurisation du compte dans le Cloud : ${newProfile.name}`,
              4
            );
            return;
          }
          const cloudRes = await registerProfileToCloudWithRetry(newProfile, initialSnapshot, 2);
          if (!cloudRes.ok) {
            persistCloudLedger(
              markAccountFailure(
                cloudLedgerRef.current,
                newProfile.email,
                cloudRes.error ?? 'Cloud indisponible',
                new Date().toISOString()
              )
            );
            enqueueSync(
              'register_cloud_pending',
              `Enregistrement automatique sur le Cloud : ${newProfile.name}`,
              4
            );
            return;
          }
          const verification = await verifyProfileInCloud(newProfile.email);
          if (!verification.present) {
            persistCloudLedger(
              markAccountFailure(
                cloudLedgerRef.current,
                newProfile.email,
                verification.error ?? 'Vérification Cloud négative',
                new Date().toISOString()
              )
            );
            enqueueSync(
              'register_cloud_pending',
              `Enregistrement automatique sur le Cloud : ${newProfile.name}`,
              4
            );
            return;
          }
          persistCloudLedger(
            markAccountSaved(
              cloudLedgerRef.current,
              newProfile.email,
              verification.id ?? newProfile.id,
              new Date().toISOString()
            )
          );
          if (verification.id && verification.id !== newProfile.id) {
            const canonicalId = verification.id;
            setState((prev) => ({
              ...prev,
              profiles: prev.profiles.map((profile) =>
                profile.email === newProfile.email ? { ...profile, id: canonicalId } : profile
              ),
              activeProfileId:
                prev.activeProfileId === newProfile.id ? canonicalId : prev.activeProfileId,
            }));
          }
          setState((prev) => ({ ...prev, lastSyncAt: new Date().toISOString() }));
          // v80.27 — le compte qui vient d'être confirmé dans Supabase est
          // aussitôt écrit dans Turso, sans aucune action du Propriétaire.
          // Idempotent : rejouer l'inscription met la même ligne à jour.
          const mirrored = await mirrorAccountsToTurso(
            [{ ...newProfile, id: verification.id ?? newProfile.id }],
            { force: true }
          );
          // v80.28 — Supabase a confirmé : le mot de passe n'a plus à rester en mémoire.
          forgetRegistration(newProfile.email);
          setPendingRegistrations(countPendingRegistrations());
          notify(
            mirrored.ok
              ? `Compte de ${newProfile.name} enregistré et vérifié dans le Cloud et dans Turso.`
              : `Compte de ${newProfile.name} enregistré et vérifié dans le Cloud — copie Turso reprise automatiquement.`,
            mirrored.ok ? 'success' : 'warning'
          );
        })();
      } else {
        // Créé hors ligne ou pendant une coupure : enregistrement prioritaire au retour du réseau.
        // v80.28 — la reprise rejouera la chaîne COMPLÈTE (identité → fiche →
        // vérification) dès que le réseau revient, sans redemander le mot de passe.
        enqueueSync(
          'register_cloud_pending',
          `Enregistrement automatique sur le Cloud : ${newProfile.name}`,
          4
        );
      }

      return { ok: true };
    },
    [
      state,
      isOnline,
      cloudAccess,
      guardInput,
      logSecurityEvent,
      enqueueSync,
      notify,
      persistCloudLedger,
      mirrorAccountsToTurso,
    ]
  );

  const loginAccount = useCallback(
    async (email: string, password: string): Promise<LoginAccountResult> => {
      const sec = state.security ?? createInitialSecurityState();
      const secCfg = sec.config;

      // Anti-bruteforce — v80.7 : la vérification passe **toujours** d'abord.
      // Mesure du 13 décembre 2026 : la base a enregistré deux authentifications
      // réussies pour le compte propriétaire, et l'écran affichait pourtant un
      // verrouillage — parce qu'un compteur local hérité (et parfois un
      // `navigator.onLine` menteur) refusait la tentative avant toute
      // vérification. Un mot de passe correct ne doit jamais être refusé par une
      // protection locale : le compteur ne sert plus qu'à décrire un échec réel.
      // v80.7 — `navigator.onLine` n'est pas une preuve : un ordinateur derrière
      // un VPN, un proxy ou un Wi-Fi captif peut être « hors ligne » alors que
      // Supabase répond. On interroge donc le serveur dès que l'application est
      // configurée et que la coupure simulée n'est pas activée ; seul un échec
      // constaté du serveur sera traité comme un échec.
      const canReachCloud = isSupabaseConfigured && !Boolean(state.simulatedOffline);
      const lockout = evaluateLockout({
        enabled: secCfg.bruteForceProtection,
        lockoutUntil: sec.lockoutUntil,
        cloudUsable: canReachCloud,
        lockVersion: sec.lockoutVersion,
        currentVersion: APP_VERSION,
      });

      // Identité bannie après tentative de prise de contrôle « Admin__ » : refus immédiat.
      if (isIdentityBanned(sec, email)) {
        logSecurityEvent({
          id: `sec-adm-ban-${Date.now()}`,
          timestamp: new Date().toISOString(),
          category: 'PRIVILEGE_ESCALATION',
          severity: 'critical',
          source: 'Connexion (Identité bannie)',
          ruleId: 'ADM-BAN-001',
          description:
            'Connexion refusée : cette identité est bannie définitivement après une tentative de prise de contrôle par la commande « Admin__ ».',
          blocked: true,
          sampleSnippet: email.slice(0, 70),
        });
        const banMinutesLeft = Math.ceil(adminBanRemainingMs(sec ?? null) / 60_000);
        return {
          ok: false,
          error: `Identité écartée par la garde locale (saisie contenant « Admin__ »). Ce n’est pas un refus de ton mot de passe : le blocage se lève automatiquement dans ${formatAdminDuration(
            banMinutesLeft
          )}. Pour entrer tout de suite : écran de déblocage Propriétaire (mot de passe vérifié par le serveur) ou « Réinitialiser la protection locale » — tes données restent intactes.`,
        };
      }

      const emailGuard = guardInput('Connexion (E-mail)', email, 140, email);
      if (!emailGuard.allowed) {
        if (emailGuard.threat?.category === 'PRIVILEGE_ESCALATION') {
          const until = state.security?.adminLockdownUntil;
          return {
            ok: false,
            error: `Commande privilégiée « Admin__ » détectée : accès bloqué${
              until ? ` jusqu’à ${new Date(until).toLocaleTimeString('fr-FR')}` : ''
            }. Aucun rôle ne peut être obtenu par saisie.`,
          };
        }
        return { ok: false, error: 'Tentative d’injection bloquée par le pare-feu.' };
      }

      const pwdAdminHit = detectAdminCommand(password);
      if (pwdAdminHit) {
        const policy = registerAdminEscalation(
          'Connexion (Mot de passe)',
          pwdAdminHit,
          emailGuard.cleanText
        );
        return {
          ok: false,
          error: `Commande privilégiée « Admin__ » détectée dans le mot de passe : accès bloqué ${formatAdminDuration(
            policy.minutes
          )} et identité bannie.`,
        };
      }

      const trimmedEmail = emailGuard.cleanText.toLowerCase();
      const localFound =
        state.profiles.find((p) => p.email.toLowerCase() === trimmedEmail) ??
        // v73.0 — les comptes créés sans connexion dans les anciennes versions portent une
        // adresse interne : on les rouvre en saisissant simplement leur nom.
        state.profiles.find(
          (p) => isOfflineAccountEmail(p.email) && p.name.trim().toLowerCase() === trimmedEmail
        );
      if (localFound && isGoogleAccountProfile(localFound)) {
        return {
          ok: false,
          error:
            'Ce compte a été créé avec Google : touche « Continuer avec Google » pour entrer sans mot de passe.',
        };
      }

      // v76.1 — validation stricte de l’identité saisie. Un compte historique
      // hors-ligne s’ouvre encore avec son NOM : on valide alors comme un nom,
      // pas comme une adresse e-mail (aucune régression pour ces comptes).
      const identityCheck = trimmedEmail.includes('@')
        ? validate(emailSchema, emailGuard.cleanText)
        : validate(displayNameSchema, emailGuard.cleanText);
      if (!identityCheck.ok) {
        return { ok: false, error: identityCheck.message };
      }
      const passwordCheck = validate(loginPasswordSchema, password);
      if (!passwordCheck.ok) {
        return { ok: false, error: passwordCheck.message };
      }

      // Always consult Supabase Cloud when online so cross-device accounts, legacy accounts,
      // Owner entitlements, 2FA, and full progress (sessions, notes, flashcards) stay unified.
      // v63.0 — le Cloud est interrogé depuis TOUS les environnements (site,
      // PWA, APK). C’est ce qui permet de retrouver un compte créé ailleurs.
      // v74.2 — le Cloud ne bloque jamais la connexion : au-delà de 6 s, on
      // continue avec le compte de l’appareil et la synchronisation reprend ensuite.
      // v75.0 — La table `user_profiles` n’est plus lisible avec la clé publique :
      // il faut une session signée. On l’ouvre AVANT de lire le Cloud, avec le
      // mot de passe que l’élève vient de saisir (vérifié par le serveur).
      // v80.0 — le résultat de la session n’est plus jeté : la fonction renvoie
      // aussi la fiche vérifiée par le serveur, ce qui permet d’entrer même si
      // GoTrue n’a pas rendu de jeton.
      let cloudLogin: CloudSessionResult | null = null;
      if (canReachCloud && password) {
        // v80.7 — 20 s au lieu de 7 s : sur un réseau lent, le serveur répondait
        // « oui » après l’abandon du client, et l’application comptait cela
        // comme un mauvais mot de passe (cinq fois, puis verrouillage).
        cloudLogin = await Promise.race([
          establishCloudSession(trimmedEmail, password).catch(() => null),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 20000)),
        ]);
      }

      const cloudBundle = canReachCloud
        ? await Promise.race([
            fetchCloudAccountBundleByEmail(trimmedEmail).catch(() => null),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 15000)),
          ])
        : null;
      if (!localFound && cloudBundle && isGoogleAccountProfile(cloudBundle.profile)) {
        return {
          ok: false,
          error:
            'Ce compte est lié à Google. Utilise « Continuer avec Google » : aucune activation par mot de passe n’est nécessaire.',
        };
      }

      // Case 1: Account exists in Cloud without a Cloud password_hash yet (pre-v17 legacy user or Owner on a new device)
      const localPasswordOk = localFound
        ? await verifyPasswordHash(password, localFound.passwordHash)
        : false;

      if (!localPasswordOk && cloudBundle && cloudBundle.needsCloudPasswordActivation) {
        const cp = cloudBundle.profile;
        return {
          ok: false,
          requiresCloudActivation: true,
          legacyAccount: {
            id: cp.id,
            name: cp.name,
            email: cp.email,
            isOwner: isOwnerProfile(cp),
            role: cp.role ?? 'user',
            hasMfaPin: Boolean(cp.twoFactor?.enabled && cp.twoFactor?.pinHash),
            hasRecoveryCodes: Boolean(
              cp.twoFactor?.enabled && (cp.twoFactor?.recoveryCodeHashes?.length ?? 0) > 0
            ),
            sessionsCount: cloudBundle.cloudData.sessions.length,
            notesCount: cloudBundle.cloudData.notes.length,
            streakDays: cloudBundle.cloudData.streakDays,
          },
          error:
            'Ancien compte détecté sur le Cloud ! Active ton mot de passe Cloud ci-dessous pour le récupérer immédiatement.',
        };
      }

      const cloudPasswordOk =
        cloudBundle && !cloudBundle.needsCloudPasswordActivation
          ? await verifyPasswordHash(password, cloudBundle.profile.passwordHash)
          : false;

      // v80.0 — le serveur a vérifié le mot de passe (PBKDF2 en base) et renvoie
      // la fiche : même sans jeton GoTrue, la connexion est légitime. Auparavant
      // ce cas était compté comme « mauvais mot de passe », cinq fois de suite,
      // puis verrouillé — alors que le mot de passe était bon.
      const serverRow = cloudLogin?.serverProfile ?? null;
      const serverProfile = serverRow ? profileFromServerRow(serverRow) : null;
      const serverVerified = Boolean(serverProfile && cloudLogin?.userId);

      const authenticated = localPasswordOk || cloudPasswordOk || serverVerified;

      // v80.7 — aucune réponse du serveur (délai dépassé, réseau coupé) : ce
      // n'est pas un mot de passe faux. On ne compte rien et on le dit.
      if (!authenticated && canReachCloud && !cloudLogin && !cloudBundle) {
        // v80.9 — ne plus déboguer à l'aveugle : l'incident part au serveur avec
        // l'étape et le code observés (aucun secret, aucune donnée d'élève).
        void reportCloudIncident({
          stage: 'login',
          code: 'serveur-muet',
          detail: { cloud: cloudAccess.reason, version: APP_VERSION },
        });
        return {
          ok: false,
          networkIssue: true,
          cloudChecked: false,
          cloudAccountExists: false,
          error:
            'Le serveur n’a pas répondu (réseau lent ou coupé) : ce n’est PAS un refus de ton mot de passe, et rien n’a été compté. Vérifie ta connexion, puis touche à nouveau « Se connecter ».',
        };
      }

      if (!authenticated) {
        const nextFails = sec.failedLoginAttempts + 1;
        const triggerLock = secCfg.bruteForceProtection && nextFails >= 5;
        const lockUntil = triggerLock ? new Date(Date.now() + 5 * 60 * 1000).toISOString() : null;
        setState((prev) => {
          const pSec = prev.security ?? createInitialSecurityState();
          const ev: SecurityEvent = {
            id: `sec-bf-${Date.now()}`,
            timestamp: new Date().toISOString(),
            category: 'BRUTEFORCE_AUTH',
            severity: triggerLock ? 'critical' : 'medium',
            source: 'Authentification',
            ruleId: triggerLock ? 'ZT-BF-LOCKOUT' : 'ZT-BF-FAIL',
            description: triggerLock
              ? 'Verrouillage anti-bruteforce (5 min) déclenché après 5 tentatives échouées.'
              : `Échec de connexion (${nextFails}/5 avant verrouillage).`,
            blocked: triggerLock,
          };
          return {
            ...prev,
            security: {
              ...pSec,
              failedLoginAttempts: triggerLock ? 0 : nextFails,
              // v80.4 — un échec pendant un verrou actif ne doit pas le lever.
              lockoutUntil: nextLockoutUntil({
                triggerLock,
                lockUntil,
                current: pSec.lockoutUntil,
                remainingMs: lockout.remainingMs,
              }),
              // v80.7 — le verrou est étiqueté : une mise à jour l’annule.
              lockoutVersion: triggerLock ? APP_VERSION : pSec.lockoutVersion,
              blockedCount: pSec.blockedCount + (triggerLock ? 1 : 0),
              events: [ev, ...pSec.events].slice(0, 60),
            },
          };
        });
        // v63.0 — message honnête : on sait si le Cloud a été interrogé et si
        // le compte y existe. Fini le « e-mail ou mot de passe incorrect »
        // alors que le compte est bien dans le Cloud.
        const cloudMessage = cloudBundle
          ? `Le compte ${trimmedEmail} existe bien dans le Cloud, mais le mot de passe saisi ne correspond pas. Saisis le mot de passe créé sur ton autre appareil.`
          : canReachCloud
            ? `Le serveur a répondu : aucun compte avec l’adresse ${trimmedEmail}. Vérifie l’orthographe, ou crée le compte.`
            : `Impossible de joindre le serveur (${cloudAccess.label}). ${cloudAccess.hint}`;
        return {
          ok: false,
          cloudChecked: canReachCloud,
          cloudAccountExists: Boolean(cloudBundle),
          // v80.7 — le verrou ne s'applique **qu'après** un échec constaté, et le
          // message dit toujours comment en sortir (bon mot de passe = entrée).
          error: triggerLock
            ? '5 échecs enregistrés. Rien n’est bloqué : si tu retrouves le bon mot de passe, tu peux réessayer tout de suite — c’est le serveur qui tranche.'
            : cloudMessage,
        };
      }

      // Build unified profile preserving canonical Cloud ID, Owner entitlements, Cloud 2FA, and verified passwordHash
      const serverNormalized = serverProfile
        ? normalizeRestoredProfile(serverProfile, { allowMissingPassword: true })
        : null;
      const baseProfile: UserProfile = cloudBundle
        ? cloudBundle.profile
        : serverNormalized
          ? {
              ...(serverNormalized.profile as UserProfile),
              // L’empreinte locale est réécrite avec le mot de passe saisi : la
              // connexion suivante fonctionnera même hors ligne.
              passwordHash: await hashPasswordPBKDF2(password),
              id: String((serverRow?.id as string | undefined) ?? serverNormalized.profile.id),
            }
          : (localFound as UserProfile);
      const mergedTwoFactor = cloudBundle?.profile.twoFactor?.enabled
        ? cloudBundle.profile.twoFactor
        : localFound?.twoFactor ?? baseProfile.twoFactor;
      // v80.6 — le mot de passe vient d'être prouvé pour cette adresse : la fiche
      // locale **et** le Cloud reçoivent une empreinte PBKDF2. Sans cela, une
      // fiche dont l'empreinte venait de GoTrue (bcrypt) restait « sans mot de
      // passe » côté application, et un ancien compte ne pouvait pas revenir
      // hors connexion.
      const mergedPasswordHash = await hashPasswordPBKDF2(password);

      const normalizedFound = applyOwnerEntitlements({
        ...baseProfile,
        id: cloudBundle?.profile.id ?? baseProfile.id,
        passwordHash: mergedPasswordHash,
        twoFactor: mergedTwoFactor,
      });

      const restoredFromCloud = Boolean(cloudBundle && !localFound);
      const needs2fa = isTwoFactorMandatoryForProfile(normalizedFound);
      if (needs2fa) {
        clearTwoFactorSessionVerification();
        setTwoFactorVerifiedProfileId(null);
      }

      // v80.0 — sans jeton GoTrue, la progression arrive tout de même : le
      // serveur l’a renvoyée dans le même appel que la vérification du mot de
      // passe. Sans elle, l’élève entrerait dans un compte vide.
      const mergedCloudPatch = cloudBundle
        ? mergeCloudDataIntoState(state, cloudBundle.cloudData)
        : looksLikeCloudAccountData(cloudLogin?.cloudState)
          ? mergeCloudDataIntoState(
              state,
              cloudLogin?.cloudState as unknown as PortableCloudAccountData
            )
          : {};

      setState((prev) => {
        const pSec = prev.security ?? createInitialSecurityState();
        const filteredProfiles = prev.profiles.filter(
          (p) => p.email.toLowerCase() !== normalizedFound.email.toLowerCase()
        );
        const cloudPatch = cloudBundle
          ? mergeCloudDataIntoState(prev, cloudBundle.cloudData)
          : {};
        return {
          ...prev,
          ...cloudPatch,
          profiles: [...filteredProfiles, normalizedFound],
          activeProfileId: normalizedFound.id,
          lastSyncAt: cloudBundle ? new Date().toISOString() : prev.lastSyncAt,
          // v80.7 — une connexion prouvée efface le verrou et son étiquette.
          security: { ...pSec, failedLoginAttempts: 0, lockoutUntil: null, lockoutVersion: null },
        };
      });

      // Always ensure this authenticated account + its password hash + snapshot are synced to Cloud
      if (cloudAccess.usable) {
        const snapshot = buildPortableCloudSnapshot({
          ...state,
          ...mergedCloudPatch,
        });
        void upsertProfileToCloud(
          normalizedFound,
          snapshot,
          mergedCloudPatch.streakDays ?? state.streakDays
        );
      }

      // v80.17 — le mot de passe vient d'être prouvé : il reste en mémoire vive du
      // processus (jamais sur le disque) pour rouvrir la session Cloud en un geste
      // depuis l'écran des comptes, quand GoTrue n'a pas rendu de jeton.
      rememberCloudLogin(normalizedFound.email, password);

      setScreen(normalizedFound.onboardingCompleted ? 'dashboard' : 'onboarding-exam');
      notify(
        cloudLogin?.failure === 'session-not-opened'
          ? `Bienvenue ${normalizedFound.name} ! Ton mot de passe est vérifié par le serveur ; la synchronisation Cloud reprendra d’elle-même dès qu’une session s’ouvrira.`
          : needs2fa
          ? `Mot de passe vérifié pour ${normalizedFound.name}. Valide maintenant ta double authentification (2FA).`
          : restoredFromCloud
          ? `Bon retour ${normalizedFound.name} ! Compte et progression restaurés depuis le Cloud.`
          : `Bon retour, ${normalizedFound.name} ! Compte synchronisé avec le Cloud.`,
        needs2fa ? 'info' : 'success'
      );
      return { ok: true, cloudChecked: cloudAccess.usable, cloudAccountExists: Boolean(cloudBundle) };
    },
    [state, cloudAccess, guardInput, notify]
  );


  /* ------------------------------------------------------------------ */
  /* v67.0 — Connexion Google + session qui reste ouverte                */
  /* ------------------------------------------------------------------ */

  const [googleProvider, setGoogleProvider] = useState<GoogleProviderStatus | null>(null);
  const [googleSignInPending, setGoogleSignInPending] = useState(false);
  const [googleSignInBusy, setGoogleSignInBusy] = useState(false);

  const refreshGoogleProvider = useCallback(async () => {
    if (!isOnline || !isSupabaseConfigured) {
      setGoogleProvider({
        configured: false,
        checked: false,
        source: 'none',
        message: isOnline ? 'Cloud non configuré dans cette installation.' : 'Sans connexion : vérification impossible.',
      });
      return;
    }
    const status = await fetchGoogleProviderStatus();
    setGoogleProvider(status);
  }, [isOnline]);

  useEffect(() => {
    void refreshGoogleProvider();
  }, [refreshGoogleProvider]);

  const setKeepSignedIn = useCallback(
    (value: boolean) => {
      writeKeepSignedInPreference(value);
      setState((prev) => ({ ...prev, keepSignedIn: value }));
      notify(
        value
          ? 'Tu resteras connecté sur cet appareil : plus besoin de ressaisir ton mot de passe à chaque ouverture.'
          : 'Verrouillage automatique réactivé : la session se fermera après une longue inactivité.',
        'info'
      );
    },
    [notify]
  );

  /** Verrouille l’appareil sans fermer la session Google (déverrouillage immédiat). */
  const lockSession = useCallback(() => {
    clearTwoFactorSessionVerification();
    setTwoFactorVerifiedProfileId(null);
    setState((prev) => ({ ...prev, activeProfileId: null }));
    setScreen('auth');
    notify('Application verrouillée. Touche « Continuer avec Google » ou entre ton mot de passe pour revenir.', 'info');
  }, [notify]);

  /** Ouvre la connexion Google (navigateur sur mobile, redirection sur le web). */
  const startGoogleSignIn = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (googleSignInBusy) return { ok: false, error: 'Connexion Google déjà en cours.' };
    // v80.0 — ne jamais envoyer l’élève vers une page d’erreur JSON du serveur :
    // si Google n’est pas accepté par Supabase, la connexion par mot de passe
    // reste la seule voie, et on le dit ici, dans l’application.
    if (googleProvider?.configured === false) {
      return {
        ok: false,
        error:
          'La connexion Google n’est pas encore ouverte sur ce serveur. Utilise ton adresse e-mail et ton mot de passe : ils fonctionnent.',
      };
    }
    setGoogleSignInBusy(true);
    const res = await startGoogleOAuth();
    setGoogleSignInBusy(false);
    if (!res.ok) {
      // v80.5 — si le serveur refuse le fournisseur (« provider is not enabled »),
      // le bouton disparaît immédiatement au lieu de rouvrir une page d'erreur :
      // l'élève garde une voie qui marche (adresse + mot de passe).
      if (/provider is not enabled|unsupported provider/i.test(res.error ?? '')) {
        setGoogleProvider({
          configured: false,
          checked: true,
          source: 'settings',
          message: 'Le Propriétaire doit activer Google sur le serveur (voir le guide).',
        });
        const message =
          'La connexion Google n’est pas activée sur le serveur. Entre avec ton adresse et ton mot de passe : c’est la voie qui fonctionne.';
        notify(message, 'warning');
        return { ok: false, error: message };
      }
      notify(res.error ?? 'Connexion Google impossible.', 'error');
      return { ok: false, error: res.error };
    }
    setGoogleSignInPending(true);
    notify(
      'Termine la connexion dans ton navigateur : dès que c’est fait, tu reviens automatiquement ici.',
      'info'
    );
    return { ok: true };
  }, [googleSignInBusy, googleProvider, notify]);

  /**
   * Crée ou retrouve le compte local correspondant à l’identité Google vérifiée,
   * puis ouvre la session — sans mot de passe.
   */
  const attachGoogleIdentity = useCallback(
    async (identity: GoogleIdentity): Promise<{ ok: boolean; error?: string }> => {
      const email = identity.email.trim().toLowerCase();
      const localProfile =
        state.profiles.find((p) => p.email.trim().toLowerCase() === email) ?? null;

      let profile: UserProfile | null = localProfile;
      let cloudData: PortableCloudAccountData | null | undefined = null;

      if (!profile && isOnline && cloudAccess.usable) {
        const bundle = await fetchCloudAccountBundleByEmail(email);
        if (bundle) {
          profile = applyOwnerEntitlements({
            ...bundle.profile,
            authProvider: bundle.profile.authProvider === 'google' ? 'google' : 'password',
            googleSub: identity.sub,
          });
          cloudData = bundle.cloudData;
        }
      }

      let created = false;
      if (profile) {
        // Compte existant : on lie simplement l’identité Google, sans changer
        // la façon dont l’élève se connectait (mot de passe toujours possible).
        profile = applyOwnerEntitlements({
          ...profile,
          googleSub: identity.sub,
          authProvider: profile.authProvider === 'google' ? 'google' : profile.authProvider ?? 'password',
        });
      } else {
        // v74.1 — un compte Google est un compte : la politique doit avoir été acceptée.
        if (!hasValidConsent()) {
          return {
            ok: false,
            error:
              'Accepte d’abord la politique de confidentialité et des cookies : c’est la condition pour créer un compte, même avec Google.',
          };
        }
        created = true;
        const googleConsent = readConsent();
        const examDate = new Date();
        examDate.setDate(examDate.getDate() + 60);
        profile = applyOwnerEntitlements({
          id: `profile-${Date.now()}`,
          name: identity.name || email.split('@')[0],
          email,
          passwordHash: googlePasswordMarker(identity.sub),
          authProvider: 'google',
          googleSub: identity.sub,
          category: 'lyceen',
          country: 'Tchad',
          studyLevel: 'Terminale (Baccalauréat)',
          examId: 'bac-scientifique',
          selectedSubjectIds: ['maths', 'physique', 'svt'],
          examDate: formatIsoDate(examDate),
          currentLevel: 'intermediaire',
          dailyMinutes: 45,
          restDays: [0],
          targetScore: 70,
          plan: state.ownerSettings?.freePremiumEvent ? 'premium' : 'gratuit',
          createdAt: new Date().toISOString(),
          onboardingCompleted: false,
          consent: googleConsent
            ? {
                policyVersion: googleConsent.policyVersion,
                acceptedAt: googleConsent.decidedAt,
                measurement: googleConsent.choices.measurement,
                communications: googleConsent.choices.communications,
              }
            : undefined,
        });
      }

      const finalProfile = profile;
      const needs2fa = isTwoFactorMandatoryForProfile(finalProfile);
      if (needs2fa) {
        clearTwoFactorSessionVerification();
        setTwoFactorVerifiedProfileId(null);
      }

      writeKeepSignedInPreference(true);
      setState((prev) => {
        const pSec = prev.security ?? createInitialSecurityState();
        const withoutDuplicate = prev.profiles.filter(
          (p) => p.email.trim().toLowerCase() !== email
        );
        const patch = cloudData ? mergeCloudDataIntoState(prev, cloudData) : {};
        return {
          ...prev,
          ...patch,
          profiles: [...withoutDuplicate, finalProfile],
          activeProfileId: finalProfile.id,
          keepSignedIn: true,
          lastSyncAt: cloudData ? new Date().toISOString() : prev.lastSyncAt,
          security: { ...pSec, failedLoginAttempts: 0, lockoutUntil: null },
        };
      });

      if (cloudAccess.usable) {
        const snapshot = buildPortableCloudSnapshot(
          cloudData ? { ...state, ...mergeCloudDataIntoState(state, cloudData) } : state
        );
        void upsertProfileToCloud(finalProfile, snapshot, state.streakDays);
      }

      setScreen(finalProfile.onboardingCompleted ? 'dashboard' : 'onboarding-exam');
      notify(
        created
          ? `Compte créé avec Google pour ${finalProfile.name} : tes données restent synchronisées et accessibles sur cet appareil.`
          : needs2fa
          ? `Bon retour ${finalProfile.name} ! Valide maintenant ta double authentification (2FA).`
          : `Bon retour ${finalProfile.name} ! Tu restes connecté sur cet appareil.`,
        needs2fa ? 'info' : 'success'
      );
      return { ok: true };
    },
    [state, cloudAccess, notify]
  );

  /** Traite le retour Google : le code est échangé puis l’identité revérifiée. */
  const completeGoogleSignIn = useCallback(
    async (callbackUrl: string): Promise<{ ok: boolean; error?: string }> => {
      setGoogleSignInBusy(true);
      setGoogleSignInPending(false);
      const res = await completeGoogleOAuth(callbackUrl);
      if (!res.ok || !res.identity) {
        setGoogleSignInBusy(false);
        notify(res.error ?? 'Connexion Google impossible.', 'error');
        return { ok: false, error: res.error };
      }
      const linked = await attachGoogleIdentity(res.identity);
      setGoogleSignInBusy(false);
      return linked;
    },
    [attachGoogleIdentity, notify]
  );

  const completeGoogleRef = useRef(completeGoogleSignIn);
  useEffect(() => {
    completeGoogleRef.current = completeGoogleSignIn;
  }, [completeGoogleSignIn]);

  // Retour depuis le navigateur Android : MainActivity transmet le lien profond.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const w = window as unknown as { __reussiteHandleAuthCallback?: (url: string) => void };
    w.__reussiteHandleAuthCallback = (url: string) => {
      void completeGoogleRef.current(String(url ?? ''));
    };
    return () => {
      delete w.__reussiteHandleAuthCallback;
    };
  }, []);

  // Retour OAuth sur le web : `?auth=google&code=…` — ou `…&error=…` quand
  // Google refuse (compte annulé, mauvais identifiant). v79.3 : les deux cas
  // sont traités et l’URL est nettoyée dans tous les cas.
  useEffect(() => {
    if (typeof window === 'undefined' || !hydrated) return;
    const href = window.location?.href ?? '';
    const payload = parseAuthCallback(href);
    if (!payload) return;
    void completeGoogleRef.current(href).finally(() => {
      try {
        window.history.replaceState({}, '', window.location.pathname);
      } catch {
        /* historique indisponible */
      }
    });
  }, [hydrated]);

  /** Fermeture complète : la session Google est révoquée côté serveur. */
  const logoutAndForgetGoogle = useCallback(() => {
    void signOutGoogleSession();
    // v80.17 — plus aucun identifiant Cloud en mémoire après une déconnexion.
    forgetCloudLogin();
    clearTwoFactorSessionVerification();
    setTwoFactorVerifiedProfileId(null);
    setState((prev) => ({ ...prev, activeProfileId: null }));
    setScreen('auth');
    notify('Tu es déconnecté de cet appareil. Tu pourras te reconnecter avec Google en un geste.', 'info');
  }, [notify]);

  const activateLegacyCloudAccount = useCallback(
    async (input: {
      email: string;
      newPassword: string;
      mfaPinOrRecovery?: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (!isOnline || !isSupabaseConfigured) {
        return {
          ok: false,
          error: 'Une connexion Internet est nécessaire une seule fois pour activer ton ancien compte sur le Cloud.',
        };
      }
      const secCfg = state.security?.config ?? DEFAULT_SECURITY_CONFIG;
      const emailGuard = guardInput('Activation compte Cloud (E-mail)', input.email, 140);
      if (!emailGuard.allowed) {
        return { ok: false, error: 'Entrée bloquée par le pare-feu anti-injection.' };
      }
      const trimmedEmail = emailGuard.cleanText.toLowerCase();
      if (!input.newPassword || input.newPassword.length < 6) {
        return {
          ok: false,
          error: 'Choisis un mot de passe Cloud d’au moins 6 caractères pour sécuriser ton compte.',
        };
      }
      if (secCfg.bruteForceProtection) {
        const pwdAudit = evaluatePasswordStrength(input.newPassword);
        if (pwdAudit.isCompromisedCommon) {
          return {
            ok: false,
            error:
              'Mot de passe trop courant ou compromis (ex. 123456, azerty, password). Choisis un mot de passe plus sûr.',
          };
        }
      }

      const bundle = await fetchCloudAccountBundleByEmail(trimmedEmail);
      if (!bundle) {
        return { ok: false, error: 'Aucun compte Cloud trouvé avec cette adresse e-mail.' };
      }
      if (isGoogleAccountProfile(bundle.profile)) {
        return {
          ok: false,
          error:
            'Ce compte est lié à Google : aucune activation par mot de passe n’est nécessaire ni possible. Utilise « Continuer avec Google ».',
        };
      }
      if (!bundle.needsCloudPasswordActivation) {
        return {
          ok: false,
          error: 'Ce compte possède déjà un mot de passe Cloud actif. Connecte-toi normalement.',
        };
      }

      let activeProfileModel = applyOwnerEntitlements(bundle.profile);
      let mfaAlreadyVerified = false;

      // Bulletproof security: if the legacy cloud account already has 2FA enabled (e.g. Owner account!),
      // require the existing 2FA PIN or a recovery code BEFORE letting anyone set its Cloud password!
      if (activeProfileModel.twoFactor?.enabled) {
        const codeInput = (input.mfaPinOrRecovery ?? '').trim();
        if (!codeInput) {
          return {
            ok: false,
            error:
              'Ce compte est protégé par 2FA : saisis ton Code PIN 2FA Maître ou un code de récupération pour confirmer ton identité.',
          };
        }
        const pinMatch = activeProfileModel.twoFactor.pinHash
          ? await verifyTwoFactorPin(codeInput, activeProfileModel.twoFactor.pinHash)
          : false;

        let recoveryMatched = false;
        let updatedRecoveryHashes = activeProfileModel.twoFactor.recoveryCodeHashes ?? [];
        if (!pinMatch && updatedRecoveryHashes.length > 0) {
          const recRes = await verifyAndConsumeRecoveryCode(codeInput, updatedRecoveryHashes);
          recoveryMatched = recRes.valid;
          if (recRes.valid) {
            updatedRecoveryHashes = recRes.remainingHashes;
          }
        }

        if (!pinMatch && !recoveryMatched) {
          logSecurityEvent({
            id: `sec-legacy-mfa-${Date.now()}`,
            timestamp: new Date().toISOString(),
            category: 'BRUTEFORCE_AUTH',
            severity: 'high',
            source: 'Activation compte Cloud protégé',
            ruleId: 'ZT-LEGACY-2FA-FAIL',
            description: `Tentative d’activation du compte protégé ${trimmedEmail} refusée : PIN 2FA / code de récupération invalide.`,
            blocked: true,
          });
          return {
            ok: false,
            error: 'Code PIN 2FA ou code de récupération invalide. Activation refusée par sécurité.',
          };
        }

        mfaAlreadyVerified = true;
        if (recoveryMatched && activeProfileModel.twoFactor) {
          const nextTwoFactor = {
            ...activeProfileModel.twoFactor,
            recoveryCodeHashes: updatedRecoveryHashes,
            lastVerifiedAt: new Date().toISOString(),
          };
          activeProfileModel = { ...activeProfileModel, twoFactor: nextTwoFactor };
          void syncTwoFactorConfigToCloud(activeProfileModel);
        }
      }

      const newHash = await hashPassword(input.newPassword);
      // v75.0 — le mot de passe Cloud est réécrit en bcrypt côté serveur.
      if (cloudAccess.usable) {
        void updateCloudPassword(activeProfileModel.email, input.newPassword).catch(() => null);
      }
      const actRes = await activateLegacyCloudAccountPassword(
        activeProfileModel.id,
        activeProfileModel.email,
        newHash
      );
      if (!actRes.ok) {
        return {
          ok: false,
          error: actRes.error ?? 'Impossible d’enregistrer le mot de passe Cloud.',
        };
      }

      const finalizedProfile = applyOwnerEntitlements({
        ...activeProfileModel,
        passwordHash: newHash,
      });

      const needs2fa = isTwoFactorMandatoryForProfile(finalizedProfile);
      if (mfaAlreadyVerified) {
        markTwoFactorSessionVerified(finalizedProfile.id, 12);
        setTwoFactorVerifiedProfileId(finalizedProfile.id);
      } else if (needs2fa) {
        clearTwoFactorSessionVerification();
        setTwoFactorVerifiedProfileId(null);
      }

      setState((prev) => {
        const pSec = prev.security ?? createInitialSecurityState();
        const filteredProfiles = prev.profiles.filter(
          (p) => p.email.toLowerCase() !== finalizedProfile.email.toLowerCase()
        );
        const cloudPatch = mergeCloudDataIntoState(prev, bundle.cloudData);
        return {
          ...prev,
          ...cloudPatch,
          profiles: [...filteredProfiles, finalizedProfile],
          activeProfileId: finalizedProfile.id,
          lastSyncAt: new Date().toISOString(),
          security: { ...pSec, failedLoginAttempts: 0, lockoutUntil: null },
        };
      });

      setScreen(finalizedProfile.onboardingCompleted ? 'dashboard' : 'onboarding-exam');
      notify(
        isOwnerProfile(finalizedProfile)
          ? `Compte Propriétaire ${finalizedProfile.name} connecté au Cloud et restauré avec succès !`
          : `Compte ${finalizedProfile.name} connecté au Cloud et restauré avec toute ta progression !`,
        'success'
      );
      return { ok: true };
    },
    [state.security?.config, isOnline, guardInput, logSecurityEvent, notify]
  );

  const connectAllAccountsToCloud = useCallback(async () => {
    const res = await saveAllAccountsToCloud({ force: true });
    return { ok: res.ok || res.saved > 0, syncedCount: res.saved };
  }, [saveAllAccountsToCloud]);

  const switchProfile = useCallback(
    (profileId: string) => {
      const target = state.profiles.find((p) => p.id === profileId);
      if (!target) return;
      const normalizedTarget = applyOwnerEntitlements(target);
      const needs2fa = isTwoFactorMandatoryForProfile(normalizedTarget);
      if (needs2fa) {
        clearTwoFactorSessionVerification();
        setTwoFactorVerifiedProfileId(null);
      }
      setState((prev) => ({ ...prev, activeProfileId: profileId }));
      setScreen(target.onboardingCompleted ? 'dashboard' : 'onboarding-exam');
      notify(
        needs2fa
          ? `Double authentification requise avant d’ouvrir le compte ${target.name}.`
          : `Profil actif : ${target.name}`,
        'info'
      );
    },
    [state.profiles, notify]
  );

  const logout = useCallback(() => {
    // v67.0 — la déconnexion révoque aussi la session Google (aucun jeton oublié).
    void signOutGoogleSession();
    // v80.17 — plus aucun identifiant Cloud en mémoire après une déconnexion.
    forgetCloudLogin();
    clearTwoFactorSessionVerification();
    setTwoFactorVerifiedProfileId(null);
    setState((prev) => ({ ...prev, activeProfileId: null }));
    setScreen('auth');
    notify('Session fermée. Reconnecte-toi directement avec ton compte existant quand tu veux.', 'info');
  }, [notify]);

  /**
   * v42.0 — Activation / désactivation explicite de Réussite Plus.
   * `updateActiveProfile` protège volontairement le champ `plan` contre les patchs d’interface ;
   * ce point d’entrée dédié est le seul autorisé (bouton « Activer Réussite Plus »).
   */
  const setPlan = useCallback(
    (plan: 'gratuit' | 'premium') => {
      const targetId = state.activeProfileId;
      if (!targetId) return { ok: false, reason: 'Aucun compte actif.' };
      let updatedProfile: UserProfile | null = null;
      setState((prev) => {
        const profiles = prev.profiles.map((p) => {
          if (p.id !== prev.activeProfileId) return p;
          const next = { ...p, plan, planChangedAt: new Date().toISOString() };
          updatedProfile = next;
          return next;
        });
        return { ...prev, profiles };
      });
      notify(
        plan === 'premium'
          ? 'Réussite Plus activé : tous les contenus de la Terminale au Master sont désormais ouverts.'
          : 'Retour au plan gratuit : les niveaux collège, seconde et première restent accessibles.',
        plan === 'premium' ? 'success' : 'info'
      );
      if (updatedProfile && isOnline && isSupabaseConfigured) {
        const snapshot = buildPortableCloudSnapshot(state);
        void upsertProfileToCloud(updatedProfile, snapshot, state.streakDays);
      }
      return { ok: true };
    },
    [state, notify, isOnline]
  );

  /**
   * v43.0 — Recharge les demandes de paiement depuis le Cloud et renvoie les demandes
   * locales encore inconnues (paiements préparés hors ligne).
   */
  const refreshPaymentOrders = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const localOrders = state.paymentOrders ?? [];
    const { orders: cloudOrders, error } = await fetchPaymentOrdersFromCloud();
    if (error) return;
    const merged = mergePaymentOrders(localOrders, cloudOrders);
    if (merged.length !== localOrders.length || merged.some((order, index) => order !== localOrders[index])) {
      setState((prev) => ({ ...prev, paymentOrders: merged }));
    }
    const cloudIds = new Set(cloudOrders.map((order) => order.id));
    const missing = localOrders.filter((order) => !cloudIds.has(order.id));
    if (isOnline) {
      for (const order of missing) {
        const res = await savePaymentOrderToCloud(order);
        if (!res.ok) break;
      }
    }
  }, [state.paymentOrders, isOnline]);

  /**
   * v80.34 — « Si il achète aussi je dois recevoir une notification. »
   *
   * Avant : le Propriétaire ne découvrait une nouvelle demande que s'il ouvrait
   * l'écran des paiements (la relecture Cloud n'avait lieu qu'au démarrage et au
   * retour du réseau). Un élève qui payait pendant que le Propriétaire avait
   * l'application ouverte ne déclenchait donc **aucune** alerte.
   *
   * Maintenant : tant que le Propriétaire a l'application ouverte, les demandes
   * sont relues toutes les 60 s, au retour sur l'onglet et à la reprise de la
   * connexion. Chaque nouvelle demande devient une notification (cloche +
   * bandeau) via `buildOwnerPaymentNotifications`, sans action supplémentaire.
   */
  const paymentWatchRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!hydrated || !isOwner || !isOnline || !isSupabaseConfigured) return undefined;
    if (typeof window === 'undefined') return undefined;
    const pull = () => {
      paymentWatchRef.current();
    };
    paymentWatchRef.current = () => {
      void refreshPaymentOrders();
    };
    pull();
    const timer = window.setInterval(pull, 60_000);
    const onVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') pull();
    };
    window.addEventListener('focus', pull);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', pull);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, isOwner, isOnline]);

  /** v43.0 — Création d’une demande de paiement Mobile Money / espèces. */
  const createPaymentOrder = useCallback(
    async (draft: PaymentOrderDraft) => {
      const profile = state.profiles.find((p) => p.id === state.activeProfileId);
      if (!profile) {
        notify('Connecte-toi à un compte pour payer ton abonnement.', 'warning');
        return { ok: false, errors: ['Aucun compte actif.'] };
      }
      const settings = state.ownerSettings ?? DEFAULT_OWNER_SETTINGS;
      const validation = validatePaymentDraft(draft, settings);
      if (!validation.ok) {
        notify(validation.errors[0], 'warning');
        return { ok: false, errors: validation.errors };
      }
      const plan = getPremiumPlan(draft.planId);
      const order: PaymentOrder = {
        id: buildPaymentOrderId(),
        profileId: profile.id,
        profileName: profile.name,
        email: profile.email,
        planId: plan.id,
        amountFcfa: plan.priceFcfa,
        method: draft.method,
        senderNumber: normalizePhoneNumber(draft.senderNumber),
        reference: draft.reference.trim(),
        note: draft.note?.trim() || undefined,
        status: 'en_attente',
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, paymentOrders: [order, ...(prev.paymentOrders ?? [])] }));
      notify(
        `Paiement déclaré : ${plan.label} — ${plan.priceFcfa.toLocaleString('fr-FR')} FCFA. Le propriétaire vérifie et active ton accès.`,
        'success'
      );
      if (isOnline && isSupabaseConfigured) {
        const res = await savePaymentOrderToCloud(order);
        if (!res.ok) notify('Demande enregistrée sur l’appareil, envoi Cloud automatique dès que possible.', 'warning');
      }
      return { ok: true, errors: [], order };
    },
    [state.profiles, state.activeProfileId, state.ownerSettings, isOnline, notify]
  );

  /** v43.0 — Le propriétaire valide (Premium activé) ou refuse une demande. */
  const reviewPaymentOrder = useCallback(
    async (orderId: string, decision: 'valide' | 'refuse', ownerNote?: string) => {
      if (!isOwner) return { ok: false, error: 'Réservé au propriétaire.' };
      const order = (state.paymentOrders ?? []).find((item) => item.id === orderId);
      if (!order) return { ok: false, error: 'Demande introuvable.' };
      const reviewedAt = new Date().toISOString();
      const updatedOrder: PaymentOrder = {
        ...order,
        status: decision,
        ownerNote: ownerNote?.trim() || undefined,
        reviewedAt,
      };
      let premiumUntil: string | undefined;
      if (decision === 'valide') {
        const target = state.profiles.find(
          (p) => p.id === order.profileId || p.email.trim().toLowerCase() === order.email.trim().toLowerCase()
        );
        if (target) {
          premiumUntil = extendPremiumUntil(order.planId, target.premiumUntil);
          setState((prev) => ({
            ...prev,
            profiles: prev.profiles.map((p) =>
              p.id === target.id
                ? {
                    ...p,
                    plan: 'premium',
                    premiumUntil,
                    premiumPlan: order.planId,
                    premiumSince: p.premiumUntil && new Date(p.premiumUntil).getTime() > Date.now() ? p.premiumSince ?? reviewedAt : reviewedAt,
                    planChangedAt: reviewedAt,
                  }
                : p
            ),
          }));
          if (isOnline && isSupabaseConfigured) {
            const updated = { ...target, plan: 'premium' as const, premiumUntil, premiumPlan: order.planId };
            void upsertProfileToCloud(updated, undefined, state.streakDays);
          }
        } else if (isOnline && isSupabaseConfigured) {
          const draftUntil = extendPremiumUntil(order.planId, null);
          premiumUntil = draftUntil;
          await grantPremiumInCloud(order.email, draftUntil, order.planId);
        }
      }
      setState((prev) => ({
        ...prev,
        paymentOrders: (prev.paymentOrders ?? []).map((item) => (item.id === orderId ? updatedOrder : item)),
      }));
      if (isOnline && isSupabaseConfigured) {
        await updatePaymentOrderInCloud(orderId, { status: decision, ownerNote, reviewedAt });
      }
      notify(
        decision === 'valide'
          ? `Paiement validé pour ${order.profileName}${premiumUntil ? ` — Premium jusqu’au ${new Date(premiumUntil).toLocaleDateString('fr-FR')}` : ''}.`
          : `Paiement refusé pour ${order.profileName}.`,
        decision === 'valide' ? 'success' : 'info'
      );
      return { ok: true };
    },
    [isOwner, state.paymentOrders, state.profiles, state.streakDays, isOnline, notify]
  );

  const updateActiveProfile = useCallback(
    (patch: Partial<UserProfile>) => {
      // Anti-escalade : les champs de privilège ne sont jamais modifiables par un patch d'interface.
      const safePatch: Partial<UserProfile> = { ...patch };
      delete safePatch.id;
      delete safePatch.email;
      delete safePatch.passwordHash;
      delete safePatch.role;
      delete safePatch.twoFactor;
      delete safePatch.createdAt;
      if (!isOwner) delete safePatch.plan;
      if (typeof safePatch.name === 'string') {
        const nameCheck = guardInput(
          'Profil (Nom)',
          safePatch.name,
          100,
          state.profiles.find((p) => p.id === state.activeProfileId)?.email ?? null
        );
        if (!nameCheck.allowed) return;
        safePatch.name = nameCheck.cleanText;
      }

      const current = state.profiles.find((p) => p.id === state.activeProfileId);
      const nextProfile = current ? applyOwnerEntitlements({ ...current, ...safePatch }) : null;

      setState((prev) => {
        if (!prev.activeProfileId) return prev;
        const profiles = prev.profiles.map((p) =>
          p.id === prev.activeProfileId ? applyOwnerEntitlements({ ...p, ...safePatch }) : p
        );
        const updated = profiles.find((p) => p.id === prev.activeProfileId)!;
        const nextPlan =
          safePatch.examDate || safePatch.selectedSubjectIds || safePatch.dailyMinutes || safePatch.restDays || safePatch.onboardingCompleted
            ? generateAdaptiveStudyPlan(updated, SUBJECTS, {}, 0)
            : prev.studyPlan;
        return { ...prev, profiles, studyPlan: nextPlan };
      });
      if (nextProfile && isOnline && isSupabaseConfigured) {
        const snapshot = buildPortableCloudSnapshot(state);
        void upsertProfileToCloud(nextProfile, snapshot, state.streakDays);
      }
      enqueueSync('profile_update', 'Mise à jour du profil et des objectifs', 2);
    },
    [enqueueSync, guardInput, isOnline, isOwner, state]
  );

  /**
   * v80.21 — mot de passe Cloud du propriétaire, depuis la session ouverte.
   * Le serveur réécrit bcrypt (GoTrue) et PBKDF2 (`user_profiles`) ; ici on
   * aligne l’empreinte de l’appareil, sinon la connexion hors ligne refuserait
   * le nouveau mot de passe.
   */
  const changeOwnerCloudPassword = useCallback(
    async (newPassword: string) => {
      if (!isOwner) {
        return { ok: false, message: 'Cette option est réservée au compte propriétaire.' };
      }
      const result = await setOwnerCloudPassword(newPassword);
      if (!result.ok) {
        return { ok: false, message: result.message ?? ownerPasswordFailureMessage(result.failure) };
      }
      const localHash = await hashPassword(newPassword);
      setState((prev) => {
        if (!prev.activeProfileId) return prev;
        return {
          ...prev,
          profiles: prev.profiles.map((profile) =>
            profile.id === prev.activeProfileId ? { ...profile, passwordHash: localHash } : profile
          ),
        };
      });
      return { ok: true };
    },
    [isOwner]
  );

  const deleteActiveAccount = useCallback(async () => {
    setState((prev) => {
      const remaining = prev.profiles.filter((p) => p.id !== prev.activeProfileId);
      return {
        ...prev,
        profiles: remaining,
        activeProfileId: null,
        sessions: [],
        notes: [],
        highlights: [],
        studyPlan: [],
        syncQueue: [],
      };
    });
    setScreen('welcome');
    notify('Compte et données personnelles supprimés définitivement de l’appareil.', 'warning');
  }, [notify]);

  // ==================== DOWNLOADS ====================
  const isDownloaded = useCallback(
    (type: DownloadedItem['type'], id: string) => {
      const key = `${type}:${id}`;
      if (state.downloadedItems[key]) return true;
      // Also check if parent subject pack is downloaded
      if (type !== 'subject') {
        const subjectId =
          type === 'annale'
            ? ANNALES.find((a) => a.id === id)?.subjectId
            : type === 'fiche'
            ? allFiches.find((f) => f.id === id)?.subjectId
            : COURSES.find((c) => c.id === id)?.subjectId;
        if (subjectId && state.downloadedItems[`subject:${subjectId}`]) return true;
      }
      return false;
    },
    [state.downloadedItems, allFiches]
  );

  // v72.0 — téléchargement obligatoire par matière : le contenu d’une matière
  // n’est ouvert qu’après « Télécharger » (une seule fois, avec la connexion).
  const isSubjectDownloaded = useCallback(
    (subjectId: string) => Boolean(state.downloadedItems[`subject:${subjectId}`]),
    [state.downloadedItems]
  );

  const downloadItem = useCallback(
    (item: Omit<DownloadedItem, 'downloadedAt' | 'version'>) => {
      const key = `${item.type}:${item.id}`;
      if (downloadedItemsRef.current[key] ?? state.downloadedItems[key]) {
        notify('Déjà présent sur cet appareil (aucun re-téléchargement inutile).', 'info');
        return;
      }
      // v78.1 — le contenu est déjà embarqué dans l’application : on l’inscrit
      // comme disponible hors ligne, immédiatement et sans réseau. Plus de fausse
      // barre de progression, plus d’exigence de connexion pour un fichier déjà
      // présent sur l’appareil.
      const entry = {
        ...item,
        id: key,
        downloadedAt: new Date().toISOString(),
        version: 2,
      };
      // v80.25 — le ref est écrit tout de suite : une session lancée dans la
      // foulée (Quiz : « choisir une matière ») voit la matière disponible.
      downloadedItemsRef.current = { ...downloadedItemsRef.current, [key]: entry };
      setState((prev) => ({
        ...prev,
        downloadedItems: {
          ...prev.downloadedItems,
          [key]: entry,
        },
      }));
      notify(`Disponible hors ligne : ${item.title}`, 'success');
    },
    [state.downloadedItems, notify]
  );

  const downloadSubjectBundle = useCallback(
    (subjectId: string) => {
      const subj = SUBJECTS.find((s) => s.id === subjectId);
      if (!subj) return;
      downloadItem({
        id: subj.id,
        type: 'subject',
        title: `Pack complet ${subj.name} (Cours + Fiches + Annales + Quiz)`,
        subjectId: subj.id,
        sizeKb: subj.sizeKb,
      });
    },
    [downloadItem]
  );

  const removeDownloadedItem = useCallback(
    (key: string) => {
      setState((prev) => {
        const copy = { ...prev.downloadedItems };
        delete copy[key];
        return { ...prev, downloadedItems: copy };
      });
      notify('Contenu supprimé du stockage local.', 'info');
    },
    [notify]
  );

  const clearAllDownloads = useCallback(() => {
    setState((prev) => ({ ...prev, downloadedItems: {} }));
    notify('Tous les packs téléchargés ont été libérés du stockage.', 'warning');
  }, [notify]);

  // ==================== PRACTICE & SESSIONS ====================
  const startPractice = useCallback(
    (config: PracticeLaunchConfig) => {
      // v42.0 — garde-fou central : aucun QCM Réussite Plus ne démarre sans accès Premium.
      if (!premiumUnlocked && config.questionIds.length > 0) {
        const premiumIds = new Set(allQuestions.filter((q) => q.isPremium).map((q) => q.id));
        const blocked = config.questionIds.filter((id) => premiumIds.has(id));
        if (blocked.length > 0) {
          notify(
            `Ce sujet compte ${blocked.length} question(s) Réussite Plus (Terminale → Master) : active le plan Premium pour le lancer.`,
            'warning'
          );
          setShowPlanModal(true);
          return;
        }
      }
      // v72.0 — garde-fou central : hors examen blanc, une matière non téléchargée
      // ne lance pas de session (cours, fiches, QCM, annales en mode libre).
      const isExamMode = config.mode === 'examen_blanc';
      if (!isExamMode) {
        const downloaded = downloadedItemsRef.current;
        const blockedSubject = config.subjectId
          ? !downloaded[`subject:${config.subjectId}`]
          : config.questionIds.some((id) => {
              const q = allQuestions.find((item) => item.id === id);
              return q ? !downloaded[`subject:${q.subjectId}`] : false;
            });
        if (blockedSubject) {
          const name = config.subjectId
            ? SUBJECTS.find((s) => s.id === config.subjectId)?.name ?? 'Cette matière'
            : 'Cette matière';
          notify(
            `Télécharge ${name} une fois avec la connexion pour ouvrir ses cours, fiches et QCM. Les examens blancs, eux, restent disponibles sans téléchargement.`,
            'warning'
          );
          return;
        }
      }
      const ids = config.questionIds.length > 0 ? config.questionIds : allQuestions.slice(0, 5).map((q) => q.id);
      const isExam = config.mode === 'examen_blanc';
      const session: InProgressSession = {
        id: `live-${Date.now()}`,
        mode: config.mode,
        title: config.title,
        annaleId: config.annaleId,
        subjectId: config.subjectId,
        questionIds: ids,
        currentIndex: 0,
        answers: {},
        startedAt: new Date().toISOString(),
        elapsedSeconds: 0,
        durationLimitSeconds: config.durationMinutes
          ? config.durationMinutes * 60
          : isExam
          ? Math.max(300, ids.length * 90)
          : undefined,
        timerMode: config.timerMode ?? (isExam ? 'countdown' : 'progressive'),
        allowBackNavigation: config.allowBackNavigation ?? true,
        focusLock: config.focusLock ?? isExam,
        immediateFeedback: config.immediateFeedback ?? config.mode === 'libre',
        penaltyPerWrong: config.penaltyPerWrong,
        officialSimulation: config.officialSimulation,
      };
      setState((prev) => ({ ...prev, inProgressSession: session }));
      setScreen(isExam ? 'mock-exam' : 'training');
    },
    [allQuestions, premiumUnlocked, notify]
  );

  /**
   * v80.25 — retient la configuration du Quiz pour la reproposer à l'ouverture.
   * L'état est sauvegardé et synchronisé : le choix suit l'élève d'un appareil
   * à l'autre.
   */
  const rememberQuizConfig = useCallback((memory: QuizLauncherMemory | null) => {
    setState((prev) => {
      if (!memory) return prev.lastQuizConfig ? { ...prev, lastQuizConfig: null } : prev;
      if (
        prev.lastQuizConfig &&
        prev.lastQuizConfig.subjectId === memory.subjectId &&
        prev.lastQuizConfig.chapterId === memory.chapterId &&
        prev.lastQuizConfig.mode === memory.mode &&
        prev.lastQuizConfig.questionCount === memory.questionCount &&
        prev.lastQuizConfig.difficulty === memory.difficulty
      ) {
        return prev;
      }
      return { ...prev, lastQuizConfig: memory };
    });
  }, []);

  const resumeInProgressSession = useCallback(() => {
    if (!state.inProgressSession) return;
    setScreen(state.inProgressSession.mode === 'examen_blanc' ? 'mock-exam' : 'training');
  }, [state.inProgressSession]);

  const updateInProgressSession = useCallback(
    (updater: (prev: InProgressSession) => InProgressSession) => {
      setState((prev) => {
        if (!prev.inProgressSession) return prev;
        return { ...prev, inProgressSession: updater(prev.inProgressSession) };
      });
    },
    []
  );

  const discardInProgressSession = useCallback(() => {
    setState((prev) => ({ ...prev, inProgressSession: null }));
    setScreen('dashboard');
  }, []);

  const completeSession = useCallback(
    (record: Omit<SessionRecord, 'synced'>) => {
      const fullRecord: SessionRecord = {
        ...record,
        synced: isOnline && !state.simulateSyncError,
      };
      const todayIso = formatIsoDate(new Date());

      setState((prev) => {
        const nextSessions = [fullRecord, ...prev.sessions];
        const isDaily = record.mode === 'defi_quotidien';
        const nextStreak =
          isDaily && prev.dailyChallengeCompletedDate !== todayIso
            ? prev.streakDays + 1
            : prev.streakDays;

        // Recompute subject averages to adapt study plan automatically
        const scoresBySubj: Record<string, { ok: number; tot: number }> = {};
        nextSessions.forEach((s) => {
          s.answers.forEach((a) => {
            const q = allQuestions.find((qq) => qq.id === a.questionId);
            if (!q) return;
            if (!scoresBySubj[q.subjectId]) scoresBySubj[q.subjectId] = { ok: 0, tot: 0 };
            scoresBySubj[q.subjectId].tot += 1;
            if (a.isCorrect) scoresBySubj[q.subjectId].ok += 1;
          });
        });
        const avgMap: Record<string, number> = {};
        Object.entries(scoresBySubj).forEach(([k, v]) => {
          avgMap[k] = Math.round((v.ok / Math.max(1, v.tot)) * 100);
        });

        const prof = prev.profiles.find((p) => p.id === prev.activeProfileId);
        const adaptedPlan =
          prof && record.scorePercent < 65
            ? generateAdaptiveStudyPlan(prof, SUBJECTS, avgMap, record.totalCount - record.correctCount)
            : prev.studyPlan;

        const nextQueue = !isOnline || prev.simulateSyncError
          ? [
              ...prev.syncQueue,
              {
                id: `sq-${Date.now()}`,
                action: 'session_result',
                label: `Résultat : ${record.title} (${record.scorePercent}%)`,
                createdAt: new Date().toISOString(),
                sizeKb: 6,
                retries: 0,
              },
            ]
          : prev.syncQueue;

        return {
          ...prev,
          sessions: nextSessions,
          inProgressSession: null,
          studyPlan: adaptedPlan,
          dailyChallengeCompletedDate: isDaily ? todayIso : prev.dailyChallengeCompletedDate,
          streakDays: nextStreak,
          syncQueue: nextQueue,
          lastSyncAt: isOnline && !prev.simulateSyncError ? new Date().toISOString() : prev.lastSyncAt,
        };
      });
      setSelectedSessionId(fullRecord.id);
      setScreen('correction');
      notify(
        isOnline
          ? `Session terminée (${record.scorePercent}%) et synchronisée !`
          : `Session terminée (${record.scorePercent}%) — enregistrée, en attente de synchronisation.`,
        'success'
      );
    },
    [isOnline, state.simulateSyncError, allQuestions, notify]
  );

  const getMistakeQuestionIds = useCallback(() => {
    const latestStatus: Record<string, { wrong: boolean; flagged: boolean; skipped: boolean }> = {};
    // Traverse oldest to newest so latest mastery resolves earlier mistakes
    [...state.sessions].reverse().forEach((s) => {
      s.answers.forEach((a) => {
        latestStatus[a.questionId] = {
          wrong: !a.isCorrect,
          flagged: a.flaggedForReview,
          skipped: a.skipped,
        };
      });
    });
    const ids = new Set<string>();
    Object.entries(latestStatus).forEach(([qId, st]) => {
      if (st.wrong || st.flagged || st.skipped) ids.add(qId);
    });
    state.favorites.questions.forEach((qId) => ids.add(qId));
    return Array.from(ids);
  }, [state.sessions, state.favorites.questions]);

  // ==================== FLASHCARDS ====================
  const rateFlashcard = useCallback(
    (cardId: string, rating: MasteryLevel) => {
      setState((prev) => {
        const nextProg = computeNextFlashcardReview(cardId, rating, prev.flashcardProgress[cardId]);
        return {
          ...prev,
          flashcardProgress: {
            ...prev.flashcardProgress,
            [cardId]: nextProg,
          },
        };
      });
      if (!isOnline) {
        enqueueSync('flashcard_review', `Révision flashcard enregistrée`, 1);
      }
    },
    [isOnline, enqueueSync]
  );

  // ==================== FAVORITES / NOTES / HIGHLIGHTS ====================
  const toggleFavorite = useCallback((kind: keyof AppState['favorites'], id: string) => {
    setState((prev) => {
      const list = prev.favorites[kind];
      const exists = list.includes(id);
      return {
        ...prev,
        favorites: {
          ...prev.favorites,
          [kind]: exists ? list.filter((x) => x !== id) : [id, ...list],
        },
      };
    });
  }, []);

  const addNote = useCallback(
    (note: Omit<PersonalNote, 'id' | 'createdAt' | 'updatedAt'>) => {
      const check = guardInput('Note personnelle', note.content, LIMITS.note);
      if (!check.allowed) return;
      const noteCheck = validate(noteTextSchema, sanitizeText(check.cleanText, LIMITS.note));
      if (!noteCheck.ok) {
        notify(noteCheck.message, 'error');
        return;
      }
      const now = new Date().toISOString();
      const created: PersonalNote = {
        ...note,
        content: noteCheck.data,
        id: `note-${Date.now()}`,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({ ...prev, notes: [created, ...prev.notes] }));
      enqueueSync('note_save', `Note personnelle : ${note.targetTitle}`, 2);
      notify('Note enregistrée.', 'success');
    },
    [guardInput, enqueueSync, notify]
  );

  const updateNote = useCallback(
    (id: string, content: string) => {
      const check = guardInput('Modification de note', content, LIMITS.note);
      if (!check.allowed) return;
      const noteCheck = validate(noteTextSchema, sanitizeText(check.cleanText, LIMITS.note));
      if (!noteCheck.ok) {
        notify(noteCheck.message, 'error');
        return;
      }
      setState((prev) => ({
        ...prev,
        notes: prev.notes.map((n) =>
          n.id === id ? { ...n, content: noteCheck.data, updatedAt: new Date().toISOString() } : n
        ),
      }));
      enqueueSync('note_update', 'Modification d’une note personnelle', 2);
    },
    [guardInput, enqueueSync]
  );

  const deleteNote = useCallback((id: string) => {
    setState((prev) => ({ ...prev, notes: prev.notes.filter((n) => n.id !== id) }));
    notify('Note supprimée.', 'info');
  }, [notify]);

  const addHighlight = useCallback(
    (hl: Omit<HighlightItem, 'id' | 'createdAt'>) => {
      const created: HighlightItem = {
        ...hl,
        id: `hl-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, highlights: [created, ...prev.highlights] }));
      notify('Passage surligné et enregistré.', 'success');
    },
    [notify]
  );

  const removeHighlight = useCallback((id: string) => {
    setState((prev) => ({ ...prev, highlights: prev.highlights.filter((h) => h.id !== id) }));
  }, []);

  const toggleCourseCompleted = useCallback((courseId: string) => {
    setState((prev) => {
      const exists = prev.completedCourseIds.includes(courseId);
      return {
        ...prev,
        completedCourseIds: exists
          ? prev.completedCourseIds.filter((c) => c !== courseId)
          : [...prev.completedCourseIds, courseId],
      };
    });
  }, []);

  const toggleRevisionStep = useCallback((pathId: string, stepId: string) => {
    setState((prev) => {
      const current = prev.revisionPathProgress?.[pathId] ?? [];
      const exists = current.includes(stepId);
      const next = exists ? current.filter((id) => id !== stepId) : [...current, stepId];
      const done = new Set(next);
      // Une journée planifiée dans le programme personnalisé se coche toute seule
      // lorsque toutes ses étapes sont validées (et se décoche sinon).
      const studyPlan = prev.studyPlan.map((item) => {
        if (item.pathId !== pathId || !Array.isArray(item.stepIds) || item.stepIds.length === 0) {
          return item;
        }
        if (!item.stepIds.includes(stepId)) return item;
        const completed = item.stepIds.every((id) => done.has(id));
        return completed === item.completed ? item : { ...item, completed };
      });
      return {
        ...prev,
        studyPlan,
        revisionPathProgress: { ...(prev.revisionPathProgress ?? {}), [pathId]: next },
      };
    });
  }, []);

  const resetRevisionPath = useCallback((pathId: string) => {
    setState((prev) => ({
      ...prev,
      revisionPathProgress: { ...(prev.revisionPathProgress ?? {}), [pathId]: [] },
    }));
  }, []);

  const scheduleRevisionPath = useCallback((input: RevisionScheduleInput) => {
    setState((prev) => {
      const kept = prev.studyPlan.filter((item) => item.pathId !== input.pathId);
      const scheduled: StudyPlanItem[] = input.days.map((day) => ({
        id: `plan-${input.pathId}-j${day.index}`,
        date: day.date,
        dayLabel: day.dayLabel,
        subjectId: input.subjectId,
        title: day.title,
        type: 'parcours',
        durationMinutes: Math.max(10, Math.min(180, day.minutes)),
        completed: false,
        priority: 'haute',
        pathId: input.pathId,
        pathMode: input.pathMode,
        pathDay: day.index,
        stepIds: day.stepIds,
      }));
      const studyPlan = [...kept, ...scheduled].sort((a, b) => a.date.localeCompare(b.date));
      return { ...prev, studyPlan };
    });
  }, []);

  const unscheduleRevisionPath = useCallback((pathId: string) => {
    setState((prev) => ({
      ...prev,
      studyPlan: prev.studyPlan.filter((item) => item.pathId !== pathId),
    }));
  }, []);

  const openFlashcardsForSubject = useCallback((subjectId: string) => {
    setFlashcardFocusSubjectId(subjectId);
    setScreen('flashcards');
  }, []);

  const reportQuestionError = useCallback(
    (questionId: string, questionPrompt: string, reason: string) => {
      const check = guardInput('Signalement question', reason, 1500);
      if (!check.allowed) return;
      setState((prev) => ({
        ...prev,
        errorReports: [
          {
            id: `err-${Date.now()}`,
            questionId,
            questionPrompt,
            reason: check.cleanText,
            createdAt: new Date().toISOString(),
            status: 'en_attente',
          },
          ...prev.errorReports,
        ],
      }));
      enqueueSync('error_report', `Signalement sur une question`, 2);
      notify('Signalement enregistré ! Il sera transmis à l’équipe pédagogique dès la prochaine synchronisation.', 'success');
    },
    [guardInput, enqueueSync, notify]
  );

  // ==================== STUDY PLAN ====================
  const regenerateStudyPlan = useCallback(() => {
    if (!activeProfile) return;
    const scoresBySubj: Record<string, { ok: number; tot: number }> = {};
    state.sessions.forEach((s) => {
      s.answers.forEach((a) => {
        const q = allQuestions.find((qq) => qq.id === a.questionId);
        if (!q) return;
        if (!scoresBySubj[q.subjectId]) scoresBySubj[q.subjectId] = { ok: 0, tot: 0 };
        scoresBySubj[q.subjectId].tot += 1;
        if (a.isCorrect) scoresBySubj[q.subjectId].ok += 1;
      });
    });
    const avgMap: Record<string, number> = {};
    Object.entries(scoresBySubj).forEach(([k, v]) => {
      avgMap[k] = Math.round((v.ok / Math.max(1, v.tot)) * 100);
    });
    const nextPlan = generateAdaptiveStudyPlan(
      activeProfile,
      SUBJECTS,
      avgMap,
      getMistakeQuestionIds().length
    );
    setState((prev) => {
      // Les journées de parcours guidé planifiées par l’utilisateur sont conservées.
      const keptPaths = prev.studyPlan.filter((item) => item.pathId);
      return {
        ...prev,
        studyPlan: [...nextPlan, ...keptPaths].sort((a, b) => a.date.localeCompare(b.date)),
      };
    });
    notify('Programme de révision recalculé selon tes derniers résultats !', 'success');
  }, [activeProfile, state.sessions, allQuestions, getMistakeQuestionIds, notify]);

  const togglePlanItemComplete = useCallback((id: string) => {
    setState((prev) => {
      const target = prev.studyPlan.find((item) => item.id === id);
      if (!target) return prev;
      const completed = !target.completed;
      const studyPlan = prev.studyPlan.map((item) =>
        item.id === id ? { ...item, completed } : item
      );
      if (!target.pathId || !Array.isArray(target.stepIds) || target.stepIds.length === 0) {
        return { ...prev, studyPlan };
      }
      // Cocher une journée de parcours valide ses étapes ; la décocher les libère.
      const current = new Set(prev.revisionPathProgress?.[target.pathId] ?? []);
      for (const stepId of target.stepIds) {
        if (completed) current.add(stepId);
        else current.delete(stepId);
      }
      return {
        ...prev,
        studyPlan,
        revisionPathProgress: {
          ...(prev.revisionPathProgress ?? {}),
          [target.pathId]: Array.from(current),
        },
      };
    });
  }, []);

  const movePlanItemDate = useCallback((id: string, newDate: string) => {
    setState((prev) => {
      const [y, m, d] = newDate.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      const dayNames = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
      const months = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
      const dayLabel = `${dayNames[dt.getDay()]} ${d} ${months[m - 1]}`;
      const updated = prev.studyPlan
        .map((item) => (item.id === id ? { ...item, date: newDate, dayLabel } : item))
        .sort((a, b) => a.date.localeCompare(b.date));
      return { ...prev, studyPlan: updated };
    });
    notify('Session déplacée dans ton planning.', 'info');
  }, [notify]);

  const updatePlanItemDuration = useCallback((id: string, minutes: number) => {
    setState((prev) => ({
      ...prev,
      studyPlan: prev.studyPlan.map((item) =>
        item.id === id ? { ...item, durationMinutes: Math.max(5, Math.min(180, minutes)) } : item
      ),
    }));
  }, []);

  const addCustomPlanGoal = useCallback(
    (title: string, date: string, durationMinutes: number, subjectId?: string) => {
      const titleCheck = guardInput('Objectif personnel', title, 160);
      if (!titleCheck.allowed) return;
      title = titleCheck.cleanText;
      const [y, m, d] = date.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      const dayNames = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
      const months = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
      const item: StudyPlanItem = {
        id: `plan-custom-${Date.now()}`,
        date,
        dayLabel: `${dayNames[dt.getDay()]} ${d} ${months[m - 1]}`,
        subjectId,
        title,
        type: 'objectif_perso',
        durationMinutes,
        completed: false,
        priority: 'haute',
      };
      setState((prev) => ({
        ...prev,
        studyPlan: [...prev.studyPlan, item].sort((a, b) => a.date.localeCompare(b.date)),
      }));
      notify('Objectif personnel ajouté au programme !', 'success');
    },
    [notify]
  );

  const toggleRestDay = useCallback(
    (weekday: number) => {
      if (!activeProfile) return;
      const exists = activeProfile.restDays.includes(weekday);
      const nextRest = exists
        ? activeProfile.restDays.filter((d) => d !== weekday)
        : [...activeProfile.restDays, weekday];
      updateActiveProfile({ restDays: nextRest });
    },
    [activeProfile, updateActiveProfile]
  );

  // ==================== TEACHER STUDIO ====================
  const saveTeacherDraft = useCallback(
    (draft: TeacherDraft) => {
      setState((prev) => {
        const exists = prev.teacherDrafts.some((d) => d.id === draft.id);
        return {
          ...prev,
          teacherDrafts: exists
            ? prev.teacherDrafts.map((d) => (d.id === draft.id ? draft : d))
            : [draft, ...prev.teacherDrafts],
        };
      });
      notify('Brouillon enseignant enregistré.', 'info');
    },
    [notify]
  );

  const publishTeacherDraft = useCallback(
    (draftId: string) => {
      const draft = state.teacherDrafts.find((d) => d.id === draftId);
      if (!draft) return;
      const checks = draft.validationChecks;
      const allOk =
        checks.noDuplicate &&
        checks.officialCorrectionVerified &&
        checks.sourceCited &&
        checks.curriculumCompliant &&
        checks.upToDate;
      if (!allOk) {
        notify('Valide tous les critères qualité avant de publier ce contenu.', 'warning');
        return;
      }
      setState((prev) => ({
        ...prev,
        teacherDrafts: prev.teacherDrafts.map((d) =>
          d.id === draftId ? { ...d, status: 'publie' } : d
        ),
        customQuestions:
          draft.kind === 'question'
            ? [draft.payload as Question, ...prev.customQuestions.filter((q) => q.id !== (draft.payload as Question).id)]
            : prev.customQuestions,
        customFiches:
          draft.kind === 'fiche'
            ? [draft.payload as Fiche, ...prev.customFiches.filter((f) => f.id !== (draft.payload as Fiche).id)]
            : prev.customFiches,
      }));
      enqueueSync('teacher_publish', `Publication enseignant : ${draft.title}`, 12);
      notify('Contenu validé et publié dans la bibliothèque !', 'success');
    },
    [state.teacherDrafts, enqueueSync, notify]
  );

  const deleteTeacherDraft = useCallback((draftId: string) => {
    setState((prev) => ({
      ...prev,
      teacherDrafts: prev.teacherDrafts.filter((d) => d.id !== draftId),
    }));
  }, []);

  // ==================== SETTINGS & PRIVACY ====================
  const updateAccessibility = useCallback((patch: Partial<AccessibilitySettings>) => {
    setState((prev) => ({
      ...prev,
      accessibility: { ...prev.accessibility, ...patch },
    }));
  }, []);

  const updatePrivacy = useCallback((patch: Partial<PrivacySettings>) => {
    setState((prev) => ({
      ...prev,
      privacy: { ...prev.privacy, ...patch },
    }));
  }, []);

  const exportUserData = useCallback(() => {
    // v78.1 — export en liste blanche : jamais d’empreinte de mot de passe,
    // jamais de code de secours 2FA, jamais de jeton (cf. lib/userDataExport).
    const now = new Date().toISOString();
    const document = buildUserDataExport({
      profile: activeProfile,
      sessions: state.sessions,
      notes: state.notes,
      highlights: state.highlights,
      favorites: state.favorites,
      flashcardProgress: state.flashcardProgress,
      studyPlan: state.studyPlan,
      now,
    });
    exportJsonDownload(buildUserDataExportFileName(now), document);
    notify('Export téléchargé : tes données, sans aucun mot de passe ni empreinte.', 'success');
  }, [activeProfile, state, notify]);

  const resetAllLocalData = useCallback(async () => {
    await clearAllPersistedData();
    setState(createEmptyInitialState());
    setScreen('welcome');
    notify('Toutes les données locales ont été réinitialisées.', 'warning');
  }, [notify]);

  const saveDiagnosticResult = useCallback(
    (result: DiagnosticResult, applyToProfile = true) => {
      setState((prev) => {
        const profiles =
          applyToProfile && prev.activeProfileId
            ? prev.profiles.map((p) =>
                p.id === prev.activeProfileId
                  ? {
                      ...p,
                      currentLevel: result.estimatedLevel,
                      dailyMinutes: Math.max(20, Math.round((result.recommendedWeeklyHours * 60) / 6)),
                    }
                  : p
              )
            : prev.profiles;
        const updatedProfile = profiles.find((p) => p.id === prev.activeProfileId) ?? null;
        const weakScores: Record<string, number> = {};
        result.subjectScores.forEach((s) => {
          weakScores[s.subjectId] = s.score;
        });
        const nextPlan =
          applyToProfile && updatedProfile
            ? generateAdaptiveStudyPlan(updatedProfile, SUBJECTS, weakScores, 0)
            : prev.studyPlan;
        return {
          ...prev,
          profiles,
          diagnosticResult: result,
          studyPlan: nextPlan,
        };
      });
      enqueueSync('diagnostic', 'Enregistrement du bilan de positionnement adaptatif', 4);
      notify(
        applyToProfile
          ? 'Bilan de positionnement enregistré et programme personnalisé mis à jour !'
          : 'Bilan de positionnement enregistré.',
        'success'
      );
    },
    [enqueueSync, notify]
  );

  const addGeneratedContent = useCallback(
    (payload: { fiche?: Fiche; questions?: Question[]; flashcards?: Flashcard[] }) => {
      setState((prev) => {
        const nextFiches = payload.fiche ? [payload.fiche, ...prev.customFiches] : prev.customFiches;
        const nextQuestions = payload.questions?.length
          ? [...payload.questions, ...prev.customQuestions]
          : prev.customQuestions;
        const nextFlashcards = payload.flashcards?.length
          ? [...payload.flashcards, ...prev.customFlashcards]
          : prev.customFlashcards;

        const nextDownloads = { ...prev.downloadedItems };
        if (payload.fiche) {
          nextDownloads[`fiche:${payload.fiche.id}`] = {
            id: payload.fiche.id,
            type: 'fiche',
            title: payload.fiche.title,
            subjectId: payload.fiche.subjectId,
            sizeKb: payload.fiche.sizeKb,
            downloadedAt: new Date().toISOString(),
            version: 1,
          };
        }

        return {
          ...prev,
          customFiches: nextFiches,
          customQuestions: nextQuestions,
          customFlashcards: nextFlashcards,
          downloadedItems: nextDownloads,
        };
      });
      enqueueSync('generated_content', 'Sauvegarde de contenus générés (fiche / QCM / flashcards)', 8);
      notify('Contenus générés enregistrés et disponibles !', 'success');
    },
    [enqueueSync, notify]
  );

  const setFatigueLevel = useCallback(
    (level: AppState['fatigueLevel']) => {
      setState((prev) => ({ ...prev, fatigueLevel: level }));
      notify(
        level === 'fatigue'
          ? 'Mode énergie douce activé : sessions courtes (5–15 min) privilégiées.'
          : level === 'frais'
          ? 'Pleine forme enregistrée : sessions approfondies et examens blancs conseillés.'
          : 'Niveau d’énergie normal enregistré.',
        'info'
      );
    },
    [notify]
  );

  const setPlanMode = useCallback(
    (mode: AppState['planMode']) => {
      setState((prev) => {
        const factor =
          mode === 'express' ? 0.5 : mode === 'veille' ? 0.6 : mode === 'derniere_semaine' ? 1.2 : 1;
        const adjusted = prev.studyPlan.map((item) =>
          item.type === 'pause'
            ? item
            : {
                ...item,
                durationMinutes: Math.max(5, Math.round((item.durationMinutes * factor) / 5) * 5),
              }
        );
        return { ...prev, planMode: mode, studyPlan: adjusted };
      });
      const labels: Record<AppState['planMode'], string> = {
        standard: 'Mode standard activé',
        express: 'Mode révision express (sessions courtes 5–15 min)',
        derniere_semaine: 'Mode dernière semaine (priorité annales & erreurs)',
        veille: 'Mode veille d’examen (fiches légères & repos mental)',
      };
      notify(labels[mode], 'success');
    },
    [notify]
  );

  const createStudyGroup = useCallback(
    (input: { name: string; examId: string; description: string }) => {
      const nameCheck = guardInput('Création groupe (Nom)', input.name, 120);
      const descCheck = guardInput('Création groupe (Description)', input.description, 400);
      if (!nameCheck.allowed || !descCheck.allowed) return;
      const code = `${input.examId.slice(0, 4).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const group: StudyGroup = {
        id: `grp-${Date.now()}`,
        name: nameCheck.cleanText,
        examId: input.examId,
        inviteCode: code,
        membersCount: 1,
        description: descCheck.cleanText || 'Groupe privé de révision et d’entraide.',
        moderated: true,
        minorSafe: true,
        sharedFicheIds: [],
        messages: [
          {
            id: `msg-${Date.now()}`,
            author: activeProfile?.name ?? 'Créateur',
            role: activeProfile?.category === 'enseignant' ? 'enseignant' : 'eleve',
            text: `Groupe créé ! Code d’invitation privé : ${code}. Restons bienveillants et axés sur la réussite.`,
            createdAt: new Date().toISOString(),
          },
        ],
      };
      setState((prev) => ({ ...prev, studyGroups: [group, ...prev.studyGroups] }));
      enqueueSync('study_group', `Création du groupe ${group.name}`, 3);
      notify(`Groupe privé « ${group.name} » créé (code ${code}).`, 'success');
    },
    [activeProfile, guardInput, enqueueSync, notify]
  );

  const addStudyGroupMessage = useCallback(
    (groupId: string, text: string) => {
      if (!text.trim()) return;
      const secCfg = state.security?.config ?? DEFAULT_SECURITY_CONFIG;
      if (secCfg.rateLimitEnabled) {
        const rl = checkRateLimit(`grp_msg_${groupId}`, 8, 30_000);
        if (!rl.allowed) {
          logSecurityEvent({
            id: `sec-rl-msg-${Date.now()}`,
            timestamp: new Date().toISOString(),
            category: 'RATE_LIMIT',
            severity: 'low',
            source: 'Groupe d’étude',
            ruleId: 'WAF-RL-MSG',
            description: 'Envoi de messages trop rapide bloqué par anti-spam.',
            blocked: true,
          });
          notify(`Anti-spam actif : attends ${rl.retryAfterSec}s avant d’envoyer un autre message.`, 'warning');
          return;
        }
      }
      const check = guardInput('Message groupe d’étude', text, 1000);
      if (!check.allowed) return;

      setState((prev) => ({
        ...prev,
        studyGroups: prev.studyGroups.map((g) =>
          g.id === groupId
            ? {
                ...g,
                messages: [
                  ...g.messages,
                  {
                    id: `msg-${Date.now()}`,
                    author: activeProfile?.name ?? 'Étudiant',
                    role: activeProfile?.category === 'enseignant' ? 'enseignant' : 'eleve',
                    text: check.cleanText,
                    createdAt: new Date().toISOString(),
                  },
                ],
              }
            : g
        ),
      }));
      enqueueSync('group_message', 'Message pédagogique ajouté au groupe', 1);
    },
    [activeProfile, state.security?.config, guardInput, logSecurityEvent, enqueueSync, notify]
  );

  const reportGroupMessage = useCallback(
    (groupId: string, messageId: string) => {
      setState((prev) => ({
        ...prev,
        studyGroups: prev.studyGroups.map((g) =>
          g.id === groupId
            ? {
                ...g,
                messages: g.messages.map((m) =>
                  m.id === messageId ? { ...m, reported: true } : m
                ),
              }
            : g
        ),
      }));
      notify('Message signalé à la modération et masqué pour sécurité.', 'warning');
    },
    [notify]
  );

  const updateErrorReportStatus = useCallback(
    (reportId: string, status: ErrorReport['status']) => {
      setState((prev) => ({
        ...prev,
        errorReports: prev.errorReports.map((r) =>
          r.id === reportId ? { ...r, status } : r
        ),
      }));
      enqueueSync('admin_report', `Statut signalement mis à jour : ${status}`, 1);
      notify(`Signalement marqué « ${status} ».`, 'success');
    },
    [enqueueSync, notify]
  );

  // ==================== SECURITY FIREWALL & ANTIVIRUS CENTER ====================
  const updateSecurityConfig = useCallback(
    (patch: Partial<SecurityConfig>) => {
      setState((prev) => {
        const sec = prev.security ?? createInitialSecurityState();
        return {
          ...prev,
          security: {
            ...sec,
            config: { ...sec.config, ...patch },
          },
        };
      });
      notify('Configuration du pare-feu et des boucliers mise à jour.', 'success');
    },
    [notify]
  );

  const runSecurityScan = useCallback((): SecurityScanReport => {
    const { report, detectedEvents } = runFullSecurityScan(state);
    setState((prev) => {
      const sec = prev.security ?? createInitialSecurityState();
      const auditEv: SecurityEvent = {
        id: `sec-audit-${Date.now()}`,
        timestamp: report.scannedAt,
        category: 'SYSTEM_AUDIT',
        severity: report.threatsFound > 0 ? 'high' : 'info',
        source: 'Scan Antivirus & Intégrité',
        ruleId: 'AV-FULL-SCAN',
        description: report.summary,
        blocked: report.threatsFound > 0,
      };
      return {
        ...prev,
        security: {
          ...sec,
          lastScan: report,
          integrityStatus: 'verified',
          blockedCount: sec.blockedCount + detectedEvents.length,
          quarantinedCount: sec.quarantinedCount + detectedEvents.length,
          events: [auditEv, ...detectedEvents, ...sec.events].slice(0, 60),
        },
      };
    });
    notify(report.summary, report.threatsFound > 0 ? 'warning' : 'success');
    return report;
  }, [state, notify]);

  const testSecurityInput = useCallback(
    (source: string, rawText: string): { safe: boolean; message: string } => {
      const res = guardInput(source, rawText, 4000);
      if (!res.allowed) {
        return { safe: false, message: 'Menace détectée, bloquée et mise en quarantaine par le bouclier !' };
      }
      return { safe: true, message: 'Entrée saine : aucune signature virale ni tentative de piratage détectée.' };
    },
    [guardInput]
  );

  const clearSecurityLogs = useCallback(() => {
    setState((prev) => {
      const sec = prev.security ?? createInitialSecurityState();
      return {
        ...prev,
        security: {
          ...sec,
          events: [
            {
              id: `sec-clear-${Date.now()}`,
              timestamp: new Date().toISOString(),
              category: 'SYSTEM_AUDIT',
              severity: 'info',
              source: 'Journal SIEM',
              ruleId: 'SYS-LOG-RESET',
              description: 'Journal de sécurité purgé par l’utilisateur.',
              blocked: false,
            },
          ],
        },
      };
    });
    notify('Journal d’audit de sécurité effacé.', 'info');
  }, [notify]);

  const triggerPanicLockdown = useCallback(() => {
    clearTwoFactorSessionVerification();
    setTwoFactorVerifiedProfileId(null);
    setState((prev) => {
      const sec = prev.security ?? createInitialSecurityState();
      const ev: SecurityEvent = {
        id: `sec-panic-${Date.now()}`,
        timestamp: new Date().toISOString(),
        category: 'SYSTEM_AUDIT',
        severity: 'critical',
        source: 'Mode Verrouillage d’Urgence',
        ruleId: 'SYS-PANIC-LOCK',
        description:
          'Verrouillage d’urgence déclenché : session fermée, mode strict + chiffrement AES-256 forcés.',
        blocked: true,
      };
      return {
        ...prev,
        activeProfileId: null,
        privacy: { ...prev.privacy, localEncryptionEnabled: true },
        security: {
          ...sec,
          config: { ...DEFAULT_SECURITY_CONFIG, strictMode: true, autoLockMinutes: 10 },
          events: [ev, ...sec.events].slice(0, 60),
        },
      };
    });
    setScreen('welcome');
    notify('🔒 Mode Verrouillage d’Urgence activé : session fermée et boucliers au niveau maximal !', 'warning');
  }, [notify]);

  // ==================== OWNER / FOUNDER EXCLUSIVE CONTROLS ====================
  const updateOwnerSettings = useCallback(
    async (patch: Partial<OwnerGlobalSettings>) => {
      if (!isOwner) {
        notify('Action réservée exclusivement au compte Propriétaire.', 'error');
        return;
      }
      if (patch.announcementText !== undefined) {
        const check = guardInput('Annonce globale Propriétaire', patch.announcementText, 500);
        if (!check.allowed) return;
        patch = { ...patch, announcementText: check.cleanText };
      }

      const nextSettings: OwnerGlobalSettings = {
        ...(state.ownerSettings ?? DEFAULT_OWNER_SETTINGS),
        ...patch,
        updatedAt: new Date().toISOString(),
      };

      setState((prev) => ({
        ...prev,
        ownerSettings: nextSettings,
        security:
          patch.globalFirewallLevel && prev.security
            ? {
                ...prev.security,
                config: {
                  ...prev.security.config,
                  strictMode: patch.globalFirewallLevel !== 'standard',
                  domGuardEnabled: true,
                  autoLockMinutes:
                    patch.globalFirewallLevel === 'forteresse'
                      ? 15
                      : prev.security.config.autoLockMinutes,
                },
              }
            : prev.security,
      }));

      if (isOnline && isSupabaseConfigured) {
        const res = await saveOwnerGlobalSettingsToCloud(nextSettings);
        if (!res.ok) {
          notify(`Enregistré localement (erreur Cloud : ${res.error}).`, 'warning');
          return;
        }
      }
      notify('👑 Paramètres globaux Propriétaire enregistrés et synchronisés !', 'success');
    },
    [isOwner, guardInput, state.ownerSettings, isOnline, notify]
  );

  const downloadFullOfflineCatalog = useCallback(() => {
    if (!isOwner) return;
    const now = new Date().toISOString();
    const nextDownloads: Record<string, DownloadedItem> = { ...state.downloadedItems };

    COURSES.forEach((c) => {
      nextDownloads[`course:${c.id}`] = {
        id: c.id,
        type: 'course',
        title: c.title,
        subjectId: c.subjectId,
        sizeKb: c.sizeKb,
        downloadedAt: now,
        version: 2,
      };
    });
    FICHES.forEach((f) => {
      nextDownloads[`fiche:${f.id}`] = {
        id: f.id,
        type: 'fiche',
        title: f.title,
        subjectId: f.subjectId,
        sizeKb: f.sizeKb,
        downloadedAt: now,
        version: 2,
      };
    });
    ANNALES.forEach((a) => {
      nextDownloads[`annale:${a.id}`] = {
        id: a.id,
        type: 'annale',
        title: a.title,
        subjectId: a.subjectId,
        sizeKb: a.sizeKb,
        downloadedAt: now,
        version: 2,
      };
    });

    setState((prev) => ({ ...prev, downloadedItems: nextDownloads }));
    notify(
      `👑 Pack Propriétaire complet installé sur cet appareil (${COURSES.length} cours, ${FICHES.length} fiches, ${ANNALES.length} annales) !`,
      'success'
    );
  }, [isOwner, state.downloadedItems, notify]);

  const publishOwnerQuickQuestion = useCallback(
    async (q: Question): Promise<{ ok: boolean; error?: string }> => {
      if (!isOwner || !activeProfile) {
        return { ok: false, error: 'Action réservée au Propriétaire.' };
      }
      const pCheck = guardInput('Publication Propriétaire (Énoncé)', q.prompt, 1200);
      const eCheck = guardInput('Publication Propriétaire (Explication)', q.explanation, 1500);
      if (!pCheck.allowed || !eCheck.allowed) {
        return { ok: false, error: 'Contenu bloqué par le pare-feu WAF.' };
      }
      const cleanQ: Question = {
        ...q,
        prompt: pCheck.cleanText,
        explanation: eCheck.cleanText,
      };
      setState((prev) => ({
        ...prev,
        customQuestions: [cleanQ, ...prev.customQuestions],
      }));
      if (isOnline && isSupabaseConfigured) {
        const res = await publishOwnerCloudQuestion(cleanQ, activeProfile.id);
        if (!res.ok) {
          notify(`Ajoutée localement, erreur Cloud : ${res.error}`, 'warning');
          return { ok: true };
        }
      }
      notify('👑 Question officielle publiée localement ET diffusée sur Supabase Cloud !', 'success');
      return { ok: true };
    },
    [isOwner, activeProfile, guardInput, isOnline, notify]
  );

  const exportMasterBackup = useCallback(() => {
    if (!isOwner) return;
    const backup = {
      exportedAt: new Date().toISOString(),
      owner: activeProfile?.email,
      appVersion: `Nova Éducation v43.0 — ${EXAMS.length} examens & concours, ${SUBJECTS.length} matières et ${CHAPTERS.length} chapitres illustrés, Coach IA ${COACH_KNOWLEDGE_STATS.notions} notions & ${COACH_KNOWLEDGE_STATS.methods} méthodes + Bouclier 36 + Console Propriétaire`,
      catalogSummary: {
        exams: EXAMS.length,
        subjects: SUBJECTS.length,
        courses: COURSES.length,
        fiches: FICHES.length,
        questions: allQuestions.length,
        annales: ANNALES.length,
        flashcards: allFlashcards.length,
        coachNotions: COACH_KNOWLEDGE_STATS.notions,
        coachMethods: COACH_KNOWLEDGE_STATS.methods,
      },
      ownerSettings: state.ownerSettings,
      profiles: state.profiles.map(({ passwordHash: _ph, ...safe }) => safe),
      customQuestions: state.customQuestions,
      customFiches: state.customFiches,
      studyGroups: state.studyGroups,
      errorReports: state.errorReports,
      securityAudit: state.security,
    };
    exportJsonDownload(`reussite-offline-master-backup-${new Date().toISOString().slice(0, 10)}.json`, backup);
    notify('👑 Sauvegarde Maître complète exportée (JSON sécurisé sans mots de passe).', 'success');
  }, [isOwner, activeProfile, allQuestions.length, allFlashcards.length, state, notify]);

  const purgeReportedGroupMessages = useCallback(() => {
    if (!isOwner) return;
    let removed = 0;
    setState((prev) => ({
      ...prev,
      studyGroups: prev.studyGroups.map((g) => {
        const before = g.messages.length;
        const kept = g.messages.filter((m) => !m.reported);
        removed += before - kept.length;
        return { ...g, messages: kept };
      }),
    }));
    notify(
      removed > 0
        ? `👑 Modération globale : ${removed} message(s) signalé(s) supprimé(s) définitivement.`
        : 'Aucun message signalé à purger dans les groupes d’étude.',
      'success'
    );
  }, [isOwner, notify]);

  // ==================== TWO-FACTOR AUTHENTICATION (2FA / MFA — DEVICE LOCK & MASTER PIN) ====================
  const completeTwoFactorEnrollment = useCallback(
    async (input: {
      method: TwoFactorMethod;
      pin?: string;
      recoveryCodes: string[];
    }): Promise<{ ok: boolean; error?: string }> => {
      if (!activeProfile) {
        return { ok: false, error: 'Aucun compte actif.' };
      }

      const nowIso = new Date().toISOString();
      const recoveryCodeHashes = await hashRecoveryCodes(input.recoveryCodes);
      let nextConfig: TwoFactorConfig;

      if (input.method === 'device') {
        const reg = await registerDeviceLockCredential({
          id: activeProfile.id,
          email: activeProfile.email,
          name: activeProfile.name,
        });
        if (!reg.ok || !reg.credentialId) {
          return {
            ok: false,
            error:
              reg.error ??
              'Impossible de valider le verrouillage de cet appareil. Essaie le Code PIN Maître 2FA.',
          };
        }
        nextConfig = {
          required: true,
          enabled: true,
          method: 'device',
          webauthnCredentialId: reg.credentialId,
          webauthnDeviceLabel: reg.deviceLabel,
          recoveryCodeHashes,
          configuredAt: nowIso,
          lastVerifiedAt: nowIso,
        };
      } else {
        const cleanPin = (input.pin ?? '').replace(/\D/g, '');
        if (cleanPin.length !== 6) {
          return { ok: false, error: 'Le Code PIN Maître 2FA doit contenir exactement 6 chiffres.' };
        }
        const weakPins = new Set([
          '000000',
          '111111',
          '222222',
          '333333',
          '444444',
          '555555',
          '666666',
          '777777',
          '888888',
          '999999',
          '123456',
          '654321',
          '123123',
          '012345',
        ]);
        if (weakPins.has(cleanPin)) {
          return {
            ok: false,
            error: 'Ce Code PIN est trop prévisible. Choisis 6 chiffres uniques et non séquentiels.',
          };
        }
        const pinHash = await hashTwoFactorPin(cleanPin);
        nextConfig = {
          required: true,
          enabled: true,
          method: 'pin',
          pinHash,
          recoveryCodeHashes,
          configuredAt: nowIso,
          lastVerifiedAt: nowIso,
        };
      }

      const updatedProfile: UserProfile = {
        ...activeProfile,
        twoFactor: nextConfig,
      };

      setState((prev) => {
        const pSec = prev.security ?? createInitialSecurityState();
        const ev: SecurityEvent = {
          id: `sec-2fa-enroll-${Date.now()}`,
          timestamp: nowIso,
          category: 'SYSTEM_AUDIT',
          severity: 'low',
          source: 'Double Authentification (2FA)',
          ruleId: 'MFA-ENROLLED',
          description: `2FA (${nextConfig.method === 'device' ? `Verrouillage appareil WebAuthn : ${nextConfig.webauthnDeviceLabel}` : 'Code PIN Maître PBKDF2'}) activée et verrouillée sur ${activeProfile.email}.`,
          blocked: false,
        };
        return {
          ...prev,
          profiles: prev.profiles.map((p) =>
            p.id === activeProfile.id ? { ...p, twoFactor: nextConfig } : p
          ),
          security: {
            ...pSec,
            failedLoginAttempts: 0,
            lockoutUntil: null,
            events: [ev, ...pSec.events].slice(0, 60),
          },
        };
      });

      markTwoFactorSessionVerified(activeProfile.id, 0);
      setTwoFactorVerifiedProfileId(activeProfile.id);

      if (isOnline && isSupabaseConfigured) {
        await syncTwoFactorConfigToCloud(updatedProfile);
      }

      notify(
        nextConfig.method === 'device'
          ? '🔐 Verrouillage de l’appareil activé ! Ton compte exige désormais ton mot de passe / biométrie d’appareil.'
          : '🔐 Code PIN Maître 2FA activé ! Ton compte est maintenant doublement protégé.',
        'success'
      );
      return { ok: true };
    },
    [activeProfile, isOnline, notify]
  );

  const verifyTwoFactorChallenge = useCallback(
    async (
      code: string,
      mode: 'primary' | 'recovery',
      rememberHours = 0
    ): Promise<{ ok: boolean; error?: string; remainingRecoveryCodes?: number }> => {
      if (!activeProfile?.twoFactor?.enabled) {
        return { ok: false, error: 'Double authentification non configurée.' };
      }
      const sec = state.security ?? createInitialSecurityState();
      if (sec.config.bruteForceProtection && sec.lockoutUntil) {
        const remainingMs = new Date(sec.lockoutUntil).getTime() - Date.now();
        if (remainingMs > 0) {
          const mins = Math.ceil(remainingMs / 60000);
          return {
            ok: false,
            error: `Verrouillage anti-bruteforce 2FA actif (${mins} min restante(s)).`,
          };
        }
      }

      const nowIso = new Date().toISOString();
      const cfg = activeProfile.twoFactor;

      const record2faFailure = (reason: string) => {
        const nextFails = sec.failedLoginAttempts + 1;
        const triggerLock = sec.config.bruteForceProtection && nextFails >= 5;
        const lockUntil = triggerLock ? new Date(Date.now() + 5 * 60 * 1000).toISOString() : null;
        setState((prev) => {
          const pSec = prev.security ?? createInitialSecurityState();
          const ev: SecurityEvent = {
            id: `sec-2fa-fail-${Date.now()}`,
            timestamp: nowIso,
            category: 'BRUTEFORCE_AUTH',
            severity: triggerLock ? 'critical' : 'high',
            source: 'Défi Double Authentification (2FA)',
            ruleId: triggerLock ? 'MFA-BF-LOCKOUT' : 'MFA-VERIFY-FAIL',
            description: triggerLock
              ? 'Verrouillage 2FA (5 min) après 5 vérifications 2FA échouées consécutives.'
              : `${reason} (${nextFails}/5 tentatives).`,
            blocked: true,
          };
          return {
            ...prev,
            security: {
              ...pSec,
              failedLoginAttempts: triggerLock ? 0 : nextFails,
              lockoutUntil: lockUntil,
              blockedCount: pSec.blockedCount + 1,
              events: [ev, ...pSec.events].slice(0, 60),
            },
          };
        });
        return triggerLock
          ? '5 échecs détectés : accès bloqué pendant 5 minutes par le pare-feu anti-bruteforce.'
          : reason;
      };

      if (mode === 'recovery') {
        const res = await verifyAndConsumeRecoveryCode(code, cfg.recoveryCodeHashes ?? []);
        if (!res.valid) {
          return { ok: false, error: record2faFailure('Code de secours 2FA invalide ou déjà utilisé.') };
        }
        const nextCfg: TwoFactorConfig = {
          ...cfg,
          recoveryCodeHashes: res.remainingHashes,
          lastVerifiedAt: nowIso,
        };
        const updatedProfile = { ...activeProfile, twoFactor: nextCfg };
        setState((prev) => {
          const pSec = prev.security ?? createInitialSecurityState();
          const ev: SecurityEvent = {
            id: `sec-2fa-rec-${Date.now()}`,
            timestamp: nowIso,
            category: 'SYSTEM_AUDIT',
            severity: 'medium',
            source: 'Double Authentification (2FA)',
            ruleId: 'MFA-RECOVERY-USED',
            description: `Connexion validée par code de secours unique (${res.remainingHashes.length} restant(s)).`,
            blocked: false,
          };
          return {
            ...prev,
            profiles: prev.profiles.map((p) =>
              p.id === activeProfile.id ? { ...p, twoFactor: nextCfg } : p
            ),
            security: {
              ...pSec,
              failedLoginAttempts: 0,
              lockoutUntil: null,
              events: [ev, ...pSec.events].slice(0, 60),
            },
          };
        });
        markTwoFactorSessionVerified(activeProfile.id, rememberHours);
        setTwoFactorVerifiedProfileId(activeProfile.id);
        if (isOnline && isSupabaseConfigured) {
          await syncTwoFactorConfigToCloud(updatedProfile);
        }
        notify(
          `🔐 Code de secours accepté ! Il te reste ${res.remainingHashes.length} code(s) de secours.`,
          'warning'
        );
        return { ok: true, remainingRecoveryCodes: res.remainingHashes.length };
      }

      // Primary mode: Native Device Lock (WebAuthn) or Master PIN
      const nextCfg: TwoFactorConfig = { ...cfg, lastVerifiedAt: nowIso };
      if (cfg.method === 'device') {
        if (!cfg.webauthnCredentialId) {
          return {
            ok: false,
            error: 'Aucun appareil enregistré. Utilise un code de secours pour réinitialiser la 2FA.',
          };
        }
        const check = await verifyDeviceLockAssertion(cfg.webauthnCredentialId);
        if (!check.ok) {
          return {
            ok: false,
            error: record2faFailure(
              check.error ?? 'Vérification par mot de passe / biométrie de l’appareil échouée.'
            ),
          };
        }
      } else {
        const pinOk = await verifyTwoFactorPin(code, cfg.pinHash);
        if (!pinOk) {
          return { ok: false, error: record2faFailure('Code PIN Maître 2FA incorrect.') };
        }
      }

      const updatedProfile = { ...activeProfile, twoFactor: nextCfg };
      setState((prev) => {
        const pSec = prev.security ?? createInitialSecurityState();
        const ev: SecurityEvent = {
          id: `sec-2fa-ok-${Date.now()}`,
          timestamp: nowIso,
          category: 'SYSTEM_AUDIT',
          severity: 'low',
          source: 'Double Authentification (2FA)',
          ruleId: 'MFA-VERIFIED',
          description: `Double authentification (${cfg.method === 'device' ? 'Verrouillage appareil' : 'Code PIN Maître'}) validée pour ${activeProfile.email}.`,
          blocked: false,
        };
        return {
          ...prev,
          profiles: prev.profiles.map((p) =>
            p.id === activeProfile.id ? { ...p, twoFactor: nextCfg } : p
          ),
          security: {
            ...pSec,
            failedLoginAttempts: 0,
            lockoutUntil: null,
            events: [ev, ...pSec.events].slice(0, 60),
          },
        };
      });

      markTwoFactorSessionVerified(activeProfile.id, rememberHours);
      setTwoFactorVerifiedProfileId(activeProfile.id);

      if (isOnline && isSupabaseConfigured) {
        await syncTwoFactorConfigToCloud(updatedProfile);
      }

      notify(`🔐 Identité confirmée ! Bienvenue, ${activeProfile.name}.`, 'success');
      return { ok: true };
    },
    [activeProfile, state.security, isOnline, notify]
  );

  const lockTwoFactorSessionNow = useCallback(() => {
    clearTwoFactorSessionVerification();
    setTwoFactorVerifiedProfileId(null);
    notify('🔒 Session 2FA verrouillée : ton verrouillage 2FA est requis pour reprendre.', 'info');
  }, [notify]);

  const regenerateTwoFactorRecoveryCodes = useCallback(
    async (
      currentCode = ''
    ): Promise<{ ok: boolean; codes?: string[]; error?: string }> => {
      if (!activeProfile?.twoFactor?.enabled) {
        return { ok: false, error: '2FA non active.' };
      }
      const cfg = activeProfile.twoFactor;
      let valid = false;
      if (cfg.method === 'device') {
        if (cfg.webauthnCredentialId) {
          const res = await verifyDeviceLockAssertion(cfg.webauthnCredentialId);
          valid = res.ok;
          if (!valid && res.error) {
            return { ok: false, error: res.error };
          }
        }
      } else {
        valid = await verifyTwoFactorPin(currentCode, cfg.pinHash);
      }
      if (!valid) {
        return { ok: false, error: 'Vérification 2FA invalide. Régénération refusée.' };
      }

      const freshCodes = generateRecoveryCodes(8);
      const freshHashes = await hashRecoveryCodes(freshCodes);
      const nextCfg: TwoFactorConfig = {
        ...cfg,
        recoveryCodeHashes: freshHashes,
      };
      const updatedProfile = { ...activeProfile, twoFactor: nextCfg };
      setState((prev) => ({
        ...prev,
        profiles: prev.profiles.map((p) =>
          p.id === activeProfile.id ? { ...p, twoFactor: nextCfg } : p
        ),
      }));
      if (isOnline && isSupabaseConfigured) {
        await syncTwoFactorConfigToCloud(updatedProfile);
      }
      notify('🔑 8 nouveaux codes de secours générés (les anciens sont révoqués).', 'success');
      return { ok: true, codes: freshCodes };
    },
    [activeProfile, isOnline, notify]
  );

  const resetTwoFactorMethod = useCallback(
    async (currentCodeOrRecovery = ''): Promise<{ ok: boolean; error?: string }> => {
      if (!activeProfile?.twoFactor?.enabled) {
        return { ok: false, error: '2FA non active.' };
      }
      const cfg = activeProfile.twoFactor;
      let valid = false;
      if (cfg.method === 'device') {
        if (currentCodeOrRecovery.trim().length >= 8) {
          const rec = await verifyAndConsumeRecoveryCode(
            currentCodeOrRecovery,
            cfg.recoveryCodeHashes ?? []
          );
          valid = rec.valid;
        }
        if (!valid && cfg.webauthnCredentialId) {
          const res = await verifyDeviceLockAssertion(cfg.webauthnCredentialId);
          valid = res.ok;
        }
      } else {
        valid = await verifyTwoFactorPin(currentCodeOrRecovery, cfg.pinHash);
        if (!valid) {
          const rec = await verifyAndConsumeRecoveryCode(
            currentCodeOrRecovery,
            cfg.recoveryCodeHashes ?? []
          );
          valid = rec.valid;
        }
      }
      if (!valid) {
        return {
          ok: false,
          error: 'Vérification de l’appareil, Code PIN ou code de secours invalide. Réinitialisation bloquée.',
        };
      }

      const resetCfg: TwoFactorConfig = {
        required: isOwnerProfile(activeProfile),
        enabled: false,
        method: 'device',
        recoveryCodeHashes: [],
      };
      const updatedProfile = { ...activeProfile, twoFactor: resetCfg };
      clearTwoFactorSessionVerification();
      setTwoFactorVerifiedProfileId(null);

      setState((prev) => ({
        ...prev,
        profiles: prev.profiles.map((p) =>
          p.id === activeProfile.id ? { ...p, twoFactor: resetCfg } : p
        ),
      }));
      if (isOnline && isSupabaseConfigured) {
        await syncTwoFactorConfigToCloud(updatedProfile);
      }
      notify(
        '🔄 Méthode 2FA réinitialisée. Configure immédiatement le verrouillage de ton appareil ou un nouveau Code PIN.',
        'warning'
      );
      return { ok: true };
    },
    [activeProfile, isOnline, notify]
  );

  const toggleOptionalTwoFactorForUser = useCallback(
    (enable: boolean) => {
      if (!activeProfile) return;
      if (isOwnerProfile(activeProfile) && !enable) {
        notify('La double authentification est obligatoire et protégée sur le compte Propriétaire.', 'warning');
        return;
      }
      if (enable) {
        const nextCfg: TwoFactorConfig = {
          required: true,
          enabled: activeProfile.twoFactor?.enabled ?? false,
          method: activeProfile.twoFactor?.method ?? 'device',
          webauthnCredentialId: activeProfile.twoFactor?.webauthnCredentialId,
          webauthnDeviceLabel: activeProfile.twoFactor?.webauthnDeviceLabel,
          pinHash: activeProfile.twoFactor?.pinHash,
          recoveryCodeHashes: activeProfile.twoFactor?.recoveryCodeHashes ?? [],
        };
        clearTwoFactorSessionVerification();
        setTwoFactorVerifiedProfileId(null);
        setState((prev) => ({
          ...prev,
          profiles: prev.profiles.map((p) =>
            p.id === activeProfile.id ? { ...p, twoFactor: nextCfg } : p
          ),
        }));
      } else {
        const nextCfg: TwoFactorConfig = {
          required: false,
          enabled: false,
          method: 'device',
          recoveryCodeHashes: [],
        };
        setState((prev) => ({
          ...prev,
          profiles: prev.profiles.map((p) =>
            p.id === activeProfile.id ? { ...p, twoFactor: nextCfg } : p
          ),
        }));
        notify('Double authentification désactivée sur ce compte standard.', 'info');
      }
    },
    [activeProfile, notify]
  );

  const triggerLocalReminder = useCallback(() => {
    const nextSession = state.studyPlan.find((p) => !p.completed && p.type !== 'pause');
    const body = nextSession
      ? `Session prévue (${nextSession.durationMinutes} min) : ${nextSession.title}`
      : 'C’est l’heure de ta courte session de révision quotidienne !';

    if (typeof Notification !== 'undefined') {
      if (Notification.permission === 'granted') {
        new Notification('Nova Éducation — Rappel de révision', { body });
        notify('Notification locale envoyée !', 'success');
        return;
      }
      if (Notification.permission !== 'denied') {
        Notification.requestPermission().then((perm) => {
          if (perm === 'granted') {
            new Notification('Nova Éducation — Rappel de révision', { body });
          } else {
            notify(`Rappel local programmé : ${body}`, 'info');
          }
        });
        return;
      }
    }
    notify(`Rappel local : ${body}`, 'info');
  }, [state.studyPlan, notify]);

  /* ------------------------------------------------------------------ *
   * v48.0 — Centre de notifications (séries de travail + propriétaire)
   * ------------------------------------------------------------------ */
  const notifications = state.notifications ?? [];
  const myNotifications = useMemo(
    () => filterVisible(notifications, 'user', state.activeProfileId),
    [notifications, state.activeProfileId]
  );
  const ownerNotifications = useMemo(
    () => (isOwner ? filterVisible(notifications, 'owner', null) : []),
    [notifications, isOwner]
  );
  const myUnreadNotificationCount = countUnread(myNotifications);
  const ownerUnreadNotificationCount = countUnread(ownerNotifications);

  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  );

  const requestNotificationPermission = useCallback(async () => {
    if (typeof Notification === 'undefined') {
      setNotificationPermission('unsupported');
      notify('Ton navigateur ne prend pas en charge les notifications.', 'warning');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);
      if (permission === 'granted') {
        notify('Notifications activées : tu recevras les rappels de série et les alertes.', 'success');
        try {
          new Notification('Nova Éducation — Notifications activées', {
            body: 'Tu recevras un rappel pour garder ta série de travail, et le propriétaire les alertes d’inscription et de paiement.',
            icon: '/icon.svg',
            tag: 'reussite-offline-welcome',
          });
        } catch {
          /* certains navigateurs refusent la notification immédiate */
        }
      } else if (permission === 'denied') {
        notify('Notifications bloquées : réactive-les dans les réglages du navigateur.', 'warning');
      }
    } catch {
      notify('Impossible de demander la permission de notification.', 'error');
    }
  }, [notify]);

  const markNotificationRead = useCallback((id: string) => {
    setState((prev) => ({ ...prev, notifications: markReadIn(prev.notifications ?? [], id) }));
  }, []);

  const markAllNotificationsRead = useCallback(
    (audience: 'user' | 'owner' = 'user') => {
      setState((prev) => ({
        ...prev,
        notifications: markAllReadFor(
          prev.notifications ?? [],
          audience,
          audience === 'owner' ? null : prev.activeProfileId
        ),
      }));
    },
    []
  );

  const clearNotifications = useCallback((audience: 'user' | 'owner' = 'user') => {
    setState((prev) => ({
      ...prev,
      notifications: clearNotificationsFor(
        prev.notifications ?? [],
        audience,
        audience === 'owner' ? null : prev.activeProfileId
      ),
    }));
  }, []);

  // Rappels de série : recalculés à chaque session, chaque changement de profil
  // et toutes les 60 secondes (pour que « aujourd’hui » reste exact).
  useEffect(() => {
    if (!hydrated || !state.activeProfileId) return;
    const profileId = state.activeProfileId;
    let cancelled = false;

    const run = () => {
      if (cancelled) return;
      const incoming = buildStreakNotifications({
        profileId,
        sessions: state.sessions,
        now: new Date(),
      });
      setState((prev) => {
        const before = prev.notifications ?? [];
        const known = new Set(before.map((n) => n.id));
        if (incoming.every((n) => known.has(n.id))) return prev;
        return { ...prev, notifications: mergeNotifications(before, incoming) };
      });
    };

    run();
    const timer = window.setInterval(run, 60000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [hydrated, state.activeProfileId, state.sessions.length, state.streakDays]);

  // Alertes propriétaire : dérivées des inscriptions et des paiements réels.
  useEffect(() => {
    if (!hydrated) return;
    const incoming = [
      ...buildOwnerSignupNotifications(state.profiles),
      ...buildOwnerPaymentNotifications(state.paymentOrders ?? []),
    ];
    let fresh: AppNotification[] = [];
    setState((prev) => {
      const before = prev.notifications ?? [];
      const known = new Set(before.map((n) => n.id));
      fresh = incoming.filter((n) => !known.has(n.id));
      if (fresh.length === 0) return prev;
      return { ...prev, notifications: mergeNotifications(before, incoming) };
    });
    if (isOwner && fresh.length > 0) {
      const latest = fresh[0];
      notify(`${latest.emoji} ${latest.title}`, 'info');
    }
  }, [hydrated, isOwner, state.profiles, state.paymentOrders, notify]);

  // Notification système (navigateur) pour la dernière alerte non lue.
  const pushedNotificationIds = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!hydrated || typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      return;
    }
    const candidates = [...myNotifications, ...ownerNotifications].filter(
      (n) => !n.readAt && !pushedNotificationIds.current.has(n.id)
    );
    const latest = candidates[0];
    if (!latest) return;
    pushedNotificationIds.current.add(latest.id);
    try {
      new Notification(`${latest.emoji} ${latest.title}`, {
        body: latest.body,
        tag: latest.id,
        icon: '/icon.svg',
      });
    } catch {
      /* notification silencieusement ignorée si le navigateur refuse */
    }
  }, [hydrated, myNotifications, ownerNotifications]);

  const value: AppContextValue = {
    state,
    hydrated,
    activeProfile,
    isOwner,
    screen,
    navigate,
    selectedSubjectId,
    setSelectedSubjectId,
    selectedCourseId,
    setSelectedCourseId,
    selectedFicheId,
    setSelectedFicheId,
    selectedSessionId,
    setSelectedSessionId,
    showPlanModal,
    setShowPlanModal,
    allQuestions,
    allFiches,
    allFlashcards,
    ensureLyceeCompanions: ensureLyceeContent,
    lyceeCompanionsReady,
    saveDiagnosticResult,
    addGeneratedContent,
    setFatigueLevel,
    setPlanMode,
    createStudyGroup,
    addStudyGroupMessage,
    reportGroupMessage,
    updateErrorReportStatus,
    isOnline,
    syncStatus,
    downloadingIds,
    isSubjectDownloaded,
    toggleSimulatedOffline,
    toggleSimulateSyncError,
    syncNow,
    premiumUnlocked,
    setPlan,
    paymentOrders,
    createPaymentOrder,
    reviewPaymentOrder,
    refreshPaymentOrders,
    cloudAccounts,
    saveAllAccountsToCloud,
    pendingRegistrations,
    restoreOldAccounts,
    archiveOldAccounts,
    registerAccount,
    loginAccount,
    keepSignedIn,
    setKeepSignedIn,
    lockSession,
    googleProvider,
    googleSignInPending,
    googleSignInBusy,
    refreshGoogleProvider,
    startGoogleSignIn,
    completeGoogleSignIn,
    cloudAccess,
    lookupCloudAccount,
    activateLegacyCloudAccount,
    connectAllAccountsToCloud,
    switchProfile,
    logout,
    updateActiveProfile,
    changeOwnerCloudPassword,
    deleteActiveAccount,
    isDownloaded,
    downloadItem,
    downloadSubjectBundle,
    removeDownloadedItem,
    clearAllDownloads,
    startPractice,
    rememberQuizConfig,
    resumeInProgressSession,
    updateInProgressSession,
    discardInProgressSession,
    completeSession,
    getMistakeQuestionIds,
    rateFlashcard,
    toggleFavorite,
    addNote,
    updateNote,
    deleteNote,
    addHighlight,
    removeHighlight,
    toggleCourseCompleted,
    toggleRevisionStep,
    resetRevisionPath,
    scheduleRevisionPath,
    unscheduleRevisionPath,
    flashcardFocusSubjectId,
    openFlashcardsForSubject,
    reportQuestionError,
    regenerateStudyPlan,
    togglePlanItemComplete,
    movePlanItemDate,
    updatePlanItemDuration,
    addCustomPlanGoal,
    toggleRestDay,
    saveTeacherDraft,
    publishTeacherDraft,
    deleteTeacherDraft,
    updateAccessibility,
    updatePrivacy,
    exportUserData,
    resetAllLocalData,
    updateSecurityConfig,
    logSecurityEvent,
    runSecurityScan,
    testSecurityInput,
    clearSecurityLogs,
    triggerPanicLockdown,
    adminLockdownUntil: state.security?.adminLockdownUntil ?? null,
    adminLockdownRemainingMs: adminLockRemainingMs(state.security),
    releaseAdminLockdown,
    resetLocalSecurityGuard,
    previewAdminCommand: previewAdminGuard,
    updateOwnerSettings,
    downloadFullOfflineCatalog,
    publishOwnerQuickQuestion,
    exportMasterBackup,
    purgeReportedGroupMessages,
    requiresTwoFactorGate,
    twoFactorConfigured,
    twoFactorMandatory,
    completeTwoFactorEnrollment,
    verifyTwoFactorChallenge,
    lockTwoFactorSessionNow,
    regenerateTwoFactorRecoveryCodes,
    resetTwoFactorMethod,
    toggleOptionalTwoFactorForUser,
    toasts,
    notify,
    dismissToast,
    triggerLocalReminder,
    myNotifications,
    ownerNotifications,
    myUnreadNotificationCount,
    ownerUnreadNotificationCount,
    notificationPermission,
    requestNotificationPermission,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp doit être utilisé dans AppProvider');
  return ctx;
}

export {
  CHAPTERS,
  CLASS_LEVELS,
  COURSES,
  EXAMS,
  FLASHCARDS,
  SCHOOL_CYCLES,
  SELECTABLE_CLASS_LEVELS,
  PREMIERE_STREAM_LEVELS,
  SUBJECTS,
  ANNALES,
  chapterMatchesLevel,
  expandPremiereStreamLevels,
  formatClassRange,
  getClassLevelMeta,
  mapStudyLevelToClassId,
  ensureLyceeCompanions,
  lyceeCompanionsReady,
};
