# Preuve du périmètre de matières — v78.9

**Généré par** `node scripts/scope-proof.mjs` — déterministe, sans horodatage.
Deux processus : catalogue **complet**, puis catalogue **restreint à maths, physique, svt**.
Comparaison **objet par objet** (identifiant, textes, `order`, `isPremium`, `diagramId`),
plus comptage des objets **en trop** — ceux qu’un générateur attribuerait à la
mauvaise matière en mode restreint.

## Résultat

**Égalité partielle** : quatre tables sur six sont strictes ; deux posent des questions précises (voir § 2).

| Table | Objets attendus | Objets produits | Identiques | Verdict | Champs divergents |
| --- | --- | --- | --- | --- | --- |
| CHAPTERS | 1 800 | 1 800 | 1 800 | **identiques** | — |
| COURSES | 1 800 | 1 800 | 1 800 | **identiques** | — |
| FICHES | 1 800 | 1 800 | 1 800 | **identiques** | — |
| QUESTIONS | 1 810 | 1 810 | 1 753 | 57 différents | `options` (57), `correctIndex` (33) |
| FLASHCARDS | 1 748 | 1 748 | 1 748 | **identiques** | — |
| ANNALES | 204 | 208 | 204 | **identiques** + 4 en trop | — |

| Indicateur | Complet | Restreint (3 matières) |
| --- | --- | --- |
| Matières construites | 250 | **3** |
| Objets construits (six tables) | 758 790 | **24 606** |
| Durée du build complet (processus) | 5 534 ms | **1 451 ms** |

## 2. Ce que les divergences disent

Les tables strictement identiques désignent des générateurs déjà indépendants de
la matière voisine. Les tables qui divergent désignent deux mécanismes précis :

1. **`QUESTIONS` — les exercices de couverture** (`q-chcov-*`).
   `buildMissingChapterExercises` utilise l’**index global** du chapitre
   (`chapters.forEach((ch, idx) => …)`) pour choisir les distracteurs et faire
   tourner les options : dans un build restreint, cet index change. Corriger
   demande un ancrage stable par chapitre — donc **un changement de contenu** à
   décider explicitement.
2. **`ANNALES` — sujets attribués à la mauvaise matière**. `buildAnnalesV39`
   distribue quatre sessions de concours selon le **pool de matières** : en mode
   restreint, elles atterrissent sur la mauvaise matière. C’est un **défaut
   d’attribution**, à corriger par une correspondance explicite examen → matière.

## 3. Conclusion pour le lot C″

- Le mécanisme de périmètre est **en place et sans effet par défaut** : sans
  variable d’environnement, le catalogue est complet et inchangé (759 736 objets,
  manifeste identique hors octets de code).
- Un build de **3 matières** construit **24 606 objets** au lieu de
  758 790 : le levier de mémoire et de temps est réel.
- Avant de brancher le chargement paresseux, il reste **deux corrections
  circonscrites** : l’ancrage stable des exercices de couverture (décision de
  contenu) et l’attribution explicite des annales v39 (correction de défaut).
