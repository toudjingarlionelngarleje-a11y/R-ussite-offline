import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  Cloud,
  Crown,
  Database,
  Download,
  Globe,
  Lock,
  PlusCircle,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Wallet,
  Wrench,
  XCircle,
} from 'lucide-react';
import { ANNALES, CHAPTERS, COURSES, EXAMS, FICHES, SUBJECTS } from '../data';
import { useApp } from '../context/AppContext';
import { GoogleProviderCard } from '../components/GoogleProviderCard';
// v80.17 — l’écran des comptes ouvre lui-même la session Cloud quand elle manque.
import { CloudSessionGate } from '../components/CloudSessionGate';
import { hasCloudToken } from '../lib/cloudSessionRepair';
import { FIREWALL_SYSTEMS, SECURITY_SYSTEMS_CATALOG } from '../lib/securityFirewall';
import { DEFAULT_OWNER_SETTINGS, getRoleLabel } from '../lib/owner';
import {
  formatFcfa,
  formatPhoneNumber,
  getPremiumPlan,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
  pendingOrdersCount,
  totalCollectedFcfa,
} from '../lib/payments';
import {
  deleteCloudTeacherContent,
  fetchOwnerCloudSnapshot,
  isSupabaseConfigured,
  OwnerCloudSnapshot,
  updateUserRoleOrPlanInCloud,
} from '../lib/supabaseSync';
// v80.11 — la console Propriétaire se vérifie par mot de passe : plus jamais une
// table vide sans explication.
import {
  describeOwnerConsoleError,
  ownerConsoleNeedsUnlock,
  summarizeOwnerConsole,
  type OwnerConsoleResult,
} from '../lib/ownerConsole';
import { runOwnerCloudUsers, runOwnerUpdateUser } from '../lib/ownerCloudUsersRun';
// v80.13 — Turso (libSQL) comme base de données des données Cloud.
import {
  describeTursoStatus,
  mergeTursoStatus,
  parseTursoStatus,
  profileToTursoItem,
  shouldAutoInitTurso,
  tursoCanServeProfiles,
  tursoCopyGate,
  tursoInitGate,
  tursoRowToProfile,
  type TursoStatus,
} from '../lib/tursoCore';
import {
  fetchTursoPublicStatus,
  fetchTursoStatus,
  initTursoSchema,
  listTursoRows,
  pushProfilesToTurso,
} from '../lib/tursoData';
import { AccountRole, Difficulty, OwnerGlobalSettings, Question } from '../types';
// v80.22 — premier chapitre d’une matière, sans balayage.
import { chaptersOfSubject } from '../data/catalogueIndex';
import { NotificationList } from '../components/NotificationCenter';
import { formatFcfaShort } from '../lib/notifications';

type OwnerTab = 'governance' | 'users' | 'payments' | 'notifications' | 'cloud-publish' | 'moderation' | 'security';
type OwnerNotificationFilter = 'all' | 'signups' | 'payments';

