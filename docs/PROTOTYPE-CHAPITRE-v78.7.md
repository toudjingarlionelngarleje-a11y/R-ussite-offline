# Prototype du chargement par chapitre — v78.7

**Généré par** `node scripts/chapter-slices.mjs` — déterministe, sans horodatage.
Lots écrits dans `.cache/slices/chapters/` (jamais dans le dépôt).

## 1. Pourquoi descendre jusqu’au chapitre

Deux mesures ont fermé les pistes précédentes :

| Piste | Résultat mesuré | Verdict |
| --- | --- | --- |
| Découper par **famille** | `maths` demande 18 familles / **5 170 Ko** sur 6,36 Mo | écarté (v78.3) |
| Découper par **matière** | 15 269 objets au lieu de 759 736, mais **470 Ko gzip par matière** | gain mémoire, pas de poids (v78.6) |
| **Format compact** (table de chaînes) | brut 6 582 → 4 686 Ko (**−29 %**) mais gzip 470 → 450 Ko (**−4 %**) | inutile : gzip exploite déjà la redondance |

Reste la granularité de l’usage réel : **un écran affiche un chapitre**. Il n’a
pas besoin des 599 autres chapitres de la matière, encore moins des 249 autres
matières.

## 2. Lots de chapitre

| Matière | Chapitres | Index des titres (gzip) | Min | Médian | p95 | Max | Objets / chapitre |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `maths` | 600 | 15 Ko | 2 Ko | 3 Ko | 4 Ko | 4 Ko | 5 |
| `physique` | 600 | 16 Ko | 2 Ko | 3 Ko | 4 Ko | 4 Ko | 5 |

Un chapitre complet — cours, fiche, QCM, flashcards — pèse **3 Ko gzip** en médiane,
pour **5 objets**. Le pire chapitre de `maths` monte à 4 Ko gzip.

Somme de tous les lots de chapitre : **3 582 Ko gzip** pour 1 200 chapitres et
5 975 objets (les matières mesurées).

## 3. Session d’étude simulée

Index léger + index des titres de `maths` + dix chapitres, lus dans un processus séparé :

| Indicateur | Session d’étude | Démarrage actuel |
| --- | --- | --- |
| Poids | **60 Ko gzip** | 6,36 Mo compilés (≈ 2,75 Mo gzip) |
| Objets instanciés | **902** | 759 736 |
| Temps de chargement | **8 ms** | ≈ 6 000 ms |
| Mémoire vive | **44 Mo** | ≈ 1 308 Mo |

## 4. L’arithmétique qui change tout

La tentation suivante serait de **précalculer les lots au build** et de les
livrer. Ce tableau l’interdit :

| | Mesuré |
| --- | --- |
| Une matière en JSON | ≈ **6 931 Ko brut**, **470 Ko gzip** (600 chapitres) |
| Extrapolation aux 250 matières | ≈ **115 Mo gzip** |
| Catalogue compilé actuel | **6,36 Mo brut**, **≈ 2,75 Mo gzip** |

Le catalogue actuel est *petit parce qu’il est généré* : 150 000 chapitres sont
synthétisés par du code de quelques mégaoctets, pas stockés. Le précalculer le
rend **43 fois plus lourd**. Même en supposant les autres
matières trois fois plus légères que `maths` (l’une des plus grosses),
on resterait à ≈ **38 Mo gzip** : hors de question sur un forfait mobile.

**Conséquence : on ne découpe pas les données, on découpe les générateurs.**

- **index léger** précalculé : **17 Ko gzip** — c’est le seul artefact à figer au build ;
- le module d’une matière (son générateur) est importé **à la demande** : il
  synthétise ≈ 3 000 objets en quelques dizaines de millisecondes ;
- les 249 autres matières ne sont jamais instanciées tant que l’élève n’y va pas.

Le coût du chantier : découper les onze générateurs en points d’entrée par
matière (ils bouclent aujourd’hui sur toutes les matières), puis rendre les
écrans asynchrones. **Lot C′, 2 jours.** C’est un travail de code, pas de
contenu : aucun chapitre, QCM ni fiche n’est réécrit.

### Ce qu’on garde de ce prototype

1. La granularité utile est **la matière générée à la demande**, pas le chapitre
   précaché : 1 200 fichiers de chapitre pèsent 3 582 Ko gzip (la compression perd son
   contexte d’un fichier à l’autre), contre 940 Ko pour les deux matières entières.
2. L’index d’une matière (600 titres) tient en **15 Ko gzip** : la liste des chapitres
   s’affiche instantanément, sans générer un seul cours.
3. La session mesurée — index + titres + dix chapitres — coûte **60 Ko gzip** et
   **902 objets** : elle donne la cible du lot C′ (charge utile réelle d’un élève).
