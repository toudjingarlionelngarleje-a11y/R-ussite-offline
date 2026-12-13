# Inventaire du catalogue — v79.0, lot A

**Généré par** `node scripts/data-manifest.mjs` — fichier **déterministe** (aucun
horodatage) : la CI vérifie qu’il correspond au code avec `--check`.
**Source de vérité** : les imports de `src/data/index.ts`, compilés et exécutés
famille par famille. Ne pas modifier à la main : relancer le script.

## Totaux mesurés

| Indicateur | Valeur |
| --- | --- |
| Familles de contenu | **55** |
| Modules importés par `index.ts` | **57** |
| Code de données compilé (minifié) | **7,56 Mo** |
| Objets instanciés au démarrage | **57 631** |
| Matières distinctes couvertes (union des familles) | **161** |
| Poids compilé de l’**agrégat** `index.ts` | **6,46 Mo** |
| Objets instanciés par l’**agrégat** | **759 736** |
| Évaluation de l’agrégat (poste de mesure) | **5 042 ms** |
| Mémoire vive de l’agrégat | **1 305 Mo** |

## Les 25 familles les plus lourdes

| Famille | Modules | Poids compilé | Éléments | Matières |
| --- | --- | --- | --- | --- |
| `megaExpansion50` | 1 | 1 203 Ko | 8 117 | 51 |
| `centurion100` | 1 | 1 053 Ko | 11 620 | 66 |
| `hyperExpansion72` | 1 | 944 Ko | 9 305 | 60 |
| `curriculumExpansion` | 1 | 723 Ko | 2 925 | 51 |
| `millennium100` | 1 | 420 Ko | 17 212 | 51 |
| `extensionV36` | 1 | 216 Ko | 0 | 0 |
| `extensionV764` | 1 | 213 Ko | 0 | 0 |
| `languagesV65` | 2 | 178 Ko | 28 | 0 |
| `extensionV37` | 1 | 132 Ko | 0 | 0 |
| `extensionV32` | 1 | 121 Ko | 0 | 0 |
| `extensionV29` | 1 | 117 Ko | 0 | 0 |
| `extensionV30` | 1 | 116 Ko | 0 | 0 |
| `extensionV39` | 1 | 111 Ko | 65 | 61 |
| `ultraCatalog` | 1 | 103 Ko | 108 | 18 |
| `extensionV40` | 1 | 100 Ko | 0 | 0 |
| `extensionV27` | 1 | 99 Ko | 0 | 0 |
| `horizonCatalog` | 1 | 99 Ko | 108 | 24 |
| `extensionV26` | 1 | 98 Ko | 0 | 0 |
| `apexCatalog` | 1 | 98 Ko | 108 | 21 |
| `summitCatalog` | 1 | 97 Ko | 108 | 20 |
| `languagesV51` | 2 | 95 Ko | 12 | 0 |
| `zenithCatalog` | 1 | 94 Ko | 108 | 21 |
| `extensionV25` | 1 | 93 Ko | 0 | 0 |
| `lyceeStreams` | 1 | 92 Ko | 2 084 | 12 |
| `extensionV24` | 1 | 89 Ko | 0 | 0 |

## Familles de constructeurs

Plusieurs familles n’exportent pas de tableaux mais des **fonctions**
(`buildExtensionV36`, `buildBoostV29`, `buildNewSubjectsV25`…). Elles
n’apparaissent donc qu’avec un poids de code et « 0 élément » : leur contenu est
fabriqué par l’agrégat, et c’est pour cela que l’union des familles couvre 161
matières alors que le catalogue publié en compte 250. Le lot B devra traiter ces
familles comme des **producteurs** (à appeler après chargement), pas comme des
tableaux à découper.

## Contrôle avec les compteurs publiés

L’agrégat produit ces tableaux ; ils doivent correspondre aux chiffres annoncés
dans `app-release.json` et dans le README (à une version de décalage près) :

| Tableau agrégé | Éléments |
| --- | --- |
| `QUESTIONS` | 150 145 |
| `CHAPTERS` | 150 000 |
| `COURSES` | 150 000 |
| `FICHES` | 150 000 |
| `FLASHCARDS` | 149 075 |
| `ANNALES` | 9 570 |
| `REVISION_EXPRESS_PATHS` | 250 |
| `REVISION_PATHS` | 250 |
| `SUBJECTS` | 250 |
| `EXAMS` | 115 |

## Ce que cela implique pour le découpage (lot B)

- Les familles listées ci-dessus sont **indépendantes** : chacune peut devenir un
  morceau chargé à la demande sans toucher aux autres.
- La colonne « Matières » indique déjà ce qu’un écran de matière devra charger :
  c’est la table de correspondance `matière → familles` du lot C.
- Les familles à **0 matière** sont des catalogues transverses (chemins de
  révision, savoir du coach, langues) : à traiter séparément, jamais dans le
  chemin critique d’une matière.

Détail complet (exports, tableaux, erreurs éventuelles) : `src/data/manifest.json`.
