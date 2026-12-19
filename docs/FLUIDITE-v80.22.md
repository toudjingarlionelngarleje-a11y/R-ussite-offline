# v80.22 — Fluidité : un index au lieu de 250 000 parcours

Demande : « Certaines fonctionnalités sont lentes. »

Rien n'a été retiré : les 250 matières, 250 000 chapitres, 150 000 cours,
150 000 fiches, 150 145 questions, 149 075 cartes de révision et 9 570 annales
restent entiers. Le travail porte uniquement sur **la façon de les retrouver**.

## Le problème

Chaque écran reparcourait le catalogue complet à chaque affichage :

| Geste | Coût avant |
|---|---|
| Ouvrir la bibliothèque | 335,5 ms (compteurs + filières + langues, 17 × 250 000 tests) |
| Chercher dans les fiches | 351,8 ms (normalisation du texte à chaque frappe) |
| Ouvrir le lecteur de cours | 643,2 ms pour retrouver les 600 cours du dossier |
| `CHAPTERS.find(…)` pour un chapitre | 12,3 ms, répété pour chaque enregistrement |
| `<select>` des 250 matières (fiches) | 666,8 ms |

## Le correctif

`src/data/catalogueIndex.ts` construit **une seule fois** des index
(identifiant → enregistrement, matière → chapitres, chapitre → cours / fiches /
QCM, texte normalisé des fiches, statistiques par classe et par filière) puis les
sert en temps constant. Les écrans ne parcourent plus les tableaux :

- `LibraryScreen` : `chapterClassStats()` (un seul passage) et `chapterSubjects()` (caché) ;
- `FicheViewerScreen` : texte de recherche normalisé une fois, plus à chaque frappe ;
- `CourseReaderScreen` : cours du dossier par index ;
- `FavoritesNotesScreen`, `AnnalesScreen`, `FlashcardsScreen`, `TeacherScreen`,
  `DashboardScreen`, `CommunityAdminScreen`, `ActiveMethodScreen`,
  `DiagnosticScreen`, `GeneratorScreen`, `OwnerHubScreen`,
  `ChapterPracticeCard` : `pickById`, `questionById`, `annaleById`,
  `chaptersOfSubject`, compteurs mémoïsés ;
- `FavoritesNotesScreen` : `pickById` respecte l'ordre des identifiants demandés.

## Gains mesurés (node, bundle de production)

| Geste | Avant | Après |
|---|---|---|
| Bibliothèque, montage complet | 335,5 ms | **24,0 ms** |
| `chapterClassStats()` | ≈ 143 ms | **64,4 ms** au premier appel, 0,0 ms ensuite |
| Lecteur de cours (600 cours) | 643,2 ms | **0,5 ms** |
| Recherche des fiches | 351,8 ms | **37,8 ms** (normalisation initiale 426,5 ms, une seule fois) |
| `<select>` des fiches | 666,8 ms | **7,1 ms** |
| `chapterSubjects()` | 17 parcours | **7,5 ms** puis 0 ms |

## Exactitude vérifiée

`tests/perfCatalogueV8022.test.mjs` (13 tests) compare chaque index au parcours
naïf : 17 classes, 250 matières, `premiumTotal` = 149 678, `premiumBySubject`,
60 matières × 8 classes, ordre de `chaptersOfSubject`, QCM / cours / fiches par
chapitre, `chapterById`, cache, seuils de vitesse et gardes de source sur les
écrans. Zéro écart.

## Limite assumée

La première ouverture de l'application paie la construction du catalogue
(≈ 9 s dans un profil CPU node, dont la moitié en ramasse-miettes) : c'est une
limite intrinsèque du volume, traitée en amont par le chargement progressif.
Les écrans suivants sont immédiats.

## Livraison

APK `versionCode 130` / `versionName 80.22` — 3 754 408 octets,
SHA-256 `cca2319fe559f57b84100aa00cdfd994c37c817c20c112b1003b49b74b659d49`,
cache `secure-v130-1`. `npm test` : 364 tests, 0 échec (4 ignorés). `tsc -b` : 0 erreur.
