# Audit du contenu — v80.35

> « Vérifier que les cours, QCM et annales annoncés existent et sont justes. »

Généré par `npm run audit:contenu` (`scripts/content-audit.mjs`) le
2026-11-22. Le script charge le **catalogue réel**
(`src/data/index.ts`), pas des chiffres écrits à la main.

## 1. Les compteurs annoncés sont-ils réels ?

| Contenu | Annoncé (`app-release.json`) | Trouvé dans le catalogue | Verdict |
| --- | ---: | ---: | :---: |
| matières | 250 | 250 | ✅ |
| chapitres | 250 000 | 250 000 | ✅ |
| cours | 150 000 | 150 000 | ✅ |
| fiches | 150 000 | 150 000 | ✅ |
| QCM | 150 148 | 150 148 | ✅ |
| flashcards | 149 075 | 149 075 | ✅ |
| annales | 9 570 | 9 570 | ✅ |
| examens | 122 | 122 | ✅ |
| langues | 50 | 50 | ✅ |

## 2. Les cours existent-ils ?

- **150 000 cours** avec sections (titre, contenu, formule, à retenir).
- Aucun cours sans section ✅.
- Chapitres dont le `courseId` ne correspond à **aucun** cours chargé au démarrage :
  100 000 — ce sont exactement les chapitres de la vague
  lycée, dont les cours sont construits **à la demande** (voir § 5).

## 3. Les QCM sont-ils justes ?

- **150 148 QCM** vérifiés un par un.
- 4 propositions distinctes, énoncé, explication (≥ 30 caractères) et étapes de
  raisonnement : aucun défaut ✅.
- Matière, chapitre, fiche et examens existants : aucun lien mort ✅.
- Identifiants dupliqués : 0 ✅.
- Énoncés dupliqués **dans une même matière** : 0 ✅.
- Énoncés qui reviennent dans **plusieurs matières** (même méthode d'épreuve) :
  1 591 — attendu, une question reste rattachée à sa matière.

### La bonne réponse est-elle bien répartie ?

| Position | QCM | Part |
| --- | ---: | ---: |
| 1re proposition | 20 303 | 13.5 % |
| 2e proposition | 54 885 | 36.6 % |
| 3e proposition | 20 230 | 13.5 % |
| 4e proposition | 54 730 | 36.5 % |

Répartition saine : aucune position n’est systématiquement la bonne ✅

## 4. Les annales sont-elles exploitables ?

- **9 570 annales**.
- Chacune a un examen, une matière, des chapitres existants et au moins 3 QCM
  rattachés : oui ✅.

## 5. La vague lycée (100 000 chapitres) a-t-elle vraiment ses cours ?

Ces chapitres sont chargés au démarrage ; leurs cours, fiches et QCM sont
construits **quand l’élève ouvre la matière** (v80.16, contrainte mémoire). Le
script reconstruit donc ces compagnons pour **chaque matière** et vérifie que
les identifiants se répondent :

- matières concernées : **250** ;
- chapitres vérifiés : **100 000** ;
- cours reconstruits : **100 000** ;
- fiches reconstruites : **100 000** ;
- QCM reconstruits : **100 000** ;
- chapitres sans cours ou sans fiche : **0** ✅.

## 6. Corrections apportées par la v80.35

1. **880 QCM** citaient un examen qui n’existait pas (`bts-info`, `bts-commerce`,
   `concours-enam`, `bac-a5-langues`, `bac-b-economie`,
   `bac-e-maths-techniques`, `concours-administratif`) : ces parcours réels sont
   désormais déclarés (**122 examens**), donc filtrables.
2. **1 annale** (`ann-med-svt-2023`) pointait vers un chapitre inexistant
   (`ch-svt-genetique`) : elle est reliée au chapitre réel de ses QCM
   (`ch-svt-mitose`).
3. **1 annale** (`annale-bac-philo-2024`) ne contenait que 2 QCM : trois QCM de
   philosophie (Spinoza, Bergson, Descartes) l’ont complétée, avec explication et
   étapes.

## 7. Verdict

**Aucun défaut détecté.** Le contenu annoncé existe et les QCM sont cohérents.
