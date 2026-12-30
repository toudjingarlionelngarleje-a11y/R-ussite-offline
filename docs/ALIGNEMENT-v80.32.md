# v80.32 — Les deux colonnes enfin alignées

> « Ce n'est pas encore fait, arranges ça pour qu'ils soient bien alignés. »

## Ce que la v80.31 n'avait pas réglé

La v80.31 avait corrigé trois choses visibles — les largeurs `minmax(0, …)`, la
gouttière commune, le badge « 50 langues · 12 nouvelles » qui chevauchait son
titre — mais **pas la cause du désalignement**. La page restait composée de deux
piles indépendantes posées côte à côte :

| Colonne de gauche | Colonne de droite |
| --- | --- |
| Défi quotidien | Prochaine session prévue |
| Langues à apprendre | Accès rapides |
| **Tes matières prioritaires** | *(rien)* |

Trois cartes contre deux : la rangée 1 pouvait être plus haute à gauche qu'à
droite (décalage de toutes les cartes suivantes), et la colonne de droite
s'arrêtait bien avant la gauche, laissant un grand vide blanc sous « Accès
rapides ». C'est exactement ce que montraient les photos : « Langues à
apprendre » et « Accès rapides » côte à côte, mais ni de la même hauteur, ni
finissant sur la même ligne.

## Ce que fait la v80.32

### 1. Une seule grille de rangées pour les deux colonnes

```tsx
<div className="grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:grid-rows-[auto_1fr] lg:gap-6">
  <div className="grid min-w-0 gap-5 lg:row-span-2 lg:grid-rows-subgrid lg:gap-6">…</div>
  <div className="grid min-w-0 gap-5 lg:row-span-2 lg:grid-rows-subgrid lg:gap-6">…</div>
</div>
```

`grid-rows-subgrid` fait que chaque colonne **emprunte les rangées du parent** au
lieu de calculer les siennes :

- **rangée 1** (`auto`) : défi quotidien ↔ prochaine session prévue — une seule
  hauteur, la plus grande des deux, donc les deux cartes commencent et finissent
  ensemble ;
- **rangée 2** (`1fr`) : langues à apprendre ↔ accès rapides — même hauteur, et
  comme la rangée est étirée, **les deux colonnes finissent exactement sur la
  même ligne** ;
- plus aucun `items-start` : les colonnes s'étirent au lieu de flotter ;
- une seule échelle d'espacement : `20 px` sur mobile, `24 px` sur desktop,
  appliquée à la grille **et** aux colonnes.

### 2. « Accès rapides » remplit sa rangée

La carte est `flex h-full flex-col` et sa liste `lg:flex-1 lg:auto-rows-fr` : les
quatre raccourcis (examen blanc, annales, téléchargements, notes) grandissent
avec la rangée au lieu de laisser du blanc. Chacun devient une ligne
`label + sous-titre + flèche`, plus lisible qu'une tuile 2×2 dans une colonne de
380 px. Sur mobile, la grille reste en deux colonnes.

### 3. « Tes matières prioritaires » devient une bande pleine largeur

La troisième carte quitte la colonne de gauche : elle s'affiche **sous les deux
colonnes**, sur toute la largeur, avec `lg:grid-cols-4` — quatre fiches par
rangée au lieu de deux. Ses deux bords tombent pile sur les bords extérieurs de
la grille : l'ensemble se lit donc comme **une seule grille**, pas comme deux
morceaux.

### 4. Ce qui ne bouge pas

- aucun contenu retiré : mêmes cartes, mêmes données, mêmes liens ;
- les acquis de la v80.31 restent (largeurs `minmax(0, …)`, en-têtes qui ne se
  chevauchent plus, fiches de même hauteur avec badge en bas) ;
- le mobile empile toujours les cartes dans l'ordre défi → langues → prochaine
  session → accès rapides → matières.

## Contrôles

`tests/alignementV8032.test.mjs` (6 tests) verrouille la structure, parce qu'un
simple `space-y` suffirait à réintroduire le défaut sans rien casser :

1. chaque colonne porte **deux** cartes (plus de 3 contre 2) ;
2. les deux colonnes sont des **sous-grilles** des mêmes rangées ;
3. la dernière rangée s'étire : carte `h-full flex flex-col`, liste `lg:flex-1`,
   quatre raccourcis ;
4. « Tes matières prioritaires » est **hors** des colonnes, une seule fois, en
   bande `lg:grid-cols-4` après la grille ;
5. une seule échelle de gouttières (`gap-5` / `lg:gap-6` × 3) et plus aucun
   `space-y` dans les colonnes ;
6. l'ordre des repères de rendu est celui attendu (grille → colonne gauche →
   colonne droite → bande).

Les 9 tests de `tests/alignementV8031.test.mjs` sont conservés (deux mises à jour
de structure), dont le contrôle de parité dépôt ↔ site.

## Version et APK

- `APP_VERSION` **80.32**, `APP_VERSION_CODE` **140**, `APP_RELEASE_ID` **v80.32** ;
- APK **140 / 80.32** — **3 828 135 octets**,
  SHA-256 `70404eadc08051d3acddc3b05e9b9afc2df3ef9a9c07d2dfcb878f4058be5939` ;
- même certificat que la v80.31 : la mise à jour s'installe par-dessus, sans
  désinstallation ;
- cache `reussite-offline-secure-v140-1` (l'ancien est supprimé au premier
  chargement, donc le web se met à jour tout seul) ;
- `node scripts/verify-apk.mjs` : ✅ « APK conforme » — 96 fichiers web
  embarqués, identifiants Cloud présents, signature v2 + v3.

Aucun contenu retiré : 250 matières, 250 000 chapitres, 150 000 cours,
150 000 fiches, 150 145 questions, 149 075 cartes, 9 570 annales, 115 examens,
50 langues.
