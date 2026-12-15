# Vague du lycée — 1 000 chapitres par matière (v80.16)

**Date** : 22 novembre 2026 · **Demande** : « Ajoutes encore des chapitres
supplémentaires, chaque matière doit compter près de 1000 chapitres, met
l'accent sur des chapitres pour le lycée. »

---

## 1. Ce qui change

| Indicateur | Avant (v80.14) | Après (v80.16) |
| --- | --- | --- |
| Chapitres par matière | 600 | **1 000** |
| Chapitres au catalogue | 150 000 | **250 000** |
| Chapitres ajoutés au lycée | — | **92 %** des 100 000 nouveaux |
| Matières | 250 | 250 (inchangées) |
| Examens | 115 | 115 (inchangés) |

Chaque matière reçoit **400 chapitres de plus** : 40 thèmes pris dans ses
propres chapitres (intitulé + résumé réels, priorité aux thèmes déjà situés au
lycée) × 10 étapes de lycée :

1. prérequis du collège à réactiver ;
2. cours de lycée : définitions et cadre ;
3. démonstration et justification ;
4. méthode attendue au baccalauréat ;
5. exercice d’application corrigé ;
6. lecture et découpage du sujet ;
7. pièges fréquents et parades ;
8. synthèse de cycle Seconde → Terminale ;
9. sujet complet type baccalauréat ;
10. objectif mention : révision ciblée.

Les niveaux tournent **Seconde → Première → Terminale** (séries S et L quand la
matière les propose) au lieu d’être équilibrés avec le collège et la licence.
Une matière sans niveau de lycée (licence, master, filière professionnelle)
garde ses propres niveaux : aucun chapitre n’est créé hors de son programme.

Rien n’est supprimé : les 150 000 chapitres de la v80.14 sont toujours là, avec
leurs cours, fiches, QCM et flashcards, et chaque nouveau chapitre reçoit les
siens.

## 2. Le problème mesuré : +1 Go de mémoire vive

Les moteurs existants (`buildCenturionPack`, puis `buildWave`) produisent pour
chaque chapitre un cours de quatre sections, une fiche à onze champs, deux QCM
et une flashcard. Mesures sur cette machine (`node --expose-gc`, tas retenu
après deux collectes, catalogue complet construit à l’import) :

| Variante | Chapitres | Tas retenu | Construction |
| --- | --- | --- | --- |
| v80.14 (référence) | 150 000 | **1 018 Mo** | 6,5 s |
| + vague lycée avec les moteurs existants | 250 000 | **2 111 Mo** (+1 093 Mo) | 10,2 s |
| + vague lycée avec un moteur compact, tout chargé | 250 000 | **1 522 Mo** (+504 Mo) | 8,9 s |
| **+ vague lycée en deux temps (livré)** | 250 000 | **1 167 Mo** (+149 Mo) | 7,0 s |

La première tentative échoue même à se construire avec le tas par défaut de
Node (`FATAL ERROR: Ineffective mark-compacts near heap limit`, 1,86 Go).
Le plan de démarrage v79 vise moins de 300 Mo : ajouter 1 Go n’est pas
livrable, même pour 100 000 chapitres de plus.

## 3. La réponse : deux temps

**Au démarrage**, seuls les 100 000 chapitres sont construits (≈ 500 octets
chacun) : ils apparaissent immédiatement dans les listes, les filtres par
classe, la recherche, les compteurs et le détail d’une matière.

**À l’ouverture d’une matière** (`LibraryScreen` → `ensureLyceeCompanions`), ses
400 cours, 400 fiches, 400 QCM, 400 flashcards et 2 annales sont construits et
ajoutés aux tables existantes :

- **26 ms** mesurés par matière, **+4 Mo** de tas ;
- **une seule fois** : un second appel renvoie `0`, rien n’est dupliqué ;
- les identifiants sont calculés de la même façon dans les deux temps
  (`ch-x80l-<matière>-<n>`, `crs-…`, `fic-…`, `q-…`, `fc-…`), donc chaque
  chapitre pointe vers son cours, sa fiche, son QCM et sa flashcard.

## 4. Contrôles

`tests/lyceeVagueV8016.test.mjs` (9 tests) construit le catalogue et vérifie :

- **1 000 chapitres exactement** dans chacune des 250 matières (250 000 au total) ;
- 100 000 chapitres ajoutés, **400 par matière**, **92 % au lycée**, et **100 %**
  pour toute matière qui propose un niveau de lycée ;
- **aucun identifiant réutilisé**, **aucun numéro d’ordre repris** (les nouveaux
  chapitres commencent après le plus grand `order` de la matière) ;
- les 150 000 chapitres antérieurs sont **tous** présents ;
- les contenus associés se construisent à l’ouverture, une seule fois, et se
  relient au bon chapitre (cours, fiche, QCM, flashcard).

Suite complète : **292 tests au vert**, `tsc -b` sans erreur, build Vite dans
les budgets (`tests/bootBudget.test.mjs`).

## 5. Ce que l’APK reçoit

La vague est **côté contenu embarqué** : elle arrive sur le site et la PWA dès
ce déploiement. L’APK publié reste `versionCode 122` / `versionName 80.14` — il
ne contient pas encore ces 100 000 chapitres ; ils seront embarqués à la
prochaine compilation Android (`scripts/build-android-apk.sh`), sans autre
modification que le numéro de version.
