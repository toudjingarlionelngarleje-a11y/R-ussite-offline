export type ScreenId =
  | 'welcome'
  | 'auth'
  | 'onboarding-exam'
  | 'onboarding-goals'
  | 'dashboard'
  | 'diagnostic'
  | 'coach'
  | 'generator'
  | 'library'
  | 'revision-paths'
  | 'subject-detail'
  | 'chapters'
  | 'annales'
  | 'downloads'
  | 'install-app'
  | 'course-reader'
  | 'fiche-viewer'
  | 'flashcards'
  | 'training'
  | 'mock-exam'
  | 'active-method'
  | 'correction'
  | 'mistakes'
  | 'planner'
  | 'stats'
  | 'favorites'
  | 'notes'
  | 'storage'
  | 'sync'
  | 'community'
  | 'teacher'
  | 'admin'
  | 'owner-hub'
  | 'security'
  | 'privacy'
  | 'privacy-policy'
  | 'premium-payment';

export type UserCategory =
  | 'lyceen'
  | 'etudiant'
  | 'concours_admin'
  | 'grandes_ecoles'
  | 'certification_pro'
  | 'reconversion'
  | 'enseignant'
  | 'etablissement';

export type Difficulty = 'facile' | 'moyen' | 'difficile';

export type SchoolCycleId = 'college' | 'lycee' | 'universite';

export type ClassLevelId =
  | '6e'
  | '5e'
  | '4e'
  | '3e'
  | '2nde'
  | '2nde-s'
  | '2nde-l'
  | '1ere'
  | '1ere-s'
  | '1ere-l'
  | 'terminale'
  | 'terminale-s'
  | 'terminale-l'
  | 'l1'
  | 'l2'
  | 'l3'
  | 'master';

export interface ClassLevelMeta {
  id: ClassLevelId;
  label: string;
  shortLabel: string;
  cycle: SchoolCycleId;
  cycleLabel: string;
  order: number;
  description: string;
  /** Niveau technique (tronc commun de Seconde / Première / Terminale) masqué des sélecteurs. */
  hidden?: boolean;
  /** Filière du niveau : scientifique, littéraire ou tronc commun partagé. */
  premiereStream?: 'science' | 'litteraire' | 'commun';
}

export type SyncStatus =
  | 'synced'
  | 'pending'
  | 'downloading'
  | 'offline'
  | 'error';

export type FontSizeScale = 'sm' | 'md' | 'lg' | 'xl';

export interface AccessibilitySettings {
  darkMode: boolean;
  highContrast: boolean;
  fontSize: FontSizeScale;
  reducedMotion: boolean;
  audioRate: number;
  wifiOnlyDownloads: boolean;
  localReminders: boolean;
  batterySaver: boolean;
}

export interface PrivacySettings {
  analyticsConsent: boolean;
  aiAssistanceConsent: boolean;
  localEncryptionEnabled: boolean;
  syncMultiDevice: boolean;
  acceptedPolicyDate: string;
}

export type AccountRole = 'user' | 'teacher' | 'admin' | 'owner';

export type TwoFactorMethod = 'device' | 'pin';

export interface TwoFactorConfig {
  required: boolean;
  enabled: boolean;
  method: TwoFactorMethod;
  /** WebAuthn Passkey / Device Lock Credential ID (Base64URL, when method === 'device') */
  webauthnCredentialId?: string;
  /** Human-readable enrolled device label (e.g. "Appareil Android / Windows Hello") */
  webauthnDeviceLabel?: string;
  /** PBKDF2-SHA256 hash of secondary 6-digit Master PIN (when method === 'pin') */
  pinHash?: string;
  /** PBKDF2-SHA256 hashes of one-time 8-char recovery codes */
  recoveryCodeHashes: string[];
  configuredAt?: string;
  lastVerifiedAt?: string;
}

export interface OwnerGlobalSettings {
  announcementEnabled: boolean;
  announcementText: string;
  announcementTone: 'info' | 'success' | 'warning';
  maintenanceMode: boolean;
  registrationsOpen: boolean;
  freePremiumEvent: boolean;
  globalFirewallLevel: 'standard' | 'renforce' | 'forteresse';
  /** v43.0 — paiements Mobile Money (Airtel / Moov) activés ? */
  paymentsEnabled: boolean;
  /** v43.0 — numéro Airtel Money qui reçoit les paiements. */
  airtelMoneyNumber: string;
  airtelMoneyName: string;
  /** v43.0 — numéro Moov Money qui reçoit les paiements. */
  moovMoneyNumber: string;
  moovMoneyName: string;
  /** v43.0 — consignes pour un paiement en espèces auprès d’un agent. */
  cashAgentInstructions: string;
  /** v43.0 — consignes générales affichées sur la page de paiement. */
  paymentInstructions: string;
  updatedAt: string;
}

