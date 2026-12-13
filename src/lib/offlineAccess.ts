/**
 * v55.0 — Environnement d’exécution de l’application installée (APK / PWA).
 *
 * L’APK embarque l’intégralité du site et l’ouvre **sans connexion** ; la PWA
 * démarre depuis son cache. La connexion se fait avec un **vrai compte**
 * (e-mail + mot de passe) déjà utilisé sur l’appareil : aucun compte local
 * « prénom seul » n’est proposé.
 *
 * Le domaine `@hors-ligne.reussite.local` n’est conservé que pour reconnaître
 * et neutraliser les rares profils locaux créés par la version v54.0 : ils ne
 * sont jamais envoyés au Cloud.
 */

/** Domaine interne (legacy v54.0) des comptes créés sans Internet. */
export const OFFLINE_ACCOUNT_EMAIL_DOMAIN = 'hors-ligne.reussite.local';

/** Vrai lorsque l’application tourne depuis les fichiers embarqués de l’APK. */
export function isLocalBundle(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    const { protocol, hostname } = window.location;
    return (
      protocol === 'file:' ||
      hostname === '127.0.0.1' ||
      hostname === 'appassets.androidplatform.net'
    );
  } catch {
    return false;
  }
}

/**
 * v80.2 — Vrai quand l’application tourne **déjà installée** : APK (copie servie
 * par le serveur local `127.0.0.1`, ou `appassets.androidplatform.net`) ou PWA
 * lancée en mode autonome.
 *
 * Pourquoi ce test existe : dans l’APK, `display-mode: standalone` n’existe pas
 * (WebView ordinaire), donc `isStandaloneMode()` répondait « non installée ».
 * Résultat visible dans l’application installée : une bannière « Installer
 * l’application » et un bouton « Télécharger l’APK » qui, servis par le serveur
 * local, renvoyaient `index.html` — « Le serveur a renvoyé une page HTML au lieu
 * de l’APK ». Une impasse, dans l’application elle-même.
 */
export function isInstalledApp(): boolean {
  if (isLocalBundle()) return true;
  try {
    if (typeof window === 'undefined') return false;
    const nav = window.navigator as Navigator & { standalone?: boolean };
    if (nav?.standalone === true) return true;
    return typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
  } catch {
    return false;
  }
}

/** Reconnaît l’adresse interne d’un ancien compte local. */
export function isOfflineAccountEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase().endsWith(`@${OFFLINE_ACCOUNT_EMAIL_DOMAIN}`));
}

/** Vrai si le profil est un ancien compte local (drapeau ou adresse interne). */
export function isOfflineAccount(profile?: { offlineOnly?: boolean; email?: string | null } | null): boolean {
  if (!profile) return false;
  return Boolean(profile.offlineOnly) || isOfflineAccountEmail(profile.email);
}
