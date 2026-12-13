# Ancrage stable des QCM de couverture — v79.0

**Généré par** `node scripts/coverage-invariant.mjs` — déterministe, sans horodatage.

## Le changement

Dans `buildMissingChapterExercises`, l’ancrage est passé de l’**index global** du
chapitre (sa position dans les 150 000 chapitres) à son **ordre dans sa matière**.
Sans cela, une matière générée seule recevait d’autres options que dans le
catalogue complet — ce que la preuve du périmètre (v78.9) avait mesuré : 57 QCM
sur 1 810 divergeaient pour trois matières.

C’est l’option A : **aucune donnée ajoutée**, mais les options des QCM de
couverture sont redistribuées. Ce document vérifie que la pédagogie n’en souffre
pas.

## Résultat

| Contrôle | Mesuré |
| --- | --- |
| Questions de couverture (`q-chcov-*`) | **975** |
| `options[correctIndex]` = règle de la fiche | **975** |
| Échecs (réponse fausse, option manquante ou doublon) | **0** |
| Chapitres de la matière mélangés | **0** écart sur 18 |
| 200 chapitres étrangers ajoutés devant | **0** écart sur 18 |

**Toutes les réponses restent justes.** La rotation change l’ordre des options et,
pour une part d’entre elles, le choix des distracteurs ; elle ne change jamais
la règle désignée par `correctIndex`. Et la question produite ne dépend plus de
la position du chapitre dans le tableau : inverser l’ordre des entrées ni la présence des autres
matières ne changent rien à la sortie.


## Pourquoi c’est vérifiable

La règle attendue est celle que la génération elle-même place en première option
avant rotation : `fiche.formules[0]?.formule ?? fiche.notionsEssentielles[0] ??
chapitre.summary`. La rotation `deterministicRotate` déplace cette première option
de `4 - shift` positions, et `correctIndex` est calculé avec la même formule : la
réponse juste suit mécaniquement. Le contrôle ci-dessus ne fait pas confiance à
cette démonstration — il recompte les 975 questions une par une.
