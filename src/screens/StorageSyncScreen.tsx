import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cloud,
  Crown,
  Download,
  HardDrive,
  RefreshCw,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { SyncBadge } from '../components/SyncBadge';
// v66.0 — version des données + vérification manuelle des mises à jour.
import { DataVersionCard } from '../components/AppUpdatePrompt';
import { useApp } from '../context/AppContext';
import { isOfflineAccountEmail } from '../lib/offlineAccess';
import { isProvisionedOnly } from '../lib/cloudAccountLedger';
import { APP_VERSION } from '../lib/appVersion';
import { isOwnerProfile } from '../lib/owner';
// v80.21 — mot de passe Cloud du propriétaire (session ouverte + clé de secours).
import OwnerCloudPasswordPanel from '../components/OwnerCloudPasswordPanel';
import {
  describeRoster,
  fetchCloudRoster,
  type CloudRosterArchive,
  type CloudRosterRow,
  type CloudRosterSummary,
} from '../lib/cloudRoster';
// v79.8 — archives Cloud des comptes qui ne peuvent pas se connecter.
import {
  ARCHIVE_QUEUE_KEY,
  archiveReasonLabel,
  describeArchiveReport,
  type ArchiveReport,
} from '../lib/accountArchive';
import { formatBytesFromKb } from '../lib/storage';
import { isSupabaseConfigured } from '../lib/supabaseSync';
import { diagnoseAndReportCloud, type CloudSelfTestResult } from '../lib/cloudDiagnostics';
// v80.10 — « formate le Cloud et réinsère les anciens comptes » : sans perte.
import {
  cloudFormatNeedsAttention,
  describeCloudFormatReport,
  type CloudFormatReport,
} from '../lib/cloudFormat';
import { runCloudFormatRepair } from '../lib/cloudFormatRun';
// v77.0 — réinsertion des anciens comptes et export de sauvegarde lisible.
import {
  ACCOUNT_RESTORE_VERSION,
  describeAccountRestorePlan,
  describeAccountRestoreResult,
  type AccountRestorePlan,
  type AccountRestoreResult,
} from '../lib/accountRestore';
// v77.1 — export de sauvegarde partagé avec l’outil Elixir `tools/account_audit`.
import {
  accountAuditExportFileName,
  buildAccountAuditExport,
} from '../lib/accountAuditExport';

