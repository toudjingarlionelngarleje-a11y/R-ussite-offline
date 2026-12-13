import React, { useState } from 'react';
import { CheckCircle2, Copy, Download, Monitor, ShieldCheck } from 'lucide-react';
import { getWindowsInstallSteps, type BeforeInstallPromptEvent } from '../lib/pwaInstall';

/**
 * v79.6 — Installer Nova Éducation sur un PC Windows.
 *
 * Deux chemins, dits franchement :
 *   • l’**installation PWA** par le navigateur — icône du menu Démarrer, fenêtre
 *     dédiée, démarrage hors ligne, mises à jour automatiques. C’est le chemin
 *     recommandé, et il ne demande aucun fichier ;
 *   • le **pack de raccourcis** (3 Ko) pour ouvrir l’application en mode fenêtre
 *     sans installation, ou pour la retrouver sur un autre PC.
 *
 * Ce n’est pas un `.exe` signé, et le panneau le dit : rien n’est installé par
 * le pack, seulement un lanceur texte lisible dans le Bloc-notes.
 */

export const WINDOWS_PACK_PATH = '/downloads/nova-education-windows.zip';
export const WINDOWS_PACK_NAME = 'nova-education-windows.zip';
export const WINDOWS_PACK_SHA256 = '9dc66ab7cbfbd62b293f36ace4c202c68a78c51a8bfbf1d68d3183828700d19d';

export const WindowsDownloadPanel: React.FC<{
  promptEvent?: BeforeInstallPromptEvent | null;
  installed?: boolean;
  onInstall?: () => void;
  busy?: boolean;
}> = ({ promptEvent, installed = false, onInstall, busy = false }) => {
  const [copied, setCopied] = useState(false);
  const steps = getWindowsInstallSteps();

  return (
    <div data-testid="windows-panel" className="space-y-4">
      <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 dark:border-sky-900/60 dark:bg-sky-950/30">
        <p className="flex items-center gap-1.5 text-sm font-bold text-sky-950 dark:text-sky-100">
          <Monitor className="h-4 w-4" aria-hidden="true" />
          Windows 10 / 11 — 64 bits
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-sky-900/90 dark:text-sky-200/90">
          L’application devient une vraie application de bureau : icône dans le menu Démarrer, fenêtre
          dédiée sans barre d’adresse, et démarrage sans réseau après le premier chargement.
        </p>

        {installed ? (
          <p className="mt-2 flex items-center gap-1.5 rounded-lg bg-emerald-100 px-2.5 py-1.5 text-[11px] font-bold text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Déjà installée sur cet ordinateur — ouvre-la depuis le menu Démarrer.
          </p>
        ) : (
          <button
            type="button"
            onClick={onInstall}
            disabled={!promptEvent || busy}
            data-testid="windows-install-button"
            className="mt-2 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {busy ? 'Installation…' : 'Installer sur cet ordinateur'}
          </button>
        )}

        {!installed && !promptEvent && (
          <p className="mt-1.5 text-[11px] leading-relaxed text-sky-900/80 dark:text-sky-200/80">
            Ton navigateur ne propose pas l’installation automatique : ouvre le site dans{' '}
            <span className="font-bold">Microsoft Edge</span> ou <span className="font-bold">Google Chrome</span>,
            puis clique sur l’icône d’installation à droite de la barre d’adresse (ou menu ⋮ → Applications →
            « Installer ce site en tant qu’application »). Le pack ci-dessous fonctionne dans tous les cas.
          </p>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
        <p className="text-sm font-bold text-slate-900 dark:text-white">Pack de raccourcis Windows</p>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
          Un dossier ZIP de 3 Ko : un lanceur « Nova Éducation.cmd », un raccourci « Nova Éducation.url » et
          un mode d’emploi. Aucun exécutable, rien n’est installé — le script est un simple texte lisible
          dans le Bloc-notes.
        </p>

        <a
          href={WINDOWS_PACK_PATH}
          download={WINDOWS_PACK_NAME}
          data-testid="windows-pack-download"
          className="mt-2 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border-2 border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Télécharger le pack Windows (3 Ko)
        </a>

        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
          <span className="font-mono break-all">{WINDOWS_PACK_SHA256.slice(0, 24)}…</span>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard
                ?.writeText(WINDOWS_PACK_SHA256)
                .then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                })
                .catch(() => setCopied(false));
            }}
            className="inline-flex items-center gap-1 rounded border border-slate-300 px-1.5 py-0.5 font-bold dark:border-slate-600"
          >
            <Copy className="h-3 w-3" aria-hidden="true" />
            {copied ? 'Copié' : 'Empreinte'}
          </button>
        </div>
      </div>

      <ol className="space-y-2.5">
        {steps.map((step, index) => (
          <li key={step.title} className="flex gap-2.5">
            <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-700 text-[10px] font-extrabold text-white">
              {index + 1}
            </span>
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">{step.title}</p>
              <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">{step.detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
};