/* ————— v43.0 — Réussite Plus : tarifs et Mobile Money ————— */

export type PremiumPlanId = 'semaine' | 'mois' | 'an';

export type PaymentMethodId = 'airtel_money' | 'moov_money' | 'especes_agent';

export type PaymentOrderStatus = 'en_attente' | 'valide' | 'refuse';

export interface PremiumPlan {
  id: PremiumPlanId;
  label: string;
  priceFcfa: number;
  durationDays: number;
  equivalent: string;
  description: string;
  highlight?: boolean;
}

export interface PaymentOrder {
  id: string;
  profileId: string;
  profileName: string;
  email: string;
  planId: PremiumPlanId;
  amountFcfa: number;
  method: PaymentMethodId;
  /** Numéro depuis lequel le client a payé (Airtel / Moov / agent). */
  senderNumber: string;
  /** Identifiant de la transaction Mobile Money saisi par le client. */
  reference: string;
  note?: string;
  status: PaymentOrderStatus;
  createdAt: string;
  reviewedAt?: string;
  ownerNote?: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  /** v67.0 — mode de connexion du compte : mot de passe ou compte Google. */
  authProvider?: 'password' | 'google';
  /** v67.0 — identifiant Google stable (`sub`) du compte lié. */
  googleSub?: string;
  role?: AccountRole;
  twoFactor?: TwoFactorConfig;
  category: UserCategory;
  country: string;
  studyLevel: string;
  examId: string;
  selectedSubjectIds: string[];
  examDate: string; // YYYY-MM-DD
  currentLevel: 'debutant' | 'intermediaire' | 'avance';
  dailyMinutes: number;
  restDays: number[]; // 0 = Sun, 1 = Mon ... 6 = Sat
  targetScore: number; // out of 100
  plan: 'gratuit' | 'premium';
  /** v43.0 — fin de l’abonnement Réussite Plus (ISO). */
  premiumUntil?: string;
  premiumPlan?: PremiumPlanId;
  premiumSince?: string;
  /**
   * v80.34 — dernière modification **locale** du plan (ISO). Sert d'arbitre face
   * à `updated_at` de la fiche Cloud : le Cloud gagne s'il a changé après cette
   * date, sinon l'appareil garde son activation (paiement déclaré hors ligne).
   */
  planChangedAt?: string;
  createdAt: string;
  onboardingCompleted: boolean;
  /**
   * Legacy v54.0 — drapeau des anciens « comptes locaux » (prénom seul),
   * supprimés en v55.0. Il reste lu uniquement pour empêcher ces profils
   * résiduels d’être envoyés au Cloud.
   */
  offlineOnly?: boolean;
  /**
   * v74.0 — preuve du consentement donné à la politique de confidentialité
   * et des cookies (version acceptée, date, catégories facultatives).
   */
  consent?: {
    policyVersion: string;
    acceptedAt: string;
    measurement: boolean;
    communications: boolean;
  };
}

export interface ExamTrack {
  id: string;
  name: string;
  shortName: string;
  category: string;
  description: string;
  level: string;
  subjectIds: string[];
  classLevels?: ClassLevelId[];
  isPremium?: boolean;
  badgeColor: string;
}

export interface Subject {
  id: string;
  name: string;
  shortName: string;
  examIds: string[];
  classLevels?: ClassLevelId[];
  color: string;
  icon: string;
  description: string;
  sizeKb: number;
  isPremium?: boolean;
}

export interface Chapter {
  id: string;
  subjectId: string;
  title: string;
  order: number;
  classLevel?: ClassLevelId;
  summary: string;
  estimatedMinutes: number;
  difficulty: Difficulty;
  courseId: string;
  ficheId: string;
  /** v42.0 — chapitre réservé à Réussite Plus (niveau Terminale → Master). */
  isPremium?: boolean;
}

