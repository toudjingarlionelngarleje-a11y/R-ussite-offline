# L’APK s’annonce enfin avec sa vraie version — v80.1

## Le défaut, mesuré

```
$ aapt2 dump badging public/get/reussite-offline.apk
package: name='com.reussiteoffline.app' versionCode='87' versionName='77.1' …
```

Alors que le fichier livré s’appelle `reussite-offline-108.apk`, que le site
annonce « code 108 », que `src/lib/appVersion.ts` dit `80.0 / 108` et que
`scripts/build-android-apk.sh` dit `VERSION_CODE=108 / VERSION_NAME="80.0"`.

Cause : `VERSION_CODE` et `VERSION_NAME` n’étaient utilisés que pour **nommer le
fichier**. `aapt2 link` lisait le manifeste XML, resté sur les valeurs de la
v77.1 (`87` / `77.1`) depuis cette version-là. **Tous les APK publiés depuis
la v77.1 — 88 à 108 — se présentaient donc à Android comme la même version
77.1.**

Conséquences réelles :

| Ce qui casse | Pourquoi |
| --- | --- |
| Mise à jour d’application | Android compare le `versionCode` ; avec 87 partout, la comparaison ne distingue rien (et un APK plus ancien peut être accepté, ou un plus récent refusé selon l’appareil). |
| Diagnostic de version | un écran système, un fichier de crash ou un outil de support lit `77.1` pour un APK de la v80. |
| Publication | impossible de prouver quelle version tourne sur un téléphone. |

## Ce qui est corrigé

1. **Injection de la version à la liaison** :

   ```bash
   aapt2 link … --version-code "$VERSION_CODE" --version-name "$VERSION_NAME"
   ```

2. **Refus de signer un APK menteur** : juste après la signature, le script
   relit l’APK (`aapt2 dump badging`) et échoue si `versionCode`/`versionName`
   ne correspondent pas à `VERSION_CODE`/`VERSION_NAME`.

3. **Contrôle de publication** — `scripts/verify-apk.mjs` (`npm run apk:verify`)
   relit l’APK signé et refuse :

   - une version Android différente de `src/lib/appVersion.ts` ;
   - un script de build qui annonce une autre version ;
   - un `app-release.json` qui annonce autre chose ;
   - un bundle embarqué qui ne contient pas la version courante ;
   - des fichiers référencés par `index.html` mais absents de l’archive ;
   - un `app-release.json` **embarqué** (il serait comparé à lui-même : plus
     aucune mise à jour ne serait proposée) ;
   - l’APK lui-même ou le Service Worker dans `assets/www` ;
   - une signature sans schéma v2.

4. **Manifeste XML remis à jour** (`109` / `80.1`) pour qu’un build manuel reste
   juste, même si la valeur qui fait foi est celle injectée par le script.

## Résultat mesuré

```
$ npm run apk:verify
APK : public/get/reussite-offline.apk
  3782989 octets · SHA-256 cf494a0530f2939f0faf71e1c088b8bf14c2a28f46e28e61bdb568958fc8675e
  Android : versionCode 109 · versionName 80.1 · SDK 24→34
  Web embarqué : 95 fichiers · manifeste non embarqué (voulu)
  Signature : v2 + v3

✅ APK conforme.
```

## Pourquoi l’empreinte n’est plus écrite en dur dans l’application

Un APK ne peut pas contenir sa propre empreinte : la recopier dans le code
change le bundle, donc l’APK, donc l’empreinte. Les écrans « Télécharger
l’APK » codaient donc toujours l’empreinte de la version **précédente**.

Désormais : `APK_SHA256` dérive du manifeste compilé (jamais présenté comme
l’empreinte du fichier servi), la vérification d’un téléchargement compare
l’empreinte **publiée** lue à l’exécution (`/get/reussite-offline.apk.sha256`,
`/app-release.json`), et hors connexion l’écran l’écrit noir sur blanc
(« Empreinte indisponible hors connexion — compare-la sur
`/get/reussite-offline.apk.sha256` ») au lieu d’afficher un nombre périmé.
Un test refuse toute empreinte SHA-256 de 64 caractères dans ces deux écrans.

Le manifeste compilé dans l’APK porte, lui, l’empreinte de l’APK **au moment du
build** — c’est inévitable et sans effet : cette valeur n’est ni affichée ni
utilisée pour vérifier un téléchargement.

## Ce qui ne change pas

Même clé de signature (les mises à jour s’installent par-dessus), mêmes
autorisations, même API 24 → 34, même copie hors ligne (95 fichiers, dont les
85 modules JS), même catalogue : 250 matières, 150 000 chapitres, 150 145 QCM,
9 570 annales. Taille : 3 782 989 octets.

## Preuves en CI

`tests/apkPackage.test.mjs` — 5 tests :

1. version unique (`APP_VERSION`, `APP_VERSION_CODE`, `APP_RELEASE_ID`) ;
2. script de build aligné **et** version injectée **et** contrôle après signature ;
3. manifeste XML aligné ;
4. manifeste publié, panneau de téléchargement, page `/install`, fichiers présents ;
5. relecture complète de l’APK signé (ignorée automatiquement quand les outils
   Android ne sont pas installés, ex. runner de CI nu).
