/**
 * v67.0 — Connexion avec un compte Google.
 *
 * Le parcours est le même partout, mais l’aller-retour diffère :
 *
 *  • **Navigateur / PWA** : Supabase ouvre la page Google, puis revient sur
 *    `https://…/?auth=google&code=…` (origine autorisée dans Supabase).
 *  • **APK Android** : le WebView **ne peut pas** afficher la page Google
 *    (Google refuse les WebView intégrés). Le lien est donc ouvert dans le
 *    **navigateur du téléphone** par le pont natif, et le retour se fait par le
 *    lien profond `reussiteoffline://auth-callback?code=…`, que `MainActivity`
 *    transmet de nouveau au WebView.
 *
 * Dans les deux cas, seul le `code` PKCE transite : l’échange du code contre une
 * session se fait dans l’application (`exchangeCodeForSession`), puis l’identité
 * est **relue côté serveur** (`/auth/v1/user`) avant de toucher au moindre
 * profil local. Aucun jeton n’est accepté sans cette relecture.
 */
import type { User } from '@supabase/supabase-js';
import {
  getSupabaseClient,
  getSupabaseRequestBase,
  getSupabaseUrl,
  isSupabaseConfigured,
} from './supabaseSync';

/** Schéma du lien profond de retour (déclaré dans le manifeste Android). */
export const GOOGLE_CALLBACK_SCHEME = 'reussiteoffline';
export const GOOGLE_CALLBACK_HOST = 'auth-callback';
export const GOOGLE_CALLBACK_URL = `${GOOGLE_CALLBACK_SCHEME}://${GOOGLE_CALLBACK_HOST}`;
/** Chemin de retour sur le web (ajouté à `uri_allow_list` dans Supabase). */
export const GOOGLE_WEB_CALLBACK_PATH = '/?auth=google';
/** Clé de la préférence « Rester connecté sur cet appareil ». */
export const KEEP_SIGNED_IN_KEY = 'reussite.keepSignedIn';
/** Durée maximale d’une session locale restaurée sans mot de passe (30 jours). */
export const LOCAL_SESSION_MAX_DAYS = 30;

export interface GoogleIdentity {
  email: string;
  name: string;
  picture: string | null;
  /** Identifiant Google stable du compte (`sub`). */
  sub: string;
  emailVerified: boolean;
  provider: 'google';
}

export interface AuthCallbackPayload {
  code: string | null;
  error: string | null;
  errorDescription: string | null;
  state: string | null;
  accessToken: string | null;
  refreshToken: string | null;
}

export interface GoogleProviderStatus {
  /** Vrai si Supabase accepte déjà la connexion Google. */
  configured: boolean;
  /** Vrai si la question a pu être posée au serveur. */
  checked: boolean;
  /** Origine ou env ayant permis de conclure. */
  source: 'env' | 'settings' | 'none';
  message?: string;
}

interface AuthBridge {
  openAuthUrl?: (url: string) => boolean | string;
  isNativeApp?: () => boolean | string;
}

function authBridge(): AuthBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { ReussiteNative?: AuthBridge }).ReussiteNative;
  return bridge ?? null;
}

/** Vrai dans l’APK Android (pont natif présent). */
export function isNativeAuthBridgeAvailable(): boolean {
  const bridge = authBridge();
  if (!bridge) return false;
  if (typeof bridge.openAuthUrl === 'function') return true;
  try {
    const flag = bridge.isNativeApp?.();
    return flag === true || flag === 'true';
  } catch {
    return false;
  }
}

/** Origine publique autorisée à recevoir le retour Google. */
export function buildWebCallbackUrl(origin: string): string {
  const base = (origin ?? '').replace(/\/+$/, '');
  return `${base}${GOOGLE_WEB_CALLBACK_PATH}`;
}

/** Hôtes autorisés à porter le retour Google sur le web. */
export function isTrustedWebHost(host: string): boolean {
  const h = (host ?? '').toLowerCase();
  return (
    h === 'reussite-offline.vercel.app' ||
    h.endsWith('.vercel.app') ||
    h === 'localhost' ||
    h === '127.0.0.1'
  );
}

/** Vrai si l’URL est le lien profond de retour Google. */
export function isGoogleCallbackUrl(url: string): boolean {
  const parsed = parseAuthCallback(url);
  return Boolean(parsed && (parsed.code || parsed.error));
}

/**
 * Lit un retour OAuth (lien profond ou URL du site) **sans jamais faire
 * confiance au contenu** : schéma/hôte contrôlés, paramètres whitelistés.
 */