export interface CourseSection {
  id: string;
  heading: string;
  content: string;
  keyTakeaway: string;
  formula?: string;
  diagramId?:
    | 'parabole'
    | 'circuit_rc'
    | 'separation_pouvoirs'
    | 'mitose'
    | 'offre_demande'
    | 'cycle_projet'
    | 'sql_relations'
    | 'bilan_syscohada'
    | 'reaction_chimique'
    | 'loi_normale'
    | 'cycle_cardiaque'
    | 'architecture_ia'
    | 'pyramide_normes'
    | 'photovoltaique'
    | 'cycle_azote'
    | 'pharmacocinetique'
    | 'incoterms_chaine'
    | 'modele_osi'
    | 'poutre_flexion'
    | 'pyramide_alimentaire'
    | 'pyramide_inversee'
    | 'forces_vol'
    | 'couches_geologiques'
    | 'pyramide_maslow'
    | 'flux_fintech'
    | 'couches_sig'
    | 'score_apgar'
    | 'cycle_crise'
    | 'fonctions_chimie'
    // v17.4 — Schémas & illustrations (anatomie humaine, biologie, trading, terrain, électricité)
    | 'corps_humain'
    | 'appareil_digestif'
    | 'appareil_respiratoire'
    | 'systeme_nerveux'
    | 'squelette'
    | 'cellule'
    | 'adn_helice'
    | 'chandeliers_japonais'
    | 'support_resistance'
    | 'gestion_risque_trading'
    | 'coupe_sol'
    | 'circuit_electrique_serie'
    // v25.0 — Illustrations des nouvelles matières et des parcours transversaux
    | 'budget_repartition'
    | 'business_model_canvas'
    | 'scene_forensique'
    | 'transmission_orale'
    | 'reseau_neurones'
    | 'roue_autonomie'
    | 'pyramide_ages'
    | 'financement_sante'
    | 'couches_peau'
    | 'perimetres_surete'
    | 'chaine_deplacement'
    | 'quadrant_langagier'
    | 'cycle_traduction'
    | 'plan_classification'
    | 'mediation_triangle'
    | 'boucle_circulaire'
    | 'chaine_risque_climat'
    | 'accessibilite_universelle'
    | 'arts_composition'
    | 'planning_organisation'
    // v26.0 — Illustrations des métiers du droit, de la santé, du bâtiment et du jeu vidéo
    | 'acte_authentique'
    | 'reeducation_mouvement'
    | 'marche_immobilier'
    | 'chaine_blocs'
    | 'appareil_phonatoire'
    | 'plan_paysager'
    | 'assemblage_bois'
    | 'boucle_gameplay'
    // v27.0 — Illustrations des métiers de terrain, de l’artisanat et du protocole
    | 'coupe_cheveu'
    | 'reseau_plomberie'
    | 'diagnostic_auto'
    | 'soudure_assemblage'
    | 'ruche_cadres'
    | 'vinification'
    | 'taille_gemme'
    | 'rang_protocole'
    // v28.0 — Illustrations pratiques transversales (démarche, causes, frise, comparaison, carte, checklist)
    | 'demarche_methodologique'
    | 'schema_cause_effet'
    | 'frise_chronologique'
    | 'comparaison_criteres'
    | 'carte_notions'
    | 'checklist_validation';
}

export interface Course {
  id: string;
  subjectId: string;
  chapterId: string;
  classLevel?: ClassLevelId;
  title: string;
  durationMinutes: number;
  sizeKb: number;
  sections: CourseSection[];
  updatedAt: string;
  /** v42.0 — cours réservé à Réussite Plus (niveau Terminale → Master). */
  isPremium?: boolean;
}

/** v33.0 — Parcours de révision guidés (7 journées par matière). */
export type RevisionStepKind = 'cours' | 'fiche' | 'qcm' | 'flashcards' | 'annale' | 'bilan';

/** v34.0 — deux formats : parcours complet (7 jours) ou express (3 jours). */
export type RevisionPathMode = 'standard' | 'express';

export interface RevisionPathDay {
  id: string;
  phase: string;
  index: number;
  chapterIds: string[];
  annaleId?: string;
}

export interface RevisionPath {
  id: string;
  subjectId: string;
  title: string;
  goal: string;
  mode: RevisionPathMode;
  /** 7 journées (complet) ou 3 journées (express). */
  days: RevisionPathDay[];
  anchorChapterCount: number;
}

