/**
 * v80.27 — Miroir automatique des comptes vers Turso.
 *
 * Ce module est la brique qui manquait : jusqu'à la v80.26, un compte créé
 * était bien écrit dans Supabase, mais Turso ne recevait un profil que si le
 * Propriétaire ouvrait son panneau et touchait « Copier vers Turso ». Un compte
 * créé par un élève (ou par le Propriétaire depuis un autre écran) pouvait donc
 * rester absent de Turso.
 *
 * Règles tenues ici :
 *  - **idempotent** : le serveur écrit avec `insert … on conflict (kind, id) do
 *    update`, donc rejouer un envoi ne crée aucun doublon (même `id` = même
 *    ligne) ; l'empreinte évite seulement les envois inutiles ;
 *  - **sans jeton, sans écriture** : `/api/data` exige une session Supabase ;
 *    l'appel échoue proprement (`unauthorized`) et l'écriture repart plus tard ;
 *  - **jamais bloquant** : l'inscription appelle le miroir en arrière-plan, le
 *    bouton « Créer mon compte » n'attend pas Turso.
 */
import { UserProfile } from '../types';
import { profileToTursoItem, type TursoItem } from './tursoCore';
import { pushProfilesToTurso } from './tursoData';

/** Taille maximale d'un envoi (le serveur accepte 2000 documents par appel). */
export const TURSO_MIRROR_BATCH = 200;

export interface TursoMirrorResult {
  ok: boolean;
  /** Comptes réellement écrits (ou relus) dans Turso. */
  saved: number;
  failed: number;
  error?: string;
}

/** Un profil n'est envoyable que s'il possède un identifiant et une adresse. */
export function isMirrorableProfile(profile: UserProfile): boolean {
  return Boolean(profile.id && profile.email && profile.email.trim());
}

/**
 * Empreinte du contenu d'un compte tel qu'il est écrit dans Turso.
 * Identique = inutile de renvoyer ; différente = le compte repart.
 */
export function profileTursoSignature(profile: UserProfile, streakDays = 0): string {
  return [
    profile.id,
    profile.name ?? '',
    profile.role ?? 'user',
    profile.plan === 'premium' ? 'premium' : 'gratuit',
    Number.isFinite(streakDays) ? streakDays : 0,
  ].join('|');
}

/** Fiche locale → document Turso (aucune donnée inventée). */
export function profileToTursoAccountItem(profile: UserProfile, streakDays = 0): TursoItem {
  return profileToTursoItem({
    id: profile.id,
    email: profile.email,
    name: profile.name,
    role: profile.role,
    plan: profile.plan,
    streakDays,
    createdAt: profile.createdAt ?? null,
    updatedAt: new Date().toISOString(),
  });
}

export function buildTursoAccountItems(profiles: UserProfile[], streakDays = 0): TursoItem[] {
  return profiles.filter(isMirrorableProfile).map((profile) => profileToTursoAccountItem(profile, streakDays));
}

/**
 * Écrit les comptes donnés dans Turso, par lots.
 * Un seul lot en échec suffit à signaler l'échec : la reprise automatique
 * reprendra l'ensemble (l'écriture étant idempotente, renvoyer ne casse rien).
 */
export async function mirrorProfilesToTurso(
  profiles: UserProfile[],
  options?: { streakDays?: number; batchSize?: number }
): Promise<TursoMirrorResult> {
  const items = buildTursoAccountItems(profiles, options?.streakDays ?? 0);
  if (items.length === 0) return { ok: true, saved: 0, failed: 0 };
  const size = Math.max(1, Math.min(options?.batchSize ?? TURSO_MIRROR_BATCH, TURSO_MIRROR_BATCH));

  let saved = 0;
  for (let index = 0; index < items.length; index += size) {
    const slice = items.slice(index, index + size);
    const result = await pushProfilesToTurso(slice);
    if (!result.ok) {
      return {
        ok: false,
        saved,
        failed: profiles.length - saved,
        error: result.error ?? 'Écriture Turso refusée',
      };
    }
    saved += slice.length;
  }
  return { ok: true, saved, failed: 0 };
}

/** Message affichable (jamais de détail technique brut devant un élève). */
export function describeTursoMirrorError(error?: string): string {
  const raw = (error ?? '').trim();
  if (!raw) return 'Turso ne répond pas pour le moment';
  if (raw === 'unauthorized' || raw === 'session_required') {
    return 'session Cloud requise pour écrire dans Turso';
  }
  if (raw === 'not_available' || raw === 'not_configured') {
    return 'Turso n’est pas encore configuré';
  }
  if (raw === 'timeout' || raw === 'network') return 'réseau indisponible';
  return raw.slice(0, 120);
}
