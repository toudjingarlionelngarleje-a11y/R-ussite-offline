/**
 * v80.5 — **Couverture des comptes dans le Cloud**.
 *
 * Constat mesuré le 13 décembre 2026 sur le projet Supabase : 9 profils,
 * 9 identités, mais **2 profils sans identité** (une adresse invalide et un
 * compte d’appareil `@hors-ligne…`) et **2 identités sans profil**. Autrement
 * dit : deux comptes ne pouvaient jamais ouvrir de session, et deux comptes qui
 * se connectaient n’avaient aucune fiche à lire.
 *
 * La fonction serveur `ensure_cloud_account_coverage()` (migration
 * `20261122180000_cloud_account_coverage.sql`) répare ces manques de façon
 * idempotente : profil minimal pour toute identité, archive lisible (sans
 * secret) pour toute fiche qui ne peut pas être une identité.
 *
 * Ce module l’appelle **une fois par jour au maximum** depuis une session Cloud,
 * pour que la couverture se maintienne sans intervention : un ancien compte créé
 * sur un téléphone ne peut plus rester seul sur cet appareil.
 */
import { getSupabaseClient } from './supabaseSync';

/** Clé locale : date du dernier contrôle de couverture. */
export const CLOUD_COVERAGE_KEY = 'reussite-offline-cloud-coverage-v1';

/** Un contrôle par jour suffit : la réparation est idempotente et peu coûteuse. */
export const CLOUD_COVERAGE_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** Nom exact de la fonction RPC créée par la migration. */
export const CLOUD_COVERAGE_RPC = 'ensure_cloud_account_coverage';

export interface CloudCoverageResult {
  ok: boolean;
  /** Profils créés pour des identités qui n’en avaient pas. */
  profilesCreated: number;
  /** Archives créées pour des fiches impossibles à connecter. */
  archivesCreated: number;
  /** Vrai si le contrôle a été sauté (déjà fait aujourd’hui, ou hors session). */
  skipped: boolean;
  error?: string;
}

const SKIPPED: CloudCoverageResult = { ok: true, profilesCreated: 0, archivesCreated: 0, skipped: true };

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function pickStorage(explicit?: StorageLike | null): StorageLike | null {
  if (explicit) return explicit;
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    /* stockage refusé : on ne fait rien */
  }
  return null;
}

/** Vrai si le dernier contrôle date de moins de 24 h. */
export function coverageIsFresh(lastRunIso: string | null, now: number = Date.now()): boolean {
  if (!lastRunIso) return false;
  const last = new Date(lastRunIso).getTime();
  if (!Number.isFinite(last)) return false;
  return now - last < CLOUD_COVERAGE_INTERVAL_MS;
}

/**
 * Réclame la réparation de couverture, au plus une fois par jour.
 *
 * Ne lève jamais : une couverture non vérifiée ne doit pas empêcher de travailler.
 */
export async function ensureCloudAccountCoverage(options?: {
  force?: boolean;
  now?: number;
  storage?: StorageLike | null;
}): Promise<CloudCoverageResult> {
  const storage = pickStorage(options?.storage);
  const now = options?.now ?? Date.now();

  if (!options?.force) {
    let last: string | null = null;
    try {
      last = storage?.getItem(CLOUD_COVERAGE_KEY) ?? null;
    } catch {
      last = null;
    }
    if (coverageIsFresh(last, now)) return SKIPPED;
  }

  const sb = getSupabaseClient();
  if (!sb) return { ...SKIPPED, error: 'Cloud non configuré.' };

  try {
    const session = await sb.auth.getSession();
    if (!session?.data?.session?.user?.id) {
      // Sans session, la RPC est refusée : on retentera au prochain démarrage.
      return { ...SKIPPED, error: 'Aucune session Cloud.' };
    }
    const { data, error } = await sb.rpc(CLOUD_COVERAGE_RPC);
    if (error) return { ok: false, profilesCreated: 0, archivesCreated: 0, skipped: false, error: error.message };

    const row = Array.isArray(data) ? data[0] : data;
    const profilesCreated = Number((row as { profils_crees?: unknown } | null)?.profils_crees ?? 0) || 0;
    const archivesCreated = Number((row as { archives_crees?: unknown } | null)?.archives_crees ?? 0) || 0;

    try {
      storage?.setItem(CLOUD_COVERAGE_KEY, new Date(now).toISOString());
    } catch {
      /* rien : le contrôle suivant repartira */
    }

    return { ok: true, profilesCreated, archivesCreated, skipped: false };
  } catch (error) {
    return {
      ok: false,
      profilesCreated: 0,
      archivesCreated: 0,
      skipped: false,
      error: error instanceof Error ? error.message : 'Erreur réseau Cloud.',
    };
  }
}

/** Phrase affichée au propriétaire après une réparation effective, ou `null`. */
export function describeCoverage(result: CloudCoverageResult): string | null {
  if (!result.ok) return null;
  const total = result.profilesCreated + result.archivesCreated;
  if (total === 0) return null;
  const parts: string[] = [];
  if (result.profilesCreated > 0) {
    parts.push(
      `${result.profilesCreated} compte(s) connecté(s) sans fiche : profil créé dans le Cloud`
    );
  }
  if (result.archivesCreated > 0) {
    parts.push(
      `${result.archivesCreated} ancien(s) compte(s) impossible(s) à connecter : fiche archivée dans le Cloud`
    );
  }
  return `Couverture Cloud réparée — ${parts.join(' · ')}.`;
}
