# L’APK 123 embarque enfin la vague du lycée — v80.16

## Le défaut, tel qu’un élève le voyait

L’APK publié portait le code **122** et la version **80.14**. Il avait été assemblé
**avant** les 400 chapitres ajoutés dans chacune des 250 matières : un téléphone
hors ligne ouvrait donc un catalogue à 150 000 chapitres, sans les 100 000
chapitres du lycée que le site affichait déjà. Deux écrans, deux contenus.

## Ce que la livraison change

| Élément | v80.14 (code 122) | v80.16 (code 123) |
| --- | --- | --- |
| `versionCode` lu dans l’APK signé | 122 | **124** |
| `versionName` lu dans l’APK signé | 80.14 | **80.16** |
| Taille | 3 799 374 o | **3 803 469 o** (« 3,80 Mo ») |
| SHA-256 | `e471c2f1…e3b5520` | **`b5191577…aba0a8ca`** |
| Chapitres embarqués | 150 000 | **250 000** (dont 100 000 au lycée) |
| Fichiers web embarqués | 95 | 95 |
| Signature | v2 + v3 | **v2 + v3** |

Le bundle principal embarqué (`assets/www/assets/index-BccJ0TJ0.js`,
1 494 808 octets) contient les dix étapes de la vague
(« Prérequis du collège à réactiver » … « Objectif mention : révision ciblée ») :
c’est la preuve, lisible dans l’archive, que le paquet n’est pas l’ancien.

## Comment le paquet a été produit

La chaîne est locale, sans Gradle :

```bash
export JAVA=<JRE 17+>                 # pip install jdk4py en fournit un
bash scripts/setup-android-tools.sh    # aapt2 · d8 · apksigner · android.jar (npm)
bash scripts/build-android-apk.sh      # vite → dist-mobile, aapt2, ecj, d8, zipalign, apksigner
node scripts/verify-apk.mjs            # relecture de l’archive publiée
```

Le script lance lui-même `vite build --base=./ --outDir=dist-mobile`, retire de la
copie embarquée `downloads/`, `get/`, `sw.js`, `app-release.json` et les visuels
1024 px, puis relit `aapt2 dump badging` sur le fichier **signé** : si la version
annoncée n’est pas 124 / 80.16, il refuse de livrer.

La clé (`android/keystore/reussite-offline.jks`) et son mot de passe
(`android/keystore/keystore.pass`) restent **hors du dépôt** ; le script refuse de
signer si la clé est suivie par Git.

## Contrôles ajoutés

- `tests/apkPackage.test.mjs` — « l’APK publié embarque la vague du lycée » :
  lecture ZIP de `public/get/reussite-offline.apk`, étapes de la vague cherchées
  dans le bundle principal, taille minimale du bundle ;
- « le fichier publié et sa copie versionnée sont identiques » : SHA-256 de
  `/get/reussite-offline.apk` = celui de `/downloads/reussite-offline-124.apk` =
  celui publié dans `app-release.json` ;
- `scripts/verify-apk.mjs` vérifie en plus la signature (v2/v3), le code 124 et la
  version 80.16 relus dans l’archive.

## Où le télécharger

- stable : `/get/reussite-offline.apk` (+ `.sha256`)
- versionné : `/downloads/reussite-offline-124.apk`
- miroir : `cdn.jsdelivr.net/gh/toudjingarlionelngarleje-a11y/R-ussite-offline@v80.16/public/get/reussite-offline.apk`

L’APK 122 (`/downloads/reussite-offline-122.apk`) reste disponible pour revenir en
arrière.
