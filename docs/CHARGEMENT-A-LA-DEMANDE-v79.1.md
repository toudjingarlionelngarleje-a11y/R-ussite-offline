# Chargement à la demande — lot C′, première brique (v79.1)

**Date** : 22 novembre 2026 · **Version** : 79.1 · **APK** : versionCode 99

Cette version ne branche pas encore l’écran sur des matières chargées à la
demande. Elle rend le catalogue **constructible par matière** et corrige trois
défauts que la v79.0 avait laissés — dont deux qu’elle avait annoncés comme
résolus. Le contenu du catalogue complet est **strictement inchangé** : même
nombre d’objets, mêmes empreintes SHA-256, table par table.

---

## 1. Ce qui a changé dans le code

### `buildCatalogue(subjectIds?)`

`src/data/index.ts` ne construit plus le catalogue au moment de l’import : il
expose une fabrique.

```ts
import { buildCatalogue } from './data';

const maths = buildCatalogue(['maths']);   // 1 matière
const tout = buildCatalogue();             // catalogue complet, comportement historique
```

Le module exporte toujours les 40 symboles historiques (`CHAPTERS`, `COURSES`,
`SUBJECTS`, …), produits par un appel par défaut — aucun écran n’a besoin d’être
modifié pour continuer à fonctionner. C’est ce qui rend la bascule progressive
possible : brancher un écran sur `buildCatalogue` est un changement local, pas
une réécriture du catalogue.

| Périmètre | Matières | Chapitres | Cours | QCM | Objets | Durée |
| --- | --- | --- | --- | --- | --- | --- |
| `['maths']` | 1 | 600 | 600 | 606 | 3 060 | 1 022 ms |
| `['svt', 'maths']` | 2 | 1 200 | 1 200 | 1 208 | 6 111 | 1 174 ms |
| `['maths', 'physique', 'svt']` | 3 | 1 800 | 1 800 | 1 810 | 9 162 | 1 189 ms |
| *(défaut)* | 250 | 150 000 | 150 000 | 150 145 | 758 790 | 5 826 ms |

### `src/data/stableAnchor.ts` — ordre canonique figé

Les générateurs d’annales `buildLyceePapersV45` et `buildExamPapersV46`
choisissaient leurs questions avec l’**index de la matière dans la liste
reçue** (`subjects.forEach((subject, subjectIndex) => …)`, puis
`subjectIndex * 17` ou `* 19`). Conséquence : la même matière recevait d’autres
questions selon le périmètre chargé.

Le correctif ne change pas le contenu : la liste des 250 identifiants de
matières, dans l’ordre où le catalogue complet les construit, est **figée dans
le fichier** (environ 6 Ko). `stableSubjectAnchor(id)` renvoie la position de la
matière dans cet ordre — donc exactement la valeur qu’utilisait la v79.0 en build
complet, et la même valeur en build restreint.

Vérification : l’empreinte `ANNALES` est revenue à `1cd5288dbe72b753`, celle de
la v79.0. Le contenu n’a pas bougé, seule sa dépendance au périmètre a disparu.

### `scopeSubjects(...)` — la fuite corrigée

Les générateurs de la vague v76 ajoutent des matières **entièrement rédigées**
(`NEW_SUBJECTS_V24` … `NEW_SUBJECTS_V762`, `LANGUAGE_SUBJECTS`,
`LANGUAGE_SUBJECTS_V65`). Ces neuf listes étaient importées telles quelles : un
build restreint les ajoutait quand même au catalogue.

Mesure avant correction, avec `CATALOGUE_SUBJECTS=maths` :

| | Avant | Après |
| --- | --- | --- |
| Matières | **144** | **1** |
| Chapitres | **16 040** | **600** |
| Objets d’une autre matière (fuite) | **15 440** | **0** |

La fuite existait déjà en v78.9 et en v79.0 ; la v79.0 ne la voyait pas parce que
sa comparaison ne comptait que les identifiants attendus, jamais les intrus.

---

## 2. La preuve, refaite et élargie

`node scripts/scope-proof.mjs` construit le catalogue complet, écrit ses objets
sur disque, puis reconstruit **quatre périmètres** dans des processus séparés et
compare **objet par objet**.

| Périmètre | Objets | Fuites | Verdict |
| --- | --- | --- | --- |
| `maths` | 3 060 | 0 | 6 tables sur 6 identiques |
| `svt, maths` | 6 111 | 0 | 6 tables sur 6 identiques |
| `maths, physique, svt` | 9 162 | 0 | 6 tables sur 6 identiques |
| `droit, podologie_soins_pied` | 6 064 | 0 | 32 titres de chapitres divergent |

**Trois périmètres sur quatre** reproduisent le catalogue complet au champ près,
pour la première fois dans un périmètre à **une seule matière** — le cas qui
compte pour le chargement à la demande.

Le quatrième révèle un défaut réel, décrit ci-dessous. Rapport complet :
[`docs/PREUVE-PERIMETRE-v79.1.md`](PREUVE-PERIMETRE-v79.1.md).

---

## 3. Le défaut restant, nommé

`buildExtensionV44` déduplique les titres de chapitres avec un `Set` amorcé par
**tous les titres du catalogue**. En périmètre réduit, moins de collisions sont
détectées, et un titre qui portait son suffixe de matière le perd :

```
complet : Contre-exemple · Épreuve blanche (Podologie)
restreint : Contre-exemple · Épreuve blanche
```

32 chapitres de podologie sont dans ce cas, et entraînent 19 QCM, 19 flashcards
et 8 annales (textes dérivés du titre).

Deux corrections possibles, aucune n’est neutre :

1. **Ancrer la déduplication sur la matière** — déterministe et peu coûteux, mais
   environ huit mille titres changent dans le catalogue complet.
2. **Figer les titres** — contenu identique au caractère près, mais de l’ordre de
   2 Mo de données en plus dans le paquet.

C’est le même arbitrage que l’option A de la v79.0, et il demande la même
décision explicite. Tant qu’il n’est pas tranché, **aucun écran ne sera branché
sur un chargement partiel du catalogue** : le bénéfice de performance ne justifie
pas un contenu qui dépend de ce qu’on a chargé.

---

## 4. Qualité

- `npx tsc -b` : 0 erreur.
- **150 tests applicatifs** au vert, dont 4 nouveaux (`tests/catalogueFactory.test.mjs`) :
  le catalogue complet garde ses 250 matières ; un build à une matière n’en
  contient qu’une ; un build à trois matières contient exactement la part du
  catalogue complet ; les identifiants sont uniques.
- Budgets de démarrage : 5/5 respectés, plafonds inchangés (JS ≤ 9,40 Mo,
  index ≤ 1 620 Ko, précache ≤ 10,30 Mo).
- Empreintes du catalogue : **inchangées**, `759 290` objets.

## 5. La suite

1. Arbitrer le défaut v44 (contenu modifié, ou titres figés).
2. `loadSubject(id)` asynchrone : sortir les générateurs du démarrage, rendre les
   écrans patients (`AuthScreen`, `DashboardScreen`, `CourseReaderScreen`,
   `RevisionPathsScreen`), vérifier les écrans transverses (`OwnerHub`,
   `Onboarding`) qui lisent tout le catalogue.
3. Mesurer l’ouverture en 4G ×4 / CPU ×4 et le tas, puis **abaisser** les
   plafonds de `tests/bootBudget.test.mjs` en conséquence.
