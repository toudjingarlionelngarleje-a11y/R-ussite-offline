# Coût de la génération d’une matière — v78.8

**Généré par** `node scripts/subject-cost.mjs` (moteur de production
`buildCenturionPack`, trois passes, médiane). Déterministe, sans horodatage.

## 1. La question

La v78.7 a fermé la porte au précalcul des données (115 Mo gzip pour 250
matières, **43×** le catalogue compilé : le catalogue est petit *parce qu’il est
généré*). Le découpage doit donc porter sur les **générateurs**. Reste à savoir
ce que coûte réellement la génération d’une matière — sans quoi le lot C″ serait
un pari.

## 2. Mesure

Charge : **600 chapitres** — la taille exacte d’une matière du catalogue
(150 000 chapitres ÷ 250 matières) — avec leurs cours, fiches, QCM, flashcards
et annales, produits par le moteur de production.

| Indicateur | Mesuré |
| --- | --- |
| Objets produits | **3 003** |
| Temps (médiane de 3 passes) | **11 ms** |
| Passes brutes | 9 ms · 11 ms · 14 ms |
| Coût par objet | **3.7 µs** |
| Mémoire après GC | 3,8 Mo de tas, 69,4 Mo de RSS |

## 3. Ce que cela implique

- **Une matière se génère en 11 ms**, pas en 6 000 ms : le démarrage actuel paie
  la génération des 250 matières dont l’élève n’ouvrira qu’une poignée.
- **Cinq matières** (le profil d’un élève réel mesuré en v78.6) coûteraient
  **55 ms** et 15 015 objets — à comparer aux **759 736 objets** et
  **≈ 6 000 ms** d’aujourd’hui.
- Le coût par objet (3.7 µs) est du même ordre que celui mesuré sur l’agrégat
  complet (≈ 8 µs) : le moteur ne devient pas plus lent sur une petite charge, il
  fait simplement moins de travail.

## 4. Ce que cette mesure ne prouve pas

- Elle mesure **le moteur**, pas la chaîne complète : onze vagues, des
  dépendances entre elles (chaque vague numérote à la suite de la précédente) et
  des modules de données statiques. Le filtrage de la chaîne par matière reste à
  faire **et à prouver identique** (comparaison au manifeste déterministe).
- Elle ne présage pas du temps de démarrage final : il faudra y ajouter le
  chargement de l’index (17 Ko gzip), l’évaluation du module de la matière et
  l’affichage.

## 5. Étape suivante (lot C″)

1. Filtrer la chaîne des onze générateurs par une liste de matières ;
2. prouver l’identité : le catalogue filtré sur `maths` doit être **strictement
   égal** à la part `maths` du catalogue complet (mêmes identifiants, mêmes
   textes, mêmes octets au manifeste) ;
3. mesurer le démarrage réel avec un seul module de matière chargé.
