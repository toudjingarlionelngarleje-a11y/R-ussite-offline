# Preuve du périmètre de matières — v79.0

**Généré par** `node scripts/scope-proof.mjs` — déterministe, sans horodatage.
Deux processus : catalogue **complet**, puis catalogue **restreint à maths, physique, svt**.
Comparaison **objet par objet** (identifiant, textes, `order`, `isPremium`, `diagramId`),
plus comptage des objets **en trop** — ceux qu’un générateur attribuerait à la
mauvaise matière en mode restreint.

## Résultat

**Égalité stricte démontrée sur les six tables.**

| Table | Objets attendus | Objets produits | Identiques | Verdict | Champs divergents |
| --- | --- | --- | --- | --- | --- |
| CHAPTERS | 1 800 | 1 800 | 1 800 | **identiques** | — |
| COURSES | 1 800 | 1 800 | 1 800 | **identiques** | — |
| FICHES | 1 800 | 1 800 | 1 800 | **identiques** | — |
| QUESTIONS | 1 810 | 1 810 | 1 810 | **identiques** | — |
| FLASHCARDS | 1 748 | 1 748 | 1 748 | **identiques** | — |
| ANNALES | 204 | 204 | 204 | **identiques** | — |

| Indicateur | Complet | Restreint (3 matières) |
| --- | --- | --- |
| Matières construites | 250 | **3** |
| Objets construits (six tables) | 758 790 | **24 602** |
| Durée du build complet (processus) | 5 337 ms | **1 406 ms** |

## 2. Ce que l’égalité stricte démontre

Chaque chapitre, cours, fiche, QCM, flashcard et annale des matières témoins est
**strictement égal** à son homologue du catalogue complet — textes, identifiants,
`order`, `isPremium`, `diagramId`, niveaux de classe. Aucun objet n’est en trop :
les générateurs n’attribuent rien à ces matières qui ne leur revienne pas.

C’est la condition qui manquait pour brancher le chargement paresseux : le
périmètre ne change pas le contenu, il change seulement ce qui est construit.

## 3. Conclusion pour le lot C″

- Le mécanisme de périmètre est **en place et sans effet par défaut** : sans
  variable d’environnement, le catalogue est complet et inchangé (759 736 objets,
  manifeste identique hors octets de code).
- Un build de **3 matières** construit **24 602 objets** au lieu de
  758 790 : le levier de mémoire et de temps est réel.
- Avant de brancher le chargement paresseux, il reste **deux corrections
  circonscrites** : l’ancrage stable des exercices de couverture (décision de
  contenu) et l’attribution explicite des annales v39 (correction de défaut).