export interface Question {
  id: string;
  subjectId: string;
  chapterId: string;
  classLevel?: ClassLevelId;
  examIds: string[];
  prompt: string;
  context?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  steps: string[];
  notion: string;
  difficulty: Difficulty;
  ficheId?: string;
  source: string;
  isOfficial: boolean;
  disputable?: boolean;
  disputableNote?: string;
  estimatedSeconds: number;
  createdByTeacher?: boolean;
  /** v42.0 — QCM réservé à Réussite Plus (niveau Terminale → Master). */
  isPremium?: boolean;
}

export interface Annale {
  id: string;
  title: string;
  examId: string;
  subjectId: string;
  classLevel?: ClassLevelId;
  chapterIds: string[];
  year: number;
  difficulty: Difficulty;
  durationMinutes: number;
  questionIds: string[];
  examType: string;
  language: string;
  responseFormat: 'QCM' | 'QCM & Problèmes' | 'Étude de cas';
  sizeKb: number;
  isPremium?: boolean;
  shareable: boolean;
  countryOrZone?: string;
  instructions?: string;
  bareme?: string;
}

export interface FicheTableRow {
  critere: string;
  elementA: string;
  elementB: string;
}

export interface Fiche {
  id: string;
  subjectId: string;
  chapterId: string;
  classLevel?: ClassLevelId;
  title: string;
  subtitle: string;
  sizeKb: number;
  isPremium?: boolean;
  notionsEssentielles: string[];
  definitions: { terme: string; definition: string }[];
  formules: { label: string; formule: string; unite?: string }[];
  datesReperes: { repere: string; detail: string }[];
  methodes: string[];
  erreursFrequentes: string[];
  exemples: { titre: string; contenu: string }[];
  resumeExpress: string;
  tableauComparatif: {
    headers: [string, string, string];
    rows: FicheTableRow[];
  };
  autoEvaluation: { question: string; reponse: string }[];
}

export type MasteryLevel = 0 | 1 | 2 | 3; // 0: non maîtrisée, 1: à revoir bientôt, 2: maîtrisée, 3: parfaitement maîtrisée

export interface Flashcard {
  id: string;
  subjectId: string;
  chapterId: string;
  question: string;
  answer: string;
  definition?: string;
  formula?: string;
  example?: string;
  diagramId?: CourseSection['diagramId'];
  /** v42.0 — flashcard réservée à Réussite Plus (niveau Terminale → Master). */
  isPremium?: boolean;
}

export interface FlashcardProgress {
  cardId: string;
  mastery: MasteryLevel;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  nextReviewAt: string; // ISO date
  lastReviewedAt: string;
}

export type TrainingMode =
  | 'rapide'
  | 'examen_blanc'
  | 'libre'
  | 'erreurs'
  | 'defi_quotidien';

/**
 * v80.25 — mémoire du lanceur de Quiz : matière, chapitre, mode et nombre de
 * questions de la dernière session, reproposés à l'ouverture de l'onglet.
 *
 * Rangée dans `AppState` (et non dans le composant) pour survivre à la
 * fermeture de l'application ; l'état étant sauvegardé et synchronisé, le choix
 * suit l'élève d'un appareil à l'autre.
 */
export interface QuizLauncherMemory {
  subjectId: string;
  chapterId: string;
  mode: TrainingMode;
  questionCount: 5 | 10 | 20;
  difficulty: 'all' | Difficulty;
  /** v80.26 — enchaîner automatiquement sur le chapitre suivant (facultatif : anciens états). */
  autoChain?: boolean;
}

export type ActiveMethodMode = 'feynman' | 'cloze' | 'sequencing' | 'essay';

export interface ActiveMethodSessionRecord {
  id: string;
  mode: ActiveMethodMode;
  subjectId: string;
  chapterId: string;
  chapterTitle: string;
  scorePercent: number;
  gradeOutOf20?: number;
  durationSeconds: number;
  completedAt: string;
  notesPreview?: string;
}

export interface QuestionAnswerRecord {
  questionId: string;
  selectedIndex: number | null;
  isCorrect: boolean;
  timeSpentSeconds: number;
  modifiedCount: number;
  flaggedForReview: boolean;
  skipped: boolean;
}

