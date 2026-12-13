# Preuve du périmètre de matières — v79.1

**Généré par** `node scripts/scope-proof.mjs` — déterministe, sans horodatage.

Le catalogue complet est construit une fois, ses objets sont écrits sur disque,
puis **4 périmètres** sont reconstruits dans des processus séparés et comparés
**objet par objet** au catalogue complet : identifiant, textes, `order`,
`isPremium`, `diagramId`, niveau de classe. On compte aussi les objets **en
trop** — ceux qu’un générateur attribuerait à la mauvaise matière — et les
**fuites** : objets d’une matière hors périmètre présents dans le build restreint.

## Résultat

**Au moins un périmètre diverge** — voir le détail ci-dessous.

| Périmètre | Matières | Objets construits | Durée | Fuites | Détail par table |
| --- | --- | --- | --- | --- | --- |
| `maths` | 1 | 3 060 | 978 ms | 0 | CHAP ✓ · COUR ✓ · FICH ✓ · QUES ✓ · FLAS ✓ · ANNA ✓ |
| `svt, maths` | 2 | 6 111 | 1 074 ms | 0 | CHAP ✓ · COUR ✓ · FICH ✓ · QUES ✓ · FLAS ✓ · ANNA ✓ |
| `maths, physique, svt` | 3 | 9 162 | 1 178 ms | 0 | CHAP ✓ · COUR ✓ · FICH ✓ · QUES ✓ · FLAS ✓ · ANNA ✓ |
| `droit, podologie_soins_pied` | 2 | 6 064 | 1 063 ms | 0 | CHAP ✗ 1168/1200 (32≠, 0−, 0+) · COUR ✗ 1168/1200 (32≠, 0−, 0+) · FICH ✗ 1168/1200 (32≠, 0−, 0+) · QUES ✗ 1183/1202 (19≠, 0−, 0+) · FLAS ✗ 1162/1181 (19≠, 0−, 0+) · ANNA ✗ 73/81 (8≠, 0−, 0+) |

| Indicateur | Complet |
| --- | --- |
| Matières construites | 250 |
| Objets construits (six tables) | 758 790 |
| Durée du build complet | 5 353 ms |
| Build restreint le plus long | 1 178 ms |

## 2. Le défaut qui reste (s’il en reste un)

Les périmètres listés en ✗ divergent. Cause identifiée, mesurée, non corrigée
dans cette version : **`buildExtensionV44` déduplique les titres sur l’ensemble du
catalogue**. Son `usedTitles` est amorcé avec les titres des 150 000 chapitres
(`src/data/extensionV44/builder.ts`) ; quand on ne construit qu’une partie du
catalogue, moins de collisions sont détectées et certains titres perdent le
suffixe de leur matière (« Contre-exemple · Épreuve blanche (Podologie) »
devient « Contre-exemple · Épreuve blanche »).

Corriger demande la même décision que la v79.0 : ancrer la déduplication sur la
matière (contenu modifié, environ huit mille titres) ou figer les titres
(contenu identique, données en plus). Ce n’est pas tranché ici.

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

## 5. Ce que la v79.1 ne change pas

Le catalogue complet est reconstruit à l’identique : les neuf empreintes
SHA-256 de `node scripts/catalogue-digest.mjs` sont celles de la v79.0
(**759 290 objets**), y compris `ANNALES 9 570 / 1cd5288dbe72b753`. Le
chargement à la demande n’a donc rien déplacé : il prépare seulement le
branchement, matière par matière.
