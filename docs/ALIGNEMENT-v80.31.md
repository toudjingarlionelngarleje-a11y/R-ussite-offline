# v80.31 — Les deux colonnes alignées, le web et l’application vérifiés identiques

## La demande

> « Il faut que les 2 soient bien alignés » — les deux colonnes de la page
> d’accueil **et** la version web / la version installée.

## 1. Les deux colonnes de la page d’accueil

### Ce qui n’allait pas (visible sur les photos)

| Symptôme | Cause dans le code |
| --- | --- |
| Le badge « 50 langues · 12 nouvelles » touchait le titre « Langues à apprendre » | en-tête en `flex` sans `min-w-0` ni `shrink-0` : le titre et le badge se disputaient la même ligne |
| Les fiches matières n’avaient pas la même hauteur, leurs badges flottaient | cartes sans `h-full`, badge en `mt-2` au lieu d’être poussé en bas |
| Les colonnes semblaient décalées | `lg:grid-cols-12` + `col-span-7 / col-span-5` : sans `minmax(0, …)`, un contenu long élargit sa colonne et pousse la voisine |
| Gouttières incohérentes | 24 px **entre** colonnes (`gap-6`), 20 px **dans** une colonne (`space-y-5`) |

### Ce qui a changé

```jsx
<div className="grid items-start gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-6">
  <div className="min-w-0 space-y-5">…</div>   {/* colonne principale */}
  <div className="min-w-0 space-y-5">…</div>   {/* colonne de droite */}
</div>
```

- **une seule grille explicite**, deux colonnes égales à elles-mêmes : le
  contenu ne peut plus imposer sa largeur (`minmax(0, …)` + `min-w-0`) ;
- **une seule échelle de gouttières** : 20 px sur téléphone, 24 px à partir de
  `lg`, dedans comme entre les colonnes ;
- **alignement en haut** (`items-start`) : les deux premières cartes démarrent
  sur la même ligne ;
- **en-têtes protégés** : `min-w-0` sur le titre, `shrink-0` (+
  `whitespace-nowrap`) sur le badge et sur les liens « Tout voir → » /
  « Planning → », avec `flex-wrap` : quand la place manque, le badge passe à la
  ligne au lieu de recouvrir le titre ;
- **fiches matières** : `h-full`, nom en `break-words`, badge `mt-auto
  w-fit` — les pastilles « Disponible / Téléchargeable » s’alignent en bas sur
  toute la rangée ;
- le défi quotidien laisse son texte se réduire (`min-w-0 flex-1`) au lieu de
  comprimer son bouton.

## 2. Le web et l’application, alignés et vérifiables

### Une commande

```bash
npm run verify:parity        # compare le dépôt et https://reussite-offline.vercel.app
```

`scripts/verify-parity.mjs` lit :

- `app-release.json` du dépôt ↔ manifeste publié (version, code) ;
- l’empreinte SHA-256 annoncée ↔ `/get/reussite-offline.apk.sha256` servi ;
- l’empreinte annoncée ↔ le fichier `public/get/reussite-offline.apk` du dépôt.

Sortie 0 = les deux sont identiques ; sortie 1 = décalage nommé ligne par ligne.
Un site injoignable est signalé (« manifeste publié illisible ») sans plantage.

### Visible à l’écran

L’écran de synchronisation affiche désormais une pastille
« **Version 80.31 · bfccjtyaoiubvlpflyee.supabase.co** ». La même chaîne se lit
sur le téléphone et dans le navigateur : si l’un des deux n’est pas à jour, cela
se voit immédiatement, sans outil.

Le service worker continue de basculer tout seul sur la nouvelle version
(`skipWaiting` + `clients.claim`, cache `secure-v139-1`), donc un simple
rechargement suffit côté web.

## Contrôles

- 9 nouveaux tests (`tests/alignementV8031.test.mjs`) : grille, gouttières,
  en-têtes, fiches, pastille de version, script de parité, cohérence interne du
  dépôt, site injoignable géré, et **site local aligné puis décalé** (preuve que
  l’option `site` pilote réellement les requêtes) ;
- `npm test` : **473 tests, 472 réussis, 1 ignoré, 0 échec** ;
- `npx tsc -b` : 0 erreur ; `npm run build` : 101 fichiers précachés ;
- `node scripts/verify-apk.mjs` : APK 139, « Cloud : identifiants embarqués »,
  signature v2 + v3, « ✅ APK conforme ».

## APK

- `versionCode 139` / `versionName 80.31` — **3 824 034 octets**,
- SHA-256 `7180ab8f97e2f3a2b6fa258779ffcece340b50ee8ec55a119311455b83e3b7e0`,
- même certificat : mise à jour par-dessus la v80.30 sans réinstallation,
- cache `secure-v139-1`.

Aucun contenu retiré : 250 matières, 250 000 chapitres, 150 000 cours,
150 000 fiches, 150 145 questions, 9 570 annales.

## Correctif de la CI (v80.31)

La première poussée a cassé le job « Application » sur un seul test :
« un site injoignable est signalé ». Le test était bon, le **script** ne l’était
pas : `verifyParity({ site })` n’utilisait son option que pour l’affichage et
interrogeait en réalité le site de production. Hors ligne (bac à sable) l’échec
réseau rendait le test vert par accident ; sur la CI, où le site répond, les
comparaisons changeaient et l’assertion tombait.

- `scripts/verify-parity.mjs` : `fetchText(site, path, timeoutMs)` — le site et
  le délai passés en option pilotent maintenant les deux requêtes ;
- `tests/alignementV8031.test.mjs` : délai court (1,5 s) sur le cas injoignable
  et nouveau test avec un **serveur HTTP local** qui sert un manifeste aligné
  (0 échec attendu) puis une version décalée (« version publiée 0.0.0 ≠ dépôt »),
  pour que le contrôle ne puisse plus passer pour de mauvaises raisons ;
- `.github/workflows/ci.yml` : en cas d’échec, les tests fautifs deviennent des
  annotations lisibles et le détail du journal part dans le résumé du job (les
  journaux téléchargeables sont parfois indisponibles côté API).

Aucun changement visible côté application : ni `src/`, ni l’APK, ni la version
ne bougent — `app-release.json` reste 80.31 / code 139.