export const OwnerHubScreen: React.FC = () => {
  const {
    state,
    activeProfile,
    isOwner,
    isOnline,
    navigate,
    allQuestions,
    allFiches,
    allFlashcards,
    updateOwnerSettings,
    paymentOrders,
    ownerNotifications,
    ownerUnreadNotificationCount,
    markAllNotificationsRead,
    clearNotifications,
    reviewPaymentOrder,
    refreshPaymentOrders,
    downloadFullOfflineCatalog,
    publishOwnerQuickQuestion,
    exportMasterBackup,
    purgeReportedGroupMessages,
    updateErrorReportStatus,
    syncNow,
    triggerPanicLockdown,
    lockTwoFactorSessionNow,
    regenerateTwoFactorRecoveryCodes,
    resetTwoFactorMethod,
    notify,
    googleProvider,
    refreshGoogleProvider,
  } = useApp();

  const [activeTab, setActiveTab] = useState<OwnerTab>('governance');
  const [notificationFilter, setNotificationFilter] = useState<OwnerNotificationFilter>('all');
  const [cloudData, setCloudData] = useState<OwnerCloudSnapshot | null>(null);
  const [loadingCloud, setLoadingCloud] = useState(false);
  // v80.12 — la liste des comptes se lit avec la session courante : plus aucun
  // mot de passe à ressaisir dans cet écran.
  const [consoleBusy, setConsoleBusy] = useState(false);
  const [consoleResult, setConsoleResult] = useState<OwnerConsoleResult | null>(null);
  const [consoleError, setConsoleError] = useState<string | null>(null);
  // v80.13 — état de la base Turso et comptes lus depuis cette base.
  const [turso, setTurso] = useState<TursoStatus | null>(null);
  const [tursoBusy, setTursoBusy] = useState(false);
  const [tursoRows, setTursoRows] = useState<
    Array<{ id: string; email: string; name: string; role: string; plan: 'gratuit' | 'premium'; streakDays: number }>
  >([]);
  const [mfaConfirmCode, setMfaConfirmCode] = useState('');
  const [freshRecoveryCodes, setFreshRecoveryCodes] = useState<string[] | null>(null);
  const [mfaBusy, setMfaBusy] = useState(false);

  const settings: OwnerGlobalSettings = state.ownerSettings ?? DEFAULT_OWNER_SETTINGS;
  // v43.0 — numéros de réception Mobile Money (Modèle : Airtel / Moov / espèces)
  const [airtelNumber, setAirtelNumber] = useState(settings.airtelMoneyNumber);
  const [airtelName, setAirtelName] = useState(settings.airtelMoneyName);
  const [moovNumber, setMoovNumber] = useState(settings.moovMoneyNumber);
  const [moovName, setMoovName] = useState(settings.moovMoneyName);
  const [cashInstructions, setCashInstructions] = useState(settings.cashAgentInstructions);
  const [paymentInstructions, setPaymentInstructions] = useState(settings.paymentInstructions);
  const [paymentsEnabled, setPaymentsEnabled] = useState(settings.paymentsEnabled);
  const [paymentNote, setPaymentNote] = useState<Record<string, string>>({});
  const [savingPayments, setSavingPayments] = useState(false);
  const [paymentFilter, setPaymentFilter] = useState<'en_attente' | 'all'>('en_attente');

  useEffect(() => {
    setAirtelNumber(settings.airtelMoneyNumber);
    setAirtelName(settings.airtelMoneyName);
    setMoovNumber(settings.moovMoneyNumber);
    setMoovName(settings.moovMoneyName);
    setCashInstructions(settings.cashAgentInstructions);
    setPaymentInstructions(settings.paymentInstructions);
    setPaymentsEnabled(settings.paymentsEnabled);
  }, [
    settings.airtelMoneyNumber,
    settings.airtelMoneyName,
    settings.moovMoneyNumber,
    settings.moovMoneyName,
    settings.cashAgentInstructions,
    settings.paymentInstructions,
    settings.paymentsEnabled,
  ]);

  const handleSavePaymentSettings = async () => {
    setSavingPayments(true);
    await updateOwnerSettings({
      paymentsEnabled,
      airtelMoneyNumber: airtelNumber.trim(),
      airtelMoneyName: airtelName.trim(),
      moovMoneyNumber: moovNumber.trim(),
      moovMoneyName: moovName.trim(),
      cashAgentInstructions: cashInstructions.trim(),
      paymentInstructions: paymentInstructions.trim(),
    });
    setSavingPayments(false);
  };
  const [announcementText, setAnnouncementText] = useState(settings.announcementText);
  const [announcementTone, setAnnouncementTone] = useState<OwnerGlobalSettings['announcementTone']>(
    settings.announcementTone
  );
  const [announcementEnabled, setAnnouncementEnabled] = useState(settings.announcementEnabled);

  // Express Question Publisher state
  const [qSubjectId, setQSubjectId] = useState(SUBJECTS[0]?.id ?? 'maths');
  const [qPrompt, setQPrompt] = useState('');
  const [qOpt0, setQOpt0] = useState('');
  const [qOpt1, setQOpt1] = useState('');
  const [qOpt2, setQOpt2] = useState('');
  const [qOpt3, setQOpt3] = useState('');
  const [qCorrect, setQCorrect] = useState(0);
  const [qExplanation, setQExplanation] = useState('');
  const [qNotion, setQNotion] = useState('');
  const [qDifficulty, setQDifficulty] = useState<Difficulty>('moyen');
  const [publishingQ, setPublishingQ] = useState(false);

  useEffect(() => {
    setAnnouncementText(settings.announcementText);
    setAnnouncementTone(settings.announcementTone);
    setAnnouncementEnabled(settings.announcementEnabled);
  }, [settings.announcementText, settings.announcementTone, settings.announcementEnabled]);

  const refreshCloudSnapshot = useCallback(async () => {
    if (!isOnline || !isSupabaseConfigured) return;
    setLoadingCloud(true);
    const snap = await fetchOwnerCloudSnapshot();
    setCloudData(snap);
    setLoadingCloud(false);
  }, [isOnline]);

  /**
   * v80.12 — Lecture directe de la liste par `owner_cloud_users()` (session
   * courante, aucune saisie de mot de passe). Si la RPC n’est pas disponible ou
   * si la session manque, on retombe sur la lecture habituelle puis on affiche
   * la raison exacte — jamais une table vide muette.
   */
  const refreshOwnerUsers = useCallback(async () => {
    setConsoleBusy(true);
    setConsoleError(null);
    try {
      const res = await runOwnerCloudUsers();
      if (res.ok) {
        setConsoleResult(res);
        return;
      }
      setConsoleResult(null);
      setConsoleError(describeOwnerConsoleError(res.error));
      void refreshCloudSnapshot();
    } finally {
      setConsoleBusy(false);
    }
  }, [refreshCloudSnapshot]);

  /**
   * v80.13 — diagnostic Turso + lecture des comptes depuis Turso si la base les sert.
   *
   * v80.15 — deux défauts mesurés dans l’application livrée :
   *   1. le diagnostic **public** (`GET /api/data`, sans session) est lu en
   *      premier : le panneau reste informatif même quand la session Cloud
   *      n’est pas encore restaurée, au lieu d’afficher « vérification… » puis
   *      des boutons inertes ;
   *   2. si le Propriétaire est reconnu et que les tables manquent, le schéma
   *      est créé **sans aucun clic** — le serveur n’exécute que des
   *      `create … if not exists`, donc rien n’est lu, modifié ni supprimé.
   */
  const autoInitDone = useRef(false);
  const refreshTurso = useCallback(async () => {
    setTursoBusy(true);
    try {
      const publicStatus = await fetchTursoPublicStatus();
      setTurso(publicStatus);

      const authenticated = await fetchTursoStatus();
      let status = mergeTursoStatus(authenticated, publicStatus);
      setTurso(status);

      if (!autoInitDone.current && shouldAutoInitTurso(status)) {
        autoInitDone.current = true;
        const created = await initTursoSchema();
        if (created.installed) {
          notify('Base Turso initialisée automatiquement : les tables sont prêtes.', 'success');
          status = created;
          setTurso(created);
        }
      }

      if (status && tursoCanServeProfiles(status)) {
        const listed = await listTursoRows('profile');
        const rows = listed.ok
          ? listed.rows
              .map((row) => tursoRowToProfile(row))
              .filter(
                (row): row is { id: string; email: string; name: string; role: string; plan: 'gratuit' | 'premium'; streakDays: number; updatedAt: string | null } =>
                  row !== null
              )
              .map((row) => ({
                id: row.id,
                email: row.email,
                name: row.name,
                role: row.role,
                plan: row.plan,
                streakDays: row.streakDays,
              }))
          : [];
        setTursoRows(rows);
      } else {
        setTursoRows([]);
      }
    } finally {
      setTursoBusy(false);
    }
  }, [notify]);


  /**
   * v80.17 — une session Cloud réellement ouverte (jeton) est connue de l'écran :
   * sans elle, Supabase répond « permission denied » et Turso refuse la lecture.
   * Le panneau `CloudSessionGate` la rouvre sur place, puis tout est relu.
   */
  const [cloudSessionOpen, setCloudSessionOpen] = useState(false);

  const handleCloudSessionOpened = useCallback(() => {
    setCloudSessionOpen(true);
    void refreshCloudSnapshot();
    void refreshOwnerUsers();
    void refreshTurso();
  }, [refreshCloudSnapshot, refreshOwnerUsers, refreshTurso]);

  useEffect(() => {
    let alive = true;
    void hasCloudToken().then((open) => {
      if (alive) setCloudSessionOpen(open);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (isOwner && isOnline) {
      refreshCloudSnapshot();
      // v80.12 — et la liste serveur, sans mot de passe.
      void refreshOwnerUsers();
    }
  }, [isOwner, isOnline, refreshCloudSnapshot, refreshOwnerUsers]);

  // v80.15 — l’état Turso ne dépend pas de `navigator.onLine` (qui ment
  // souvent) : la route serveur répond ou refuse, et le diagnostic public ne
  // demande aucune session. Le panneau est donc renseigné dès l’ouverture.
  useEffect(() => {
    if (isOwner) void refreshTurso();
  }, [isOwner, refreshTurso]);

  // Strict Owner Gate
  if (!isOwner) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center dark:border-amber-900/50 dark:bg-amber-950/30">
        <Lock className="mx-auto h-10 w-10 text-amber-600" />
        <h1 className="mt-3 text-xl font-extrabold text-slate-900 dark:text-white">
          Espace réservé au Propriétaire
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Cette console fondateur est strictement protégée et accessible uniquement au compte
          Propriétaire officiel de Nova Éducation.
        </p>
        <button
          onClick={() => navigate('dashboard')}
          className="mt-5 rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-blue-800"
        >
          Retour au tableau de bord
        </button>
      </div>
    );
  }

  const reportedMessagesCount = state.studyGroups.reduce(
    (sum, g) => sum + g.messages.filter((m) => m.reported).length,
    0
  );
  const pendingReportsCount = state.errorReports.filter((r) => r.status === 'en_attente').length;

  // v80.11 — liste réellement affichée : celle de la console vérifiée si elle a
  // répondu, sinon la lecture automatique (qui peut être vide faute de session).
  const consoleRows = consoleResult?.ok ? consoleResult.rows : [];
  const managedUsers: Array<{
    id: string;
    email: string;
    name: string;
    role: AccountRole;
    plan: 'gratuit' | 'premium';
    streak_days: number;
  }> =
    // v80.34 — « J'offre Premium et la ligne reste sur Gratuit. » La table lisait
    // d'abord Turso, qui est un **miroir** : le plan modifié dans Supabase par la
    // console n'y apparaissait qu'après une nouvelle copie. La fiche Supabase fait
    // donc foi ; Turso ne sert que de secours quand elle est illisible.
    consoleRows.length > 0
      ? consoleRows.map((row) => ({
          id: row.id,
          email: row.email,
          name: row.name,
          role: row.role as AccountRole,
          plan: row.plan,
          streak_days: row.streakDays,
        }))
      : tursoRows.length > 0
      ? tursoRows.map((row) => ({
          id: row.id,
          email: row.email,
          name: row.name,
          role: row.role as AccountRole,
          plan: row.plan,
          streak_days: row.streakDays,
        }))
      : (cloudData?.users ?? []).map((u) => ({
          id: u.id,
          email: u.email,
          name: u.name,
          role: u.role,
          plan: u.plan,
          streak_days: u.streak_days,
        }));
  const cloudReadFailed = Boolean(cloudData && !cloudData.ok);
  const showUnlockPanel = ownerConsoleNeedsUnlock({
    ok: Boolean(cloudData?.ok) || consoleResult?.ok === true,
    users: managedUsers,
    errorMessage: cloudData?.errorMessage,
  });

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateOwnerSettings({
      announcementEnabled,
      announcementText,
      announcementTone,
    });
  };

  const handleInitTurso = async () => {
    // v80.15 — un bouton qui ne peut pas agir doit le dire, jamais se taire.
    const gate = tursoInitGate(turso);
    if (!gate.enabled) {
      notify(gate.reason ?? 'Initialisation Turso indisponible pour le moment.', 'error');
      return;
    }
    setTursoBusy(true);
    try {
      const status = await initTursoSchema();
      setTurso(status);
      notify(
        status.installed
          ? 'Base Turso initialisée : les tables sont prêtes.'
          : `Initialisation Turso impossible : ${describeTursoStatus(status)}`,
        status.installed ? 'success' : 'error'
      );
    } finally {
      setTursoBusy(false);
    }
  };

  const handleCopyAccountsToTurso = async () => {
    const gate = tursoCopyGate(turso, managedUsers.length);
    if (!gate.enabled) {
      notify(gate.reason ?? 'Copie vers Turso indisponible pour le moment.', 'error');
      return;
    }
    setTursoBusy(true);
    try {
      const items = managedUsers.map((user) =>
        profileToTursoItem({
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          plan: user.plan,
          streakDays: user.streak_days,
        })
      );
      const result = await pushProfilesToTurso(items);
      if (!result.ok) {
        notify(`Copie vers Turso impossible (${result.error ?? 'erreur'}) : rien n’a été supprimé.`, 'error');
        return;
      }
      notify(`👑 ${result.profiles} compte(s) copié(s) dans Turso.`, 'success');
      await refreshTurso();
    } finally {
      setTursoBusy(false);
    }
  };

  /**
   * v80.34 — « Lorsque je l'offre à quelqu'un le plan doit passer de gratuit à
   * premium. »
   *
   * Trois choses sont désormais faites à chaque changement, au lieu d'une :
   *   1. le serveur écrit le plan (`owner_update_user`, ou la mise à jour directe
   *      en secours) ;
   *   2. la ligne affichée est **remplacée par la réponse du serveur**, puis la
      liste est relue — la table ne peut plus rester sur l'ancien plan ;
   *   3. l'appareil du Propriétaire, s'il détient aussi ce compte, l'apprend à sa
   *      prochaine synchronisation : la fiche Cloud fait foi (v80.34, `mergePlan`).
   *
   * Le message dit explicitement le passage gratuit → premium (ou l'inverse).
   */
  const handleUpdateCloudUser = async (
    userId: string,
    patch: { role?: AccountRole; plan?: 'gratuit' | 'premium' }
  ) => {
    const target = managedUsers.find((user) => user.id === userId);
    const name = target?.name || target?.email || 'ce compte';
    // v80.12 — le serveur applique le changement avec la session du Propriétaire.
    const res = await runOwnerUpdateUser(userId, patch);
    if (!res.ok) {
      const fallback = await updateUserRoleOrPlanInCloud(userId, patch);
      if (!fallback.ok) {
        notify(`Erreur mise à jour utilisateur : ${describeOwnerConsoleError(res.error)}`, 'error');
        return;
      }
      notify(
        patch.plan === 'premium'
          ? `⭐ Premium offert à ${name} : son plan passe de gratuit à premium.`
          : patch.plan === 'gratuit'
          ? `${name} repasse au plan gratuit.`
          : `👑 Compte de ${name} mis à jour dans Supabase.`,
        'success'
      );
      void refreshCloudSnapshot();
      void refreshOwnerUsers();
      return;
    }
    // La réponse du serveur contient déjà la liste à jour : elle remplace l'affichage.
    setConsoleResult(res);
    notify(
      patch.plan === 'premium'
        ? `⭐ Premium offert à ${name} : son plan passe de gratuit à premium, dans le Cloud comme dans l’application.`
        : patch.plan === 'gratuit'
        ? `${name} repasse au plan gratuit (ses cours et sa progression sont conservés).`
        : `👑 Compte de ${name} mis à jour dans le Cloud.`,
      'success'
    );
    // Relecture complète : la liste ne dépend plus d'une copie Turso plus ancienne.
    void refreshOwnerUsers();
  };

  const handleDeleteCloudContent = async (id: string) => {
    const res = await deleteCloudTeacherContent(id);
    if (!res.ok) {
      notify(`Erreur suppression Cloud : ${res.error}`, 'error');
      return;
    }
    notify(`Contenu Cloud « ${id} » supprimé de Supabase.`, 'info');
    refreshCloudSnapshot();
  };

  const handlePublishExpressQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const options = [qOpt0.trim(), qOpt1.trim(), qOpt2.trim(), qOpt3.trim()];
    if (!qPrompt.trim() || options.some((o) => !o) || !qExplanation.trim()) {
      notify('Remplis l’énoncé, les 4 choix et l’explication avant de publier.', 'warning');
      return;
    }
    setPublishingQ(true);
    const matchingChapter = chaptersOfSubject(qSubjectId)[0];
    const subjectObj = SUBJECTS.find((s) => s.id === qSubjectId);
    const newQ: Question = {
      id: `q-owner-${Date.now()}`,
      subjectId: qSubjectId,
      chapterId: matchingChapter?.id ?? 'ch-maths-second-degre',
      examIds: subjectObj?.examIds ?? ['bac-scientifique'],
      prompt: qPrompt.trim(),
      options,
      correctIndex: qCorrect,
      explanation: qExplanation.trim(),
      steps: [qExplanation.trim()],
      notion: qNotion.trim() || 'Notion Officielle Propriétaire',
      difficulty: qDifficulty,
      ficheId: matchingChapter?.ficheId,
      source: `Publication Officielle Propriétaire (${activeProfile?.name ?? 'Fondateur'})`,
      isOfficial: true,
      estimatedSeconds: 35,
      createdByTeacher: true,
    };

    const res = await publishOwnerQuickQuestion(newQ);
    setPublishingQ(false);
    if (res.ok) {
      setQPrompt('');
      setQOpt0('');
      setQOpt1('');
      setQOpt2('');
      setQOpt3('');
      setQExplanation('');
      setQNotion('');
      refreshCloudSnapshot();
    }
  };

  // v80.15 — chaque bouton Turso connaît sa raison d’être inactif, et l’affiche.
  const tursoInitState = tursoInitGate(turso);
  const tursoCopyState = tursoCopyGate(turso, managedUsers.length);
  const tursoNextStep = tursoInitState.reason ?? tursoCopyState.reason ?? null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Golden Owner Hero Header */}
      <section className="rounded-2xl bg-gradient-to-br from-amber-950 via-slate-900 to-indigo-950 p-6 text-white shadow-lg ring-1 ring-amber-400/30">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-extrabold text-amber-300 ring-1 ring-amber-400/40">
              <Crown className="h-4 w-4" />
              COMPTE PROPRIÉTAIRE / FONDATEUR — ACCÈS ILLIMITÉ À VIE
            </div>
            <h1 className="text-2xl font-extrabold sm:text-3xl">
              Console Propriétaire — {activeProfile?.name}
            </h1>
            <p className="text-xs text-amber-100/80 sm:text-sm">
              Identité vérifiée : <span className="font-mono font-bold">{activeProfile?.email}</span> •
              Privilèges Super-Admin, gouvernance globale Cloud Supabase, gestion des utilisateurs,
              publication directe & contrôle du bouclier {FIREWALL_SYSTEMS.length} pare-feux / {SECURITY_SYSTEMS_CATALOG.length} systèmes.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={downloadFullOfflineCatalog}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow transition hover:bg-amber-300"
            >
              <Download className="h-4 w-4" />
              Pack complet
            </button>
            <button
              onClick={exportMasterBackup}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2.5 text-xs font-bold text-white backdrop-blur transition hover:bg-white/25"
            >
              <Database className="h-4 w-4" />
              Backup Maître JSON
            </button>
            <button
              onClick={() => {
                syncNow();
                refreshCloudSnapshot();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 px-4 py-2.5 text-xs font-bold text-emerald-200 ring-1 ring-emerald-400/40 hover:bg-emerald-500/30"
            >
              <RefreshCw className={`h-4 w-4 ${loadingCloud ? 'animate-spin' : ''}`} />
              Actualiser Cloud
            </button>
          </div>
        </div>

        {/* Owner Executive KPIs */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl bg-white/10 p-3">
            <p className="text-[10px] font-bold uppercase text-amber-200/80">Catalogue Intégré</p>
            <p className="mt-1 text-lg font-extrabold">
              {EXAMS.length} concours • {SUBJECTS.length} mat.
            </p>
            <p className="text-[11px] text-slate-300">
              {allQuestions.length} QCM • {ANNALES.length} annales
            </p>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <p className="text-[10px] font-bold uppercase text-amber-200/80">Utilisateurs Cloud</p>
            <p className="mt-1 text-lg font-extrabold">
              {managedUsers.length > 0 ? managedUsers.length : state.profiles.length} compte(s)
            </p>
            <p className="text-[11px] text-emerald-300">
              {cloudData?.ok ? `${cloudData.totalSessionsCount} sessions Cloud` : 'Sans connexion'}
            </p>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <p className="text-[10px] font-bold uppercase text-amber-200/80">Contenus Cloud</p>
            <p className="mt-1 text-lg font-extrabold">
              {cloudData?.ok ? cloudData.contents.length : '—'} publiés
            </p>
            <p className="text-[11px] text-slate-300">
              {allFiches.length} fiches • {allFlashcards.length} cartes
            </p>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <p className="text-[10px] font-bold uppercase text-amber-200/80">Modération</p>
            <p className="mt-1 text-lg font-extrabold">
              {pendingReportsCount + reportedMessagesCount} en attente
            </p>
            <p className="text-[11px] text-slate-300">
              {state.studyGroups.length} groupes modérés
            </p>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <p className="text-[10px] font-bold uppercase text-amber-200/80">Pare-feu & SIEM</p>
            <p className="mt-1 text-lg font-extrabold text-emerald-300">
              {settings.globalFirewallLevel.toUpperCase()}
            </p>
            <p className="text-[11px] text-slate-300">
              {state.security?.blockedCount ?? 0} menace(s) bloquée(s)
            </p>
          </div>
        </div>
      </section>

      {/* Owner Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'governance', label: 'Gouvernance & Annonces', icon: Globe },
            { id: 'users', label: 'Comptes & Rôles Cloud', icon: Users },
            { id: 'payments', label: 'Paiements Mobile Money', icon: Wallet },
            {
              id: 'notifications',
              label: `Alertes${ownerUnreadNotificationCount > 0 ? ` (${ownerUnreadNotificationCount})` : ''}`,
              icon: BellRing,
            },
            { id: 'cloud-publish', label: 'Publication Express Cloud', icon: Cloud },
            { id: 'moderation', label: 'Modération Globale', icon: Wrench },
            { id: 'security', label: 'Supervision Sécurité SIEM', icon: Shield },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                active
                  ? 'bg-slate-900 text-amber-300 shadow dark:bg-amber-400 dark:text-slate-950'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: GOVERNANCE & GLOBAL ANNOUNCEMENT */}
      {activeTab === 'governance' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <GoogleProviderCard
            provider={googleProvider}
            onRecheck={() => void refreshGoogleProvider()}
          />

          <section className="hc-card space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <Bell className="h-5 w-5 text-amber-600" />
              Bannière d’Annonce Globale (Tous les utilisateurs)
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Diffuse un message officiel en haut de l’application (ex. ouverture d’une session
              concours, nouveau pack d’annales ou rappel important). Synchronisé via Supabase.
            </p>

            <form onSubmit={handleSaveAnnouncement} className="space-y-3">
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3 text-xs font-bold dark:border-slate-700">
                <span>Afficher la bannière d’annonce globale</span>
                <input
                  type="checkbox"
                  checked={announcementEnabled}
                  onChange={(e) => setAnnouncementEnabled(e.target.checked)}
                  className="h-4 w-4 accent-amber-500"
                />
              </label>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Style de la bannière
                </label>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'info', label: 'Information (Bleu)' },
                      { id: 'success', label: 'Événement (Vert)' },
                      { id: 'warning', label: 'Alerte (Ambre)' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setAnnouncementTone(t.id)}
                      className={`rounded-lg border px-2 py-2 text-xs font-bold ${
                        announcementTone === t.id
                          ? 'border-blue-600 bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200'
                          : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Message officiel (500 car. max)
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={announcementText}
                  onChange={(e) => setAnnouncementText(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow hover:bg-amber-400"
              >
                Enregistrer & Diffuser l’annonce
              </button>
            </form>
          </section>

          <section className="hc-card space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <Sparkles className="h-5 w-5 text-blue-600" />
              Interrupteurs de Gouvernance Globale
            </h2>
            <div className="space-y-3">
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3.5 text-xs dark:border-slate-700">
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">
                    Événement Accès Libre Premium (Gratuit pour tous)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Offre le statut Premium aux nouveaux inscrits pendant une période de révision.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.freePremiumEvent}
                  onChange={(e) => updateOwnerSettings({ freePremiumEvent: e.target.checked })}
                  className="h-5 w-5 accent-emerald-600"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3.5 text-xs dark:border-slate-700">
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">
                    Inscriptions publiques ouvertes
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Désactive pour fermer temporairement la création de nouveaux comptes.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.registrationsOpen}
                  onChange={(e) => updateOwnerSettings({ registrationsOpen: e.target.checked })}
                  className="h-5 w-5 accent-blue-600"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-red-200 bg-red-50/40 p-3.5 text-xs dark:border-red-900/40 dark:bg-red-950/20">
                <div>
                  <p className="font-bold text-red-900 dark:text-red-200">
                    Mode Maintenance Globale
                  </p>
                  <p className="text-[11px] text-red-700/80 dark:text-red-300/80">
                    Affiche un avis de maintenance sur le bandeau supérieur (le Propriétaire garde l’accès total).
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.maintenanceMode}
                  onChange={(e) => updateOwnerSettings({ maintenanceMode: e.target.checked })}
                  className="h-5 w-5 accent-red-600"
                />
              </label>

              <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-700">
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Politique Globale du Pare-feu WAF & Antivirus
                </p>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'standard', label: 'Standard' },
                      { id: 'renforce', label: 'Renforcé' },
                      { id: 'forteresse', label: 'Forteresse Max' },
                    ] as const
                  ).map((lvl) => (
                    <button
                      key={lvl.id}
                      onClick={() => updateOwnerSettings({ globalFirewallLevel: lvl.id })}
                      className={`rounded-lg py-2 text-xs font-bold transition ${
                        settings.globalFirewallLevel === lvl.id
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: CLOUD USERS & ROLES */}
      {activeTab === 'users' && (
        <section className="hc-card space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Users className="h-5 w-5 text-blue-600" />
                Gestionnaire des Comptes & Rôles (Supabase Live)
              </h2>
              <p className="text-xs text-slate-500">
                Promouvoir un enseignant ou administrateur, ou activer/désactiver le plan Premium à distance.
              </p>
            </div>
            <button
              onClick={() => {
                void refreshCloudSnapshot();
                void refreshOwnerUsers();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold hover:bg-slate-50 dark:border-slate-700"
              data-testid="owner-users-refresh"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingCloud || consoleBusy ? 'animate-spin' : ''}`} />
              Rafraîchir
            </button>
          </div>

          {/* v80.17 — « Session absente ou expirée » n'est plus une impasse :
              la session s'ouvre ici, avec le compte du Propriétaire. */}
          {isOnline && (!cloudSessionOpen || showUnlockPanel) && (
            <CloudSessionGate
              defaultEmail={activeProfile?.email}
              hasSession={cloudSessionOpen}
              reason={consoleError ?? cloudData?.errorMessage ?? null}
              onOpened={handleCloudSessionOpened}
            />
          )}

          {!isOnline ? (
            <p className="rounded-xl bg-amber-50 p-4 text-xs font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              Sans connexion : reconnecte Internet pour gérer les comptes Cloud Supabase.
            </p>
          ) : (
            <>
              {/* v80.12 — dire pourquoi la liste est vide, sans demander de mot de passe */}
              {showUnlockPanel && (
                <div
                  className="rounded-xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-900/50 dark:bg-amber-950/30"
                  data-testid="owner-users-notice"
                >
                  <p className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                    {consoleError
                      ? 'La liste n’a pas pu être lue.'
                      : 'La liste est vide pour le moment.'}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-amber-900/90 dark:text-amber-200/90">
                    {consoleError ??
                      'Le Cloud n’a rien renvoyé. Appuie sur « Rafraîchir » ; si la liste reste vide, reconnecte-toi une fois avec ton mot de passe habituel : la session Cloud s’ouvre et la liste s’affiche ensuite toute seule.'}
                  </p>
                  {cloudData?.errorMessage && (
                    <p className="mt-1 font-mono text-[10px] text-amber-800 dark:text-amber-300">
                      détail : {cloudData.errorMessage}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => { void refreshCloudSnapshot(); void refreshOwnerUsers(); }}
                    disabled={consoleBusy}
                    className="mt-2 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-amber-700 px-3 py-2 text-xs font-bold text-white hover:bg-amber-800 disabled:opacity-50"
                    data-testid="owner-users-retry"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${consoleBusy ? 'animate-spin' : ''}`} />
                    {consoleBusy ? 'Lecture…' : 'Réessayer la lecture'}
                  </button>
                </div>
              )}

              {consoleResult?.ok && (
                <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300" data-testid="owner-console-summary">
                  {summarizeOwnerConsole(consoleRows)}
                </p>
              )}

              <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500 dark:border-slate-700">
                  <tr>
                    <th className="py-2 pr-3">Utilisateur</th>
                    <th className="py-2 pr-3">Rôle</th>
                    <th className="py-2 pr-3">Plan</th>
                    <th className="py-2 pr-3">Série</th>
                    <th className="py-2">Actions Propriétaire</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {managedUsers.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 pr-3">
                        <p className="font-bold text-slate-900 dark:text-white">{u.name}</p>
                        <p className="font-mono text-[11px] text-slate-500">{u.email}</p>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            u.role === 'owner'
                              ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200'
                              : u.role === 'admin'
                              ? 'bg-purple-100 text-purple-900 dark:bg-purple-900/40 dark:text-purple-200'
                              : u.role === 'teacher'
                              ? 'bg-blue-100 text-blue-900 dark:bg-blue-900/40 dark:text-blue-200'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {u.role === 'owner' && <Crown className="h-3 w-3" />}
                          {getRoleLabel(u.role)}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-bold">
                        {u.plan === 'premium' ? '⭐ Premium' : 'Gratuit'}
                      </td>
                      <td className="py-3 pr-3">{u.streak_days} j</td>
                      <td className="py-3">
                        {u.email.toLowerCase() === 'toudjingarlionelngarleje@gmail.com' ? (
                          <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                            Compte Fondateur protégé
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            <select
                              value={u.role}
                              onChange={(e) =>
                                handleUpdateCloudUser(u.id, { role: e.target.value as AccountRole })
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-950"
                            >
                              <option value="user">Candidat</option>
                              <option value="teacher">Enseignant</option>
                              <option value="admin">Administrateur</option>
                            </select>
                            <button
                              onClick={() =>
                                handleUpdateCloudUser(u.id, {
                                  plan: u.plan === 'premium' ? 'gratuit' : 'premium',
                                })
                              }
                              className="rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-blue-700"
                            >
                              {u.plan === 'premium' ? 'Passer Gratuit' : 'Offrir Premium'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>

              {/* v80.13 — Turso (libSQL) comme base de données des données Cloud */}
              <div
                className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950/40"
                data-testid="turso-panel"
              >
                <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
                  <Database className="h-4 w-4 text-emerald-600" /> Base de données Turso (libSQL)
                </p>
                <p
                  className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300"
                  data-testid="turso-status"
                >
                  {turso ? describeTursoStatus(turso) : 'Vérification de la base Turso…'}
                </p>

                {!cloudSessionOpen && (
                  <div className="mt-2">
                    <CloudSessionGate
                      defaultEmail={activeProfile?.email}
                      onOpened={handleCloudSessionOpened}
                      testId="turso-session-gate"
                    />
                  </div>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void refreshTurso()}
                    disabled={tursoBusy}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200"
                    data-testid="turso-refresh"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${tursoBusy ? 'animate-spin' : ''}`} /> Vérifier
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleInitTurso()}
                    disabled={tursoBusy}
                    title={tursoInitState.reason ?? 'Créer les tables Turso'}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-900 disabled:opacity-50 ${
                      tursoInitState.enabled ? '' : 'opacity-60'
                    }`}
                    data-testid="turso-init"
                  >
                    <Database className="h-3.5 w-3.5" /> Initialiser la base Turso
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyAccountsToTurso()}
                    disabled={tursoBusy}
                    title={tursoCopyState.reason ?? 'Copier les comptes vers Turso'}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50 ${
                      tursoCopyState.enabled ? '' : 'opacity-60'
                    }`}
                    data-testid="turso-copy"
                  >
                    <Cloud className="h-3.5 w-3.5" /> Copier les comptes dans Turso
                  </button>
                </div>
                {tursoNextStep && (
                  <p
                    className="mt-2 rounded-lg bg-amber-50 px-2 py-1.5 text-[10px] font-semibold leading-relaxed text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                    data-testid="turso-next-step"
                  >
                    {tursoNextStep}
                  </p>
                )}
                <p className="mt-2 text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
                  Le jeton Turso reste côté serveur (fonction <span className="font-mono">/api/data</span>) :
                  l’application s’authentifie avec la session Supabase, chaque lecture est filtrée par compte, et aucune
                  donnée n’est supprimée (upserts uniquement). Sur l’APK hors connexion, la liste reste servie par Supabase.
                </p>
              </div>
            </>
          )}
        </section>
      )}

      {/* TAB 3: EXPRESS CLOUD PUBLISHER & CONTENT MANAGER */}
      {activeTab === 'cloud-publish' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="hc-card space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <PlusCircle className="h-5 w-5 text-emerald-600" />
              Publication Express : Question Officielle Cloud
            </h2>
            <p className="text-xs text-slate-500">
              Ajoute instantanément une nouvelle question officielle dans ton application ET dans
              Supabase Cloud (distribuée automatiquement à tous les candidats).
            </p>
            <form onSubmit={handlePublishExpressQuestion} className="space-y-3 text-xs">
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  value={qSubjectId}
                  onChange={(e) => setQSubjectId(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-slate-50 p-2.5 font-semibold dark:border-slate-700 dark:bg-slate-950"
                >
                  {SUBJECTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <select
                  value={qDifficulty}
                  onChange={(e) => setQDifficulty(e.target.value as Difficulty)}
                  className="rounded-xl border border-slate-300 bg-slate-50 p-2.5 font-semibold dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="facile">Difficulté : Facile</option>
                  <option value="moyen">Difficulté : Moyen</option>
                  <option value="difficile">Difficulté : Difficile</option>
                </select>
              </div>
              <input
                type="text"
                value={qNotion}
                onChange={(e) => setQNotion(e.target.value)}
                placeholder="Notion clé (ex. Théorème de Thalès, Incoterms CIF...)"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-950"
              />
              <textarea
                rows={2}
                value={qPrompt}
                onChange={(e) => setQPrompt(e.target.value)}
                placeholder="Énoncé de la question officielle..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-950"
              />
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  { val: qOpt0, set: setQOpt0, label: 'Choix A' },
                  { val: qOpt1, set: setQOpt1, label: 'Choix B' },
                  { val: qOpt2, set: setQOpt2, label: 'Choix C' },
                  { val: qOpt3, set: setQOpt3, label: 'Choix D' },
                ].map((opt, idx) => (
                  <input
                    key={opt.label}
                    type="text"
                    value={opt.val}
                    onChange={(e) => opt.set(e.target.value)}
                    placeholder={`${opt.label}${qCorrect === idx ? ' (Bonne réponse)' : ''}`}
                    className="rounded-xl border border-slate-300 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-950"
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold">Bonne réponse :</span>
                {['A', 'B', 'C', 'D'].map((ltr, idx) => (
                  <button
                    key={ltr}
                    type="button"
                    onClick={() => setQCorrect(idx)}
                    className={`rounded-lg px-3 py-1 font-bold ${
                      qCorrect === idx
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {ltr}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={qExplanation}
                onChange={(e) => setQExplanation(e.target.value)}
                placeholder="Correction détaillée pas à pas..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="submit"
                disabled={publishingQ}
                className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {publishingQ ? 'Publication en cours...' : 'Publier en Officiel (Local + Cloud)'}
              </button>
            </form>
          </section>

          <section className="hc-card space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <Cloud className="h-5 w-5 text-blue-600" />
              Contenus publiés sur Supabase Cloud ({cloudData?.contents.length ?? 0})
            </h2>
            <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
              {(cloudData?.contents ?? []).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{item.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {item.id} • {item.subject_id} • {item.difficulty}
                    </p>
                  </div>
                  <button
                    onClick={() => handleDeleteCloudContent(item.id)}
                    className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                    title="Supprimer ce contenu Cloud"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: GLOBAL MODERATION */}
      {activeTab === 'moderation' && (
        <section className="hc-card space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Modération Globale (Groupes d’étude & Signalements Pédagogiques)
            </h2>
            <button
              onClick={purgeReportedGroupMessages}
              className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-700"
            >
              Purger les messages signalés ({reportedMessagesCount})
            </button>
          </div>

          <div className="space-y-2">
            {state.errorReports.length === 0 ? (
              <p className="text-xs text-slate-500">Aucun signalement pédagogique en attente.</p>
            ) : (
              state.errorReports.map((rep) => (
                <div
                  key={rep.id}
                  className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 text-xs sm:flex-row sm:items-center sm:justify-between dark:border-slate-800"
                >
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{rep.questionPrompt}</p>
                    <p className="text-slate-600 dark:text-slate-300">Motif : {rep.reason}</p>
                    <span className="text-[10px] font-bold uppercase text-blue-600">
                      Statut : {rep.status}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => updateErrorReportStatus(rep.id, 'corrige')}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white"
                    >
                      Marquer corrigé
                    </button>
                    <button
                      onClick={() => updateErrorReportStatus(rep.id, 'examine')}
                      className="rounded-lg bg-amber-500 px-2.5 py-1 font-bold text-slate-950"
                    >
                      Examiner
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* TAB : PAIEMENTS MOBILE MONEY (Airtel Money / Moov Money) */}
      {activeTab === 'payments' && (
        <div className="space-y-5">
          <section className="hc-card space-y-4 rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm dark:border-emerald-900/60 dark:bg-slate-900">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  <Wallet className="h-4 w-4 text-emerald-600" />
                  Numéros de réception des paiements
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Ces numéros s’affichent automatiquement sur la page de paiement des élèves. Seul toi peux les modifier.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold dark:border-slate-700">
                <input
                  type="checkbox"
                  checked={paymentsEnabled}
                  onChange={(e) => setPaymentsEnabled(e.target.checked)}
                  className="accent-emerald-600"
                />
                Paiements ouverts
              </label>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3 dark:border-rose-900/60 dark:bg-rose-950/20">
                <p className="text-xs font-extrabold text-rose-900 dark:text-rose-200">Airtel Money</p>
                <label className="mt-2 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Numéro qui reçoit les paiements
                  <input
                    type="tel"
                    value={airtelNumber}
                    onChange={(e) => setAirtelNumber(e.target.value)}
                    placeholder="Ex. 66 12 34 56"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-normal dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>
                <label className="mt-2 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Nom du titulaire
                  <input
                    type="text"
                    value={airtelName}
                    onChange={(e) => setAirtelName(e.target.value)}
                    placeholder="Ex. Toudjingar Lionel"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>
                <p className="mt-1 text-[10px] text-slate-500">
                  {airtelNumber ? formatPhoneNumber(airtelNumber) : 'Aucun numéro enregistré.'}
                </p>
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 dark:border-blue-900/60 dark:bg-blue-950/20">
                <p className="text-xs font-extrabold text-blue-900 dark:text-blue-200">Moov Money</p>
                <label className="mt-2 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Numéro qui reçoit les paiements
                  <input
                    type="tel"
                    value={moovNumber}
                    onChange={(e) => setMoovNumber(e.target.value)}
                    placeholder="Ex. 90 12 34 56"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-normal dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>
                <label className="mt-2 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Nom du titulaire
                  <input
                    type="text"
                    value={moovName}
                    onChange={(e) => setMoovName(e.target.value)}
                    placeholder="Ex. Toudjingar Lionel"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>
                <p className="mt-1 text-[10px] text-slate-500">
                  {moovNumber ? formatPhoneNumber(moovNumber) : 'Aucun numéro enregistré.'}
                </p>
              </div>

              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Consignes espèces (agent agréé)
                <input
                  type="text"
                  value={cashInstructions}
                  onChange={(e) => setCashInstructions(e.target.value)}
                  placeholder="Ex. Dépôt chez l’agent Airtel du marché central, reçu obligatoire."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal dark:border-slate-700 dark:bg-slate-800"
                />
              </label>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Message affiché aux élèves
                <textarea
                  value={paymentInstructions}
                  onChange={(e) => setPaymentInstructions(e.target.value)}
                  rows={2}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal dark:border-slate-700 dark:bg-slate-800"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Tarifs configurés : 1 semaine {formatFcfa(1500)} · 1 mois {formatFcfa(6000)} · 1 an {formatFcfa(72000)}.
              </p>
              <button
                type="button"
                onClick={handleSavePaymentSettings}
                disabled={savingPayments}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {savingPayments ? 'Enregistrement...' : 'Enregistrer les numéros'}
              </button>
            </div>
          </section>

          <section className="hc-card space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Crown className="h-4 w-4 text-amber-500" />
                Demandes de paiement ({pendingOrdersCount(paymentOrders)} en attente)
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                  Encaissé : {formatFcfa(totalCollectedFcfa(paymentOrders))}
                </span>
                <button
                  type="button"
                  onClick={() => setPaymentFilter(paymentFilter === 'en_attente' ? 'all' : 'en_attente')}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  {paymentFilter === 'en_attente' ? 'Voir tout l’historique' : 'Voir seulement les attentes'}
                </button>
                <button
                  type="button"
                  onClick={() => void refreshPaymentOrders()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  <RefreshCw className="h-3 w-3" />
                  Actualiser
                </button>
              </div>
            </div>

            {(paymentFilter === 'en_attente'
              ? paymentOrders.filter((order) => order.status === 'en_attente')
              : paymentOrders
            ).length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                Aucune demande {paymentFilter === 'en_attente' ? 'en attente' : 'enregistrée'} pour le moment.
              </p>
            ) : (
              <ul className="space-y-2">
                {(paymentFilter === 'en_attente'
                  ? paymentOrders.filter((order) => order.status === 'en_attente')
                  : paymentOrders
                ).map((order) => (
                  <li
                    key={order.id}
                    className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-extrabold text-slate-900 dark:text-white">
                          {order.profileName} · {formatFcfa(order.amountFcfa)} · {getPremiumPlan(order.planId).label}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {order.email} · {PAYMENT_METHOD_LABEL[order.method]} · payé depuis{' '}
                          {formatPhoneNumber(order.senderNumber)}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Référence : <strong>{order.reference}</strong> ·{' '}
                          {new Date(order.createdAt).toLocaleString('fr-FR')}
                        </p>
                        {order.note && (
                          <p className="mt-1 rounded-lg bg-slate-50 px-2 py-1 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            « {order.note} »
                          </p>
                        )}
                        {order.ownerNote && (
                          <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            Note propriétaire : {order.ownerNote}
                          </p>
                        )}
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          order.status === 'valide'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : order.status === 'refuse'
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {order.status === 'valide' ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : order.status === 'refuse' ? (
                          <XCircle className="h-3.5 w-3.5" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        {PAYMENT_STATUS_LABEL[order.status]}
                      </span>
                    </div>

                    {order.status === 'en_attente' && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={paymentNote[order.id] ?? ''}
                          onChange={(e) => setPaymentNote((prev) => ({ ...prev, [order.id]: e.target.value }))}
                          placeholder="Note (facultatif) — ex. reçu vérifié"
                          className="min-w-[180px] flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                        />
                        <button
                          type="button"
                          onClick={() => void reviewPaymentOrder(order.id, 'valide', paymentNote[order.id])}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Valider et activer Premium
                        </button>
                        <button
                          type="button"
                          onClick={() => void reviewPaymentOrder(order.id, 'refuse', paymentNote[order.id])}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-3 py-1.5 text-[11px] font-extrabold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                        >
                          <XCircle className="h-3 w-3" />
                          Refuser
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* TAB 5: CLOUD SIEM SECURITY TELEMETRY & 2FA MANAGEMENT */}

      {/* TAB: NOTIFICATIONS PROPRIÉTAIRE (inscriptions + paiements Premium) */}
      {activeTab === 'notifications' && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              {
                label: 'Inscriptions',
                value: ownerNotifications.filter((n) => n.kind === 'owner-signup').length,
                tone: 'text-sky-700 dark:text-sky-300',
              },
              {
                label: 'Paiements Premium',
                value: ownerNotifications.filter((n) => n.kind.startsWith('owner-payment')).length,
                tone: 'text-amber-700 dark:text-amber-300',
              },
              {
                label: 'Non lues',
                value: ownerUnreadNotificationCount,
                tone: 'text-rose-700 dark:text-rose-300',
              },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {card.label}
                </p>
                <p className={`mt-1 text-2xl font-extrabold ${card.tone}`}>{card.value}</p>
              </div>
            ))}
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <BellRing className="h-5 w-5 text-amber-600" /> Alertes propriétaire
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                  {(
                    [
                      { id: 'all', label: 'Tout' },
                      { id: 'signups', label: 'Inscriptions' },
                      { id: 'payments', label: 'Paiements' },
                    ] as const
                  ).map((filter) => (
                    <button
                      key={filter.id}
                      type="button"
                      onClick={() => setNotificationFilter(filter.id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        notificationFilter === filter.id
                          ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => markAllNotificationsRead('owner')}
                  className="rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white dark:bg-amber-400 dark:text-slate-950"
                >
                  Tout marquer lu
                </button>
                <button
                  type="button"
                  onClick={() => clearNotifications('owner')}
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Effacer
                </button>
              </div>
            </div>

            <p className="mb-3 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
              Chaque nouvelle inscription (hors compte propriétaire) et chaque paiement Premium (demande, validation,
              refus) génère automatiquement une alerte, avec le montant en FCFA et la référence Mobile Money.
            </p>

            <div className="max-h-[26rem] overflow-y-auto pr-1">
              <NotificationList
                audience="owner"
                kinds={
                  notificationFilter === 'signups'
                    ? ['owner-signup']
                    : notificationFilter === 'payments'
                      ? ['owner-payment-request', 'owner-payment-paid', 'owner-payment-refused']
                      : undefined
                }
                emptyText="Aucune alerte : les prochaines inscriptions et paiements Premium s’afficheront ici."
              />
            </div>

            {ownerNotifications.length > 0 && (
              <div className="mt-4 border-t border-slate-200 pt-3 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Dernière alerte : {new Date(ownerNotifications[0].createdAt).toLocaleString('fr-FR')} ·{' '}
                {formatFcfaShort(
                  ownerNotifications
                    .filter((n) => n.kind === 'owner-payment-paid')
                    .reduce((sum, n) => sum + (n.amountFcfa ?? 0), 0),
                )}{' '}
                encaissés (paiements validés)
              </div>
            )}

            {ownerNotifications.length > 0 &&
              notificationFilter !== 'all' &&
              ownerNotifications.filter((n) =>
                notificationFilter === 'signups' ? n.kind === 'owner-signup' : n.kind.startsWith('owner-payment'),
              ).length === 0 && (
                <p className="mt-3 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                  Aucune alerte dans ce filtre pour le moment.
                </p>
              )}
          </section>
        </div>
      )}

      {activeTab === 'security' && (
        <div className="space-y-4">
          {/* Owner 2FA Vault Card */}
          <section className="hc-card space-y-4 rounded-2xl border border-amber-300/70 bg-gradient-to-br from-amber-50/70 via-white to-orange-50/40 p-5 shadow-sm dark:border-amber-500/30 dark:from-slate-900 dark:via-slate-900 dark:to-amber-950/20">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  <Lock className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                  Double Authentification Propriétaire (2FA Obligatoire — Sans QR Code)
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  Méthode active :{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {activeProfile?.twoFactor?.method === 'pin'
                      ? 'Code PIN Maître 6 chiffres (PBKDF2-SHA256)'
                      : `Verrouillage natif de l’appareil (${activeProfile?.twoFactor?.webauthnDeviceLabel ?? 'WebAuthn'})`}
                  </strong>{' '}
                  • Codes de secours restants :{' '}
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    {activeProfile?.twoFactor?.recoveryCodeHashes?.length ?? 0} / 8
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={lockTwoFactorSessionNow}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
              >
                <Lock className="h-3.5 w-3.5" />
                Verrouiller ma session 2FA maintenant
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {activeProfile?.twoFactor?.method === 'device'
                  ? 'Opérations sensibles 2FA (confirmées par le mot de passe / biométrie de ton appareil, ou un code de secours)'
                  : 'Opérations sensibles 2FA (saisis ton Code PIN Maître ou un code de secours pour confirmer)'}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={mfaConfirmCode}
                  onChange={(e) => setMfaConfirmCode(e.target.value.toUpperCase().slice(0, 9))}
                  placeholder={
                    activeProfile?.twoFactor?.method === 'device'
                      ? 'Optionnel : code de secours'
                      : 'Code PIN 6 chiffres ou secours'
                  }
                  className="w-56 rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-bold tracking-widest text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  disabled={
                    mfaBusy ||
                    (activeProfile?.twoFactor?.method === 'pin' && mfaConfirmCode.length < 6)
                  }
                  onClick={async () => {
                    setMfaBusy(true);
                    const res = await regenerateTwoFactorRecoveryCodes(mfaConfirmCode);
                    setMfaBusy(false);
                    if (res.ok && res.codes) {
                      setFreshRecoveryCodes(res.codes);
                      setMfaConfirmCode('');
                    } else if (res.error) {
                      notify(res.error, 'error');
                    }
                  }}
                  className="rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  Régénérer 8 codes de secours
                </button>
                <button
                  type="button"
                  disabled={
                    mfaBusy ||
                    (activeProfile?.twoFactor?.method === 'pin' && mfaConfirmCode.length < 6)
                  }
                  onClick={async () => {
                    setMfaBusy(true);
                    const res = await resetTwoFactorMethod(mfaConfirmCode);
                    setMfaBusy(false);
                    if (!res.ok && res.error) {
                      notify(res.error, 'error');
                    } else {
                      setMfaConfirmCode('');
                    }
                  }}
                  className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"
                >
                  Changer d’appareil / Basculer de méthode 2FA
                </button>
              </div>

              {freshRecoveryCodes && (
                <div className="mt-3 rounded-xl border border-emerald-300 bg-emerald-50 p-3 dark:border-emerald-800 dark:bg-emerald-950/40">
                  <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    ✅ Tes 8 nouveaux codes de secours (enregistre-les maintenant, les anciens sont annulés) :
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {freshRecoveryCodes.map((c) => (
                      <code
                        key={c}
                        className="rounded-lg bg-white px-2 py-1 text-center font-mono text-xs font-bold text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white"
                      >
                        {c}
                      </code>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="hc-card space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
                Supervision SIEM Cloud & Contrôle du Bouclier
              </h2>
              <div className="flex gap-2">
                <button
                  onClick={() => navigate('security')}
                  className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  Ouvrir Pare-feu & Antivirus ({FIREWALL_SYSTEMS.length} pare-feux · {SECURITY_SYSTEMS_CATALOG.length} systèmes)
                </button>
                {/* v80.21 — mot de passe Cloud du propriétaire (oubli, clé de secours) */}
                <button
                  onClick={() => navigate('sync')}
                  className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                  data-testid="owner-cloud-password-link"
                >
                  Mot de passe Cloud
                </button>
                <button
                  onClick={triggerPanicLockdown}
                  className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-700"
                >
                  Verrouillage d’Urgence
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {(cloudData?.securityLogs ?? []).length === 0 ? (
                <p className="rounded-xl bg-emerald-50 p-4 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">
                  ✅ Aucune alerte critique enregistrée dans la table Cloud security_audit_logs.
                </p>
              ) : (
                (cloudData?.securityLogs ?? []).map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <div>
                      <span className="font-mono font-bold text-red-600">{log.rule_id}</span>{' '}
                      <span className="font-bold">{log.source}</span> ({log.category})
                    </div>
                    <span className="font-mono text-[10px] text-slate-400">
                      {new Date(log.created_at).toLocaleString('fr-FR')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
