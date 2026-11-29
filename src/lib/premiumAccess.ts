import { ClassLevelId, OwnerGlobalSettings, UserProfile } from '../types';

/**
 * v42.0 — Réussite Plus : tout ce qui s’apprend de la Terminale au Master.
 *
 * Règle produit validée :
 *  - une matière dont **tous** les niveaux vont de la Terminale au Master est
 *    entièrement Premium (87 matières, 19 900 chapitres) ;
 *  - dans les autres matières, seuls les chapitres de niveau Terminale → Master
 *    sont Premium (les niveaux collège, seconde et première restent gratuits).
 */
export const PREMIUM_CLASS_LEVELS: ClassLevelId[] = [
  'terminale',
  'terminale-s',
  'terminale-l',
  'l1',
  'l2',
  'l3',
  'master',
];

export const PREMIUM_LEVEL_RANGE_LABEL = 'Terminale → Master';
export const PREMIUM_BADGE_LABEL = 'Premium';
export const PREMIUM_LOCK_MESSAGE =
  'Contenu Réussite Plus : les chapitres de la Terminale au Master sont réservés aux comptes Premium.';

export function isPremiumClassLevel(level?: ClassLevelId | null): boolean {
  return Boolean(level && PREMIUM_CLASS_LEVELS.includes(level));
}

/** Un profil a-t-il accès aux contenus Premium ? (Propriétaire, plan Premium ou événement gratuit) */
export function hasPremiumAccess(
  profile?: Pick<UserProfile, 'plan' | 'role' | 'premiumUntil'> | null,
  ownerSettings?: Pick<OwnerGlobalSettings, 'freePremiumEvent'> | null,
  now: Date = new Date()
): boolean {
  if (!profile) return false;
  if (profile.role === 'owner') return true;
  if (profile.plan === 'premium') {
    if (!profile.premiumUntil) return true;
    const until = new Date(profile.premiumUntil).getTime();
    if (Number.isNaN(until)) return true;
    return until > now.getTime();
  }
  if (ownerSettings?.freePremiumEvent) return true;
  return false;
}

/** Vrai uniquement si le contenu est Premium ET que le profil n’y a pas accès. */
export function isPremiumLocked(
  isPremium: boolean | undefined,
  unlocked: boolean
): boolean {
  return Boolean(isPremium) && !unlocked;
}

export interface PremiumScopeStats {
  premiumSubjects: number;
  partialPremiumSubjects: number;
  premiumChapters: number;
  freeChapters: number;
}

/** Résumé lisible du périmètre Premium, utilisable dans les écrans et les tests. */
export function summarizePremiumScope(
  subjects: { isPremium?: boolean; classLevels?: ClassLevelId[] }[],
  chapters: { isPremium?: boolean }[]
): PremiumScopeStats {
  const premiumSubjects = subjects.filter((s) => s.isPremium).length;
  const partialPremiumSubjects = subjects.filter((s) => !s.isPremium).length;
  const premiumChapters = chapters.filter((c) => c.isPremium).length;
  return {
    premiumSubjects,
    partialPremiumSubjects,
    premiumChapters,
    freeChapters: chapters.length - premiumChapters,
  };
}
