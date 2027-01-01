/**
 * v80.35 — Qui a le droit d'entrer où.
 *
 * Bilan de Nova Éducation : « Vérifier que les élèves n'ont pas accès aux
 * espaces admin et enseignant. »
 *
 * Mesure faite dans le code : le routeur de `src/App.tsx` rendait `teacher`,
 * `admin` et `owner-hub` **sans aucun contrôle**, et le menu proposait
 * « Espace enseignant », « Admin & Qualité » et « Pare-feu & Antivirus » à tous
 * les comptes. N'importe quel élève pouvait donc ouvrir l'atelier enseignant
 * (créer et publier des questions, des fiches), le tableau de bord
 * « Administrateur & Contrôle Qualité » et le centre de sécurité.
 *
 * Règle appliquée ici, en un seul endroit et testable :
 *
 *   • `owner`  → tout, **y compris le centre « Pare-feu & Antivirus »** ;
 *   • `admin`  → espaces administratifs + enseignant, mais **pas** la sécurité ;
 *   • `teacher`→ espace enseignant **uniquement** ;
 *   • `user` (l'élève, rôle par défaut) → aucun des trois.
 *
 * v80.36 — « La section Antivirus et Pare-feu ne doit être visible que dans le
 * compte propriétaire. » Le centre de sécurité est donc passé d'`admin` à
 * `owner` seul : un administrateur désigné garde la qualité du catalogue et les
 * signalements, mais ne voit plus ni l'entrée de menu, ni le bouton
 * « Bouclier », ni l'écran. La protection elle-même (pare-feu WAF, antivirus)
 * continue de tourner pour tout le monde : c'est la **console de sécurité** qui
 * est réservée, pas la protection.
 *
 * Le rôle vient de la fiche Cloud (`user_profiles.role`), écrite par la console
 * du Propriétaire (`owner_update_user`). Il est arbitré par `planMerge` avec la
 * même règle que le plan : la fiche Cloud fait foi dès qu'elle a changé après la
 * dernière modification locale. Un rôle « owner » ne peut **jamais** arriver par
 * la fiche : il vient uniquement de l'identité Propriétaire de l'appareil.
 */
import type { AccountRole, ScreenId, UserProfile } from '../types';

/** Rôles connus, du moins privilégié au plus privilégié. */
const KNOWN_ROLES: AccountRole[] = ['user', 'teacher', 'admin', 'owner'];

/** Ce que le compte peut ouvrir. */
export interface AccessCapabilities {
  /** Atelier enseignant : créer des questions et des fiches. */
  teacherSpace: boolean;
  /** Tableau de bord « Admin & Contrôle Qualité ». */
  adminSpace: boolean;
  /** Centre de sécurité (« Pare-feu & Antivirus ») — Propriétaire seulement. */
  securityCenter: boolean;
}

const NO_ACCESS: AccessCapabilities = { teacherSpace: false, adminSpace: false, securityCenter: false };
const TEACHER_ACCESS: AccessCapabilities = { teacherSpace: true, adminSpace: false, securityCenter: false };
/** Administrateur désigné : enseignant + admin, sans la console de sécurité. */
const ADMIN_ACCESS: AccessCapabilities = { teacherSpace: true, adminSpace: true, securityCenter: false };
/** Propriétaire : tout, y compris « Pare-feu & Antivirus ». */
const OWNER_ACCESS: AccessCapabilities = { teacherSpace: true, adminSpace: true, securityCenter: true };

/** Ramène une valeur quelconque à un rôle connu (jamais d'invention). */
export function normalizeAccountRole(value: unknown): AccountRole {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return (KNOWN_ROLES.find((role) => role === text) ?? 'user') as AccountRole;
}

/**
 * Rôle annoncé par la fiche Cloud. `null` quand la colonne est absente ou
 * inutilisable : on ne remplace alors rien, on ne dégrade personne.
 * « owner » n'est **pas** accepté depuis une fiche : il pourrait être forgé.
 */
export function roleFromCloudRow(row: Record<string, unknown> | null | undefined): AccountRole | null {
  if (!row) return null;
  const raw = row.role;
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const role = normalizeAccountRole(raw);
  if (role === 'owner') return null;
  return role;
}

/**
 * Décide le rôle à garder, avec la même priorité que le plan :
 * la fiche Cloud fait foi si elle a changé après la dernière modification
 * locale ; sinon l'appareil garde son rôle (une console hors ligne ne perd rien).
 */
export function mergeAccountRole(input: {
  localRole?: unknown;
  cloud: Record<string, unknown> | null | undefined;
  isOwner: boolean;
  cloudIsNewer: boolean;
}): { role: AccountRole; adoptedFromCloud: boolean } {
  if (input.isOwner) return { role: 'owner', adoptedFromCloud: false };
  const local = normalizeAccountRole(input.localRole);
  const cloud = roleFromCloudRow(input.cloud);
  if (!cloud || !input.cloudIsNewer) return { role: local, adoptedFromCloud: false };
  return { role: cloud, adoptedFromCloud: cloud !== local };
}

/**
 * Capacités d'un profil. Le Propriétaire est reconnu **par son identité**
 * (`isOwnerProfile`), pas seulement par son rôle stocké.
 */
