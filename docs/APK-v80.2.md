# L’application installée ne se propose plus de se télécharger elle-même — v80.2

## Le défaut, tel qu’un élève le voyait

Dans l’APK installé, l’écran « Installer l’application » et la bannière d’accueil
proposaient de **télécharger l’APK**. Le geste échouait :

> « Le serveur a renvoyé une page HTML au lieu de l’APK. »

Et pour cause : le panneau demandait `/get/reussite-offline.apk` **à l’origine de
l’application**, c’est-à-dire au serveur local de l’APK — qui sert la copie hors
ligne et ne contient évidemment pas l’APK. Le serveur répondait `index.html` pour
toute adresse inconnue (repli « application monopage »), donc :

1. le contrôle préalable (`HEAD`) recevait `200` → « Fichier prêt · 3,6 Mo » ;
2. le téléchargement recevait du HTML → échec, avec un message technique.

## Pourquoi l’application ne le savait pas

`isStandaloneMode()` s’appuie sur `display-mode: standalone` et
`navigator.standalone`. **Aucun des deux n’existe dans une WebView Android** :
l’APK se croyait donc « pas installé » et affichait ses invitations à s’installer.

## Correction

- **`isInstalledApp()`** (`src/lib/offlineAccess.ts`) reconnaît les trois formes
  d’installation : copie servie en boucle locale (`127.0.0.1`,
  `appassets.androidplatform.net`), page en `file:`, ou PWA réellement autonome.
- **Bannière** (`MobileDownloadBanner`) : `isStandaloneMode() || isInstalledApp()`
  → silence dans l’APK.
- **Page d’accueil** (`WelcomeScreen`) : la carte « Télécharge l’application »
  est masquée dans l’application installée.
- **Panneau** (`ApkDownloadPanel`) : plus de bouton qui ne peut pas aboutir ;
  à la place, un encart factuel — « Tu utilises déjà l’application installée ·
  version 80.2 · aucune mise à jour à télécharger ici » — et un lien vers
  `https://reussite-offline.vercel.app/telecharger`.
- **Serveur local de l’APK** (`LocalAssetServer`) : une **route** d’application
  (sans extension) retombe toujours sur `index.html` ; un **fichier** absent
  répond `404` (JSON explicite pour `.json`). Un APK ou un manifeste de version
  ne peut plus être « servi » par une page HTML.

## Preuves

`tests/installedApp.test.mjs` — 7 tests :

1. copie locale `127.0.0.1` reconnue comme installée ;
2. page `file:` reconnue ;
3. PWA autonome reconnue ;
4. le site dans un navigateur **n’est pas** « installé » (la bannière reste légitime) ;
5. la bannière se tait quand l’application est installée ;
6. le panneau sort tôt et la carte d’accueil est masquée ;
7. le serveur local refuse le repli HTML pour un fichier (`hasFileExtension`, `404`).

Plus la relecture de l’APK signé (`npm run apk:verify`) : version Android réelle,
fichiers référencés présents, signature v2 + v3.

## APK 110

- `versionCode 110` · `versionName 80.2` · API 24 → 34 · signature v2 + v3
- 3 782 989 octets · SHA-256 `7fabe8c8eee80ab7b59b3973349127f8a782dfe93261483f3132e7b8b264e175`
- même clé de signature : l’installation par-dessus la version précédente
  fonctionne, rien n’est perdu.
