# v78.4 — Démarrage : la construction du catalogue divisée par deux

**Date :** 22 novembre 2026 · **Version :** 78.4 · **versionCode :** 92
**Gain mesuré : 13 333 ms → 6 057 ms** de construction du catalogue (−54 %), à
contenu **rigoureusement identique**.

## 1. D’abord mesurer où passe le temps

L’inventaire de la v78.3 mesurait le total (759 736 objets, ≈ 12,8 s). Il ne
disait pas *quelle étape* coûtait. J’ai donc instrumenté `src/data/index.ts` avec
des jalons, puis relancé l’agrégat :

| Étape | Avant (ms) |
| --- | --- |
| imports des familles | 6 |
| X19 (extension v19) | 137 |
| X24 | 1 135 |
| X29 | 1 375 |
| X37 | **2 826** |
| X44 | 1 128 |
| X47 | 730 |
| X764 (programme 1re S) | **3 920** |
| CHAPTERS / COURSES / FICHES | 343 / 308 / 272 |
| QUESTIONS / ANNALES / FLASHCARDS | 101 / 195 / 196 |
| chemins de révision | 62 + 79 |
| **Total** | **13 333** |

84 % du temps se trouve dans **onze vagues d’extension** — pas dans les données
de base, pas dans les dérivations finales.

## 2. Le défaut trouvé

Les onze vagues partageaient le même code d’équilibrage des niveaux :

```ts
const levelLoad: Record<string, number> = {};
usableLevels.forEach((lvl) => {
  levelLoad[lvl] = existing.filter(
    (ch) => ch.subjectId === subject.id && ch.classLevel === lvl
  ).length;
});
```

`existing` contient jusqu’à **140 000 chapitres**. Ce filtre était rejoué **une
fois par matière et par niveau** : ≈ 250 matières × 3 niveaux = **750 parcours
complets** à chaque vague, soit plusieurs centaines de millions de comparaisons
pour un résultat qui se calcule en **une seule boucle**.

## 3. La correction

Nouveau module `src/data/levelCounts.ts` :

- `countLevelsBySubject(chapters)` construit **une fois** la table
  `matière → (niveau → nombre de chapitres)` en un seul passage ;
- `levelsFor(counts, subjectId, levels)` en extrait la charge initiale.

Les onze vagues (v26, v27, v29, v30, v31, v32, v36, v37, v40, v51, v764)
utilisent désormais ce module. Le reste de la logique — `pickLevel`, ordre,
identifiants, textes — est **inchangé au caractère près**.

## 4. Preuve que rien n’a changé

Le manifeste de la v78.3 est **déterministe** : il enregistre les compteurs, pas
les durées. Après optimisation, il ne diffère que par **deux nombres d’octets de
code** ; tous les compteurs sont identiques :

| Compteur | Avant | Après |
| --- | --- | --- |
| Objets instanciés par l’agrégat | 759 736 | **759 736** |
| `SUBJECTS` | 250 | 250 |
| `CHAPTERS` / `COURSES` / `FICHES` | 150 000 / 150 000 / 150 000 | identiques |
| `QUESTIONS` / `FLASHCARDS` / `ANNALES` / `EXAMS` | 150 145 / 149 075 / 9 570 / 115 | identiques |

Les 117 tests passent, dont ceux qui confrontent ces compteurs à
`app-release.json`.

## 5. Résultat

| Étape | Avant | Après |
| --- | --- | --- |
| X29 | 1 375 ms | **215 ms** |
| X37 | 2 826 ms | **722 ms** |
| X764 | 3 920 ms | **433 ms** |
| **Agrégat complet** | **13 333 ms** | **6 057 ms** |

Sur un téléphone, ce gain se voit directement à l’ouverture : c’est du temps de
processeur retiré du chemin critique, avant le premier écran utile.

## 6. Ce qui reste (lots C et D)

- **Mémoire** : 1 310 Mo pour 759 736 objets — inchangé, car le nombre d’objets
  n’a pas bougé. Le lot C (chargement par matière) reste nécessaire pour cela.
- **Poids** : 6,36 Mo de données compilées, toujours chargées intégralement.
- Le budget de démarrage (`tests/bootBudget.test.mjs`) continue de surveiller le
  paquet ; les seuils seront abaissés quand le lot C réduira le précache.
