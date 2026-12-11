# v76.4 — Programme officiel de 1ère S (Tchad) dans chaque matière

**Date** : 22 novembre 2026 · **Version** : 76.4 · **Code APK** : 83
**Objectif** : porter **chacune des 250 matières** de 520 à **600 chapitres** en y ajoutant les
chapitres réellement au programme de la **classe de 1ère S** au Tchad, en référence au
**Lycée Sacré-Cœur (N’Djamena)**.

## 1. Ce qui a été ajouté

| Élément | Avant (v76.3) | Après (v76.4) |
| --- | --- | --- |
| Chapitres par matière | 520 | **600** |
| Chapitres au catalogue | 130 000 | **150 000** |
| Cours / fiches | 130 000 / 130 000 | **150 000 / 150 000** |
| QCM | 130 145 | **150 145** |
| Flashcards | 129 075 | **149 075** |
| Annales | 9 070 | **9 570** |
| Examens | 115 | 115 |
| Matières / langues | 250 / 50 | 250 / 50 |

Chaque matière reçoit **8 séquences de 1ère S × 10 étapes = 80 chapitres**, tous classés
au niveau **`1ere-s`** et numérotés à la suite des 520 chapitres existants (ordres 521 à 600).

## 2. Les dix étapes d’une séquence

1. **Ouverture de la séquence** — place dans la progression annuelle, capacités visées.
2. **Cours et capacités exigibles** — notion exacte, domaine de validité.
3. **Activité expérimentale et mesure** — protocole, répétitions, incertitudes.
4. **Exercice type du contrôle** — énoncé de 1ère S, rédaction complète.
5. **Méthode attendue par le correcteur** — critères de correction.
6. **Analyse de document** — nature, source, date, confrontation à la notion.
7. **Évaluation par compétences** — indicateurs et preuves observables.
8. **Devoir surveillé de deux heures** — gestion du temps.
9. **Remédiation ciblée** — erreur fréquente, reprise, vérification.
10. **Bilan de séquence** — acquis, fragilité, révision ciblée.

## 3. Les douze matières du programme, séquence par séquence

| Matière | Huit séquences de 1ère S |
| --- | --- |
| **Mathématiques** | Généralités sur les fonctions · Limites et continuité · Dérivation et tangentes · Étude de fonctions et optimisation · Suites arithmétiques et géométriques · Produit scalaire · Probabilités et statistiques · Équations et inéquations du second degré |
| **Physique** | Cinématique · Forces, équilibre et lois de Newton · Travail et énergie · Champ électrique et condensateurs · Circuits électriques · Lentilles minces et images · Chaleur et changement d’état · Électromagnétisme et induction |
| **SVT** | Reproduction humaine · Méiose et brassage génétique · Génétique et hérédité · Immunologie · Nutrition et métabolisme · Roches et minéraux · Tectonique des plaques · Écosystèmes et environnement |
| **Chimie** | Atome, molécule et liaison · Solutions et concentrations · Acides, bases et pH · Oxydoréduction · Stoechiométrie et bilan de matière · Dosages · Chimie organique · Sécurité au laboratoire |
| **Français** | Commentaire composé · Dissertation littéraire · Contraction de texte et résumé · Figures de style et registres · Théâtre et représentation · Versification et poésie · Roman, réalisme et personnage · Littérature africaine et oralité |
| **Anglais** | Temps et aspects · Discours rapporté et voix passive · Essay writing · Reading comprehension · Listening and speaking · Scientific vocabulary · Phrasal verbs et collocations · Épreuve type bac |
| **Histoire-Géographie** | Colonisation et résistances · Indépendances africaines · Guerre froide et décolonisation · Le Tchad de 1960 à nos jours · Relief, climats et végétation · Population et migration · Agriculture et ressources · Cartographie et lecture de paysage |
| **Philosophie** | Conscience et sujet · Vérité et connaissance · Liberté et déterminisme · Travail et technique · Culture et art · Morale et politique · Dissertation philosophique · Explication de texte |
| **Informatique** | Algorithmique et raisonnement · Tableur et modélisation · Bases de données · Réseaux et Internet · Sécurité informatique · Programmation Python · Documents et publication · Mini-projet encadré |
| **EPS** | Endurance et filière aérobie · Sports collectifs · Gymnastique et acrosport · Physiologie de l’effort · Nutrition du sportif · Prévention des blessures · Arbitrage et règlement · Préparation physique |
| **Éducation civique et morale** | Institutions de la République · Droits et devoirs du citoyen · Élections et démocratie · Justice et État de droit · Impôt et budget public · Environnement et cadre de vie · Paix, tolérance et dialogue · Engagement citoyen |
| **Arabe** | Phrase nominale et phrase verbale · Conjugaison et modes · Compréhension de texte · Expression écrite · Poésie et prosodie · Version et thème · Dictée et orthographe · Épreuve type bac |

## 4. Les autres matières — passerelle 1ère S

Les matières qui ne figurent pas à l’emploi du temps de 1ère S (langues vivantes autres que
l’anglais et l’arabe, enseignements professionnels, spécialités rares) reçoivent **huit modules
passerelle** qui appliquent à leur domaine les exigences de la classe de 1ère S :
**programme de 1ère S appliqué à la matière**, **outils mathématiques**, **démarche scientifique**,
**exercice type**, **analyse de document**, **travaux pratiques**, **évaluation par compétences**
et **bilan de trimestre**. Aucun contenu hors programme n’est inventé, et la passerelle est
déclinée avec le vocabulaire propre à chaque matière.

## 5. Garanties techniques

- Moteur **déterministe, entièrement hors ligne** : aucune requête réseau, aucun `Math.random`.
- **Aucun doublon d’identifiant** ni de titre introduit (contrôle sur les 150 000 chapitres).
- **Aucun `NaN`** dans les contenus générés (contrôle sur les nouveaux cours, fiches, QCM).
- Niveau forcé à **`1ere-s`** pour les 20 000 nouveaux chapitres — les compléments ne se
  dispersent pas sur les autres niveaux de la matière.
- `npx tsc -b` : 0 erreur · `npm run build` : OK · `npm test` : **51/51**.

## 6. Vérification du catalogue

```text
matières              250
chapitres             150 000   (600 par matière, min = max = 600)
cours / fiches        150 000 / 150 000
QCM                   150 145
flashcards            149 075
annales / examens     9 570 / 115
chapitres 1ère S      20 133    (80 nouveaux par matière + 133 préexistants)
doublons d’id         0
```

## 7. Téléchargement

- Site : <https://reussite-offline.vercel.app>
- Installation : <https://reussite-offline.vercel.app/install>
- APK stable : <https://reussite-offline.vercel.app/get/reussite-offline.apk>
- APK versionné : <https://reussite-offline.vercel.app/downloads/reussite-offline-83.apk>
- Métadonnées : <https://reussite-offline.vercel.app/app-release.json>
- Release : <https://github.com/toudjingarlionelngarleje-a11y/R-ussite-offline/releases/tag/v76.4>
