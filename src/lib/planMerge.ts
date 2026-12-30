/**
 * v80.34 / v80.35 — ce module est devenu un simple point d'entrée.
 *
 * L'arbitrage du plan et celui du rôle (enseignant / admin) doivent être
 * exportés par le **même module autonome** : `src/lib/accessRoles.ts`. Deux
 * raisons mesurables :
 *
 *   1. la règle est unique — la fiche Cloud fait foi quand elle a changé après
 *      la dernière modification locale — et doit rester testable sans charger
 *      l'application ;
 *   2. les tests de Node exécutent le TypeScript tel quel : un module qui
 *      importe un autre module local ne peut pas être importé directement par
 *      un test. Un seul module, sans dépendance, reste donc vérifiable.
 *
 * Les imports existants (`mergePlan`, `applyAdoptedPlan`,
 * `planChangeAnnouncement`) continuent de fonctionner via ce ré-export.
 */
export * from './accessRoles';