export interface SessionRecord {
  id: string;
  mode: TrainingMode;
  title: string;
  annaleId?: string;
  subjectId?: string;
  startedAt: string;
  completedAt: string;
  durationLimitSeconds?: number;
  totalTimeSeconds: number;
  remainingSeconds?: number;
  scorePercent: number;
  penalizedScorePercent?: number;
  penaltyPerWrong?: number;
  officialSimulation?: boolean;
  correctCount: number;
  totalCount: number;
  answers: QuestionAnswerRecord[];
  allowBackNavigation?: boolean;
  synced: boolean;
}

export interface InProgressSession {
  id: string;
  mode: TrainingMode;
  title: string;
  annaleId?: string;
  subjectId?: string;
  questionIds: string[];
  currentIndex: number;
  answers: Record<
    string,
    {
      selectedIndex: number | null;
      timeSpentSeconds: number;
      modifiedCount: number;
      flaggedForReview: boolean;
    }
  >;
  startedAt: string;
  elapsedSeconds: number;
  durationLimitSeconds?: number;
  timerMode: 'countdown' | 'progressive';
  allowBackNavigation: boolean;
  focusLock: boolean;
  immediateFeedback: boolean;
  penaltyPerWrong?: number;
  officialSimulation?: boolean;
}

export interface DownloadedItem {
  id: string;
  type: 'subject' | 'annale' | 'fiche' | 'course';
  title: string;
  subjectId: string;
  sizeKb: number;
  downloadedAt: string;
  version: number;
}

