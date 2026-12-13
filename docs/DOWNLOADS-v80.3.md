# Plus aucun lien de téléchargement vers une version disparue — v80.3

## Deux adresses figées, deux impasses

### 1. Dans l’application — `src/lib/apkTransfer.ts`

```ts
export const APK_VERSIONED_PATH = '/downloads/reussite-offline-98.apk';
```

Cette constante n’avait pas suivi la version : l’application livrait la **110**,
et sa deuxième adresse de secours servait l’APK **98**. Conséquences mesurables :

- si le premier lien échoue, la vérification répond « empreinte différente de
  celle publiée » — l’élève voit un échec alors que le fichier reçu était valide
  *pour une autre version* ;
- sans empreinte publiée disponible, une **version périmée** aurait été
  installée, avec un `versionCode` inférieur : Android refuse alors la mise à
  jour suivante.

Correction : le chemin est calculé, plus recopié.

```ts
export const APK_VERSIONED_PATH = `/downloads/reussite-offline-${APP_VERSION_CODE}.apk`;
```

`APP_VERSION_CODE` est déjà contrôlé par les tests d’empaquetage (`apkPackage`),
et le manifeste publié doit annoncer le même code.

### 2. Sur la page `/install` — `public/install.js`

Le second fichier essayé était figé sur la **v70** — un fichier qui n’existe
plus. Le téléchargement retombait sur une redirection (`/downloads/…` →
`/get/…`) ou, pire, sur une page HTML.

Correction : la page lit `<origine>/app-release.json` et en tire

| Ce qu’elle utilise | Champ du manifeste |
| --- | --- |
| le lien stable | `apk.path` |
| le fichier de la version | `apk.versionedPath` |
| l’empreinte affichée | `apk.sha256` |
| la version affichée | `version` |

Si le réseau manque, la page garde ses valeurs statiques et le lien stable :
elle reste utilisable.

## Conseil d’installation corrigé

L’ancien texte disait, pour « Application non installée » : *désinstalle
l’ancienne version, puis réinstalle*. C’est le dernier recours, pas le premier —
et il efface les cours et la progression conservés dans le téléphone.

Le nouveau texte :

1. fichier incomplet → vérifier l’empreinte SHA-256 et retélécharger ;
2. si le message revient avec un fichier vérifié → une version signée autrement
   est encore installée ;
3. désinstallation **avec avertissement explicite** de la perte des données
   locales, puis reconnexion au compte Cloud.

## Preuves

`tests/downloadLinks.test.mjs` — 5 tests :

1. `apkTransfer.ts` ne contient aucune version figée et calcule le chemin ;
2. `install.js` ne contient aucune version figée, lit `/app-release.json`,
   utilise `apk.path` / `apk.versionedPath` et met à jour `#sha-line` ;
3. la page `/install` parle d’abord du fichier incomplet, annonce « seront
   perdus » et affiche la version publiée ;
4. manifeste, code, fichier versionné et fichier stable sont d’accord et
   présents ;
5. le miroir jsDelivr vise le tag de la version courante.

Total : **208 tests applicatifs**, 52 tests Elixir, `npm run apk:verify`
conforme, `tsc -b` sans erreur.

## APK 111

- `versionCode 111` · `versionName 80.3` · API 24 → 34 · signature v2 + v3
- 3 782 984 octets · SHA-256 `7fabe8c8eee80ab7b59b3973349127f8a782dfe93261483f3132e7b8b264e175`
- même clé : installation par-dessus la version précédente.
