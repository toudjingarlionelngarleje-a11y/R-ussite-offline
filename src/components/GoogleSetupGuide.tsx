import { useState } from 'react';
import { CheckCircle2, Copy, ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import { googleProviderCallbackUrl, type GoogleProviderStatus } from '../lib/googleAuth';

/**
 * v79.3 — Ce qu’il reste à faire pour que « Continuer avec Google » marche.
 *
 * L’application est prête : elle ouvre le bon parcours, revient par le lien
 * profond sur Android, échange le code PKCE et relit l’identité côté serveur.
 * Il manque **un identifiant Google Cloud** et son enregistrement dans Supabase.
 * Ce panneau le dit sans jargon, avec les deux adresses exactes à copier.
 */
export function GoogleSetupGuide({
  provider,
  onRecheck,
}: {
  provider: GoogleProviderStatus | null;
  onRecheck: () => void;
}) {
  const [copied, setCopied] = useState<'callback' | 'allowlist' | null>(null);
  const callback = googleProviderCallbackUrl() ?? 'https://<projet>.supabase.co/auth/v1/callback';
  const allowList = 'https://reussite-offline.vercel.app/**, reussiteoffline://auth-callback';

  const copy = async (value: string, kind: 'callback' | 'allowlist') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      setTimeout(() => setCopied(null), 2200);
    } catch {
      setCopied(null);
    }
  };

  return (
    <div
      data-testid="google-status"
      className="mt-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-[11px] leading-relaxed text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100"
    >
      <p className="flex items-center gap-1.5 font-bold">
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
        Connexion Google : prête côté application, inactive côté serveur.
      </p>

      <p className="mt-1.5">
        {provider?.message ??
          'Le fournisseur Google n’est pas activé sur le projet Supabase. Une seule personne peut le faire : le propriétaire du projet.'}
      </p>

      <details className="mt-2 rounded-lg border border-amber-300/70 bg-white/60 p-2 dark:border-amber-900/60 dark:bg-slate-900/40">
        <summary className="cursor-pointer font-bold">Les trois étapes (5 minutes, une seule fois)</summary>

        <ol className="mt-2 list-decimal space-y-2 pl-4">
          <li>
            <span className="font-bold">Google Cloud Console</span> → *APIs &amp; Services → OAuth consent
            screen* (type « External »), puis *Credentials → Create credentials → OAuth client ID →
            Web application*.
            <br />
            Dans « Authorized redirect URIs », colle exactement :
            <span className="mt-1 flex flex-wrap items-center gap-1">
              <code className="break-all rounded bg-slate-900/90 px-1.5 py-0.5 font-mono text-[10px] text-amber-100">
                {callback}
              </code>
              <button
                type="button"
                onClick={() => void copy(callback, 'callback')}
                className="inline-flex items-center gap-1 rounded border border-amber-400 px-1.5 py-0.5 font-bold"
              >
                <Copy className="h-3 w-3" aria-hidden="true" />
                {copied === 'callback' ? 'Copié' : 'Copier'}
              </button>
            </span>
          </li>
          <li>
            <span className="font-bold">Supabase</span> → *Authentication → Providers → Google* : colle
            l’identifiant client et le secret affichés par Google, puis active le fournisseur.
          </li>
          <li>
            <span className="font-bold">Adresses de retour</span> : elles sont déjà bonnes, vérifie-les
            simplement dans *Authentication → URL Configuration*.
            <span className="mt-1 flex flex-wrap items-center gap-1">
              <code className="break-all rounded bg-slate-900/90 px-1.5 py-0.5 font-mono text-[10px] text-amber-100">
                {allowList}
              </code>
              <button
                type="button"
                onClick={() => void copy(allowList, 'allowlist')}
                className="inline-flex items-center gap-1 rounded border border-amber-400 px-1.5 py-0.5 font-bold"
              >
                <Copy className="h-3 w-3" aria-hidden="true" />
                {copied === 'allowlist' ? 'Copié' : 'Copier'}
              </button>
            </span>
          </li>
        </ol>

        <p className="mt-2 flex items-start gap-1">
          <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          Aucun secret ne doit être saisi dans l’application : le client Google vit dans Supabase, jamais
          dans le paquet ni dans le dépôt.
        </p>
      </details>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onRecheck}
          className="inline-flex items-center gap-1 rounded-lg border border-amber-400 px-2 py-1 font-bold"
        >
          <RefreshCw className="h-3 w-3" aria-hidden="true" />
          Vérifier à nouveau
        </button>
        <a
          href="https://supabase.com/dashboard/project/_/auth/providers"
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex items-center gap-1 font-bold underline decoration-dotted"
        >
          Ouvrir Supabase
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
        <span className="opacity-80">En attendant, l’e-mail fonctionne normalement.</span>
      </div>
    </div>
  );
}