export interface PersonalNote {
  id: string;
  targetType: 'course' | 'fiche' | 'question' | 'general';
  targetId: string;
  targetTitle: string;
  subjectId?: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface HighlightItem {
  id: string;
  targetType: 'course' | 'fiche';
  targetId: string;
  text: string;
  color: 'yellow' | 'green' | 'blue';
  createdAt: string;
}

export interface ErrorReport {
  id: string;
  questionId: string;
  questionPrompt: string;
  reason: string;
  createdAt: string;
  status: 'en_attente' | 'examine' | 'corrige';
}

export interface StudyPlanItem {
  id: string;
  date: string; // YYYY-MM-DD
  dayLabel: string;
  subjectId?: string;
  title: string;
  type:
    | 'fiche'
    | 'exercices'
    | 'examen_blanc'
    | 'erreurs'
    | 'bilan'
    | 'pause'
    | 'revision_finale'
    | 'objectif_perso'
    | 'parcours';
  durationMinutes: number;
  completed: boolean;
  targetId?: string;
  priority?: 'haute' | 'normale';
  /** v34.0 — rattachement à une journée de parcours guidé. */
  pathId?: string;
  pathMode?: RevisionPathMode;
  pathDay?: number;
  stepIds?: string[];
}

export interface SyncQueueItem {
  id: string;
  action: string;
  label: string;
  createdAt: string;
  sizeKb: number;
  retries: number;
}

export interface TeacherDraft {
  id: string;
  kind: 'question' | 'fiche';
  subjectId: string;
  chapterId: string;
  title: string;
  difficulty: Difficulty;
  payload: Question | Fiche;
  validationChecks: {
    noDuplicate: boolean;
    officialCorrectionVerified: boolean;
    sourceCited: boolean;
    curriculumCompliant: boolean;
    upToDate: boolean;
  };
  status: 'brouillon' | 'valide' | 'publie';
  createdAt: string;
}

export interface DiagnosticResult {
  completedAt: string;
  examId: string;
  estimatedLevel: 'debutant' | 'intermediaire' | 'avance';
  overallScore: number;
  recommendedWeeklyHours: number;
  subjectScores: { subjectId: string; score: number; answered: number }[];
  strongSubjectIds: string[];
  weakSubjectIds: string[];
  priorityChapterIds: string[];
}

export interface StudyGroupMessage {
  id: string;
  author: string;
  role: 'eleve' | 'enseignant';
  text: string;
  createdAt: string;
  reported?: boolean;
}

export interface StudyGroup {
  id: string;
  name: string;
  examId: string;
  inviteCode: string;
  membersCount: number;
  description: string;
  moderated: boolean;
  minorSafe: boolean;
  messages: StudyGroupMessage[];
  sharedFicheIds: string[];
}

export type SecurityThreatCategory =
  | 'WAF_XSS'
  | 'WAF_SQLI'
  | 'WAF_CMD_TRAVERSAL'
  | 'WAF_PROTOTYPE_POLLUTION'
  | 'WAF_COMMAND_RCE'
  | 'WAF_XXE'
  | 'WAF_SSRF'
  | 'WAF_LDAP_NOSQL'
  | 'WAF_TEMPLATE_INJECTION'
  | 'WAF_HEADER_INJECTION'
  | 'WAF_TOKEN'
  | 'WAF_UPLOAD'
  | 'WAF_SECRET_LEAK'
  | 'WAF_ENCODING_EVASION'
  | 'WAF_PROMPT_INJECTION'
  | 'WAF_BOT'
  | 'WAF_CSRF'
  | 'WAF_DESERIALIZATION'
  | 'ANTIVIRUS_SIGNATURE'
  | 'ANTIVIRUS_HEURISTIC'
  | 'ANTIVIRUS_FILE'
  | 'BRUTEFORCE_AUTH'
  | 'RATE_LIMIT'
  | 'DOM_TAMPERING'
  | 'URL_POISONING'
  | 'STORAGE_INTEGRITY'
  | 'ZERO_TRUST_CLOUD'
  | 'PRIVILEGE_ESCALATION'
  | 'SYSTEM_AUDIT';

export type SecuritySeverity = 'info' | 'low' | 'medium' | 'high' | 'critical';

export interface SecurityEvent {
  id: string;
  timestamp: string;
  category: SecurityThreatCategory;
  severity: SecuritySeverity;
  source: string;
  ruleId: string;
  description: string;
  blocked: boolean;
  sampleSnippet?: string;
}

export interface SecurityConfig {
  firewallEnabled: boolean;
  antivirusEnabled: boolean;
  strictMode: boolean;
  domGuardEnabled: boolean;
  rateLimitEnabled: boolean;
  bruteForceProtection: boolean;
  zeroTrustCloudValidation: boolean;
  integrityCheckEnabled: boolean;
  adminCommandGuard: boolean; // garde anti-escalade « Admin__ » (default true)
  autoLockMinutes: number; // 0 = disabled, default 30
}

export interface SecurityScanReport {
  scannedAt: string;
  itemsScanned: number;
  threatsFound: number;
  threatsQuarantined: number;
  integrityValid: boolean;
  securityScore: number; // 0..100
  checksPassed: number;
  totalChecks: number;
  summary: string;
}

export interface SecurityState {
  config: SecurityConfig;
  events: SecurityEvent[];
  quarantinedCount: number;
  blockedCount: number;
  lastScan: SecurityScanReport | null;
  integrityHash: string | null;
  integrityStatus: 'verified' | 'tampered' | 'unchecked';
  failedLoginAttempts: number;
  lockoutUntil: string | null;
  /**
   * v80.7 — version de l’application qui a posé le verrou. Un verrou écrit par
   * une version précédente est ignoré : une mise à jour rend la main.
   */
  lockoutVersion?: string | null;
  /** Nombre de tentatives d'escalade « Admin__ » dans la fenêtre de réhabilitation. */
  adminCommandAttempts: number;
  /** Niveau du verrouillage progressif (0 = aucun, 1→4 = 5 min / 30 min / 3 h / 24 h). */
  adminLockdownLevel: number;
  /** Fin du blocage total de l'application (ISO 8601) ou null. */
  adminLockdownUntil: string | null;
  /** Date de la dernière tentative d'escalade (ISO 8601). */
  adminLastAttemptAt: string | null;
  /** Identités (e-mail / pseudo / id) bannies pour tentative d'escalade. */
  adminBlockedIdentities: string[];
  /**
   * v80.8 — fin du bannissement (ISO 8601). Un bannissement local est borné à
   * 24 h : un faux positif ne peut plus enfermer l'élève (ni le Propriétaire)
   * hors de son propre compte.
   */
  adminBanUntil?: string | null;
}

/** v48.0 — notifications (séries de travail de l’élève + alertes du propriétaire). */
export type NotificationAudience = 'user' | 'owner';

export type NotificationKind =
  | 'streak-start'
  | 'streak-risk'
  | 'streak-win'
  | 'owner-signup'
  | 'owner-payment-request'
  | 'owner-payment-paid'
  | 'owner-payment-refused'
  | 'system';

export interface NotificationAction {
  /** Écran de l’application ouvert au clic. */
  screen: string;
  label: string;
}

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  audience: NotificationAudience;
  /** Profil destinataire (audience « user ») ; `null` pour le propriétaire. */
  profileId: string | null;
  emoji: string;
  title: string;
  body: string;
  createdAt: string;
  readAt?: string | null;
  action?: NotificationAction;
  /** Montant concerné (FCFA) pour les alertes de paiement propriétaire. */
  amountFcfa?: number;
}

