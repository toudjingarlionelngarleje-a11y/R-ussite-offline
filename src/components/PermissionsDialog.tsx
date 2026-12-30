import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, HardDrive, Lock, Mic, ShieldCheck, X } from 'lucide-react';
import {
  PERMISSION_DESCRIPTORS,
  PermissionId,
  PermissionStatus,
  hasNativeMicrophoneBridge,
  markPermissionsAsked,
  microphoneBlockedForever,
  openSystemSettings,
  permissionStatusLabel,
  readPermissionStatuses,
  requestAllPermissions,
  requestPermission,
} from '../lib/permissions';
import { useApp } from '../context/AppContext';

const ICONS: Record<PermissionId, React.ElementType> = {
  notifications: Bell,
  microphone: Mic,
  storage: HardDrive,
};

const TONE: Record<PermissionStatus, string> = {
  granted: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200',
  denied: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200',
  prompt: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200',
  unsupported: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

/**
 * v50.0 — Fenêtre d’autorisations de l’application.
 * v80.35 — « Demander l’autorisation des rappels après la première session,
 * sans citer d’autre application. »
 *
 * Trois demandes expliquées, chacune activable séparément, avec un refus
 * toujours possible. Elle ne s’ouvre plus à la connexion : elle attend que
 * l’élève ait **terminé sa première session** (le résultat est plus juste : on
 * sait alors ce que les rappels apportent), une seule fois par appareil. Elle
 * reste accessible depuis le bouton « Autorisations » et le panneau APK.
 *
 * Le texte ne compare plus l’application à un autre produit : il dit seulement
 * ce que chaque autorisation apporte ici.
 */
export const PermissionsDialog: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { notify } = useApp();
  const [statuses, setStatuses] = useState<Record<PermissionId, PermissionStatus>>({
    notifications: 'prompt',
    microphone: 'prompt',
    storage: 'prompt',
  });
  const [pending, setPending] = useState<PermissionId | 'all' | null>(null);
  // v68.0 — Android ne repropose plus la fenêtre après un refus définitif.
  const [micBlocked, setMicBlocked] = useState(false);
  const nativeMic = hasNativeMicrophoneBridge();

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void readPermissionStatuses().then((next) => {
      if (cancelled) return;
      setStatuses(next);
      setMicBlocked(microphoneBlockedForever());
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        markPermissionsAsked();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const close = useCallback(() => {
    markPermissionsAsked();
    onClose();
  }, [onClose]);

  const ask = useCallback(
    async (id: PermissionId) => {
      setPending(id);
      const status = await requestPermission(id);
      setStatuses((prev) => ({ ...prev, [id]: status }));
      setPending(null);
      if (id === 'microphone') setMicBlocked(microphoneBlockedForever());
      if (status === 'granted') {
        notify(
          id === 'notifications'
            ? 'Rappels activés : tu recevras un rappel doux pour ta série.'
            : id === 'microphone'
              ? 'Micro autorisé : les exercices d’oral sont disponibles.'
              : 'Stockage protégé : tes cours ne seront pas effacés.',
          'success'
        );
      } else if (id === 'storage' && status === 'prompt') {
        // v56.0 — le navigateur n’a pas encore accordé la protection :
        // ce n’est pas un refus, on explique comment l’obtenir vraiment.
        notify(
          'Tes cours sont déjà enregistrés sur l’appareil. La protection anti-effacement s’active dès que l’application est installée (ou après quelques visites) : réessaie ensuite, ou utilise l’APK Android où elle est déjà garantie.',
          'info'
        );
      } else if (id === 'microphone' && status === 'denied') {
        notify(
          nativeMic
            ? 'Android a refusé le micro et ne reproposera plus la fenêtre : touche « Réglages Android » puis autorise le microphone pour Nova Éducation.'
            : 'Le micro est refusé par le navigateur. Autorise-le dans les réglages du site (icône cadenas à côté de l’adresse).',
          'warning'
        );
      } else if (status === 'denied') {
        notify(
          'Autorisation refusée. Tu peux la réactiver plus tard depuis les réglages de ton appareil.',
          'warning'
        );
      }
    },
    [notify]
  );

  const askAll = useCallback(async () => {
    setPending('all');
    const next = await requestAllPermissions();
    setStatuses(next);
    setPending(null);
    const granted = PERMISSION_DESCRIPTORS.filter((d) => next[d.id] === 'granted').length;
    notify(
      granted === PERMISSION_DESCRIPTORS.length
        ? 'Toutes les autorisations sont accordées. Merci !'
        : `${granted} autorisation(s) sur 3 accordée(s). Tu pourras changer d’avis à tout moment.`,
      granted > 0 ? 'success' : 'info'
    );
  }, [notify]);

  if (!open) return null;

  const grantedCount = PERMISSION_DESCRIPTORS.filter((d) => statuses[d.id] === 'granted').length;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/70 p-3 sm:items-center"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        className="max-h-[calc(100dvh-1.5rem)] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900"
        role="dialog"
        aria-modal="true"
        aria-labelledby="permissions-title"
        data-testid="permissions-dialog"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-700 to-emerald-600 text-white">
              <ShieldCheck className="h-6 w-6" />
            </span>
            <div>
              <h2 id="permissions-title" className="text-lg font-extrabold text-slate-900 dark:text-white">
                Autorise l’application à t’aider
              </h2>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {grantedCount}/3 accordées · tu peux refuser, tout fonctionne
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Fermer les autorisations"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
          Ta première session est terminée : c’est le bon moment pour choisir. Ces autorisations rendent
          l’application plus utile — mais aucune n’est obligatoire, et un refus ne bloque rien.
        </p>

        <div className="mt-3 space-y-2.5">
          {PERMISSION_DESCRIPTORS.map((descriptor) => {
            const Icon = ICONS[descriptor.id];
            const status = statuses[descriptor.id];
            const busy = pending === descriptor.id || pending === 'all';
            return (
              <div
                key={descriptor.id}
                className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"
                data-testid={`permission-${descriptor.id}`}
              >
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {descriptor.emoji} {descriptor.title}
                      </p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${TONE[status]}`}
                        data-testid={`permission-status-${descriptor.id}`}
                      >
                        {permissionStatusLabel(status, descriptor)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {descriptor.description}
                    </p>
                    {descriptor.id === 'microphone' && status !== 'granted' && micBlocked && (
                      <div
                        className="mt-1.5 rounded-lg bg-amber-50 px-2 py-1.5 text-[10px] font-semibold leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
                        data-testid="permission-microphone-blocked"
                      >
                        Android ne repose plus la question après un refus. Touche « Réglages Android », puis{' '}
                        <span className="font-extrabold">Autorisations → Microphone → Autoriser</span>.
                      </div>
                    )}
                    {descriptor.id === 'storage' && status !== 'granted' && (
                      <p
                        className="mt-1.5 rounded-lg bg-slate-50 px-2 py-1.5 text-[10px] font-semibold leading-relaxed text-slate-500 dark:bg-slate-800/70 dark:text-slate-400"
                        data-testid="permission-storage-hint"
                      >
                        Dans l’APK Android, tes cours sont déjà protégés par l’application. Dans le navigateur,
                        la protection s’active automatiquement dès que l’application est installée (ou après
                        quelques visites) : appuie sur « Autoriser » après l’installation.
                      </p>
                    )}
                  </div>
                  {status === 'granted' ? (
                    <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-emerald-600" aria-label="Autorisé" />
                  ) : status === 'unsupported' ? (
                    <Lock className="mt-1 h-5 w-5 shrink-0 text-slate-400" aria-label="Indisponible" />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (descriptor.id === 'microphone' && status === 'denied' && micBlocked && nativeMic) {
                          openSystemSettings();
                          return;
                        }
                        void ask(descriptor.id);
                      }}
                      disabled={busy}
                      className="shrink-0 rounded-xl bg-blue-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-blue-800 disabled:opacity-60"
                      data-testid={`permission-allow-${descriptor.id}`}
                    >
                      {descriptor.id === 'microphone' && status === 'denied' && micBlocked && nativeMic
                        ? 'Réglages Android'
                        : status === 'denied'
                          ? 'Réessayer'
                          : 'Autoriser'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void askAll()}
            disabled={pending !== null}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            <ShieldCheck className="h-4 w-4" />
            {pending === 'all' ? 'Demande en cours…' : 'Tout autoriser'}
          </button>
          <button
            type="button"
            onClick={close}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Plus tard
          </button>
        </div>

        <p className="mt-3 text-[10px] leading-relaxed text-slate-400 dark:text-slate-500">
          Tu peux revenir sur ce choix à tout moment : bouton « Autorisations » dans le bandeau, ou réglages de ton
          téléphone. Aucune donnée n’est revendue, aucun traqueur publicitaire.
        </p>
      </div>
    </div>
  );
};
