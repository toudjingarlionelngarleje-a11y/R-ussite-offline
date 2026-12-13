# Plan P0-1 — démarrer vite : charger le catalogue à la demande

**Cible :** v79.0 → v79.3 · **Statut :** **lot A livré (v78.3)**, **profil et deux optimisations livrés (13,3 s → 6,0 s)**, **prototype du lot C mesuré (15 269 objets au lieu de 759 736)**

L’audit v78.0 a mesuré le défaut le plus lourd de l’application : le démarrage.
Ce document est le plan de travail du chantier qui le corrige. Il existe parce
que la v78.2 a d’abord posé le filet (CI + budgets) sans lequel ce refactor ne
peut pas être tenté sans risque.

## 1. Mesure de départ (v78.3, `scripts/data-manifest.mjs`)

L’inventaire exécute chaque famille séparément puis l’agrégat entier : il mesure
le démarrage au lieu de l’estimer. Résultat : **759 736 objets**, **12,8 s**
d’évaluation et **≈ 1,3 Go** de mémoire vive pour l’agrégat, contre 57 579 objets
et 7,45 Mo pour l’ensemble des familles prises une à une. L’écart est le coût du
contenu **dérivé** (exercices manquants, chemins de révision, fiches) fabriqué
par `index.ts` au démarrage.

Mesures du paquet (build de production v78.2) :

| Indicateur | Valeur mesurée | Plafond v78.2 |
| --- | --- | --- |
| Fichiers JavaScript produits | **83** | 100 |
| Poids JavaScript brut | **7,91 Mo** | 9,40 Mo |
| Poids JavaScript gzip | **2,75 Mo** | 3,25 Mo |
| Morceau d’entrée `index-*.js` | **1 459 Ko** (438 Ko gzip) | 1 620 Ko |
| Plus gros morceau de données | **1 108 Ko** (`data-mega50`) | 1 620 Ko |
| Poids total précaché par le Service Worker | **9,14 Mo** (100 entrées) | 9,82 Mo |

À quoi cela correspond côté machine (mesures de l’audit) : **600 000 objets**
instanciés au démarrage, **≈ 1 Go de tas**, **14,7 s** d’évaluation sur un poste
bridé à 1/6 de sa vitesse — un téléphone modeste met donc plusieurs secondes
avant le premier écran utile.

Cause exacte : `src/data/index.ts` (1 372 lignes) importe **statiquement** toutes
les familles de contenu (noyau, extensions v19 → v47, `ultra`, `apex`, `zenith`,
`summit`, `horizon`, `megaExpansion50`, `centurion100`, `millennium100`,
`hyperExpansion72`, `curriculumExpansion`, `revisionPaths`, `coachKnowledge`,
`languages`) et construit tous les tableaux à l’import. Le découpage Vite actuel
sépare bien ces familles en morceaux distincts, mais **tous sont importés
statiquement** : le navigateur les télécharge et les évalue avant de peindre.

## 2. Principe retenu

> **Ne jamais afficher un écran dont les données ne sont pas encore là.**
> Le catalogue devient un **service**, pas un import.

1. Un **noyau** minimal reste statique : matières, examens, niveaux, catégories,
   réglages, libellés. Cible : moins de 200 Ko bruts.
2. Chaque **famille de contenu** déclare les matières qu’elle fournit, générée par
   script (`scripts/data-manifest.mjs`) — pas à la main : 57 dossiers, 250 matières.
3. Une **façade asynchrone** `src/data/catalog.ts` expose
   `loadSubjects(subjectIds): Promise<void>` et un cache mémoire. Elle sait
   quelles familles charger pour une matière donnée et ne charge qu’elles.
4. Les écrans consomment le catalogue par un **hook** (`useCatalog()`), jamais par
   import direct ; le chargement d’un écran déclenche celui des matières dont il a
   besoin, avec un écran d’attente déjà existant (`LoadingScreen`).
5. Le Service Worker garde le précache complet **en arrière-plan** (mécanisme
   `PRECACHE_DEFERRED` déjà en place), pour que le hors-ligne ne régresse pas.

## 3. Étapes livrables

