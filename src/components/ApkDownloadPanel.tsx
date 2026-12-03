import React, { useCallback, useState } from 'react';
import { Check, Download, Fingerprint, Share2, ShieldCheck, Smartphone } from 'lucide-react';
import { openPermissionsDialog, APK_PERMISSIONS } from '../lib/permissions';

// v58.0 — adresse STABLE du téléchargement : elle ne change plus à chaque
// version. Les anciens liens (`/downloads/reussite-offline-5x.apk`) sont
// redirigés vers ce fichier par `vercel.json`, ce qui évite qu’un téléphone
// garde une page en cache pointant vers un APK supprimé (le serveur renvoyait
// alors la page HTML à la place du fichier).
export const APK_VERSION = '58.0';
export const APK_FILE = '/get/reussite-offline.apk';
export const APK_SHA256_FILE = '/get/reussite-offline.apk.sha256';
export const APK_SIZE_BYTES = 3503662;
export const APK_SHA256 = '6a5cda23f4554b04fcc2d2f06ba6a8743201a0a1ef9388d71f6ac87e1cabac15';

export const formatApkSize = (bytes: number = APK_SIZE_BYTES): string =>
  `${(bytes / 1024).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} Ko`;

/**
 * v50.0 — Téléchargement de la version APK Android.
 *
 * L’APK est servi directement par l’application (`/downloads/…apk`), signé
 * v2 + v3, avec sa propre icône et les demandes d’autorisation intégrées.
 */
export const APK_FILE_NAME = 'reussite-offline.apk';

export const ApkDownloadPanel: React.FC = () => {
  const [showHash, setShowHash] = useState(false);
  const [shareState, setShareState] = useState<'idle' | 'copied' | 'shared' | 'error'>('idle');

  // v50.2 — envoyer le fichier sur son téléphone depuis un ordinateur.
  const shareDownload = useCallback(async () => {
    const url =
      typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}${APK_FILE}`
        : APK_FILE;
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;
    try {
      if (nav?.share) {
        await nav.share({
          title: 'Réussite Offline — application Android',
          text: `Télécharge l’application Réussite Offline (APK ${formatApkSize()}, Android 7+) :`,
          url,
        });
        setShareState('shared');
        return;
      }
      if (nav?.clipboard?.writeText) {
        await nav.clipboard.writeText(url);
        setShareState('copied');
        return;
      }
      setShareState('error');
    } catch {
      setShareState('error');
    }
  }, []);

  return (
    <div data-testid="apk-panel">
      <div className="flex items-start gap-3">
        <img
          src="/apk/icon-192.png"
          alt="Icône de l’application Android Réussite Offline"
          width={64}
          height={64}
          className="h-16 w-16 shrink-0 rounded-2xl shadow-md"
          data-testid="apk-icon"
        />
        <div className="min-w-0">
          <p className="text-sm font-extrabold text-slate-900 dark:text-white">Réussite Offline — APK</p>
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Version {APK_VERSION} · Android 7.0+ · {formatApkSize()}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Icône dédiée sur l’écran d’accueil, ouverture plein écran, rappels de série et micro demandés au bon
            moment.
          </p>
        </div>
      </div>

      <a
        href={APK_FILE}
        download={APK_FILE_NAME}
        type="application/vnd.android.package-archive"
        rel="noopener"
        className="mt-3 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white shadow-md transition hover:bg-emerald-700"
        data-testid="apk-download-link"
      >
        <Download className="h-4 w-4" /> Télécharger l’APK ({formatApkSize()})
      </a>
      <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
        Le téléchargement ne démarre pas ?{' '}
        <a
          href={APK_FILE}
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold text-blue-700 underline underline-offset-2 dark:text-blue-300"
          data-testid="apk-direct-link"
        >
          Ouvre le fichier par le lien direct
        </a>
        .
      </p>

      <div className="mt-1.5 flex items-center justify-between gap-2">
        <p className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
          Fichier {APK_FILE_NAME} · {formatApkSize()} · Android 7.0+
        </p>
        <button
          type="button"
          onClick={() => void shareDownload()}
          className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold text-blue-700 underline-offset-2 hover:underline dark:text-blue-300"
          data-testid="apk-share-link"
        >
          {shareState === 'copied' || shareState === 'shared' ? (
            <Check className="h-3 w-3 text-emerald-600" />
          ) : (
            <Share2 className="h-3 w-3" />
          )}
          {shareState === 'copied'
            ? 'Lien copié'
            : shareState === 'shared'
            ? 'Lien partagé'
            : shareState === 'error'
            ? 'Copie impossible'
            : 'Envoyer sur mon téléphone'}
        </button>
      </div>

      <ol className="mt-3 space-y-2">
        {[
          {
            title: 'Autorise l’installation',
            detail: 'Android demande « Installer des applications inconnues » : accepte pour ton navigateur ou ton gestionnaire de fichiers.',
          },
          {
            title: 'Ouvre le fichier téléchargé',
            detail: `Touche ${APK_FILE_NAME} dans les notifications ou dans « Téléchargements », puis « Installer ».`,
          },
          {
            title: 'Lance l’application',
            detail: 'L’icône Réussite apparaît sur l’écran d’accueil. Au premier lancement, l’application propose les rappels de série.',
          },
        ].map((step, index) => (
          <li key={step.title} className="flex gap-2.5">
            <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[10px] font-extrabold text-white dark:bg-amber-400 dark:text-slate-950">
              {index + 1}
            </span>
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">{step.title}</p>
              <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">{step.detail}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-3 rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
        <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Autorisations demandées
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {APK_PERMISSIONS.map((permission) => (
            <span
              key={permission.label}
              title={`${permission.detail}${permission.required ? ' (obligatoire)' : ' (facultatif)'}`}
              className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700"
            >
              {permission.required ? '' : 'Facultatif · '}
              {permission.label}
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => openPermissionsDialog()}
          className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-700 underline-offset-2 hover:underline dark:text-blue-300"
          data-testid="apk-manage-permissions"
        >
          <Smartphone className="h-3.5 w-3.5" /> Gérer les autorisations de l’application
        </button>
      </div>

      <button
        type="button"
        onClick={() => setShowHash((value) => !value)}
        className="mt-2 inline-flex items-center gap-1.5 text-[10px] font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
      >
        <Fingerprint className="h-3.5 w-3.5" /> {showHash ? 'Masquer' : 'Vérifier'} l’empreinte SHA-256
      </button>
      {showHash && (
        <p className="mt-1 break-all rounded-lg bg-slate-100 px-2 py-1.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {APK_SHA256}
        </p>
      )}
      <p className="mt-2 text-[10px] leading-relaxed text-slate-400 dark:text-slate-500">
        APK signé (schémas v2 et v3). Les mises à jour s’installent par-dessus la version précédente. Tu peux aussi
        utiliser l’onglet « Mobile (PWA) » si tu préfères ne rien installer.
      </p>
    </div>
  );
};
