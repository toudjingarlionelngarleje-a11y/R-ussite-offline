import { AccountRole, OwnerGlobalSettings, UserProfile } from '../types';
import { COACH_KNOWLEDGE_STATS } from '../data/coachKnowledge';
import { CHAPTERS, EXAMS, SUBJECTS, X19_COVERAGE, X20_COVERAGE, X21_COVERAGE, X23_COVERAGE, X24_EXTENSION, X25_EXTENSION, X25_NEW_SUBJECTS_EXTENSION, X26_EXTENSION, X26_NEW_SUBJECTS_EXTENSION, X27_EXTENSION, X27_NEW_SUBJECTS_EXTENSION } from '../data';

/**
 * Official Owner identity for Réussite Offline.
 * Automatically grants Owner / Founder privileges (role='owner', plan='premium')
 * both offline in IndexedDB and online in Supabase.
 */
export const OWNER_EMAILS = ['toudjingarlionelngarleje@gmail.com'];
export const OWNER_PROFILE_IDS = ['profile-1795361028411'];

export const DEFAULT_OWNER_SETTINGS: OwnerGlobalSettings = {
  announcementEnabled: false,
  announcementText:
    `Bienvenue sur Réussite Offline ! Prépare tes examens et concours 2026 avec **${EXAMS.length} examens & concours**, ${SUBJECTS.length} matières et ${CHAPTERS.length} chapitres, 100 pare-feux WAF et 134 systèmes de sécurité actifs. Nouveautés v39.0 : **treize nouveaux parcours d’examen** (87 → 100) — Gendarmerie et officiers de police judiciaire ; Secrétariat médical et accueil des patients ; Inspection du travail, paie et relations sociales ; Suivi-évaluation de projets et programmes ; Eau, hygiène et assainissement (WASH humanitaire) ; Journalisme de données et fact-checking ; Entrepreneuriat agricole et coopératives ; ENSTP travaux publics et infrastructures ; ENSP santé publique et épidémiologie ; INJS jeunesse, sport et animation ; Froid industriel et génie climatique ; Pêche, aquaculture et économie bleue ; Gestion de patrimoine et assurance (code CIMA). Chaque parcours est rattaché à **six matières existantes** et reçoit **quatre annales** (2023 à 2026) assemblées sur les questions réelles du catalogue, soit **52 nouvelles épreuves** et **6 210 annales** au total. Rappel v38.0 : dix parcours d’examen (greffes, trésor, éducation inclusive, patrimoine, agroalimentaire, foncier, santé mentale, ferroviaire, langues régionales, maintenance). Rappel v37.0 : vingt chapitres de consolidation dans chacune des 200 matières. Rappel v36.0 : cinquante nouvelles matières (150 → 200) avec 12 modules métier × 10 étapes. Coach IA : ${COACH_KNOWLEDGE_STATS.notions} notions / ${COACH_KNOWLEDGE_STATS.methods} méthodes.`,
  announcementTone: 'info',
  maintenanceMode: false,
  registrationsOpen: true,
  freePremiumEvent: false,
  globalFirewallLevel: 'renforce',
  updatedAt: new Date().toISOString(),
};

export function isOwnerEmail(email?: string | null): boolean {
  if (!email) return false;
  return OWNER_EMAILS.includes(email.trim().toLowerCase());
}

/**
 * Le rôle « owner » porté par les DONNÉES ne suffit JAMAIS : une simple chaîne
 * `role: 'owner'` dans un profil (ou un patch d'interface) ne doit pas donner les
 * pleins pouvoirs. Seul l'e-mail officiel ou l'identifiant historique du fondateur
 * accorde le statut Propriétaire.
 */
export function isOwnerProfile(profile?: UserProfile | null): boolean {
  if (!profile) return false;
  if (OWNER_PROFILE_IDS.includes(profile.id)) return true;
  return isOwnerEmail(profile.email);
}

/**
 * Normalizes a profile so the official owner always has role='owner' and unlimited 'premium' access.
 */
export function applyOwnerEntitlements(profile: UserProfile): UserProfile {
  if (isOwnerProfile(profile)) {
    const rawMethod = profile.twoFactor?.method;
    const normalizedMethod = rawMethod === 'pin' ? 'pin' : 'device';
    return {
      ...profile,
      role: 'owner',
      plan: 'premium',
      twoFactor: {
        required: true,
        enabled: profile.twoFactor?.enabled ?? false,
        method: normalizedMethod,
        webauthnCredentialId: profile.twoFactor?.webauthnCredentialId,
        webauthnDeviceLabel: profile.twoFactor?.webauthnDeviceLabel,
        pinHash: profile.twoFactor?.pinHash,
        recoveryCodeHashes: profile.twoFactor?.recoveryCodeHashes ?? [],
        configuredAt: profile.twoFactor?.configuredAt,
        lastVerifiedAt: profile.twoFactor?.lastVerifiedAt,
      },
    };
  }
  // Un profil non-Propriétaire qui prétend être 'owner' est ramené à son rôle réel.
  const fallbackRole = profile.category === 'enseignant' ? 'teacher' : 'user';
  return {
    ...profile,
    role: profile.role === 'owner' ? fallbackRole : profile.role ?? fallbackRole,
  };
}

export function getRoleLabel(role?: AccountRole): string {
  switch (role) {
    case 'owner':
      return 'Propriétaire / Fondateur';
    case 'admin':
      return 'Administrateur';
    case 'teacher':
      return 'Enseignant';
    default:
      return 'Candidat';
  }
}
