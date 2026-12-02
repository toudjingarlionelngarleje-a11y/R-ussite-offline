/**
 * v54.0 — Accès hors ligne à l’application installée (APK Android / PWA).
 *
 * L’application peut être ouverte **sans aucune connexion Internet**, y compris
 * au tout premier lancement sur un téléphone :
 *  • l’**APK** embarque la totalité du site dans `assets/www` et s’ouvre sur la
 *    copie locale (`file:///android_asset/www/index.html`) ;
 *  • la **PWA installée** démarre depuis le cache du Service Worker ;
 *  • un **compte local hors ligne** peut être créé en un geste (prénom +
 *    catégorie) : aucune adresse e-mail, aucun mot de passe, aucun appel réseau.
 *    Les progrès restent sur l’appareil et le compte n’est jamais envoyé au
 *    Cloud (il pourra être relié plus tard en créant un vrai compte).
 *
 * Aucune donnée n’est inventée ni transmise : ce module ne fait que décrire
 * l’environnement d’exécution et l’identité des comptes locaux.
 */

/** Domaine fictif (non routable) des comptes créés sans Internet. */
export const OFFLINE_ACCOUNT_EMAIL_DOMAIN = 'hors-ligne.reussite.local';

/** Marqueur stocké à la place du hachage : ces comptes n’ont pas de mot de passe. */
export const OFFLINE_ACCOUNT_PASSWORD_MARKER = 'compte-local-hors-ligne-v54';

/** Vrai lorsque l’application tourne depuis les fichiers embarqués de l’APK. */
export function isLocalBundle(): boolean {
  try {
    return typeof window !== 'undefined' && window.location?.protocol === 'file:';
  } catch {
    return false;
  }
}

/** Adresse interne unique d’un compte local (jamais envoyée au Cloud). */
export function buildOfflineAccountEmail(profileId: string): string {
  const safeId = (profileId || 'profil').replace(/[^a-z0-9-]/gi, '').slice(-24);
  return `local-${safeId}@${OFFLINE_ACCOUNT_EMAIL_DOMAIN}`;
}

/** Reconnaît un compte local hors ligne, même si le drapeau a été perdu. */
export function isOfflineAccountEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase().endsWith(`@${OFFLINE_ACCOUNT_EMAIL_DOMAIN}`));
}

/** Vrai si le profil est un compte local hors ligne (drapeau ou adresse interne). */
export function isOfflineAccount(profile?: { offlineOnly?: boolean; email?: string | null } | null): boolean {
  if (!profile) return false;
  return Boolean(profile.offlineOnly) || isOfflineAccountEmail(profile.email);
}

/** Libellé d’environnement affiché dans l’interface. */
export function runtimeLabel(): string {
  if (isLocalBundle()) return 'Application installée — 100 % hors ligne';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'Mode hors ligne';
  return 'Site web & application hors ligne';
}
