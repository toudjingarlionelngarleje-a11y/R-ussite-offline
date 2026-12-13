# Chargement à la demande — lot C′, deuxième brique (v79.2)

**Date** : 22 novembre 2026 · **Version** : 79.2 · **APK** : versionCode 100

Le catalogue est désormais **constructible par matière, et un build restreint
produit exactement le même contenu qu’un build complet — sur les quatre
périmètres testés, y compris à une seule matière.** La condition du chargement à
la demande est remplie. Le branchement des écrans (`loadSubject`) reste le
prochain lot : cette version prépare le terrain et corrige le dernier défaut.

---

## 1. Option A appliquée : les titres sont ancrés sur la matière

La vague v44 dédupliquait les titres de chapitres avec un `Set` amorcé par **tous
les titres du catalogue**. Un chapitre recevait donc un suffixe « (Matière) »
selon ce que **d’autres** matières avaient déjà produit — et ce que contiennent
les autres matières dépend du périmètre chargé.

C’était le dernier point de divergence : dans un périmètre `droit + podologie`,
32 titres de podologie perdaient leur suffixe, entraînant 19 QCM, 19 flashcards
et 8 annales.

**Décision (option A, 22 novembre 2026)** : chaque matière a son propre jeu de
titres. Deux matières peuvent porter le même intitulé de chapitre ; aucun
chapitre n’est renommé à cause d’une autre matière.

### Effet mesuré sur le catalogue complet

| Indicateur | Valeur |
| --- | --- |
| Chapitres de la vague v44 | 71 700 |
| Titres modifiés (perdent le suffixe) | **1 726** |
| Intitulés v44 partagés par plusieurs matières | 100 |
| Titres v44 dupliqués **dans une même matière** | **0** |
| Objets du catalogue | 759 290 (inchangé) |

Exemple : « Défi éclair · Épreuve blanche (Physique) » devient « Défi éclair ·
Épreuve blanche ». Les identifiants, les niveaux, les textes de cours, les
corrigés et les réponses correctes sont inchangés ; seuls changent les intitulés
et les phrases qui les reprennent.

Les quatre doublons d’intitulés qui subsistent dans le catalogue viennent des
vagues `h72` et `c100` de deux matières ; ils précèdent ce travail, ne dépendent
pas du périmètre, et sont signalés dans le rapport plutôt que corrigés ici.

---

## 2. La preuve : quatre périmètres, quatre égalités strictes

`node scripts/scope-proof.mjs` construit le catalogue complet, écrit ses objets
sur disque, puis reconstruit quatre périmètres dans des processus séparés et
compare **objet par objet** (identifiant, textes, `order`, `isPremium`,
`diagramId`, niveau de classe), en comptant les objets **en trop** et les
**fuites**.

| Périmètre | Matières | Objets | Durée | Fuites | Verdict |
| --- | --- | --- | --- | --- | --- |
| `maths` | 1 | 3 060 | 999 ms | 0 | 6/6 tables identiques |
| `svt, maths` | 2 | 6 111 | 1 072 ms | 0 | 6/6 tables identiques |
| `maths, physique, svt` | 3 | 9 162 | 1 157 ms | 0 | 6/6 tables identiques |
| `droit, podologie_soins_pied` | 2 | 6 064 | 1 046 ms | 0 | 6/6 tables identiques |

Catalogue complet : **758 790 objets en 5 826 ms**. Rapport complet :
[`docs/PREUVE-PERIMETRE-v79.2.md`](PREUVE-PERIMETRE-v79.2.md).

---

## 3. Ce que la v79.1 avait déjà posé

- **`buildCatalogue(subjectIds?)`** dans `src/data/index.ts` : le catalogue n’est
  plus construit à l’import, il est fabriqué. Les 40 exports historiques restent
  produits par un appel par défaut, donc aucun écran n’a été cassé.
- **`scopeSubjects(...)`** sur les neuf listes de matières importées : un build
  « maths » ne contient plus 144 matières et 16 040 chapitres, mais 1 et 600.
- **`src/data/stableAnchor.ts`** : ordre canonique figé des 250 matières, utilisé
  comme graine par les annales v45 et v46 à la place d’un index de position.

---

## 4. Qualité

- `npx tsc -b` : 0 erreur.
- **151 tests applicatifs** au vert, dont 5 pour la fabrique (`tests/catalogueFactory.test.mjs`) :
  catalogue complet à 250 matières, build à une matière, build intermédiaire
  strictement égal à la part du catalogue complet, identifiants uniques, titres
  v44 uniques dans chaque matière.
- Budgets de démarrage : 5/5 respectés, plafonds inchangés.
- Empreintes du catalogue : régénérées (`759 290` objets, `CHAPTERS
  e2fca4715959ebc5`, `ANNALES 39f5cb403284be3c`), écart attendu et expliqué par
  les 1 726 titres.

## 5. La suite

1. `loadSubject(id)` asynchrone : sortir les générateurs du démarrage.
2. Rendre les écrans patients : `AuthScreen`, `DashboardScreen`,
   `CourseReaderScreen`, `RevisionPathsScreen`.
3. Traiter les écrans transverses qui lisent tout le catalogue (`OwnerHub`,
   `Onboarding`) — c’est le risque identifié du lot.
4. Mesurer l’ouverture en 4G ×4 / CPU ×4 et le tas, puis **abaisser** les
   plafonds de `tests/bootBudget.test.mjs`.
5. Vérifier le hors-ligne (`public/sw.js`, `public/boot.js`) après le découpage.
