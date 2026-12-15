/**
 * v80.17 — « Dans l'application, le Cloud ne marche pas » : c'est la **session**.
 *
 * Constat mesuré sur l'application installée : l'écran des comptes répondait
 * « Session absente ou expirée » pour Supabase **et** « connecte-toi au Cloud »
 * pour Turso, en même temps. Les deux routes n'ont pourtant qu'un seul point
 * commun : le **jeton de session Supabase**.
 *
 * Pourquoi le jeton manque dans l'APK, alors que le site fonctionne :
 *   • la connexion peut aboutir sur l'appareil (mot de passe vérifié en local ou
 *     par `login_or_provision`) **sans que GoTrue rende de jeton** — l'ancien
 *     code laissait entrer sans le dire (`failure: 'session-not-opened'`) ;
 *   • la copie hors ligne est servie sur `http://127.0.0.1:<port>` : si le port
 *     change d'un lancement à l'autre, le `localStorage` change d'origine et la
 *     session (comme le reste) disparaît.
 *
 * Ce module ne devine pas : il décrit l'état réel, dit quoi faire, et sait
 * ouvrir la session **depuis l'écran qui en a besoin** — au lieu d'afficher une
 * impasse. Les identifiants saisis à la connexion restent en mémoire vive
 * (jamais sur le disque) pour permettre une réouverture en un geste.
 */
import {
  currentCloudSession,
  establishCloudSession,
  type CloudSessionFailure,
  type CloudSessionResult,
} from './cloudAuth';

export type CloudSessionGateStatus = 'ready' | 'login-required' | 'offline' | 'not-configured';

export interface CloudSessionGateInput {
  /** Une session Cloud (jeton) est-elle réellement ouverte ? */
  hasSession: boolean;
  configured: boolean;
  online: boolean;
  simulatedOffline?: boolean;
}

export interface CloudSessionGate {
  status: CloudSessionGateStatus;
  /** Peut-on ouvrir la session depuis cet écran ? */
  canOpen: boolean;
  label: string;
  hint: string;
}

/** État affiché par l'écran des comptes : jamais « rien à faire ». */
export function cloudSessionGate(input: CloudSessionGateInput): CloudSessionGate {
  if (!input.configured) {
    return {
      status: 'not-configured',
      canOpen: false,
      label: 'Cloud non configuré sur cette installation',
      hint: 'Cette copie de l’application ne contient pas les identifiants Cloud. Ouvre le site officiel (reussite-offline.vercel.app) pour lire les comptes, ou réinstalle l’application.',
    };
  }
  if (input.simulatedOffline) {
    return {
      status: 'offline',
      canOpen: false,
      label: 'Coupure réseau simulée',
      hint: 'Le mode coupure est activé dans l’application : désactive-le (bouton « Reconnecter ») puis rouvre la session.',
    };
  }
  if (!input.online) {
    return {
      status: 'offline',
      canOpen: false,
      label: 'Sans connexion',
      hint: 'Connecte cet appareil à Internet (Wi-Fi ou données mobiles) : la session Cloud s’ouvre ensuite en une fois.',
    };
  }
  if (input.hasSession) {
    return {
      status: 'ready',
      canOpen: false,
      label: 'Session Cloud ouverte',
      hint: 'Le jeton est présent : les comptes Supabase et la base Turso sont lisibles.',
    };
  }
  return {
    status: 'login-required',
    canOpen: true,
    label: 'Session Cloud fermée sur cet appareil',
    hint: 'Ton compte est bien ouvert dans l’application, mais le Cloud ne l’a pas encore reconnu : saisis une seule fois ton e-mail et ton mot de passe pour ouvrir la session. Les comptes Supabase et Turso s’affichent alors normalement.',
  };
}

/** Phrase affichée pour chaque échec d'ouverture de session. */
export const CLOUD_SESSION_FAILURE_LABELS: Record<CloudSessionFailure, string> = {
  'no-client':
    'Cette installation ne contient pas les identifiants Cloud : la session ne peut pas s’ouvrir ici. Ouvre le site officiel pour gérer les comptes.',
  'no-account':
    'Aucun compte Cloud ne correspond à cette adresse. Vérifie l’e-mail saisi (le compte doit déjà exister dans le Cloud).',
  invalid:
    'E-mail ou mot de passe refusé par le Cloud. Utilise exactement le mot de passe qui fonctionne sur le site.',
  'rate-limited':
    'Trop de tentatives en peu de temps : attends une minute, puis réessaie. Rien n’est perdu.',
  'requires-recovery':
    'Ce compte doit d’abord être récupéré : ouvre « Récupérer un compte déjà créé », active le mot de passe Cloud, puis reviens ici.',
  'session-not-opened':
    'Le mot de passe est vérifié par le serveur, mais aucun jeton n’a été rendu. Réessaie une fois ; si cela persiste, déconnecte puis reconnecte le compte depuis l’écran de connexion.',
  error:
    'Le serveur a répondu par une erreur. Vérifie la connexion Internet puis réessaie.',
};