export interface AppState {
  profiles: UserProfile[];
  activeProfileId: string | null;
  /** v80.25 — dernière configuration de Quiz (facultative : anciens états sans ce champ). */
  lastQuizConfig?: QuizLauncherMemory | null;
  downloadedItems: Record<string, DownloadedItem>;
  sessions: SessionRecord[];
  inProgressSession: InProgressSession | null;
  flashcardProgress: Record<string, FlashcardProgress>;
  favorites: {
    annales: string[];
    fiches: string[];
    courses: string[];
    questions: string[];
  };
  notes: PersonalNote[];
  highlights: HighlightItem[];
  completedCourseIds: string[];
  /** v33.0 — étapes de parcours guidés terminées, par parcours. */
  revisionPathProgress: Record<string, string[]>;
  studyPlan: StudyPlanItem[];
  errorReports: ErrorReport[];
  syncQueue: SyncQueueItem[];
  lastSyncAt: string | null;
  simulatedOffline: boolean;
  simulateSyncError: boolean;
  dailyChallengeCompletedDate: string | null;
  streakDays: number;
  teacherDrafts: TeacherDraft[];
  customQuestions: Question[];
  customFiches: Fiche[];
  customFlashcards: Flashcard[];
  diagnosticResult: DiagnosticResult | null;
  studyGroups: StudyGroup[];
  fatigueLevel: 'frais' | 'normal' | 'fatigue';
  planMode: 'standard' | 'express' | 'derniere_semaine' | 'veille';
  accessibility: AccessibilitySettings;
  privacy: PrivacySettings;
  security?: SecurityState;
  ownerSettings?: OwnerGlobalSettings;
  /** v43.0 — demandes de paiement Mobile Money (créées par les élèves, validées par le propriétaire). */
  paymentOrders?: PaymentOrder[];
  /** v48.0 — centre de notifications : rappels de série et alertes propriétaire. */
  notifications?: AppNotification[];
  /**
   * v67.0 — « Rester connecté sur cet appareil » : la session survit à la fermeture
   * de l’application et le verrouillage automatique est désactivé (défaut : activé).
   */
  keepSignedIn?: boolean;
}

/* ------------------------------------------------------------------ */
/* v52.0 — Approfondissement de chapitre : explications longues,       */
/* exercices corrigés, FAQ, méthode, auto-évaluation et plan de révision */
/* ------------------------------------------------------------------ */

export type DeepDiveExerciseKind =
  | 'decouverte'
  | 'application'
  | 'diagnostic'
  | 'redaction'
  | 'oral'
  | 'examen';

export type DeepDiveExerciseLevel = 'Découverte' | 'Entraînement' | 'Niveau examen' | 'Défi';

/** Un exercice corrigé, avec indices, étapes, corrigé détaillé et barème. */
export interface DeepDiveExercise {
  id: string;
  number: number;
  kind: DeepDiveExerciseKind;
  level: DeepDiveExerciseLevel;
  title: string;
  prompt: string;
  /** Données, extraits ou consignes annexes fournis avec l’énoncé. */
  data: string[];
  tasks: string[];
  hints: string[];
  steps: string[];
  /** Corrigé détaillé : une ligne par point de correction attendu. */
  correction: string[];
  modelAnswer: string;
  bareme: string;
  durationMinutes: number;
  /** Erreur qui coûte des points sur cet exercice. */
  piege: string;
  /** Variante à refaire seul pour ancrer la méthode. */
  variante: string;
}

/** Bloc d’explication détaillée (plusieurs paragraphes + à retenir). */
export interface DeepDiveBlock {
  id: string;
  title: string;
  paragraphs: string[];
  aRetenir: string[];
}

export interface DeepDiveMethodeStep {
  etape: string;
  action: string;
  preuve: string;
}

export interface DeepDiveErreur {
  erreur: string;
  pourquoi: string;
  remede: string;
}