export function parseAuthCallback(rawUrl: string): AuthCallbackPayload | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  const isNative = parsed.protocol === `${GOOGLE_CALLBACK_SCHEME}:` && parsed.hostname === GOOGLE_CALLBACK_HOST;
  const isWeb = parsed.protocol === 'https:' && isTrustedWebHost(parsed.hostname) && parsed.searchParams.get('auth') === 'google';
  if (!isNative && !isWeb) return null;

  // Les jetons peuvent arriver dans le fragment (implicit flow) : on le lit aussi.
  const hash = new URLSearchParams(parsed.hash.replace(/^#/, ''));
  const pick = (key: string) => parsed.searchParams.get(key) ?? hash.get(key) ?? null;
  const code = pick('code');
  const error = pick('error');
  const accessToken = pick('access_token');
  const refreshToken = pick('refresh_token');
  if (!code && !error && !accessToken) return null;
  return {
    code,
    error,
    errorDescription: pick('error_description'),
    state: pick('state'),
    accessToken,
    refreshToken,
  };
}

/** Traduit les erreurs OAuth en une phrase utile pour l’élève. */
export function describeAuthError(error: string | null, description: string | null): string {
  const reason = `${error ?? ''} ${description ?? ''}`.toLowerCase();
  if (reason.includes('access_denied') || reason.includes('cancel')) {
    return 'Connexion Google annulée. Tu peux réessayer quand tu veux, ou te connecter avec ton e-mail.';
  }
  if (reason.includes('redirect_uri_mismatch')) {
    return 'Le retour Google n’est pas autorisé pour cette adresse. Préviens le Propriétaire (adresse de retour à ajouter).';
  }
  if (reason.includes('provider is not enabled') || reason.includes('unsupported provider')) {
    return 'La connexion Google n’est pas encore activée sur ce serveur. Utilise ton e-mail en attendant.';
  }
  if (reason.includes('code verifier') || reason.includes('code_verifier') || reason.includes('flow state')) {
    return 'La connexion a été terminée sur un autre appareil ou après une réouverture de l’application. Relance « Continuer avec Google » depuis cet écran.';
  }
  if (reason.includes('rate limit') || reason.includes('too many')) {
    return 'Trop de tentatives en peu de temps. Attends une minute puis réessaie.';
  }
  return 'La connexion Google a échoué. Vérifie ta connexion Internet puis réessaie.';
}

/** Identité extraite d’un utilisateur Supabase, ou `null` si ce n’est pas Google. */
export function googleIdentityFromUser(user: unknown): GoogleIdentity | null {
  const u = user as Partial<User> | null | undefined;
  if (!u || typeof u !== 'object') return null;
  const providers = [
    ...(Array.isArray(u.app_metadata?.providers) ? u.app_metadata.providers : []),
    u.app_metadata?.provider,
  ].filter((p): p is string => typeof p === 'string');
  if (!providers.includes('google')) return null;
  const email = typeof u.email === 'string' ? u.email.trim().toLowerCase() : '';
  if (!email.includes('@')) return null;
  const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
  const rawName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    email.split('@')[0];
  const sub =
    (typeof meta.sub === 'string' && meta.sub) ||
    (typeof (u as { identities?: { id?: string }[] }).identities?.[0]?.id === 'string'
      ? (u as { identities: { id: string }[] }).identities[0].id
      : '') ||
    email;
  return {
    email,
    name: String(rawName).slice(0, 80) || email.split('@')[0],
    picture: typeof meta.avatar_url === 'string' ? meta.avatar_url : typeof meta.picture === 'string' ? meta.picture : null,
    sub: String(sub),
    emailVerified: Boolean(u.email_confirmed_at || u.confirmed_at),
    provider: 'google',
  };
}

/** Client ID éventuellement fourni au build (facultatif : Supabase suffit). */
export function googleEnvClientId(): string | null {
  const raw = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '';
  const trimmed = raw.trim();
  return trimmed.endsWith('.apps.googleusercontent.com') ? trimmed : null;
}

/**
 * Demande au serveur d’authentification si Google est déjà branché
 * (`/auth/v1/settings` → `external.google`). Aucune supposition : si le réseau
 * ne répond pas, on répond « non vérifié » et l’interface reste explicite.
 */
export async function fetchGoogleProviderStatus(options?: {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<GoogleProviderStatus> {
  if (googleEnvClientId()) {
    return { configured: true, checked: true, source: 'env' };
  }
  if (!isSupabaseConfigured) {
    return { configured: false, checked: true, source: 'none', message: 'Cloud non configuré dans cette installation.' };
  }
  // v76.0 — passe par le proxy filtrant (quota + WAF) quand il est disponible.
  const url = getSupabaseRequestBase();
  const fetchImpl = options?.fetchImpl ?? (typeof fetch === 'function' ? fetch : undefined);
  if (!url || !fetchImpl) {
    return { configured: false, checked: false, source: 'none', message: 'Vérification impossible sans connexion.' };
  }
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), options?.timeoutMs ?? 6000) : null;
  try {
    const res = await fetchImpl(`${url.replace(/\/+$/, '')}/auth/v1/settings`, {
      method: 'GET',
      headers: {
        apikey: (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '',
      },
      signal: controller?.signal,
    });
    if (!res.ok) {
      return { configured: false, checked: false, source: 'none', message: `Serveur d’authentification : ${res.status}.` };
    }
    const payload = (await res.json()) as { external?: { google?: boolean } };
    const configured = payload?.external?.google === true;
    return {
      configured,
      checked: true,
      source: 'settings',
      message: configured ? undefined : 'Le Propriétaire doit activer Google sur le serveur (voir le guide).',
    };
  } catch {
    return { configured: false, checked: false, source: 'none', message: 'Vérification impossible (réseau).' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}


/**
 * v79.3 — L’URL d’autorisation doit rester sur le domaine du projet Supabase.
 *
 * La navigation OAuth n’envoie **aucune en-tête `apikey`** (c’est une simple
 * redirection du navigateur, construite par `signInWithOAuth`). Le proxy
 * filtrant exige cette clé : il répondait donc `401 WAF-APIKEY` — une page JSON
 * — avant même d’atteindre Google. On ramène l’URL sur le domaine direct du
 * projet ; l’échange du code PKCE, lui, continue de passer par le proxy.
 */
export function directAuthorizeUrl(authorizeUrl: string): string {
  const direct = getSupabaseUrl();
  if (!direct) return authorizeUrl;
  // On repart du chemin d’authentification : que l’URL vienne du proxy, d’un
  // aperçu Vercel ou du domaine direct, elle devient toujours
  // `https://<projet>.supabase.co/auth/v1/authorize?…`.
  const at = authorizeUrl.indexOf('/auth/v1/');
  if (at === -1) return authorizeUrl;
  return `${direct.replace(/\/+$/, '')}${authorizeUrl.slice(at)}`;
}

/** Vrai sur un téléphone ou une tablette : `window.open` y est souvent bloqué. */
export function prefersFullPageNavigation(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const narrow = typeof window.innerWidth === 'number' && window.innerWidth <= 820;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  return mobileUa || coarse || narrow;
}

/** Adresse de retour attendue côté Google (celle de Supabase, jamais la nôtre). */
export function googleProviderCallbackUrl(): string | null {
  const direct = getSupabaseUrl();
  return direct ? `${direct.replace(/\/+$/, '')}/auth/v1/callback` : null;
}

async function openExternal(url: string): Promise<boolean> {
  const bridge = authBridge();
  if (bridge?.openAuthUrl) {
    try {
      const res = bridge.openAuthUrl(url);
      return res === true || res === 'true';
    } catch {
      return false;
    }
  }
  if (typeof window === 'undefined') return false;
  if (prefersFullPageNavigation()) {
    window.location.assign(url);
    return true;
  }
  const opened = window.open(url, '_blank', 'noopener,noreferrer');
  if (!opened) {
    window.location.assign(url);
  }
  return true;
}

export interface StartGoogleResult {
  ok: boolean;
  /** Vrai quand le navigateur a été ouvert : la réponse arrive par le lien profond. */
  awaitingBrowser?: boolean;
  url?: string;
  error?: string;
}

/**
 * Démarre la connexion Google. Sur mobile, on rend la main immédiatement :
 * l’élève termine dans son navigateur, puis revient par le lien profond.
 */
export async function startGoogleOAuth(options?: { origin?: string }): Promise<StartGoogleResult> {
  if (!isSupabaseConfigured) {
    return { ok: false, error: 'Le Cloud n’est pas configuré dans cette installation : impossible de passer par Google.' };
  }
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Connexion Google indisponible : Cloud non configuré.' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, error: 'Une connexion Internet est nécessaire pour la connexion Google.' };
  }
  const native = isNativeAuthBridgeAvailable();
  const origin = options?.origin ?? (typeof window !== 'undefined' ? window.location?.origin ?? '' : '');
  const redirectTo = native ? GOOGLE_CALLBACK_URL : buildWebCallbackUrl(origin);

  // v79.3 — On vérifie le fournisseur **avant** d’ouvrir quoi que ce soit :
  // sans cela, l’élève atterrissait sur une page JSON « provider is not enabled ».
  const status = await fetchGoogleProviderStatus({ timeoutMs: 4000 });
  if (status.checked && !status.configured) {
    return {
      ok: false,
      error:
        'La connexion Google n’est pas encore activée sur le serveur : le Propriétaire doit créer un identifiant Google Cloud et l’enregistrer dans Supabase. Tu peux créer ton compte avec ton e-mail dès maintenant.',
    };
  }

  try {
    const { data, error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        scopes: 'email profile',
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) {
      return { ok: false, error: describeAuthError(error.message, null) };
    }
    const raw = typeof data?.url === 'string' ? data.url : '';
    if (!raw.startsWith('https://')) {
      return { ok: false, error: 'Adresse Google introuvable. Réessaie dans un instant.' };
    }
    const url = directAuthorizeUrl(raw);
    const opened = await openExternal(url);
    if (!opened) {
      return { ok: false, error: 'Aucun navigateur n’a pu être ouvert. Réessaie ou utilise ton e-mail.' };
    }
    return { ok: true, awaitingBrowser: true, url };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? describeAuthError(err.message, null) : 'Connexion Google impossible.',
    };
  }
}

export interface CompleteGoogleResult {
  ok: boolean;
  identity?: GoogleIdentity;
  error?: string;
}

/**
 * Termine la connexion : échange le code PKCE, puis **relit l’utilisateur auprès
 * du serveur** avant de renvoyer la moindre identité.
 */
export async function completeGoogleOAuth(
  callbackUrl: string,
  options?: { supabase?: ReturnType<typeof getSupabaseClient> }
): Promise<CompleteGoogleResult> {
  const payload = parseAuthCallback(callbackUrl);
  if (!payload) {
    return { ok: false, error: 'Retour Google illisible. Relance la connexion depuis l’écran de connexion.' };
  }
  if (payload.error) {
    return { ok: false, error: describeAuthError(payload.error, payload.errorDescription) };
  }
  const sb = options?.supabase ?? getSupabaseClient();
  if (!sb) return { ok: false, error: 'Cloud non configuré : impossible de terminer la connexion Google.' };
  try {
    if (payload.code) {
      const { error } = await sb.auth.exchangeCodeForSession(payload.code);
      if (error) return { ok: false, error: describeAuthError(error.message, null) };
    } else if (payload.accessToken && payload.refreshToken) {
      const { error } = await sb.auth.setSession({
        access_token: payload.accessToken,
        refresh_token: payload.refreshToken,
      });
      if (error) return { ok: false, error: describeAuthError(error.message, null) };
    } else {
      return { ok: false, error: 'Retour Google incomplet. Réessaie la connexion.' };
    }

    const { data, error } = await sb.auth.getUser();
    if (error || !data?.user) {
      return { ok: false, error: 'Impossible de vérifier ton compte Google. Réessaie.' };
    }
    const identity = googleIdentityFromUser(data.user);
    if (!identity) {
      return { ok: false, error: 'Ce compte n’est pas un compte Google. Utilise ton e-mail et ton mot de passe.' };
    }
    return { ok: true, identity };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? describeAuthError(err.message, null) : 'Connexion Google interrompue.',
    };
  }
}

/** Ferme la session Supabase (déconnexion complète). */
export async function signOutGoogleSession(): Promise<void> {
  const sb = getSupabaseClient();
  try {
    await sb?.auth.signOut();
  } catch {
    /* hors ligne : la session locale est déjà effacée par l’appelant */
  }
}

/** Vrai si la session Google Supabase est encore valide (jeton rafraîchi au besoin). */
export async function hasLiveGoogleSession(): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb) return false;
  try {
    const { data } = await sb.auth.getSession();
    if (!data?.session) return false;
    const outer = await sb.auth.getUser();
    return Boolean(outer.data?.user);
  } catch {
    return false;
  }
}

