import { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { googleProviderCallbackUrl, type GoogleProviderStatus } from '../lib/googleAuth';

/**
 * v79.4 — Deux publics, deux messages.
 *
 *  • `GoogleSignInNotice` parle à l’élève : il ne doit rien configurer, et une
 *    explication technique sur son écran de connexion n’a aucun intérêt.
 *  • `GoogleProviderCard` parle au Propriétaire, seul à pouvoir activer le
 *    fournisseur : elle lui donne l’état réel, les deux valeurs à copier et le
 *    bouton de vérification, dans l’écran où il travaille déjà.
 */

/** Élève : une phrase, pas de jargon, et l’e-mail reste la voie normale. */
export function GoogleSignInNotice({ provider }: { provider: GoogleProviderStatus | null }) {
  const known = provider?.checked === true;
  return (
    <p
      data-testid="google-status"
      className="mt-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-[11px] leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
    >
      <span className="font-bold">Connexion Google bientôt disponible.</span>{' '}
      {known
        ? 'Elle sera activée par le Propriétaire. En attendant, crée ton compte avec ton e-mail : toutes les fonctions marchent de la même façon.'
        : 'Sans connexion Internet, impossible de vérifier son état. Crée ton compte avec ton e-mail : tout fonctionne.'}
    </p>
  );
}

function CopyValue({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="mt-1 flex flex-wrap items-center gap-1.5">
      <code className="break-all rounded bg-slate-900/90 px-1.5 py-1 font-mono text-[10px] text-amber-100">{value}</code>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard
            ?.writeText(value)
            .then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            })
            .catch(() => setCopied(false));
        }}
        className="inline-flex items-center gap-1 rounded border border-amber-400 px-1.5 py-0.5 font-bold"
      >
        <Copy className="h-3 w-3" aria-hidden="true" />
        {copied ? 'Copié' : label}
      </button>
    </span>
  );
}

/** Propriétaire : état + les trois étapes, sans quitter l’application. */
export function GoogleProviderCard({
  provider,
  onRecheck,
  checking = false,
}: {
  provider: GoogleProviderStatus | null;
  onRecheck: () => void;
  checking?: boolean;
}) {
  const callback = googleProviderCallbackUrl() ?? 'https://<projet>.supabase.co/auth/v1/callback';
  const configured = provider?.configured === true;
  const checked = provider?.checked === true;

  return (
    <section
      data-testid="owner-google-card"
      className="hc-card space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
          {configured ? (
            <ShieldCheck className="h-5 w-5 text-emerald-600" aria-hidden="true" />
          ) : (
            <ShieldAlert className="h-5 w-5 text-amber-600" aria-hidden="true" />
          )}
          Connexion avec un compte Google
        </h2>
        <span
          className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
            configured
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
              : 'bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
          }`}
        >
          {configured ? 'Activée' : checked ? 'À activer' : 'État inconnu'}
        </span>
      </div>

      {configured ? (
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          Le serveur accepte les connexions Google : l’écran de connexion affiche « Continuer avec Google »
          et les élèves entrent sans mot de passe. Leur session reste ouverte 30 jours sur leur appareil.
        </p>
      ) : (
        <>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Le code est prêt (parcours, retour par lien profond sur Android, échange PKCE, relecture de
            l’identité côté serveur). Il manque <span className="font-bold">un identifiant Google Cloud</span>{' '}
            enregistré dans Supabase — une opération qui demande votre compte Google, une seule fois.
          </p>

          <ol className="list-decimal space-y-2 pl-4 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            <li>
              <span className="font-bold">Google Cloud Console</span> → *APIs &amp; Services → OAuth consent
              screen* (type **External**), puis *Credentials → Create credentials → OAuth client ID → Web
              application*. URI de retour autorisée :
              <CopyValue value={callback} label="Copier l’URI" />
            </li>
            <li>
              <span className="font-bold">Supabase → Authentication → Providers → Google</span> : coller
              l’identifiant client et le secret affichés par Google, puis **Enable**.
              <span className="mt-1 flex flex-wrap items-center gap-2">
                <a
                  href="https://supabase.com/dashboard/project/_/auth/providers"
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1 font-bold text-blue-700 underline decoration-dotted dark:text-blue-300"
                >
                  Ouvrir les fournisseurs Supabase
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
                <a
                  href="https://console.cloud.google.com/apis/credentials"
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1 font-bold text-blue-700 underline decoration-dotted dark:text-blue-300"
                >
                  Ouvrir les identifiants Google
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </span>
            </li>
            <li>
              <span className="font-bold">Vérifier ici</span> : le bouton ci-dessous interroge le serveur et
              bascule l’état en « Activée » dès que Google répond. Aucun redéploiement n’est nécessaire.
            </li>
          </ol>

          <p className="rounded-lg bg-slate-100 px-3 py-2 text-[11px] leading-relaxed text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
            Aucun secret n’entre dans l’application : l’identifiant client vit dans Supabase, jamais dans le
            paquet, le dépôt ou une conversation. La ligne de commande équivalente est{' '}
            <code className="font-mono font-bold">npm run google:check</code>.
          </p>
        </>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onRecheck}
          disabled={checking}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-slate-100 dark:text-slate-900"
        >
          {checking ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {checking ? 'Vérification…' : 'Vérifier maintenant'}
        </button>
        {provider?.message && !configured && (
          <span className="text-[11px] text-slate-500 dark:text-slate-400">{provider.message}</span>
        )}
        {configured && (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Prêt pour les élèves
          </span>
        )}
      </div>
    </section>
  );
}
