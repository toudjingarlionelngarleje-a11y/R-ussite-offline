# v80.24 — Quiz : choisir sa matière et son chapitre

Demande : « Concernant la partie du Quiz, la partie de Toutes les matières, faut
que l'utilisateur ait la possibilité de choisir la matière et le chapitre qu'il
va travailler dessus. »

## Ce qui bloquait, dans le code

| Constat | Effet pour l'élève |
|---|---|
| `SUBJECTS.filter((s) => … isSubjectDownloaded(s.id))` dans le sélecteur de matière | Sur une installation neuve, **aucune** matière n'est proposée : seule l'entrée « Toutes les matières » reste |
| `filteredChapters = CHAPTERS.filter(...)` | Une option par chapitre du catalogue entier (**250 000**) dès que « Toutes les matières » est choisi |
| `notify('Télécharge … une fois avec la connexion')` au lancement | Une matière choisie est refusée… alors que son contenu est embarqué depuis la v78.1 |
| `pool.slice(0, count)` | Une fois la matière et le chapitre choisis, l'élève retombait toujours sur les mêmes premières questions |

## Ce qui change

1. **Matière** : les 250 matières sont proposées, groupées par classe
   (`<optgroup>` Sixième → Master, plus « Autres matières » pour les niveaux hors
   barème). Aucune matière n'est perdue ni dupliquée.
2. **Matière choisie = matière disponible** : le contenu étant déjà dans
   l'application, un geste suffit à l'inscrire comme disponible hors ligne
   (`downloadSubjectBundle`), sans réseau et sans attente. Le message qui
   refusait la session a disparu.
3. **Chapitre** : la liste vient de l'index de la seule matière choisie
   (`chaptersOfSubject`, v80.22) — plus jamais du catalogue entier. Une
   recherche (insensible à la casse et aux accents) filtre les 1 000 chapitres,
   80 propositions sont rendues et le total est annoncé (« 80 affichés sur
   137 »). Sans matière choisie, le champ est désactivé avec la consigne
   « Choisis d'abord une matière pour viser un chapitre précis ».
4. **Tirage des questions** : sans remise, sans doublon, sans copier le pool
   (jusqu'à 150 000 objets), avec un garde-fou si la source aléatoire se répète.

La logique est sortie du composant dans `src/lib/practicePicker.ts` pour être
vérifiable : `groupSubjectsByClass`, `searchChapters`, `pickQuestionIds`.

## Vérifications

`tests/quizChoiceV8024.test.mjs` — 16 tests : regroupement (aucune matière
perdue, ordre des classes, groupes vides masqués), recherche (accents, casse,
borne de 80, total exact, mot inconnu), tirage (sans doublon, reproductible,
pool non modifié, pool plus petit que la demande), et gardes de source sur
`PracticeScreen` (plus de `CHAPTERS.filter`, plus de `filteredChapters`, plus de
message bloquant, `<optgroup>` présent, `pickQuestionIds` utilisé).

Suite complète : **391 tests, 0 échec**. Typage `tsc -b` : 0 erreur. Build de
production et budgets de démarrage au vert.

## Livraison

APK `versionCode 132` / `versionName 80.24` — 3 754 408 octets,
SHA-256 `687b2ef7e3aa66bb6a250f72434be99a6ac11a7bc358bb4ee7f8937bf682bf33`,
cache `secure-v132-1`.
