import type { AppState, UserProfile } from '../types';

/**
 * v64.0 — « Chaque compte est sauvegardé dans le Cloud ».
 *
 * Le registre Cloud (`cloudAccountLedger`) ne renvoyait un compte qu’**une seule
 * fois** : dès que son statut passait à « confirmé », il n’était plus jamais
 * réexpédié. Résultat : la progression continuait de vivre uniquement sur
 * l’appareil, et un second compte du téléphone n’était sauvegardé qu’à sa
 * création.
 *
 * Ce module calcule une **empreinte** stable et bon marché de chaque compte :
 *   - une partie « profil » (nom, plan, objectifs, 2FA, mot de passe…) ;
 *   - une partie « progression » (sessions, notes, flashcards, cours terminés,
 *     favoris, plan d’étude, série…).
 *
 * Dès que l’empreinte change, le compte redevient « à sauvegarder » : la
 * sauvegarde Cloud de **tous** les comptes est donc continue, et vérifiable.
 * Aucune donnée sensible n’est stockée dans l’empreinte (longueur du hachage
 * seulement).
 */

/** Délai d’anti-rebond avant l’envoi automatique après un changement. */
export const AUTO_BACKUP_DELAY_MS = 6_000;

const str = (value: unknown): string => (value === null || value === undefined ? '' : String(value));

/** Empreinte des champs du compte lui-même (sans aucune donnée sensible en clair). */
export function computeProfileSignature(profile: UserProfile): string {
  const email = str(profile.email).trim().toLowerCase();
  return [
    email,
    str(profile.name),
    str(profile.role),
    str(profile.plan),
    str(profile.premiumUntil),
    str(profile.category),
    str(profile.country),
    str(profile.studyLevel),
    str(profile.examId),
    str(profile.examDate),
    (profile.selectedSubjectIds ?? []).join(','),
    str(profile.dailyMinutes),
    str(profile.restDays?.join(',') ?? ''),
    str(profile.currentLevel),
    str(profile.targetScore),
    profile.onboardingCompleted ? '1' : '0',
    profile.twoFactor?.enabled ? `2fa:${str(profile.twoFactor.method)}` : 'no2fa',
    // Longueur uniquement : on ne recopie jamais le hachage du mot de passe.
    `pwd:${str(profile.passwordHash).length}`,
    str((profile as { updatedAt?: string }).updatedAt),
  ].join('|');
}

/** Empreinte de la progression (commune au compte actif, cf. modèle de données). */
export function computeProgressSignature(state: AppState): string {
  const sessions = state.sessions ?? [];
  const lastSession = sessions.reduce(
    (latest, session) => (str(session.completedAt) > latest ? str(session.completedAt) : latest),
    ''
  );
  const notes = state.notes ?? [];
  const lastNote = notes.reduce(
    (latest, note) => (str(note.updatedAt) > latest ? str(note.updatedAt) : latest),
    ''
  );
  const cardProgress = Object.values(state.flashcardProgress ?? {});
  const lastReview = cardProgress.reduce(
    (latest, card) => (str(card?.lastReviewedAt) > latest ? str(card?.lastReviewedAt) : latest),
    ''
  );
  const favorites = state.favorites ?? { annales: [], fiches: [], courses: [], questions: [] };
  return [
    `sessions:${sessions.length}:${lastSession}`,
    `notes:${notes.length}:${lastNote}`,
    `cards:${cardProgress.length}:${lastReview}`,
    `courses:${(state.completedCourseIds ?? []).length}`,
    `favs:${(favorites.annales ?? []).length},${(favorites.fiches ?? []).length},${(favorites.courses ?? []).length},${(favorites.questions ?? []).length}`,
    `highlights:${(state.highlights ?? []).length}`,
    `plan:${(state.studyPlan ?? []).length}`,
    `paths:${Object.keys(state.revisionPathProgress ?? {}).length}`,
    `streak:${str(state.streakDays)}:${str(state.dailyChallengeCompletedDate)}`,
    `custom:${(state.customQuestions ?? []).length}:${(state.customFiches ?? []).length}`,
    `inprogress:${str(state.inProgressSession?.id)}`,
    `diagnostic:${state.diagnosticResult ? '1' : '0'}`,
  ].join(';');
}

/**
 * Empreintes par compte (clé = e-mail normalisé) : c’est ce que le registre
 * compare pour décider quels comptes doivent repartir au Cloud.
 */
export function computeAccountSignatures(
  profiles: UserProfile[],
  state: AppState
): Record<string, string> {
  const progress = computeProgressSignature(state);
  const signatures: Record<string, string> = {};
  for (const profile of profiles) {
    const email = str(profile.email).trim().toLowerCase();
    if (!email) continue;
    signatures[email] = `${computeProfileSignature(profile)}#${progress}`;
  }
  return signatures;
}

/** Empreinte globale (tous comptes) : sert de déclencheur à l’envoi automatique. */
export function computeBackupTrigger(profiles: UserProfile[], state: AppState): string {
  const signatures = computeAccountSignatures(profiles, state);
  return Object.keys(signatures)
    .sort()
    .map((email) => `${email}=${signatures[email]}`)
    .join('||');
}

/** Vrai si un compte est réellement sauvegardable dans le Cloud. */
export function isCloudSavableEmail(email?: string | null): boolean {
  const value = str(email).trim().toLowerCase();
  return value.includes('@') && !value.endsWith('@hors-ligne.reussite.local');
}
