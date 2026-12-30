/**
 * v80.35 — « Remplacer les « 0 » par une invitation à commencer. »
 *
 * Un tableau de bord neuf affichait « 0 % », « 0 min », « 0 questions à
 * revoir », « 0/5 parcours », « 0 prêts », « 0 note(s) » et « 0 jours
 * réguliers ». Sept zéros d'affilée : l'élève lit un constat d'échec alors
 * qu'il n'a simplement pas encore commencé.
 *
 * Ici, chaque mesure a une **phrase de départ** : la valeur est remplacée par
 * une invitation courte (3 mots max), et la ligne d'explication dit le premier
 * geste à faire. Rien n'est inventé : dès qu'une donnée existe, c'est la donnée
 * qui s'affiche (voir `metricOrInvitation`).
 */

export interface MetricDisplay {
  /** Valeur affichée dans la carte (chiffre réel, ou invitation). */
  value: string;
  /** Ligne d'explication sous la valeur. */
  sub: string;
  /** Vrai quand aucune donnée n'existe encore pour cette mesure. */
  empty: boolean;
}

type InvitationKey =
  | 'sessions'
  | 'rate'
  | 'time'
  | 'mistakes'
  | 'cards'
  | 'paths'
  | 'mockExams'
  | 'streak'
  | 'downloads'
  | 'notes'
  | 'mastered';

export const START_INVITATIONS: Record<InvitationKey, { value: string; sub: string }> = {
  sessions: { value: 'Commence ici', sub: 'Ta première session de 10 min' },
  rate: { value: 'À mesurer', sub: 'Ta première session donnera ton taux' },
  time: { value: 'À démarrer', sub: 'Dix minutes suffisent pour ouvrir le compteur' },
  mistakes: { value: 'Rien à revoir', sub: 'Tes erreurs apparaîtront ici, prêtes à être retravaillées' },
  cards: { value: 'Aucune due', sub: 'Révise une fiche : les cartes arrivent ensuite' },
  paths: { value: 'À choisir', sub: 'Parcours complet 7 jours ou express 3 jours' },
  mockExams: { value: 'À tenter', sub: 'Un examen blanc pour situer ton niveau' },
  streak: { value: 'Nouveau départ', sub: 'Une session aujourd’hui lance ta série' },
  downloads: { value: 'À télécharger', sub: 'Rends tes matières disponibles hors connexion' },
  notes: { value: 'Aucune note', sub: 'Écris la première pendant une séance' },
  mastered: { value: 'Rien encore', sub: 'Atteins 75 % sur un chapitre pour le valider' },
};

/** Vrai dès qu'au moins une session existe : la donnée prend alors la main. */
export function hasStarted(sessionCount: number): boolean {
  return sessionCount > 0;
}

/**
 * Renvoie la donnée réelle si elle existe, l'invitation sinon. `isEmpty` est
 * laissé à l'appelant : « 0 carte due » n'est pas la même chose que « aucune
 * session ».
 */
export function metricOrInvitation(input: {
  key: InvitationKey;
  realValue: string;
  realSub: string;
  isEmpty: boolean;
}): MetricDisplay {
  if (!input.isEmpty) return { value: input.realValue, sub: input.realSub, empty: false };
  const invitation = START_INVITATIONS[input.key];
  return { value: invitation.value, sub: invitation.sub, empty: true };
}

/**
 * Ligne « Objectif : 95 % » du bandeau d'accueil.
 *
 * v80.35 — « Préciser « Objectif : 95 % » » : le score cible est désormais
 * nommé, sur 100, et converti sur 20 (l'échelle des copies) pour être
 * interprétable sans deviner. Aucune valeur inventée : c'est `targetScore`.
 */
export function targetScoreLabel(targetScore: number | null | undefined): string {
  const score = Number.isFinite(targetScore as number) ? Math.round(targetScore as number) : 75;
  const clamped = Math.min(100, Math.max(0, score));
  const sur20 = clamped / 5;
  const sur20Label = Number.isInteger(sur20) ? String(sur20) : sur20.toFixed(1).replace('.', ',');
  return `Objectif de score : ${clamped} % (${sur20Label}/20)`;
}

/** Nombre de contenus téléchargés, sans jamais afficher « 0 ». */
export function downloadedLabel(count: number): string {
  if (count <= 0) return START_INVITATIONS.downloads.sub;
  return `${count} contenu${count > 1 ? 's' : ''} prêt${count > 1 ? 's' : ''} hors connexion`;
}

/** Nombre de notes personnelles, sans jamais afficher « 0 ». */
export function notesLabel(count: number): string {
  if (count <= 0) return START_INVITATIONS.notes.value;
  return `${count} note${count > 1 ? 's' : ''}`;
}
