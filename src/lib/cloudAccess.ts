/**
 * v63.0 — Joignabilité du Cloud depuis l’appareil.
 *
 * Jusqu’à la v62.0, l’application installée (APK) refusait **toutes** les
 * requêtes Cloud : un contrôle `isLocalBundle()` (l’APK s’exécute depuis
 * `http://127.0.0.1`) court-circuitait la consultation de Supabase. Résultat :
 * sur le téléphone, un compte créé sur un autre appareil était déclaré
 * « e-mail ou mot de passe incorrect », alors qu’il existait bien dans le
 * Cloud.
 *
 * Ce module remplace ce raisonnement par un état explicite, testable, et
 * affichable à l’utilisateur :
 *   – « ok » : Cloud configuré et réseau disponible → recherche possible ;
 *   – « offline » : pas de réseau (Wi-Fi / données) ;
 *   – « simulated-offline » : mode hors ligne simulé activé dans l’app ;
 *   – « not-configured » : aucun identifiant Supabase dans cette installation.
 *
 * L’origine locale (`127.0.0.1`, `file:`) n’est **plus** un motif de refus :
 * un WebView Android peut parfaitement appeler `https://*.supabase.co`.
 */

export type CloudAccessReason = 'ok' | 'offline' | 'simulated-offline' | 'not-configured';

export interface CloudAccess {
  usable: boolean;
  reason: CloudAccessReason;
  /** Hôte Supabase (sans « https:// »), pour l’afficher dans l’interface. */
  host: string | null;
  label: string;
  hint: string;
}

/** Extrait l’hôte d’une URL Supabase valide, sinon `null`. */
export function supabaseHost(url?: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return null;
    return parsed.hostname;
  } catch {
    return null;
  }
}

export const CLOUD_ACCESS_LABELS: Record<CloudAccessReason, string> = {
  ok: 'Cloud connecté',
  offline: 'Hors ligne',
  'simulated-offline': 'Mode hors ligne simulé',
  'not-configured': 'Cloud non configuré',
};

export const CLOUD_ACCESS_HINTS: Record<CloudAccessReason, string> = {
  ok: 'La recherche d’un compte, la connexion et la sauvegarde passent par le Cloud Supabase.',
  offline:
    'Connecte cet appareil à Internet (Wi-Fi ou données mobiles), puis réessaie : le compte est retrouvé depuis le Cloud.',
  'simulated-offline':
    'Désactive le mode hors ligne simulé (bouton « Reconnecter » dans l’en-tête), puis réessaie.',
  'not-configured':
    'Cette installation ne contient pas les identifiants Cloud : utilise le site officiel ou réinstalle l’application.',
};

/**
 * État de joignabilité du Cloud.
 * `configured` vient de `isSupabaseConfigured`, `online` de l’état réseau réel
 * (sans le simulateur), `simulatedOffline` du simulateur de coupure.
 */
export function readCloudAccess(input: {
  configured: boolean;
  online: boolean;
  simulatedOffline?: boolean;
  supabaseUrl?: string | null;
}): CloudAccess {
  const host = supabaseHost(input.supabaseUrl);
  const reason: CloudAccessReason = !input.configured
    ? 'not-configured'
    : input.simulatedOffline
      ? 'simulated-offline'
      : !input.online
        ? 'offline'
        : 'ok';
  return {
    usable: reason === 'ok',
    reason,
    host,
    label: CLOUD_ACCESS_LABELS[reason],
    hint: CLOUD_ACCESS_HINTS[reason],
  };
}

/** Message lisible quand une opération Cloud doit être refusée. */
export function cloudAccessBlockedMessage(access: CloudAccess, action = 'récupérer ton compte'): string {
  switch (access.reason) {
    case 'offline':
      return `Impossible de ${action} hors ligne : le Cloud a besoin d’Internet. Connecte-toi (Wi-Fi ou données), puis réessaie.`;
    case 'simulated-offline':
      return `Impossible de ${action} : le mode hors ligne simulé est activé. Désactive-le puis réessaie.`;
    case 'not-configured':
      return `Impossible de ${action} : cette installation n’a pas les identifiants Cloud. Ouvre le site officiel (reussite-offline.vercel.app) ou réinstalle l’application.`;
    default:
      return '';
  }
}
