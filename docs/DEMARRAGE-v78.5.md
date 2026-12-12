# v78.5 — Démarrage : le nettoyage des intitulés ne coûte plus rien

**Date :** 22 novembre 2026 · **Version :** 78.5 · **versionCode :** 93
**Gain mesuré : ≈ 7 240 ms → ≈ 5 981 ms** (−17 %), **contenu identique caractère
par caractère** (vérifié sur 299 086 titres).

## 1. Le profil descend d’un cran

Après la v78.4 (13 333 → 6 057 ms), un profil CPU de l’agrégat a donné la
répartition réelle suivante :

| Poste | Part du temps |
| --- | --- |
| **Ramassage des miettes (GC)** | **45 %** |
| `buildSubjectThemes` (v44 + v47) | 8 % |
| `buildV44Pack`, `buildExtensionV44` | 6 % |
| `buildMissingChapterExercises` | 2 % |
| le reste (génération de textes) | — |

Le GC à 45 % est le symptôme d’une **allocation massive** : c’est la génération
de contenu elle-même, difficile à réduire sans changer le produit. En revanche,
`buildSubjectThemes` était attaquable : il appelle `cleanV44Theme` sur **chaque
titre de chapitre du catalogue**.

## 2. Le coût réel de `cleanV44Theme`

```ts
let theme = title.replace(/\s+/g, ' ').trim();        // regex 1
theme = theme.replace(/\s*\([^)]*\)\s*$/, '').trim(); // regex 2
theme = theme.replace(/^[\s·–-]+|[\s·–-]+$/g, '');    // regex 3
if (theme.length > 64) theme = theme.slice(0, 64)
  .replace(/[\s,;:.!?'’–-]+\S*$/, '').trim();         // regex 4
```

Quatre expressions régulières sur **150 000 titres**, deux fois par
construction (vagues v44 et v47) — pour des titres qui, dans l’immense majorité
des cas, sont **déjà propres**. À quoi s’ajoutait
`label.toLocaleLowerCase('fr-FR')` pour la déduplication : le repli de casse
sensible à la locale est notoirement lent, et pour le français il donne
exactement le même résultat que `toLowerCase()`.

## 3. La correction

- **Chemin rapide sans expression régulière** : un balayage en O(n) détecte si
  une suite d’espaces ou un espace non standard (insécable, fine, idéographique)
  est présent ; s’il n’y en a pas, la chaîne est utilisée telle quelle, sans
  allocation. Les tests de bord (point médian, tiret, parenthèse finale) sont
  eux aussi conditionnés.
- **`trim` et écrasement des espaces** réimplémentés en code, avec la même
  définition d’espace que `\s` en JavaScript (`isSpaceCode`).
- **`toLowerCase()`** remplace `toLocaleLowerCase('fr-FR')`.
- Les cas « sales » passent toujours par **exactement** le même enchaînement.

## 4. Preuve d’équivalence

Comparaison de l’ancienne implémentation (conservée comme oracle) et de la
nouvelle, sur **tous** les titres du catalogue :

| Contrôle | Résultat |
| --- | --- |
| Titres comparés (`CHAPTERS` + `FICHES` + `COURSES` + cas piégeux) | **299 086** |
| Divergences | **0** |
| Somme de contrôle (longueurs cumulées) | identique |
| Compteurs du manifeste | identiques (759 736 objets, 250 matières, 150 000 chapitres…) |

Le test permanent `tests/themeCleaning.test.mjs` (4 tests) verrouille en plus :
équivalence avec l’oracle, cas piégeux (insécable, fine, idéographique, tirets),
**idempotence**, et non-recopie d’un titre déjà propre.

## 5. Mesures

Protocole : trois constructions complètes, même machine, mêmes conditions.

| | Médiane | Minimum |
| --- | --- | --- |
| v78.4 | 7 240 ms | 6 567 ms |
| **v78.5** | **5 981 ms** | **5 649 ms** |

Au niveau de la fonction : **342 → 151 ms** pour 150 000 titres (×2,3). La vague
`X47` passe de **856 ms à 325 ms** ; `X44` de 1 293 à 1 066 ms.

Depuis le début du chantier : **13 333 → 5 981 ms**, soit **−55 %**.

## 6. Ce qui reste

- **Mémoire** : 1 308 Mo pour 759 736 objets — inchangée. Elle vient de la
  génération de contenu elle-même : seul le chargement par matière (lot C) la
  réduira.
- **Poids** : 6,36 Mo de données compilées, toujours chargées intégralement.
- Les deux prochains postes identifiés par le profil : `buildV44Pack` (219 ms) et
  `buildMissingChapterExercises` (113 ms).