/** Décrit un échec sans jamais afficher « undefined », avec le détail serveur s'il existe. */
export function describeCloudSessionFailure(
  failure?: CloudSessionFailure | null,
  detail?: string | null
): string {
  const base =
    (failure ? CLOUD_SESSION_FAILURE_LABELS[failure] : '') ||
    'La session Cloud n’a pas pu s’ouvrir. Réessaie dans un instant.';
  const extra = (detail ?? '').trim();
  if (!extra) return base;
  return `${base} (détail : ${extra.slice(0, 160)})`;
}

/* ————— identifiants de la connexion en cours (mémoire vive seulement) ————— */

let remembered: { email: string; password: string } | null = null;

/**
 * Mémorise l'e-mail et le mot de passe **en mémoire du processus** au moment où
 * l'élève se connecte. Rien n'est écrit sur le disque : c'est uniquement ce qui
 * permet de rouvrir la session en un geste depuis l'écran des comptes quand
 * GoTrue n'a pas rendu de jeton à la connexion.
 */
export function rememberCloudLogin(email: string, password: string): void {
  const mail = (email ?? '').trim().toLowerCase();
  if (!mail || !mail.includes('@') || !password) return;
  remembered = { email: mail, password };
}

/** Identifiants retenus, sans les consommer. */
export function peekRememberedCloudLogin(): { email: string; password: string } | null {
  return remembered ? { ...remembered } : null;
}

/** Identifiants retenus pour cette adresse, et oubli immédiat après lecture. */
export function takeRememberedCloudLogin(email?: string): { email: string; password: string } | null {
  if (!remembered) return null;
  if (email && remembered.email !== email.trim().toLowerCase()) return null;
  const value = { ...remembered };
  remembered = null;
  return value;
}

/** Déconnexion ou changement de compte : plus aucun identifiant en mémoire. */
export function forgetCloudLogin(): void {
  remembered = null;
}

/** Une session Cloud est-elle réellement ouverte (jeton présent) ? */
export async function hasCloudToken(
  deps: { session?: typeof currentCloudSession } = {}
): Promise<boolean> {
  try {
    const session = await (deps.session ?? currentCloudSession)();
    return Boolean(session?.userId);
  } catch {
    return false;
  }
}

export interface OpenCloudSessionResult {
  ok: boolean;
  failure?: CloudSessionFailure;
  message: string;
  /** Un jeton est réellement utilisable après l'opération. */
  hasToken: boolean;
}

/**
 * Ouvre la session depuis un écran qui en a besoin, puis **vérifie** qu'un jeton
 * est bien là. Une réponse « ok » sans jeton n'est pas un succès : c'est
 * exactement le défaut qui faisait dire « session absente » plus tard.
 */
export async function openCloudSession(
  email: string,
  password: string,
  deps: {
    open?: (email: string, password: string) => Promise<CloudSessionResult>;
    session?: typeof currentCloudSession;
  } = {}
): Promise<OpenCloudSessionResult> {
  const open = deps.open ?? establishCloudSession;
  let result: CloudSessionResult;
  try {
    result = await open(email, password);
  } catch (error) {
    return {
      ok: false,
      failure: 'error',
      message: describeCloudSessionFailure('error', (error as Error)?.message ?? null),
      hasToken: false,
    };
  }

  const token = await hasCloudToken({ session: deps.session });
  if (result.ok && token) {
    // Le jeton est là : les identifiants n'ont plus besoin de rester en mémoire.
    forgetCloudLogin();
    return { ok: true, message: 'Session Cloud ouverte : les comptes et la base Turso sont lisibles.', hasToken: true };
  }
  if (result.ok && !token) {
    return {
      ok: false,
      failure: 'session-not-opened',
      message: describeCloudSessionFailure('session-not-opened', null),
      hasToken: false,
    };
  }
  return {
    ok: false,
    failure: result.failure,
    message: describeCloudSessionFailure(result.failure, result.message ?? null),
    hasToken: token,
  };
}
