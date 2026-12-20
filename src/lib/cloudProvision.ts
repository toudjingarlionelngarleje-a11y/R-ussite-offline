/**
 * v80.29 — Écrire dans Supabase une fiche de compte créée **hors ligne**,
 * même des jours plus tard, sans redemander le mot de passe.
 *
 * Pourquoi c'était impossible avant : `user_profiles` refuse toute insertion
 * sans session (`with check (owner_uid = auth.uid())`), et un compte créé hors
 * connexion n'a ni session ni identité Cloud. La v80.28 rejouait la chaîne
 * complète tant que l'application restait ouverte — mot de passe en mémoire
 * vive —, donc plus rien ne partait si le téléphone avait été fermé.
 *
 * Ce qui rend la chose possible : **le mot de passe n'est pas nécessaire**.
 * L'application garde déjà l'empreinte PBKDF2 de l'élève
 * (`pbkdf2$<itérations>$<sel>$<hash>`), et la base sait la vérifier. La
 * fonction serveur `provision_local_profile` écrit donc la fiche à partir de
 * cette empreinte, en insertion seule, privilèges forcés et propriétaire
 * laissé NULL. L'identité Cloud, elle, se crée au premier mot de passe vérifié
 * par `login_or_provision` (déjà ouverte à `anon`), qui rattache ensuite la
 * fiche avec `claim_account_rows`.
 */
import { UserProfile } from '../types';
import { isOfflineAccountEmail } from './offlineAccess';
import { getSupabaseClient } from './supabaseSync';

export type ProvisionState =
  | 'created'
  | 'exists'
  | 'identity_exists'
  | 'retry'
  | 'rejected'
  | 'unavailable';

export interface ProvisionResult {
  ok: boolean;
  state: ProvisionState;
  /** Identifiant de la fiche côté Cloud, quand il est connu. */
  id?: string;
  error?: string;
}

/** Format exact accepté par `public.verify_pbkdf2` côté base. */
export function isPbkdf2Hash(value: string | undefined | null): boolean {
  const raw = (value ?? '').trim();
  if (!raw.startsWith('pbkdf2$')) return false;
  return raw.split('$').length === 4;
}

/**
 * Un compte n'est provisionnable que s'il a une adresse réelle (les comptes
 * d'appareil `@hors-ligne…` n'en ont pas) et une empreinte PBKDF2 exploitable.
 */
export function isProvisionableProfile(profile: UserProfile): boolean {
  const email = (profile.email ?? '').trim();
  if (!email.includes('@')) return false;
  // Les anciens comptes d'appareil (`@hors-ligne…`) n'ont pas d'adresse réelle :
  // les enregistrer au Cloud créerait une fiche inutilisable.
  if (isOfflineAccountEmail(email)) return false;
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return false;
  return isPbkdf2Hash(profile.passwordHash);
}

/**
 * Charge utile envoyée au serveur — liste blanche stricte.
 * Rôle, plan, privilèges et propriétaire ne sont **jamais** transmis : le
 * serveur les force (`user` / `gratuit` / null), donc rien de ce que contient
 * l'appareil ne peut élever un compte.
 */
export function buildProvisionPayload(profile: UserProfile): Record<string, unknown> {
  return {
    id: profile.id,
    name: profile.name,
    category: profile.category,
    country: profile.country,
    study_level: profile.studyLevel,
    exam_id: profile.examId,
    current_level: profile.currentLevel,
    daily_minutes: profile.dailyMinutes,
    target_score: profile.targetScore,
    selected_subject_ids: Array.isArray(profile.selectedSubjectIds) ? profile.selectedSubjectIds.slice(0, 40) : [],
    rest_days: Array.isArray(profile.restDays) ? profile.restDays.slice(0, 7) : [],
  };
}

function normalizeEmail(email: string): string {
  return (email ?? '').trim().toLowerCase();
}

/**
 * Écrit la fiche d'un compte créé hors ligne.
 *
 * - `created` : la fiche vient d'être écrite ;
 * - `exists` : une fiche existe déjà pour cette adresse (autre appareil) : rien
 *   à faire, ce n'est pas une erreur ;
 * - `identity_exists` : une identité Cloud existe déjà (l'élève peut se
 *   connecter) : la fiche suivra à la connexion ;
 * - `retry` : réseau, limitation de débit ou fonction absente → nouvel essai ;
 * - `rejected` : adresse ou empreinte refusée → inutile d'insister.
 */
export async function provisionLocalProfile(profile: UserProfile): Promise<ProvisionResult> {
  if (!isProvisionableProfile(profile)) {
    return { ok: false, state: 'rejected', error: 'profil non provisionnable' };
  }
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, state: 'unavailable', error: 'supabase non configuré' };

  try {
    const { data, error } = await sb.rpc('provision_local_profile', {
      p_email: normalizeEmail(profile.email),
      p_password_hash: profile.passwordHash.trim(),
      p_profile: buildProvisionPayload(profile),
    });
    if (error) {
      const message = error.message ?? '';
      // Fonction absente (migration pas encore appliquée) : on réessaiera.
      if (/could not find the function|does not exist|schema cache/i.test(message)) {
        return { ok: false, state: 'retry', error: 'fonction absente' };
      }
      return { ok: false, state: 'retry', error: message };
    }
    const payload = (data ?? {}) as Record<string, unknown>;
    if (payload.ok === true) {
      return { ok: true, state: 'created', id: typeof payload.id === 'string' ? payload.id : undefined };
    }
    const reason = String(payload.error ?? 'inconnue');
    if (reason === 'profile_exists') return { ok: true, state: 'exists' };
    if (reason === 'identity_exists') return { ok: true, state: 'identity_exists' };
    if (reason === 'rate_limited') return { ok: false, state: 'retry', error: reason };
    if (reason === 'invalid_email' || reason === 'invalid_hash' || reason === 'payload_too_large') {
      return { ok: false, state: 'rejected', error: reason };
    }
    return { ok: false, state: 'retry', error: reason };
  } catch (err) {
    return {
      ok: false,
      state: 'retry',
      error: err instanceof Error ? err.message : 'réseau indisponible',
    };
  }
}

/** Phrase affichable — jamais de détail technique devant un élève. */
export function describeProvisionError(error?: string): string {
  const raw = (error ?? '').trim();
  if (!raw) return 'Supabase ne répond pas pour le moment';
  if (raw === 'rate_limited') return 'trop d’essais, nouvelle tentative plus tard';
  if (raw === 'invalid_email') return 'adresse e-mail refusée';
  if (raw === 'invalid_hash') return 'empreinte du mot de passe refusée';
  if (raw === 'payload_too_large') return 'données du compte trop volumineuses';
  if (raw === 'fonction absente') return 'mise à jour du serveur en attente';
  return raw.slice(0, 120);
}