export function capabilitiesFor(
  profile: Pick<UserProfile, 'role'> | null | undefined,
  isOwner = false
): AccessCapabilities {
  if (!profile) return NO_ACCESS;
  // Le Propriétaire est reconnu par son identité (`isOwner`, calculé par le
  // contexte avec `isOwnerProfile`) ou par le rôle `owner` de son profil.
  if (isOwner || profile.role === 'owner') return OWNER_ACCESS;
  const role = normalizeAccountRole(profile.role);
  if (role === 'admin') return ADMIN_ACCESS;
  if (role === 'teacher') return TEACHER_ACCESS;
  return NO_ACCESS;
}

/** Écrans dont l'accès dépend du rôle. */
export const ROLE_GATED_SCREENS: ScreenId[] = ['teacher', 'admin', 'security', 'owner-hub'];

export interface GatedScreenRule {
  screen: ScreenId;
  /** Texte affiché dans la carte de refus. */
  label: string;
  /** Capacité requise ; `owner` pour la console Propriétaire. */
  requires: keyof AccessCapabilities | 'owner';
}

export const GATED_SCREENS: GatedScreenRule[] = [
  { screen: 'teacher', label: 'Espace enseignant', requires: 'teacherSpace' },
  { screen: 'admin', label: 'Admin & Qualité', requires: 'adminSpace' },
  { screen: 'security', label: 'Pare-feu & Antivirus', requires: 'securityCenter' },
  { screen: 'owner-hub', label: 'Console Propriétaire', requires: 'owner' },
];

/** L'écran demandé est-il ouvert à ce profil ? */
export function canOpenScreen(
  screen: ScreenId,
  profile: Pick<UserProfile, 'role'> | null | undefined,
  isOwner = false
): boolean {
  const rule = GATED_SCREENS.find((entry) => entry.screen === screen);
  if (!rule) return true;
  if (rule.requires === 'owner') return Boolean(isOwner || profile?.role === 'owner');
  return capabilitiesFor(profile, isOwner)[rule.requires];
}

/** Règle de l'écran, pour la carte de refus. */
export function gatedScreenRule(screen: ScreenId): GatedScreenRule | undefined {
  return GATED_SCREENS.find((entry) => entry.screen === screen);
}

/**
 * Phrase affichée quand le Propriétaire ouvre (ou referme) un espace depuis sa
 * console. Calme, sans jargon, et **jamais** en cas de rôle identique.
 */
export function accessChangeAnnouncement(
  previous: AccountRole | undefined,
  next: AccountRole | undefined
): { text: string; tone: 'success' | 'info' } | null {
  const order: Record<AccountRole, number> = { user: 0, teacher: 1, admin: 2, owner: 3 };
  const before = normalizeAccountRole(previous);
  const after = normalizeAccountRole(next);
  if (before === after || after === 'owner') return null;
  if (order[after] > order[before]) {
    if (after === 'teacher') {
      return {
        text: 'Ton espace enseignant est maintenant ouvert : tu peux proposer des questions et des fiches depuis le menu.',
        tone: 'success',
      };
    }
    return {
      text: 'Ton accès Administrateur & Qualité est maintenant ouvert : tu peux suivre les signalements de contenu et le catalogue.',
      tone: 'success',
    };
  }
  return {
    text: 'Ton accès à l’espace réservé a été refermé par le Propriétaire. Tes cours, tes notes et ta progression restent intacts.',
    tone: 'info',
  };
}


export type PlanName = 'gratuit' | 'premium';

// ---------------------------------------------------------------------------
// v80.34 — arbitrage du plan (voir la note d'en-tête de `planMerge`).
// ---------------------------------------------------------------------------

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
  /** Vrai si la fiche Cloud a changé après la dernière modification locale. */
  cloudIsNewer: boolean;
  /** Rôle retenu pour ce compte (voir `accessRoles`). */
  role: AccountRole;
  /** Vrai si le rôle retenu vient d'une fiche Cloud plus récente. */
  roleAdoptedFromCloud: boolean;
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
  local: PlanFields & { planChangedAt?: string | null; role?: AccountRole | null };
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
    cloudIsNewer: false,
    role: mergeAccountRole({
      localRole: input.local?.role,
      cloud: null,
      isOwner: input.isOwner,
      cloudIsNewer: false,
    }).role,
    roleAdoptedFromCloud: false,
  };

  const roleOf = (cloudIsNewer: boolean): Pick<PlanMergeResult, 'role' | 'roleAdoptedFromCloud'> => {
    const merged = mergeAccountRole({
      localRole: input.local?.role,
      cloud: input.cloud,
      isOwner: input.isOwner,
      cloudIsNewer,
    });
    return { role: merged.role, roleAdoptedFromCloud: merged.adoptedFromCloud };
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
      ...roleOf(false),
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
      cloudIsNewer,
      ...roleOf(true),
    };
  }

  // Sinon la valeur locale est conservée (paiement déclaré hors connexion, etc.).
  return { ...local, stamp, cloudIsNewer };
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
    // v80.35 — un rôle accordé depuis la console arrive par la même fiche.
    ...(merged.roleAdoptedFromCloud ? { role: merged.role } : {}),
  };
}
