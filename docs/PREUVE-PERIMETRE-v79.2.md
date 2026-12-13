# Preuve du périmètre de matières — v79.2

**Généré par** `node scripts/scope-proof.mjs` — déterministe, sans horodatage.

Le catalogue complet est construit une fois, ses objets sont écrits sur disque,
puis **4 périmètres** sont reconstruits dans des processus séparés et comparés
**objet par objet** au catalogue complet : identifiant, textes, `order`,
`isPremium`, `diagramId`, niveau de classe. On compte aussi les objets **en
trop** — ceux qu’un générateur attribuerait à la mauvaise matière — et les
**fuites** : objets d’une matière hors périmètre présents dans le build restreint.

## Résultat

**Égalité stricte sur les six tables, et zéro fuite, pour tous les périmètres testés.**

| Périmètre | Matières | Objets construits | Durée | Fuites | Détail par table |
| --- | --- | --- | --- | --- | --- |
| `maths` | 1 | 3 060 | 1 026 ms | 0 | CHAP ✓ · COUR ✓ · FICH ✓ · QUES ✓ · FLAS ✓ · ANNA ✓ |
| `svt, maths` | 2 | 6 111 | 1 059 ms | 0 | CHAP ✓ · COUR ✓ · FICH ✓ · QUES ✓ · FLAS ✓ · ANNA ✓ |
| `maths, physique, svt` | 3 | 9 162 | 1 138 ms | 0 | CHAP ✓ · COUR ✓ · FICH ✓ · QUES ✓ · FLAS ✓ · ANNA ✓ |
| `droit, podologie_soins_pied` | 2 | 6 064 | 996 ms | 0 | CHAP ✓ · COUR ✓ · FICH ✓ · QUES ✓ · FLAS ✓ · ANNA ✓ |

| Indicateur | Complet |
| --- | --- |
| Matières construites | 250 |
| Objets construits (six tables) | 758 790 |
| Durée du build complet | 5 568 ms |
| Build restreint le plus long | 1 138 ms |

## 2. Ce qui a été corrigé pour y arriver

**La déduplication des titres de la vague v44 est ancrée sur la matière**
(option A, tranchée le 22 novembre 2026). Son `Set` de titres déjà pris était
amorcé avec les titres des 150 000 chapitres du catalogue : un chapitre héritait
d’un suffixe « (Matière) » en fonction de ce que **d’autres** matières avaient
déjà produit, donc du périmètre chargé. Chaque matière a maintenant son propre
jeu de titres.

Effet mesuré sur le catalogue complet, à contenu pédagogique identique :
**1 726 titres de la vague v44** perdent leur suffixe de matière sur 71 700
(« Défi éclair · Épreuve blanche (Physique) » → « Défi éclair · Épreuve blanche »),
**100 intitulés** sont désormais partagés par plusieurs matières, et **aucun
titre de la vague v44 n’est dupliqué dans une même matière**. (Quatre doublons
d’intitulés subsistent ailleurs dans le catalogue, entre les vagues `h72` et
`c100` de deux matières — ils précèdent ce travail et ne dépendent pas du
périmètre ; ils sont signalés, pas corrigés ici.)

## 3. Ce que l’égalité stricte démontre

Pour les périmètres verts, chaque chapitre, cours, fiche, QCM, flashcard et
annale est **strictement égal** à son homologue du catalogue complet, et aucun
objet d’une autre matière ne s’invite dans le build restreint. C’est la condition
du chargement à la demande, et elle est désormais vérifiée sur plusieurs
périmètres au lieu d’un seul.

## 4. Historique honnête

- **v78.9** annonçait « quatre tables sur six » : exact, mais la comparaison
  ignorait les objets hors périmètre.
- **v79.0** annonçait « égalité stricte » : faux pour deux raisons — 15 440
  chapitres d’autres matières étaient présents sans être comptés, et un seul
  périmètre avait été testé.
- **v79.1** filtre les listes de matières importées (`scopeSubjects`), mesure les
  fuites, teste quatre périmètres, et remplace l’index de position des annales
  v45 et v46 par **l’ordre canonique figé** des 250 matières
  (`src/data/stableAnchor.ts`) — un contenu strictement égal à celui de la
  v79.0, mais indépendant du périmètre.
- **v79.2** applique l’option A au dernier point de divergence : la
  déduplication des titres v44 est ancrée sur la matière. Les quatre périmètres
  testés sont désormais strictement identiques au catalogue complet.

## 5. Ce que la v79.2 ne change pas

Le **nombre d’objets** est inchangé : 759 290 objets, 250 matières,
150 000 chapitres, 150 145 QCM, 149 075 flashcards, 9 570 annales. Seuls les
**titres** de 1 726 chapitres v44 changent (et les textes dérivés de ces titres),
ce qui décale les empreintes du catalogue : c’est l’effet assumé de l’option A,
mesuré et publié dans `docs/CHARGEMENT-A-LA-DEMANDE-v79.2.md`.