export const StorageSyncScreen: React.FC = () => {
  const {
    state,
    screen,
    isOnline,
    syncStatus,
    toggleSimulatedOffline,
    toggleSimulateSyncError,
    syncNow,
    cloudAccounts,
    cloudAccess,
    pendingRegistrations,
    saveAllAccountsToCloud,
    restoreOldAccounts,
    archiveOldAccounts,
    removeDownloadedItem,
    clearAllDownloads,
    updateAccessibility,
    navigate,
  } = useApp();
  const [linkingCloud, setLinkingCloud] = useState(false);
  const [restoringAccounts, setRestoringAccounts] = useState(false);
  const [restoreReport, setRestoreReport] = useState<{
    plan: AccountRestorePlan;
    result: AccountRestoreResult;
  } | null>(null);
  const [archiveReport, setArchiveReport] = useState<ArchiveReport | null>(null);
  const [archiving, setArchiving] = useState(false);
  // v80.6 — inventaire réel du Cloud : ce qui est enregistré, pas ce que
  // l’appareil connaît. Sur un téléphone neuf, c’est la seule façon de vérifier
  // que tous les anciens comptes (dont celui du propriétaire) sont revenus.
  const [roster, setRoster] = useState<{
    rows: CloudRosterRow[];
    archives: CloudRosterArchive[];
    summary: CloudRosterSummary;
    error?: string;
  } | null>(null);
  const [loadingRoster, setLoadingRoster] = useState(false);

  const loadRoster = async () => {
    if (!cloudAccess.usable) return;
    setLoadingRoster(true);
    try {
      setRoster(await fetchCloudRoster());
    } finally {
      setLoadingRoster(false);
    }
  };

  // v80.10 — formatage du Cloud, réservé au Propriétaire (le serveur refuse les
  // autres par `is_owner()`). Deux temps : on demande, puis on confirme.
  const [formattingCloud, setFormattingCloud] = useState(false);
  const [formatConfirm, setFormatConfirm] = useState(false);
  const [formatReport, setFormatReport] = useState<CloudFormatReport | null>(null);
  const activeProfile = state.profiles.find((profile) => profile.id === state.activeProfileId) ?? null;
  const canFormatCloud = isOwnerProfile(activeProfile) && cloudAccess.usable;

  const handleFormatCloud = async () => {
    if (!formatConfirm) {
      setFormatConfirm(true);
      return;
    }
    setFormattingCloud(true);
    try {
      const report = await runCloudFormatRepair();
      setFormatReport(report);
      setFormatConfirm(false);
      if (report.ok) void loadRoster();
    } finally {
      setFormattingCloud(false);
    }
  };

  // v80.9 — diagnostic mesuré du Cloud (« il ne marche pas » → quel chemin, quel code).
  const [selfTest, setSelfTest] = useState<(CloudSelfTestResult & { incidentId: string | null }) | null>(null);
  const [testingCloud, setTestingCloud] = useState(false);
  const runSelfTest = async () => {
    setTestingCloud(true);
    try {
      setSelfTest(await diagnoseAndReportCloud('storage-screen'));
    } finally {
      setTestingCloud(false);
    }
  };

  useEffect(() => {
    void loadRoster();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudAccess.usable]);

  const handleLinkAllAccounts = async () => {
    setLinkingCloud(true);
    await saveAllAccountsToCloud({ force: true });
    setLinkingCloud(false);
  };

  // v77.0 — retrouve les anciens comptes de l’appareil (états des versions
  // précédentes, copie de secours) et les sauvegarde dans le Cloud.
  const handleRestoreOldAccounts = async () => {
    setRestoringAccounts(true);
    try {
      const report = await restoreOldAccounts({ silent: false });
      setRestoreReport(report);
    } finally {
      setRestoringAccounts(false);
    }
  };

  // v79.8 — archive dans le Cloud les comptes que la réinsertion écarte :
  // compte d’appareil, adresse incomplète, fiche sans identifiant. Conservés
  // sans secret, jamais réouverts à la connexion.
  const handleArchiveOldAccounts = async () => {
    setArchiving(true);
    try {
      const report = await archiveOldAccounts({ silent: false });
      setArchiveReport(report);
    } finally {
      setArchiving(false);
    }
  };

  const handleDownloadAccountsBackup = () => {
    // v77.1 — la structure de l’export est un contrat testé
    // (`src/lib/accountAuditExport.ts`) relu par l’outil Elixir du dépôt.
    const payload = buildAccountAuditExport({
      profiles: state.profiles,
      cloudAccounts,
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = accountAuditExportFileName(payload.exportedAt);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const items = Object.values(state.downloadedItems);
  const packKb = items.filter((i) => i.type === 'subject').reduce((s, i) => s + i.sizeKb, 0);
  const annaleKb = items.filter((i) => i.type === 'annale').reduce((s, i) => s + i.sizeKb, 0);
  const ficheKb = items.filter((i) => i.type === 'fiche').reduce((s, i) => s + i.sizeKb, 0);
  const courseKb = items.filter((i) => i.type === 'course').reduce((s, i) => s + i.sizeKb, 0);
  const personalKb = Math.max(
    18,
    state.sessions.length * 6 + state.notes.length * 3 + Object.keys(state.flashcardProgress).length
  );
  const totalKb = packKb + annaleKb + ficheKb + courseKb + personalKb;
  const maxQuotaKb = 50 * 1024; // 50 Mo soft local budget displayed for low-storage phones
  const usedPct = Math.min(100, Math.max(2, Math.round((totalKb / maxQuotaKb) * 100)));

  // Screen 22: Gestion du stockage sur l'appareil
  if (screen === 'storage') {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
              Gestion du stockage sur l’appareil
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Optimisé pour les téléphones à espace limité : maîtrise exactement ce qui est conservé dans IndexedDB.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('downloads')}
            className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800"
          >
            Télécharger d’autres packs
          </button>
        </div>

        {/* Storage Meter */}
        <section className="hc-card rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                <HardDrive className="h-6 w-6" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Espace local occupé : {formatBytesFromKb(totalKb)}
                </p>
                <p className="text-xs text-slate-500">
                  Sur un budget recommandé de 50 Mo ({usedPct} %) — ultra léger !
                </p>
              </div>
            </div>
            {items.length > 0 && (
              <button
                type="button"
                onClick={clearAllDownloads}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200"
              >
                <Trash2 className="h-4 w-4" />
                Vider tous les téléchargements
              </button>
            )}
          </div>

          <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="h-full rounded-full bg-blue-700" style={{ width: `${usedPct}%` }} />
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              { label: 'Packs matières', kb: packKb, color: 'bg-blue-600' },
              { label: 'Annales', kb: annaleKb, color: 'bg-emerald-600' },
              { label: 'Fiches', kb: ficheKb, color: 'bg-amber-500' },
              { label: 'Cours', kb: courseKb, color: 'bg-purple-600' },
              { label: 'Stats & Notes', kb: personalKb, color: 'bg-slate-600' },
            ].map((b) => (
              <div key={b.label} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                <span className={`inline-block h-2 w-6 rounded-full ${b.color}`} />
                <p className="mt-1 text-[11px] font-semibold text-slate-500">{b.label}</p>
                <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {formatBytesFromKb(b.kb)}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Individual Downloaded Items */}
        <section className="hc-card rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Fichiers stockés sur cet appareil ({items.length})
          </h2>
          {items.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              Aucun pack téléchargé pour le moment. Rends-toi dans Téléchargements pour préparer tes révisions.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {items.map((it) => (
                <div key={it.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{it.title}</p>
                    <p className="text-xs text-slate-500">
                      Type : {it.type} · {formatBytesFromKb(it.sizeKb)} · Téléchargé le{' '}
                      {new Date(it.downloadedAt).toLocaleDateString('fr-FR')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeDownloadedItem(it.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:border-red-300 hover:text-red-600 dark:border-slate-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Supprimer
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  // Screen 23: Synchronisation
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            Centre de synchronisation
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Tes résultats, notes et progrès se synchronisent automatiquement dès qu’une connexion revient, sans jamais re-télécharger les fichiers existants.
          </p>
        </div>
        <SyncBadge status={syncStatus} pendingCount={state.syncQueue.length} />
      </div>

      {/* v66.0 — les données de l’application ont-elles changé ? */}
      <DataVersionCard />

      {/* Main Sync Status Card */}
      <section className="hc-card rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              {isOnline ? <Wifi className="h-6 w-6" /> : <WifiOff className="h-6 w-6" />}
            </div>
            <div>
              <p className="text-base font-extrabold text-slate-900 dark:text-white">
                {isOnline
                  ? isSupabaseConfigured
                    ? 'Connexion active — Supabase Cloud connecté'
                    : 'Connexion active'
                  : 'Sans connexion'}
              </p>
              <p className="text-xs text-slate-500">
                Dernière synchronisation :{' '}
                {state.lastSyncAt
                  ? new Date(state.lastSyncAt).toLocaleString('fr-FR')
                  : 'Jamais synchronisé'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLinkAllAccounts}
              disabled={linkingCloud || !isOnline || !isSupabaseConfigured}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Cloud className="h-4 w-4" />
              {linkingCloud ? 'Sauvegarde Cloud...' : 'Enregistrer tous les comptes dans le Cloud'}
            </button>
            <button
              type="button"
              onClick={() => void syncNow()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-blue-800"
              data-testid="sync-now"
            >
              <RefreshCw className="h-4 w-4" />
              Synchroniser maintenant
            </button>
          </div>
        </div>

        {/* v80.6 — Inventaire du Cloud : tous les comptes, y compris celui du propriétaire */}
        {cloudAccess.usable && (
          <div
            className="mt-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            data-testid="cloud-roster"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
                <Cloud className="h-4 w-4 text-slate-500" />
                Comptes enregistrés dans le Cloud ({roster?.summary.total ?? '—'})
              </p>
              <button
                type="button"
                onClick={() => void loadRoster()}
                disabled={loadingRoster}
                className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-bold text-slate-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200"
                data-testid="cloud-roster-refresh"
              >
                {loadingRoster ? 'Chargement…' : 'Recharger'}
              </button>
            </div>

            {roster && roster.summary.total > 0 && (
              <p className="mt-1 text-[11px] font-semibold leading-relaxed text-slate-600 dark:text-slate-300" data-testid="cloud-roster-summary">
                {describeRoster(roster.summary)}
              </p>
            )}

            {roster?.error && (
              <p className="mt-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                Inventaire indisponible ({roster.error}).
              </p>
            )}

            {roster && roster.rows.length > 0 && (
              <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                {roster.rows.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center justify-between gap-1.5 py-1.5">
                    <span className="min-w-0">
                      <span className="block truncate text-[11.5px] font-bold text-slate-800 dark:text-slate-100">
                        {row.name || row.email}
                        {row.role === 'owner' && (
                          <span className="ml-1.5 rounded-full bg-blue-100 px-1.5 py-0.5 text-[9px] font-extrabold text-blue-800 dark:bg-blue-950/60 dark:text-blue-200">
                            propriétaire
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-[10px] text-slate-500 dark:text-slate-400">{row.email}</span>
                    </span>
                    <span className="flex shrink-0 flex-wrap items-center gap-1 text-[9.5px] font-bold">
                      <span
                        className={`rounded-full px-1.5 py-0.5 ${
                          row.hasIdentity
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                            : 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                        }`}
                      >
                        {row.hasIdentity ? 'identifiant ✓' : 'sans identifiant'}
                      </span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 ${
                          row.hasPassword
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                            : 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                        }`}
                      >
                        {row.hasPassword ? 'mot de passe ✓' : 'sans mot de passe'}
                      </span>
                      <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {row.stateSize > 4 ? `${Math.max(1, Math.round(row.stateSize / 1024))} Ko de données` : 'aucune donnée'}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {roster && roster.archives.length > 0 && (
              <div className="mt-2 rounded-lg bg-amber-50 px-2 py-1.5 dark:bg-amber-950/30">
                <p className="text-[10.5px] font-extrabold text-amber-900 dark:text-amber-200">
                  Conservés mais non connectables ({roster.archives.length}) — rien n’est perdu
                </p>
                <ul className="mt-1 space-y-0.5">
                  {roster.archives.map((archive) => (
                    <li key={archive.id} className="truncate text-[10px] text-amber-900/90 dark:text-amber-200/90">
                      {archive.name || archive.email} · {archive.email} · {archive.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* v80.10 — Formatage du Cloud : photographie d’abord, réinsertion ensuite,
            aucune suppression. Réservé au Propriétaire (refus serveur sinon). */}
        {canFormatCloud && (
          <div
            className="mt-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            data-testid="cloud-format"
          >
            <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
              <Crown className="h-4 w-4 text-amber-500" /> Formater le Cloud et réinsérer les anciens comptes
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              Remet d’aplomb l’état Cloud : rattachements manquants, empreintes de mot de passe absentes, états
              vides restaurés depuis une photo. <strong>Aucune fiche n’est supprimée</strong> : chaque fiche est
              photographiée avant modification et les archives restent intactes. Le formatage est rejouable.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleFormatCloud()}
                disabled={formattingCloud}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50 ${
                  formatConfirm ? 'bg-rose-700 hover:bg-rose-800' : 'bg-slate-800 hover:bg-slate-900'
                }`}
                data-testid="cloud-format-run"
              >
                <RefreshCw className={`h-4 w-4 ${formattingCloud ? 'animate-spin' : ''}`} />
                {formattingCloud
                  ? 'Formatage en cours…'
                  : formatConfirm
                    ? 'Confirmer (rien ne sera supprimé)'
                    : 'Formater et réinsérer les comptes'}
              </button>
              {formatConfirm && !formattingCloud && (
                <button
                  type="button"
                  onClick={() => setFormatConfirm(false)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                  data-testid="cloud-format-cancel"
                >
                  Annuler
                </button>
              )}
            </div>

            {formatReport && (
              <p
                className={`mt-2 rounded-lg px-2.5 py-2 text-[11px] font-semibold leading-relaxed ${
                  cloudFormatNeedsAttention(formatReport)
                    ? 'bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200'
                    : 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200'
                }`}
                data-testid="cloud-format-report"
              >
                {describeCloudFormatReport(formatReport)}
                {formatReport.finishedAt && (
                  <span className="mt-1 block text-[10px] font-medium opacity-80">
                    Terminé le {new Date(formatReport.finishedAt).toLocaleString('fr-FR')}.
                  </span>
                )}
              </p>
            )}
          </div>
        )}

        {/* v80.21 — mot de passe Cloud du Propriétaire, et clé de secours */}
        <OwnerCloudPasswordPanel />

        {/* v80.9 — Diagnostic Cloud mesuré : quatre vérifications, des phrases factuelles */}
        <div
          className="mt-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          data-testid="cloud-selftest"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
              <Cloud className="h-4 w-4 text-slate-500" /> Diagnostic du Cloud
            </p>
            <button
              type="button"
              onClick={() => void runSelfTest()}
              disabled={testingCloud}
              className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-bold text-slate-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200"
              data-testid="cloud-selftest-run"
            >
              {testingCloud ? 'Test en cours…' : 'Tester maintenant'}
            </button>
          </div>

          <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
            Vérifie quatre choses : les identifiants présents dans ce build, le proxy, l’accès direct au projet
            Supabase, et la session. Aucun mot de passe, aucune donnée d’élève n’est envoyée.
          </p>

          {selfTest && (
            <>
              <p
                className={`mt-2 text-[11px] font-bold leading-relaxed ${
                  selfTest.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-300'
                }`}
                data-testid="cloud-selftest-summary"
              >
                {selfTest.summary}
              </p>
              <ul className="mt-2 space-y-1">
                {selfTest.steps.map((step) => (
                  <li key={step.key} className="flex items-start gap-1.5 text-[10.5px] leading-relaxed">
                    <span className={step.ok ? 'text-emerald-600' : 'text-red-600'}>{step.ok ? '✓' : '✗'}</span>
                    <span className="text-slate-700 dark:text-slate-300">
                      <b>{step.label}</b> — {step.detail}
                    </span>
                  </li>
                ))}
              </ul>
              {selfTest.incidentId && (
                <p className="mt-2 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  Incident transmis : <span className="font-mono">{selfTest.incidentId}</span> — cite-le si tu nous
                  écris, il contient exactement ce que cet appareil a observé.
                </p>
              )}
            </>
          )}
        </div>

        {/* v41.0 — Sauvegarde réelle et vérifiée de tous les comptes dans le Cloud */}
        {state.profiles.length > 0 && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-950 dark:text-emerald-100">
                <Cloud className="h-4 w-4 text-emerald-600" />
                Comptes sauvegardés dans le Cloud ({cloudAccounts.savedInCloud} / {cloudAccounts.totalAccounts})
              </p>
              {/* v80.31 — la même version doit s’afficher sur le téléphone et sur le web */}
              <span
                className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200"
                data-testid="app-version-chip"
                title={cloudAccess.host ? `Cloud : ${cloudAccess.host}` : undefined}
              >
                Version {APP_VERSION}
                {cloudAccess.host ? ` · ${cloudAccess.host}` : ''}
              </span>
              {/* v80.27 — la copie Turso est automatique, elle s’affiche aussi */}
              <span
                className={
                  cloudAccounts.savedInTurso === cloudAccounts.totalAccounts
                    ? 'rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                    : 'rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-bold text-sky-800 dark:bg-sky-900/50 dark:text-sky-200'
                }
                data-testid="turso-mirror-badge"
              >
                Turso : {cloudAccounts.savedInTurso} / {cloudAccounts.totalAccounts}
              </span>
              <span
                className={
                  cloudAccounts.savedInCloud === cloudAccounts.totalAccounts
                    ? 'rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                    : 'rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-900/60 dark:text-amber-200'
                }
              >
                {cloudAccounts.savedInCloud === cloudAccounts.totalAccounts
                  ? 'Tous les comptes sont confirmés'
                  : `${cloudAccounts.pending + cloudAccounts.failed} en attente — reprise automatique`}
              </span>
            </div>
            {/* v63.0 — la liaison Cloud est visible, y compris dans l’APK */}
            <p
              className={`mt-2 flex items-start gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold leading-relaxed ${
                cloudAccess.usable
                  ? 'bg-emerald-100/70 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-100'
                  : 'bg-amber-100/70 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100'
              }`}
              data-testid="cloud-access-status"
            >
              <Cloud className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                <strong>{cloudAccess.label}</strong>
                {cloudAccess.host ? ` · ${cloudAccess.host}` : ''} — {cloudAccess.hint}
              </span>
            </p>
            {/* v64.0 — sauvegarde automatique et continue de chaque compte */}
            <p
              className="mt-2 flex items-start gap-1.5 rounded-lg bg-emerald-100/60 px-2 py-1.5 text-[11px] font-semibold leading-relaxed text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-100"
              data-testid="cloud-auto-backup"
            >
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-300" />
              <span>
                <strong>Sauvegarde automatique : activée pour chaque compte.</strong> Dès qu’un
                compte change (profil, plan, sessions, notes, flashcards, cours terminés), il est
                renvoyé au Cloud puis relu pour vérification — sans aucune action de ta part.
                Les comptes <strong>déjà inscrits</strong>, y compris ceux créés sans connexion dans
                les anciennes versions, sont utilisés tels quels et enregistrés de la même façon.
                Depuis la v80.27, chaque nouveau compte est aussi recopié{' '}
                <strong>automatiquement dans Turso</strong> — sans passer par le panneau Propriétaire.
                Un doublon est impossible : la même fiche met simplement sa ligne à jour.
              </span>
            </p>
            {/* v80.28 — une inscription coupée est reprise seule, sans redemander le mot de passe */}
            {pendingRegistrations > 0 && (
              <p
                className="mt-2 flex items-start gap-1.5 rounded-lg bg-sky-100/70 px-2 py-1.5 text-[11px] font-semibold leading-relaxed text-sky-900 dark:bg-sky-900/40 dark:text-sky-100"
                data-testid="pending-registrations"
              >
                <RefreshCw className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  <strong>
                    {pendingRegistrations} inscription
                    {pendingRegistrations > 1 ? 's' : ''} à confirmer dans Supabase.
                  </strong>{' '}
                  Compte créé hors connexion : la reprise rejoue l’identité Cloud, la fiche puis la
                  relecture de vérification dès que le réseau revient — sans redemander le mot de
                  passe, et sans rien écrire sur le téléphone (il reste en mémoire vive seulement).
                </span>
              </p>
            )}
            {/* v80.29 — les comptes créés hors ligne partent quand même, sans mot de passe */}
            {cloudAccounts.provisionedOnly > 0 && (
              <p
                className="mt-2 flex items-start gap-1.5 rounded-lg bg-sky-100/70 px-2 py-1.5 text-[11px] font-semibold leading-relaxed text-sky-900 dark:bg-sky-900/40 dark:text-sky-100"
                data-testid="provisioned-only"
              >
                <Cloud className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  <strong>
                    {cloudAccounts.provisionedOnly} compte
                    {cloudAccounts.provisionedOnly > 1 ? 's' : ''} créé
                    {cloudAccounts.provisionedOnly > 1 ? 's' : ''} hors connexion
                    {cloudAccounts.provisionedOnly > 1 ? ' sont enregistrés' : ' est enregistré'} dans
                    Supabase.
                  </strong>{' '}
                  La fiche est écrite avec l’empreinte du mot de passe déjà présente sur l’appareil :
                  aucun mot de passe n’est redemandé ni écrit. L’identité Cloud se crée à la première
                  connexion de l’élève, et la fiche est alors complétée avec toute la progression.
                </span>
              </p>
            )}
            <p className="mt-1 text-[11px] text-emerald-900/80 dark:text-emerald-200/80">
              {cloudAccounts.lastSavedAt
                ? `Dernière sauvegarde confirmée : ${new Date(cloudAccounts.lastSavedAt).toLocaleString('fr-FR')}`
                : 'Aucune sauvegarde confirmée pour le moment — l’envoi démarre automatiquement dès que le réseau le permet.'}
            </p>
            <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
              {state.profiles.map((prof) => {
                const owner = isOwnerProfile(prof);
                const entry = cloudAccounts.entries.find(
                  (item) => item.email === prof.email.trim().toLowerCase()
                );
                const synced = entry?.status === 'synced';
                const failed = entry?.status === 'error';
                return (
                  <div
                    key={prof.id}
                    className="flex items-center justify-between rounded-lg border border-emerald-200/80 bg-white px-3 py-2 text-xs dark:border-emerald-900 dark:bg-slate-900"
                  >
                    <div>
                      <p className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                        <span>{prof.name}</span>
                        {owner && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
                            <Crown className="h-2.5 w-2.5" />
                            Propriétaire
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {isOfflineAccountEmail(prof.email) ? (
                          <span
                            className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-800 dark:bg-blue-900/50 dark:text-blue-200"
                            data-testid="legacy-offline-account"
                          >
                            Créé sans connexion
                          </span>
                        ) : (
                          prof.email
                        )}
                      </p>
                      {entry?.lastSavedAt && !failed && (
                        <p className="text-[10px] text-slate-400 dark:text-slate-500">
                          Sauvegardé le {new Date(entry.lastSavedAt).toLocaleString('fr-FR')}
                        </p>
                      )}
                      {/* v80.29 — fiche écrite sans session : l'identité Cloud viendra à la connexion */}
                      {isProvisionedOnly(entry) && (
                        <p
                          className="text-[10px] font-semibold text-sky-600 dark:text-sky-400"
                          data-testid="account-provisioned"
                        >
                          Fiche enregistrée dans Supabase · identité Cloud à la première connexion
                        </p>
                      )}
                      {(() => {
                        // v80.27 — état de la copie Turso, compte par compte.
                        const turso = entry?.turso;
                        const tursoLabel =
                          turso?.status === 'saved'
                            ? 'Turso ✓'
                            : turso?.status === 'error'
                              ? 'Turso : reprise automatique'
                              : 'Turso : en attente';
                        return (
                          <p
                            className={`text-[10px] font-semibold ${
                              turso?.status === 'saved'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : turso?.status === 'error'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-400 dark:text-slate-500'
                            }`}
                            data-testid="turso-account-status"
                          >
                            {tursoLabel}
                            {turso?.lastSavedAt ? ` — ${new Date(turso.lastSavedAt).toLocaleString('fr-FR')}` : ''}
                          </p>
                        );
                      })()}
                      {failed && entry?.lastError && (
                        <p className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                          {entry.lastError}
                        </p>
                      )}
                    </div>
                    <span
                      className={
                        synced
                          ? 'inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400'
                          : failed
                            ? 'inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 dark:text-rose-400'
                            : 'inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-400'
                      }
                    >
                      {synced ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Confirmé
                        </>
                      ) : failed ? (
                        <>
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Échec
                        </>
                      ) : (
                        <>
                          <Clock className="h-3.5 w-3.5" />
                          En attente
                        </>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="mt-2.5 text-[11px] text-emerald-900/80 dark:text-emerald-200/80">
              Tous les comptes déjà inscrits — y compris ceux créés sans connexion dans les anciennes
              versions — sont utilisés tels quels et enregistrés dans le Cloud, confirmés par relecture.
              Sans connexion, l’envoi est mis en file et reprend dès le retour du réseau, sans aucune action.
            </p>
          </div>
        )}

        {/* v77.0 — Anciens comptes : réinsertion + sauvegarde Cloud */}
        <div
          className="mt-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4 dark:border-blue-900/60 dark:bg-blue-950/30"
          data-testid="restore-old-accounts-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-extrabold text-blue-950 dark:text-blue-100">
              <Users className="h-4 w-4 text-blue-600" />
              Anciens comptes ({ACCOUNT_RESTORE_VERSION})
            </p>
            <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[10px] font-bold text-blue-800 dark:bg-blue-900/60 dark:text-blue-200">
              {state.profiles.length} compte(s) sur l’appareil
            </span>
          </div>
          <p className="mt-2 text-[11px] font-semibold leading-relaxed text-blue-950/90 dark:text-blue-100/90">
            Toutes les fiches écrites par les versions précédentes de l’application (état
            principal, copie de secours, anciennes sauvegardes) sont retrouvées, fusionnées par
            adresse e-mail puis <strong>réinsérées et sauvegardées dans le Cloud</strong> — profil,
            progression et archivage automatique. Rien n’est inventé, rien n’est perdu, rien n’est
            écrasé par du vide. La réinsertion se fait aussi <strong>automatiquement au démarrage</strong>.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleRestoreOldAccounts}
              disabled={restoringAccounts || linkingCloud}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <UserPlus className={restoringAccounts ? 'h-4 w-4 animate-pulse' : 'h-4 w-4'} />
              {restoringAccounts ? 'Réinsertion en cours…' : 'Réinsérer et sauvegarder les anciens comptes'}
            </button>
            <button
              type="button"
              onClick={handleLinkAllAccounts}
              disabled={linkingCloud || restoringAccounts}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-blue-300 bg-white px-4 py-2.5 text-xs font-bold text-blue-800 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-200"
            >
              <Cloud className={linkingCloud ? 'h-4 w-4 animate-pulse' : 'h-4 w-4'} />
              {linkingCloud ? 'Envoi en cours…' : 'Lier tous les comptes au Cloud'}
            </button>
            <button
              type="button"
              onClick={handleDownloadAccountsBackup}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-blue-300 bg-white px-4 py-2.5 text-xs font-bold text-blue-800 hover:bg-blue-50 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-200"
            >
              <Download className="h-4 w-4" />
              Télécharger la sauvegarde
            </button>
          </div>
          {restoreReport && (
            <div
              className="mt-2.5 rounded-lg bg-white/80 p-2.5 text-[11px] font-semibold text-blue-950 dark:bg-slate-900/70 dark:text-blue-100"
              data-testid="restore-old-accounts-report"
            >
              <p>{describeAccountRestorePlan(restoreReport.plan)}</p>
              <p className="mt-0.5">{describeAccountRestoreResult(restoreReport.result)}</p>
              {restoreReport.plan.scannedSources.length > 0 && (
                <p className="mt-0.5 text-blue-900/70 dark:text-blue-200/70">
                  Sources explorées :{' '}
                  {restoreReport.plan.scannedSources
                    .map((source) => `${source.label} (${source.profiles})`)
                    .join(' · ')}
                </p>
              )}
              {restoreReport.result.failed.length > 0 && (
                <p className="mt-0.5 text-rose-700 dark:text-rose-300">
                  {restoreReport.result.failed.length} compte(s) en attente : la reprise est
                  automatique dès que le réseau le permet.
                </p>
              )}
              {restoreReport.plan.skipped.length > 0 && (
                <p className="mt-0.5 text-amber-700 dark:text-amber-300">
                  {restoreReport.plan.skipped.length} fiche(s) écartée(s) de la connexion (compte
                  d’appareil, adresse incomplète, fiche sans identifiant) — elles sont conservées
                  par l’archivage Cloud ci-dessous, jamais rouvertes à la connexion.
                </p>
              )}
            </div>
          )}

          {/* v79.8 — archivage Cloud de ce que la réinsertion écarte */}
          <div
            className="mt-3 rounded-lg border border-blue-200 bg-white/70 p-2.5 dark:border-blue-900/60 dark:bg-slate-900/60"
            data-testid="archive-old-accounts-block"
          >
            <p className="text-[11px] font-extrabold text-blue-950 dark:text-blue-100">
              Comptes hors connexion (archives Cloud)
            </p>
            <p className="mt-1 text-[11px] font-semibold leading-relaxed text-blue-950/90 dark:text-blue-100/90">
              Un compte créé sur cet appareil, une adresse incomplète ou une fiche sans mot de passe
              ne peuvent pas ouvrir de session — donc ne passent pas par la réinsertion. Ils sont
              malgré tout <strong>archivés dans le Cloud</strong> (nom, adresse, profil, date), sans
              mot de passe ni secret. Une archive non envoyée reste en file sur l’appareil et repart
              seule.
            </p>
            <button
              type="button"
              onClick={handleArchiveOldAccounts}
              disabled={archiving || restoringAccounts}
              className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-blue-300 bg-white px-4 py-2.5 text-xs font-bold text-blue-800 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-200"
              data-testid="archive-old-accounts-button"
            >
              <Cloud className={archiving ? 'h-4 w-4 animate-pulse' : 'h-4 w-4'} />
              {archiving ? 'Archivage en cours…' : 'Sauvegarder tous les anciens comptes'}
            </button>
            {archiveReport && (
              <div
                className="mt-2 rounded-lg bg-white/90 p-2.5 text-[11px] font-semibold text-blue-950 dark:bg-slate-900/70 dark:text-blue-100"
                data-testid="archive-report"
              >
                <p>{describeArchiveReport(archiveReport)}</p>
                {archiveReport.entries.length > 0 && (
                  <ul className="mt-1 space-y-0.5">
                    {archiveReport.entries.slice(0, 8).map((entry) => (
                      <li key={`${entry.email}-${entry.reason}`} className="flex flex-wrap gap-1">
                        <span className="font-bold break-all">{entry.email || '(sans adresse)'}</span>
                        <span className="text-blue-900/70 dark:text-blue-200/70">
                          — {archiveReasonLabel(entry.reason)} ·
                        </span>
                        <span
                          className={
                            entry.status === 'cloud' || entry.status === 'deja'
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : entry.status === 'attente'
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-rose-700 dark:text-rose-300'
                          }
                        >
                          {entry.status === 'cloud'
                            ? 'archivé, relu dans le Cloud'
                            : entry.status === 'deja'
                              ? 'déjà préservé'
                              : entry.status === 'attente'
                                ? 'en attente d’envoi'
                                : 'échec, nouvelle tentative automatique'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {archiveReport.pending > 0 && (
                  <p className="mt-1 text-amber-700 dark:text-amber-300">
                    {archiveReport.pending} archive(s) conservée(s) sur l’appareil sous{' '}
                    <span className="font-mono">{ARCHIVE_QUEUE_KEY}</span> : envoi dès qu’une session
                    Cloud existe et que le réseau revient.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* All 5 States Reference & Interactive Simulation Controls */}
        <div className="mt-5 grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2 dark:border-slate-800">
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3.5 text-xs font-semibold dark:border-slate-700">
            <span className="flex items-center gap-2">
              <WifiOff className="h-4 w-4 text-slate-600" />
              Simuler une coupure Internet
            </span>
            <input
              type="checkbox"
              checked={state.simulatedOffline}
              onChange={toggleSimulatedOffline}
              className="h-5 w-5 accent-blue-700"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3.5 text-xs font-semibold dark:border-slate-700">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Simuler une erreur de synchronisation
            </span>
            <input
              type="checkbox"
              checked={state.simulateSyncError}
              onChange={toggleSimulateSyncError}
              className="h-5 w-5 accent-amber-600"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3.5 text-xs font-semibold dark:border-slate-700">
            <span className="flex items-center gap-2">
              <Wifi className="h-4 w-4 text-blue-600" />
              Télécharger les contenus uniquement en Wi-Fi
            </span>
            <input
              type="checkbox"
              checked={state.accessibility.wifiOnlyDownloads}
              onChange={(e) => updateAccessibility({ wifiOnlyDownloads: e.target.checked })}
              className="h-5 w-5 accent-blue-700"
            />
          </label>

          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
            <Smartphone className="h-4 w-4 shrink-0 text-emerald-600" />
            Synchronisation incrémentale : les fichiers déjà présents ne sont jamais re-téléchargés.
          </div>
        </div>
      </section>

      {/* Pending Sync Queue */}
      <section className="hc-card rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
          <Clock className="h-4 w-4 text-amber-600" />
          File d’attente de synchronisation ({state.syncQueue.length})
        </h2>
        {state.syncQueue.length === 0 ? (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 p-4 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Tout est à jour ! Aucune donnée en attente d’envoi. Simule une coupure réseau et termine un quiz ou ajoute une note pour observer la mise en file automatique.
          </div>
        ) : (
          <div className="mt-3 space-y-2">
            {state.syncQueue.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-xs dark:border-amber-900 dark:bg-amber-950/30"
              >
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">{item.label}</p>
                  <p className="text-[11px] text-slate-500">
                    Enregistré localement le {new Date(item.createdAt).toLocaleString('fr-FR')}
                  </p>
                </div>
                <span className="rounded-lg bg-white px-2 py-1 font-bold text-amber-900 dark:bg-slate-800 dark:text-amber-200">
                  {item.sizeKb} Ko
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
