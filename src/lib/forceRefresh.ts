/**
 * v80.7 — « Cet ordinateur affiche encore l’ancienne application. »
 *
 * Défaut mesuré : l’application installée dans un navigateur (service worker
 * `secure-v1xx-y`) reste maître de la page tant qu’elle n’est pas rechargée. Un
 * onglet laissé ouvert plusieurs jours continue d’exécuter l’ancien code — donc
 * d’afficher l’ancien verrouillage — alors que le serveur, lui, accepte le mot
 * de passe (deux authentifications réussies le 13 décembre 2026, écran bloqué).
 *
 * `forceAppRefresh` ne touche **jamais** aux données de l’élève : il n’efface ni
 * `localStorage` ni IndexedDB. Il désinscrit le service worker, supprime les
 * caches de fichiers de l’application, puis recharge la page : le navigateur
 * repart du serveur et prend la version publiée.
 */
export async function forceAppRefresh(): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
    }
  } catch {
    /* le rechargement reste possible même si la désinscription échoue */
  }

  try {
    if (typeof caches !== 'undefined') {
      const keys = await caches.keys();
      // Seuls les caches de fichiers sont supprimés ; aucune donnée d’élève n’y
      // est stockée (la progression vit dans localStorage et dans le Cloud).
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
  } catch {
    /* navigateur sans Cache API : rien à nettoyer */
  }

  if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
    window.location.reload();
  }
}
