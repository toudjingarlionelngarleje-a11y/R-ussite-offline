# v80.23 — Démarrage plus léger (mesuré, et ce qui reste à faire)

Demande : « Rends l'application encore plus rapide. »

Les écrans étaient déjà à 24 ms (v80.22). Le temps restant est **au démarrage**,
et il est dominé par la construction du catalogue lui-même. Cette version en
retire une partie, sans toucher au contenu.

## Ce qui a changé

| Geste | Avant | Après |
|---|---|---|
| Construction au démarrage | 7,52 s | **7,16 s** |
| Mémoire vive au premier écran | 1 265 Mo | **1 190 Mo** |

Deux causes, deux correctifs :

1. **Les 150 000 cours étaient construits avant le premier écran.** Aucun écran
   d'ouverture n'affiche de cours : ils ne servent qu'une fois qu'un élève ouvre
   une matière. `lazyArray()` (`src/data/lazyArray.ts`) les construit au
   **premier accès réel**, une seule fois, avec un comportement de tableau
   strictement identique (`Array.isArray`, `.length`, `.map`, `.filter`,
   `for…of`, indiçage, `JSON.stringify`). Les cours ajoutés à l'ouverture d'une
   matière (mécanisme v80.16) sont mis en attente puis rejoués dans l'ordre : ils
   ne forcent pas la construction et ne sont ni perdus ni dupliqués.
2. **Deux tables de 250 000 clés.** `CHAPTER_CLASS_MAP` et `CHAPTER_SUBJECT_ID`
   étaient des objets JavaScript construits par `Object.fromEntries` puis par
   affectations ; à cette taille, V8 les bascule en mode dictionnaire. Ce sont
   désormais des `Map`, remplies pendant le passage unique sur les chapitres.

## Mesures (node 22, bundle de production, minimum de 3 exécutions)

| Version | Chargement du module de données | Tas après chargement |
|---|---|---|
| v80.22 | 7 496 ms | 1 266 Mo |
| v80.23 | 7 159 ms | 1 190 Mo |

Avec une jeune génération V8 plus large (`--max-semi-space-size=128`), la même
construction tombe à **5 755 ms** : la différence est du ramasse-miettes, donc de
l'allocation. C'est la clé de la suite.

## Ce qui reste, et pourquoi ce n'est pas dans cette version

La construction des **250 000 chapitres** pèse à elle seule ~4,5 s, et chaque
vague (X29 → X80, pack v44) génère ses chapitres *et* leurs cours, fiches, QCM et
cartes d'un seul bloc. Mesuré : `buildCatalogue(['maths'])` — une seule matière —
coûte **53 ms**. Autrement dit, le vrai correctif est de **ne construire que les
matières réellement ouvertes** (≈ 50 ms chacune) au lieu des 250.

Ce chantier change le contrat de la couche de données : `CHAPTERS` cesse d'être
un tableau complet au chargement, et les écrans, les index (`catalogueIndex`) et
les tests qui comptent 250 000 chapitres doivent passer par un accès « matière
par matière » avec un état d'attente. C'est un travail de version entière, pas un
correctif de fin de journée : le faire à moitié afficherait des listes
incomplètes, ce qui serait pire que la lenteur actuelle.

Plan proposé pour la v81 :

1. `ensureSubject(subjectId)` : construit la tranche d'une matière (53 ms
   mesurés) et l'ajoute aux tableaux du catalogue.
2. `chapterCountOf(subjectId)` : compteur immédiat sans construire, pour que la
   bibliothèque affiche ses 250 matières sans rien générer.
3. `catalogueIndex` : index par matière, construits à l'ouverture.
4. Écrans : état « préparation de la matière » pendant les 53 ms.
5. Tests : conserver les totaux 250 000 / 150 000 en forçant la construction
   complète dans les tests de contenu, et vérifier les tranches.

## Livraison

APK `versionCode 131` / `versionName 80.23` — 3 754 407 octets,
SHA-256 `15d422b3a08793264f8436833f35c7f74ab33618ef30fc963aeb8265a5442245`,
cache `secure-v131-1`. `npm test` : 375 tests, 0 échec (5 ignorés). `tsc -b` : 0 erreur.
