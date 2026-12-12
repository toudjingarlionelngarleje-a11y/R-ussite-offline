# Prototype du chargement par matière — v78.6

**Généré par** `node scripts/subject-slices.mjs` — déterministe, sans horodatage.
Les lots et index sont écrits dans `.cache/slices/` (jamais dans le dépôt).

## 1. Index

| Fichier | Contenu | Brut | Gzip |
| --- | --- | --- | --- |
| `index-core.json` | 250 matières, 115 examens, compteurs | 109 Ko | **17 Ko** |
| `index-titles.json` | titres de tous les chapitres (recherche, listes) | 23 812 Ko | 1 899 Ko |

L’index **léger** (identifiants, noms, compteurs) tient en **17 Ko gzip** :
il peut être chargé avant tout le reste, sans construire un seul objet de contenu.

## 2. Lots par matière

| Matière | Chapitres | QCM | Brut | Gzip | Objets |
| --- | --- | --- | --- | --- | --- |
| `maths` | 600 | 606 | 6 931 Ko | 470 Ko | 3 060 |
| `physique` | 600 | 602 | 6 856 Ko | 477 Ko | 3 051 |
| `svt` | 600 | 602 | 6 940 Ko | 487 Ko | 3 051 |
| `francais` | 600 | 603 | 6 911 Ko | 482 Ko | 3 054 |
| `anglais` | 600 | 603 | 6 759 Ko | 482 Ko | 3 053 |

## 3. Session simulée (index + 5 matière(s))

Mesure faite dans un processus séparé qui ne lit **que** ces fichiers, comme le
ferait l’application après refactor :

| Indicateur | Session simulée | Démarrage actuel |
| --- | --- | --- |
| Poids des fichiers | **4 315 Ko** gzip (58 317 Ko brut) | 6,36 Mo de données compilées |
| Objets instanciés | **15 269** (+ index) | **759 736** |
| Temps de chargement | **554 ms** | ≈ 6 000 ms de construction |
| Mémoire vive | **231 Mo** | ≈ 1 308 Mo |

## 4. Lecture honnête

**Ce que le découpage par matière gagne — et c’est beaucoup :**

- **objets construits** : 15 269 pour 5 matières contre **759 736** aujourd’hui,
  soit **50 fois moins** ;
- **mémoire** : 231 Mo mesurés (dont la base de Node) contre ≈ **1 308 Mo** ;
- **temps** : 554 ms de chargement contre ≈ **6 000 ms** de construction.

**Ce qu’il ne gagne pas : le poids.** C’est la surprise de ce prototype. Une
matière pèse ≈ **470 Ko gzip** en JSON, et une session de cinq matières
**2 399 Ko gzip** — davantage que les **6,36 Mo compilés**
(≈ 2,75 Mo gzip) qui contiennent aujourd’hui *tout* le catalogue. Le JSON est
verbeux : les clés sont répétées 15 000 fois. Deux conséquences :

1. le découpage par matière est une victoire de **mémoire et de temps**, pas de
   bande passante — or c’est exactement le problème des téléphones modestes ;
2. si l’on veut aussi gagner du poids, il faudra un **format compact** (tableaux
   positionnels plutôt qu’objets à clés) ou des **modules JS précalculés** par
   matière, et non du JSON brut.

**L’index des titres n’a rien à faire au démarrage.** 1 899 Ko gzip pour les
150 000 titres : c’est l’index de la **recherche**, à charger quand l’élève
cherche, pas avant. Seul l’index **léger** (17 Ko gzip) mérite d’être
chargé d’entrée de jeu.

**Ce que ce prototype ne prouve pas** : que l’application sait déjà consommer ces
lots. Il faut adapter les écrans et sortir les générateurs du démarrage — c’est
le lot C, estimé à 2 jours.
