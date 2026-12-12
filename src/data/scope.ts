/**
 * v78.9 — périmètre de matières (lot C″).
 *
 * Le catalogue est généré : 150 000 chapitres sont synthétisés au démarrage à
 * partir de générateurs. Les mesures des v78.6 à v78.8 ont établi qu’une seule
 * matière se génère en **11 ms** (3 003 objets), contre **≈ 6 000 ms** et
 * 759 736 objets pour les 250. Ce module introduit le moyen de ne générer qu’un
 * sous-ensemble de matières, sans rien changer au catalogue complet.
 *
 * Règles, volontairement strictes :
 *   • **périmètre vide ou absent = catalogue complet** : aucun risque de
 *     régression pour l’application telle qu’elle fonctionne aujourd’hui ;
 *   • le périmètre est fixé **avant** l’évaluation du catalogue (`index.ts`),
 *     puisqu’il s’applique au moment de la construction des tableaux ;
 *   • une matière hors périmètre ne produit **aucun** objet : ni chapitre, ni
 *     cours, ni fiche, ni QCM, ni flashcard, ni annale.
 *
 * Preuve d’équivalence : `scripts/scope-proof.mjs` compare, matière par
 * matière, le catalogue filtré au catalogue complet (identifiants, textes,
 * `order`, `isPremium` : tout doit être strictement égal).
 */

let scope: Set<string> | null = null;

/** Matières demandées par l’environnement (`CATALOGUE_SUBJECTS=a,b,c`). */
function scopeFromEnvironment(): Set<string> | null {
  // On interroge `globalThis` plutôt que `process` : le catalogue est aussi
  // compilé pour le navigateur, où `process` n’existe pas et où `@types/node`
  // n’est pas installé (la CI Vercel l’a prouvé en refusant le build).
  const runtime = globalThis as { process?: { env?: Record<string, string | undefined> } };
  const raw = runtime.process?.env?.CATALOGUE_SUBJECTS;
  if (!raw) return null;
  const ids = raw
    .split(',')
    .map((value: string) => value.trim())
    .filter((value: string) => value.length > 0);
  return ids.length > 0 ? new Set(ids) : null;
}

/**
 * Fixe le périmètre. À appeler **avant** le premier import du catalogue ;
 * passer `null` (ou un tableau vide) rétablit le catalogue complet.
 */
export function setSubjectScope(subjectIds: Iterable<string> | null): void {
  if (subjectIds === null) {
    scope = null;
    return;
  }
  const ids = [...subjectIds].filter(Boolean);
  scope = ids.length > 0 ? new Set(ids) : null;
}

/** Périmètre courant, ou `null` si le catalogue est complet. */
export function getSubjectScope(): ReadonlySet<string> | null {
  if (scope === null) scope = scopeFromEnvironment();
  return scope;
}

/** Vrai si la matière appartient au périmètre (ou si aucun périmètre n’est fixé). */
export function isSubjectInScope(subjectId: string): boolean {
  const current = getSubjectScope();
  return current === null || current.has(subjectId);
}

/** Filtre une liste de matières. */
export function scopeSubjects<T extends { id: string }>(subjects: T[]): T[] {
  if (getSubjectScope() === null) return subjects;
  return subjects.filter((subject) => isSubjectInScope(subject.id));
}

/**
 * Filtre une liste de contenus par `subjectId`. Les objets sans `subjectId`
 * (aucun aujourd’hui dans le catalogue) sont conservés tels quels : mieux vaut
 * un objet de trop qu’un trou silencieux.
 */
export function scopeBySubject<T extends { subjectId?: string }>(items: T[]): T[] {
  if (getSubjectScope() === null) return items;
  return items.filter((item) => (item.subjectId ? isSubjectInScope(item.subjectId) : true));
}

/** Réinitialise le périmètre (tests). */
export function resetSubjectScope(): void {
  scope = null;
}
