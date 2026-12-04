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
    `Bienvenue sur Réussite Offline ! Prépare tes examens et concours 2026 avec **${EXAMS.length} examens & concours**, ${SUBJECTS.length} matières et ${CHAPTERS.length} chapitres, 100 pare-feux WAF et 134 systèmes de sécurité actifs. Nouveautés v43.0 : **paiement Réussite Plus par Airtel Money, Moov Money ou espèces chez un agent** — 1 500 FCFA/semaine, 6 000 FCFA/mois, 72 000 FCFA/an. L’élève déclare son transfert (numéro expéditeur + identifiant de transaction), le propriétaire valide depuis son espace « Paiements Mobile Money » et l’abonnement est activé avec sa date d’expiration, relu dans le Cloud. Rappel v42.0 : 87 matières et 38 571 chapitres Terminale → Master en Premium. Rappel v41.0 : sauvegarde Cloud automatique et vérifiée des comptes. Coach IA : ${COACH_KNOWLEDGE_STATS.notions} notions / ${COACH_KNOWLEDGE_STATS.methods} méthodes.`,
  announcementTone: 'info',
  maintenanceMode: false,
  registrationsOpen: true,
  freePremiumEvent: false,
  globalFirewallLevel: 'renforce',
  paymentsEnabled: true,
  airtelMoneyNumber: '',
  airtelMoneyName: '',
  moovMoneyNumber: '',
  moovMoneyName: '',
  cashAgentInstructions: '',
  paymentInstructions:
    'Envoie le montant exact au numéro indiqué, puis saisis l’identifiant de transaction reçu par SMS. Ton accès Premium est activé dès validation par le propriétaire.',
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