| Lot | Contenu | Sortie vérifiable | Durée |
| --- | --- | --- | --- |
| **A** ✅ | `scripts/data-manifest.mjs` : inventorie chaque famille (poids compilé, matières, éléments) et écrit `src/data/manifest.json` + `docs/INVENTAIRE-DONNEES-v79.md` | **livré en v78.3** — 54 familles, 759 736 objets mesurés, table « matière → familles » | ½ j |
| **B** | Profil par étape + suppression des parcours redondants dans les onze vagues (`src/data/levelCounts.ts`) | **fait en v78.4** : agrégat 13,3 s → **6,1 s**, compteurs identiques | 1 j |
| **B″** | Profil CPU + nettoyage des intitulés sans expression régulière (`cleanV44Theme`) | **fait en v78.5** : 7,2 s → **6,0 s**, équivalence vérifiée sur 299 086 titres | ½ j |
| **B′** | Séparer `src/data/index.ts` en `core.ts` statique + chargeurs par famille | `index` sous 400 Ko, tests verts | 1 j |
| **C** | Prototype mesuré : index léger (17 Ko gzip) + lots par matière (~470 Ko gzip chacun) | **fait en v78.6** : session de 5 matières = 15 269 objets, 554 ms, 231 Mo | ½ j |
| **C″-0** | Mesures préalables : coût d’une matière (**11 ms, 3 003 objets**) et preuve du filtrage sur v19 (**order 601 ≠ 121**) | **fait en v78.8** | ½ j |
| **C″-1** | Périmètre de matières `scope.ts` + preuve objet par objet : 4 tables strictement égales, 2 défauts localisés | **fait en v78.9** | 1 j |
| **C″-2** | Corrections : ancrage stable des QCM de couverture (option A, 975 réponses vérifiées) + instantané des annales v39 → **preuve stricte sur 6 tables/6** | **fait en v79.0** | 1 j |
| **C″** | Brancher le chargement à la demande (découper les **générateurs** par matière) (11 builders) : import à la demande, index précalculé | mesuré v78.7 : générer coûte ~8 µs/objet, un précalcul complet pèserait 115 Mo gzip (43× le catalogue) | 2 j |
| **C′** | Façade `catalog.ts` + `useCatalog()` ; migration des 9 fichiers consommateurs (`AppContext`, `adaptiveEngine`, `owner`, 6 écrans) ; générateurs sortis du démarrage (précalcul au build) | chaque écran charge ce qu’il affiche | 2 j |
| **D** | AppContext : suppression des tableaux complets en mémoire (`QUESTIONS`, `FICHES`, `ANNALES` dérivés → accès par matière) ; plan de charge au premier écran | tas mesuré sous 300 Mo | 1 j |

## 4. Critères d’acceptation

- `index-*.js` **< 400 Ko bruts**, précache initial (squelette) **< 1,5 Mo**.
- Ouverture jusqu’au tableau de bord **< 2 s** sur profil réseau 4G bridé ×4 et
  processeur ×4 ralenti (mesure reproductible, scriptée).
- Tas mémoire au démarrage **< 300 Mo** (contre ≈ 1 Go).
- **Aucune régression hors-ligne** : après la première ouverture complète, tout
  reste utilisable sans réseau (vérifié écran par écran).
- Les budgets `tests/bootBudget.test.mjs` sont **abaissés** aux nouveaux seuils,
  jamais relevés.

## 5. Risques et parades

| Risque | Parade |
| --- | --- |
| Un écran s’affiche avec des données vides | `useCatalog()` rend un état `loading`, jamais un tableau vide silencieux |
| Le hors-ligne régresse (matière jamais ouverte) | précache complet en arrière-plan conservé + test navigateur hors-ligne |
| Régression de comportement invisible | CI v78.2 obligatoire, plus 12 tests de non-régression sur les compteurs du catalogue (250 matières, 150 000 chapitres, 150 145 QCM…) |
| Chantier trop long d’un seul bloc | quatre lots livrables, chacun déployable seul, du plus sûr (A) au plus profond (D) |

## 6. Ce qui n’est pas dans ce chantier

- La refonte visuelle, l’accessibilité fine (P1), la clé IA réelle (P1-1) : sujets
  distincts, listés dans `docs/ANALYSE-APP-v78.0.md`.
- La réduction du contenu : les 250 matières et les 150 000 chapitres sont le
  produit. On change **quand** on les charge, jamais **ce qu’on** charge.
