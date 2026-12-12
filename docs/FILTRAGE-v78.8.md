# Filtrage des générateurs — preuve sur la vague v19 (v78.8)

**Généré par** `node scripts/filter-proof.mjs` — déterministe, sans horodatage.
Il reconstruit la vague v19 pour la seule matière `maths` et compare au
catalogue complet, objet par objet.

## 1. Résultat brut

| Table | Objets reconstruits | Identiques au champ près | Identiques hors `order`/`isPremium` | Champs divergents |
| --- | --- | --- | --- | --- |
| chapters | 10 | 0 | 10 | `order` (10), `isPremium` (10) |
| courses | 10 | 0 | 0 | `sections` (10), `isPremium` (10) |
| fiches | 10 | 0 | 0 | `subtitle` (10), `datesReperes` (10), `isPremium` (10) |
| questions | 10 | 0 | 10 | `isPremium` (10) |
| flashcards | 10 | 0 | 0 | `diagramId` (10), `isPremium` (10) |
| annales | 3 | 0 | 3 | `isPremium` (3) |

Total : **53 objets reconstruits**, **0 strictement identiques**,
**23 identiques** une fois écartés `order` et `isPremium` (seules décorations
pour les chapitres, QCM et annales).
Durée de la reconstruction : **3 ms**.

## 2. Pourquoi ça diverge (le point important)

Le premier chapitre reconstruit porte l’ordre **601** alors que le catalogue
lui donne **121**.

Le générateur ne décide pas de la numérotation : il la reçoit. Chaque vague
reçoit `existing` (tous les chapitres déjà produits) et numérote **à la suite du
maximum de la matière**. En filtrant une seule vague, on lui donne un `existing`
qui contient déjà les 600 chapitres de la matière — donc elle repart à 601.

Deuxième divergence, de même nature : `isPremium` n’est pas décidé par le
générateur mais par la **chaîne** (`index.ts`), qui décore les objets selon la
matière et la vague.

Les divergences de `sections` (cours), `subtitle` et `datesReperes` (fiches),
`diagramId` (flashcards) relèvent du même mécanisme : ces champs dépendent du
niveau scolaire attribué au chapitre ou d’un identifiant de schéma distribué par
la chaîne. Les **chapitres, QCM et annales**, eux, sont identiques hors
décorations : leur contenu ne dépend pas de la position.

## 3. Ce que cela change pour le lot C″

Le filtrage est faisable, mais il ne s’écrit pas « appeler chaque générateur avec
une seule matière » : il faut **rejouer la chaîne** en gardant l’historique de la
matière (pour que `order` soit le même) et en conservant les décorations de
`index.ts`. Les onze vagues restent dans l’ordre ; seule la boucle sur les
matières est restreinte.

C’est un travail encadré, avec une preuve nette à produire : le catalogue filtré
sur une matière doit être **strictement égal** à la part de cette matière dans le
catalogue complet — mêmes identifiants, mêmes textes, mêmes `order`,
mêmes drapeaux premium. Tant que cette égalité n’est pas démontrée pour les
250 matières, le chargement paresseux ne doit pas être branché sur
l’application.

## 4. Estimation

- La présente preuve porte sur **une vague** ; il en reste dix, plus les
  dépendances (`levelCounts`, `FULLY_PREMIUM_SUBJECT_IDS`, liens d’examens).
- Coût mesuré d’une matière générée : voir `docs/COUT-MATIERE-v78.8.md`
  (**3 003 objets en 11 ms** avec le moteur de production).
