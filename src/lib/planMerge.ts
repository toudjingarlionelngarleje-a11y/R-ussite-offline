/**
 * v80.34 — « Lorsque je l'offre à quelqu'un le plan doit passer de gratuit à
 * premium. »
 *
 * Défaut mesuré : le Propriétaire offrait Premium depuis sa console, le serveur
 * écrivait bien `plan = 'premium'`, mais **l'appareil de l'élève réécrivait
 * `plan = 'gratuit'`** à la synchronisation suivante (le client poussait son
 * profil local complet, plan compris). La fiche revenait donc au plan gratuit
 * quelque temps après l'offre, et l'élève ne voyait jamais son accès s'ouvrir.
 *
 * Règle désormais appliquée ici, en un seul endroit et testable :
 *
 *   • le **Cloud fait foi** dès qu'il a changé après la dernière modification
 *     locale du plan (comparaison sur `updated_at` côté serveur, qui est écrit
 *     par `owner_update_user`, la validation d'un paiement et le passage au
 *     gratuit) ;
 *   • une activation **locale** plus récente que la fiche Cloud est conservée :
 *     un paiement déclaré hors connexion ne se fait pas écraser par une fiche
 *     ancienne ;
 *   • le compte **Propriétaire** reste toujours Premium par identité ;
 *   • rien n'est jamais effacé : on choisit une valeur, on ne supprime aucune
 *     donnée de progression.
 */
import type { UserProfile } from '../types';

export type PlanName = 'gratuit' | 'premium';

/** Champs de plan tels qu'ils existent dans le profil et dans `user_profiles`. */
export interface PlanFields {
  plan: PlanName;
  premiumUntil?: string | null;
  premiumPlan?: string | null;
  premiumSince?: string | null;
}

export interface PlanMergeResult {
  plan: PlanName;
  premiumUntil: string | null;
  premiumPlan: string | null;
  premiumSince: string | null;
  /** D'où vient la valeur retenue : identité Propriétaire, fiche Cloud ou appareil. */
  source: 'owner' | 'cloud' | 'local';
  /** Vrai si le Cloud apporte un changement que l'appareil ne connaissait pas. */
  adoptedFromCloud: boolean;
  /** Horodatage de la fiche Cloud retenue (à mémoriser localement après adoption). */
  stamp: string | null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asPlan(value: unknown): PlanName {
  return text(value) === 'premium' ? 'premium' : 'gratuit';
}

/** Horodatage de la fiche Cloud : `updated_at` d'abord, `created_at` en secours. */
export function cloudPlanStamp(row: Record<string, unknown> | null | undefined): string | null {
  if (!row) return null;
  const updated = text(row.updated_at);
  if (updated) return updated;
  const created = text(row.created_at);
  return created || null;
}

/** Ce que le Cloud annonce pour le plan (sans jamais inventer de valeur). */
export function planFromCloudRow(row: Record<string, unknown> | null | undefined): PlanFields {
  if (!row) return { plan: 'gratuit' };
  return {
    plan: asPlan(row.plan),
    premiumUntil: text(row.premium_until) || null,
    premiumPlan: text(row.premium_plan) || null,
    premiumSince: text(row.premium_since) || null,
  };
}

/** Horodatage de la dernière modification **locale** du plan (facultatif). */
function localStamp(local: PlanFields & { planChangedAt?: string | null }): string | null {
  const changed = text(local.planChangedAt);
  if (changed) return changed;
  const granted = text(local.premiumSince);
  return granted || null;
}

function samePlan(a: PlanFields, b: PlanFields): boolean {
  return (
    a.plan === b.plan &&
    (a.premiumUntil ?? null) === (b.premiumUntil ?? null) &&
    (a.premiumPlan ?? null) === (b.premiumPlan ?? null)
  );
}

/**
 * Choisit le plan à garder. Fonction pure : `buildSafeProfileUpsertRow` décide
 * ainsi **ce qu'il faut envoyer** au Cloud, et l'application ce qu'elle doit
 * **adopter** quand le Cloud a changé.
 */
export function mergePlan(input: {
  local: PlanFields & { planChangedAt?: string | null };
  cloud: Record<string, unknown> | null | undefined;
  isOwner: boolean;
}): PlanMergeResult {
  const local: PlanMergeResult = {
    plan: asPlan(input.local?.plan),
    premiumUntil: input.local?.premiumUntil ?? null,
    premiumPlan: input.local?.premiumPlan ?? null,
    premiumSince: input.local?.premiumSince ?? null,
    source: 'local',
    adoptedFromCloud: false,
    stamp: null,
  };

  if (input.isOwner) {
    return {
      ...local,
      plan: 'premium',
      premiumUntil: null,
      premiumPlan: null,
      source: 'owner',
      adoptedFromCloud: false,
      stamp: cloudPlanStamp(input.cloud),
    };
  }

  const cloud = planFromCloudRow(input.cloud);
  const stamp = cloudPlanStamp(input.cloud);
  const localAt = localStamp(input.local ?? { plan: local.plan });

  // Le Cloud ne dit rien (fiche absente) : on garde l'appareil tel quel.
  if (!input.cloud) {
    return local;
  }

  // Le Cloud a changé **après** la dernière modification locale : il fait foi.
  const cloudIsNewer = Boolean(stamp) && (!localAt || stamp! > localAt);
  if (cloudIsNewer) {
    return {
      ...local,
      ...cloud,
      source: 'cloud',
      adoptedFromCloud: !samePlan(local, cloud),
      stamp,
    };
  }

  // Sinon la valeur locale est conservée (paiement déclaré hors connexion, etc.).
  return { ...local, stamp };
}

/** Phrase affichée à l'élève quand son accès change depuis le Cloud. */
export function planChangeAnnouncement(
  previous: PlanName,
  next: PlanName,
  premiumUntil?: string | null
): { text: string; tone: 'success' | 'info' } | null {
  if (previous === next) return null;
  if (next === 'premium') {
    const until = text(premiumUntil);
    const when = until ? ` Jusqu’au ${new Date(until).toLocaleDateString('fr-FR')}.` : '';
    return {
      text: `Ton accès Réussite Plus vient d’être activé.${when} Tous les contenus de la Terminale au Master sont ouverts.`,
      tone: 'success',
    };
  }
  return {
    text: 'Ton accès Réussite Plus est terminé : le plan gratuit reste complet pour le collège, la seconde et la première.',
    tone: 'info',
  };
}

/** Champs de profil à réécrire quand l'appareil adopte le plan du Cloud. */
export function applyAdoptedPlan(
  profile: UserProfile,
  merged: PlanMergeResult
): UserProfile {
  return {
    ...profile,
    plan: merged.plan,
    premiumUntil: merged.premiumUntil ?? undefined,
    premiumPlan: (merged.premiumPlan as UserProfile['premiumPlan']) ?? undefined,
    premiumSince: merged.premiumSince ?? undefined,
    planChangedAt: merged.stamp ?? profile.planChangedAt,
  };
}