/**
 * Délai de verrouillage appliqué : 0 (jamais) quand « Rester connecté » est
 * actif, sinon la valeur de sécurité configurée.
 */
export function effectiveAutoLockMinutes(keepSignedIn: boolean | undefined, configuredMinutes: number): number {
  if (keepSignedIn !== false) return 0;
  return Math.max(0, configuredMinutes);
}

/** Clé de préférence persistée (hors état principal, disponible dès le boot). */
export function readKeepSignedInPreference(storage?: Storage | null): boolean | null {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    const raw = store?.getItem(KEEP_SIGNED_IN_KEY);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return null;
  } catch {
    return null;
  }
}

export function writeKeepSignedInPreference(value: boolean, storage?: Storage | null): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    store?.setItem(KEEP_SIGNED_IN_KEY, value ? 'true' : 'false');
  } catch {
    /* stockage indisponible : la préférence reste dans l’état */
  }
}

/** Vrai si ce profil ne peut être ouvert que par Google. */
export function isGoogleAccountProfile(profile: { authProvider?: string } | null | undefined): boolean {
  return profile?.authProvider === 'google';
}

/** Marqueur de mot de passe non utilisable pour un compte Google. */
export function googlePasswordMarker(sub: string): string {
  return `google-oauth:${String(sub || 'unknown').slice(0, 64)}`;
}