export interface DeepDiveAutoEvaluation {
  critere: string;
  question: string;
  bareme: string;
}

export interface DeepDivePlanStep {
  moment: string;
  objectif: string;
  tache: string;
  duree: string;
}

export interface DeepDiveDefi {
  titre: string;
  consigne: string;
  durationMinutes: number;
  questions: { question: string; reponse: string }[];
}

/** Contenu d’approfondissement complet d’un chapitre (généré hors ligne). */
export interface ChapterDeepDive {
  chapterId: string;
  subjectId: string;
  chapterTitle: string;
  subjectName: string;
  classLabel: string;
  disciplineLabel: string;
  resume: string;
  objectifs: string[];
  prerequis: string[];
  blocs: DeepDiveBlock[];
  exercices: DeepDiveExercise[];
  flashcards: { question: string; answer: string }[];
  faq: { question: string; reponse: string }[];
  methode: DeepDiveMethodeStep[];
  erreurs: DeepDiveErreur[];
  autoEvaluation: DeepDiveAutoEvaluation[];
  plan: DeepDivePlanStep[];
  pourAllerPlusLoin: string[];
  defi: DeepDiveDefi;
  resumeAudio: string;
  statistiques: {
    paragraphes: number;
    mots: number;
    exercices: number;
    pointsDeCorrige: number;
    flashcards: number;
    questionsDefi: number;
  };
}

/* ------------------------------------------------------------------ */
/* v53.0 — Fiche de données structurées de chapitre : chiffres clés,   */
/* formulaire, chronologie, tableaux, banque de questions, carte       */
/* mentale, statistiques réelles, calendrier de révision et sources.    */
/* ------------------------------------------------------------------ */

export type DataPointSource = 'cours' | 'fiche' | 'qcm' | 'calcule';

/** Donnée chiffrée extraite du chapitre ou calculée sur le chapitre. */
export interface ChapterDataPoint {
  id: string;
  valeur: string;
  unite?: string;
  libelle: string;
  /** Phrase d’origine (preuve) ou explication du calcul. */
  contexte: string;
  source: DataPointSource;
}

export interface ChapterFormulaEntry {
  id: string;
  label: string;
  formule: string;
  unite?: string;
  /** Variables repérées et leur signification. */
  variables: { symbole: string; sens: string }[];
  /** Contrôle à faire avant d’utiliser la formule. */
  verifier: string;
  source: 'fiche' | 'cours';
}

export interface ChapterTimelineEntry {
  id: string;
  date: string;
  annee?: number;
  evenement: string;
  source: 'fiche' | 'cours';
}

export interface ChapterDataTable {
  id: string;
  titre: string;
  headers: [string, string, string];
  rows: { critere: string; elementA: string; elementB: string }[];
  source: 'fiche' | 'calcule';
}

export interface ChapterMindMapNode {
  id: string;
  label: string;
  kind: 'centre' | 'branche' | 'feuille';
  parentId?: string;
}

export interface ChapterQuestionDigest {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  notion: string;
  difficulty: Difficulty;
  seconds: number;
  steps: string[];
}

export interface ChapterDataStats {
  ordre: number;
  totalChapitresMatiere: number;
  positionPourcent: number;
  niveau: string;
  difficulte: Difficulty;
  minutes: number;
  sections: number;
  motsCours: number;
  qcm: number;
  flashcards: number;
  annales: number;
  premium: boolean;
}

export interface ChapterRevisionSlot {
  intervalleJours: number;
  libelle: string;
  dateLabel: string;
  chargeMinutes: number;
  objectif: string;
}

/** Fiche de données complète d’un chapitre. */
export interface ChapterDataSheet {
  chapterId: string;
  subjectId: string;
  title: string;
  subjectName: string;
  classLabel: string;
  chiffresCles: ChapterDataPoint[];
  formulaire: ChapterFormulaEntry[];
  chronologie: ChapterTimelineEntry[];
  tableaux: ChapterDataTable[];
  banqueQuestions: ChapterQuestionDigest[];
  carteMentale: { nodes: ChapterMindMapNode[]; edges: { from: string; to: string }[] };
  statistiques: ChapterDataStats;
  calendrier: ChapterRevisionSlot[];
  sources: {
    courseId: string;
    ficheId?: string;
    questionIds: string[];
    annaleIds: string[];
    voisinsIds: string[];
  };
  exportTexte: string;
}
