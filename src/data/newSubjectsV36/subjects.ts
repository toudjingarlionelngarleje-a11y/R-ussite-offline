import { Subject } from '../../types';
import { SUBJECTS_V36_A } from './subjects1';
import { SUBJECTS_V36_B } from './subjects2';

/**
 * v36.0 — Cinquante nouvelles matières : le catalogue passe de 150 à 200 matières.
 * Chacune reçoit 12 modules dédiés × 10 étapes = 120 chapitres complets.
 */
export const NEW_SUBJECTS_V36: Subject[] = [...SUBJECTS_V36_A, ...SUBJECTS_V36_B];
