# Application Android (APK) — Réussite Offline

Coque Android officielle de l’application (WebView plein écran) **autonome hors
ligne** : l’APK embarque la totalité du site et l’ouvre sans aucune connexion
Internet, dès le premier lancement.

| Élément | Valeur |
|---|---|
| Nom du paquet | `com.reussiteoffline.app` |
| Version | `57.0` (versionCode `57`) |
| APK publié | `public/downloads/reussite-offline-57.apk` (3 503 662 octets) |
| Empreinte SHA-256 | `4a301fde1463b6a3866996ce6e65feb25efe866e37b74148ef36ab9f3438d1db` |
| Android minimal | 7.0 (API 24) · cible API 34 |
| Signature | v2 + v3, clé locale `android/keystore/reussite-offline.jks` |
| Contenu embarqué | **91 fichiers web** dans `assets/www` (HTML avec écran d’ouverture, JS découpé, CSS, données des 110 240 chapitres, icônes, manifeste) |

## Fonctionnement hors ligne (v57.0)

1. Au démarrage, `MainActivity` lance un **petit serveur HTTP local** en boucle
   locale (`LocalAssetServer`, `127.0.0.1`, port éphémère) qui sert les fichiers
   de `assets/www`.
2. La WebView charge `http://127.0.0.1:<port>/index.html` : origine sûre, donc
   `localStorage`, `IndexedDB`, modules ES et persistance des progrès
   fonctionnent exactement comme sur le site.
3. **Aucun écran « Pas de connexion »** ne bloque l’entrée : si la copie locale
   manquait, l’application tenterait le site (si Internet est disponible) puis
   afficherait un écran de réinstallation.
4. La connexion se fait avec un **vrai compte e-mail + mot de passe** : un compte
   déjà utilisé sur l’appareil est vérifié **localement** quand il n’y a pas de
   réseau. Aucun « compte local » prénom seul n’est proposé (retiré en v55.0) ;
   les profils locaux résiduels de la v54.0 ne sont jamais envoyés au Cloud.
5. Le trafic en clair n’est autorisé que vers `127.0.0.1` / `localhost`
   (`res/xml/network_security_config.xml`) ; tout le reste exige HTTPS.

## Ouverture rapide (v57.0)

- `index.html` contient un **écran d’ouverture en HTML/CSS pur** (aucun script,
  compatible CSP) : il s’affiche avant le téléchargement des modules et se
  retire à l’hydratation (`markAppReady()`), avec un message après 6 s.
- Les **28 écrans** sont chargés à la demande (`React.lazy` + `Suspense`) :
  le bundle principal passe de **2 045 319** à **1 270 347 octets**.
- Le **Service Worker** précache d’abord le **squelette**, puis les **91 fichiers**
  du build **par lots de 4**, quelques secondes après l’ouverture.

## Autorisation du stockage (v56.0)

Le WebView n’expose pas `navigator.storage.persist()` : la carte « Cours gardés
hors ligne » répondait donc « Indisponible » ou « non protégé » à chaque essai.
`MainActivity` expose maintenant un **pont natif** :

```java
view.addJavascriptInterface(new NativeStorageBridge(), "ReussiteNative");
// storagePersisted() → true, requestStoragePermission() → true
```

Le stockage du WebView est dans le **répertoire privé de l’application**, que le
système n’efface pas pour récupérer de l’espace (seul « effacer les données » ou
la désinstallation le supprime). L’application web détecte ce pont
(`hasNativeStorageGuarantee()`) et affiche **« Stockage protégé »** ; sur le site
web, la protection est retentée silencieusement à chaque lancement et s’active
dès l’installation de la PWA (un refus provisoire n’est plus présenté comme
définitif).

## Icône

- `public/apk/icon-512.png`, `icon-192.png`, `icon-1024.png` — icône de l’APK et des
  fiches de téléchargement.
- `public/apk/adaptive-foreground.png` / `adaptive-background.png` — calques
  **adaptive icon** (Android 8+).
- `android/app/src/main/res/mipmap-*` — déclinaisons mdpi → xxxhdpi.
- `public/apk/feature-graphic-1024x500.png` — visuel 1024 × 500.

## Autorisations demandées

| Autorisation | Quand | Pourquoi |
|---|---|---|
| `POST_NOTIFICATIONS` | à l’ouverture, avec une explication | rappels de série (une notification douce par jour) |
| `RECORD_AUDIO` | seulement si l’exercice d’oral le demande | entraînement à la prononciation |
| `INTERNET` / `ACCESS_NETWORK_STATE` | installation | **facultatif** : synchronisation Cloud et mises à jour ; l’application fonctionne sans |
| `VIBRATE`, `WAKE_LOCK`, `RECEIVE_BOOT_COMPLETED` | installation | rappel quotidien et vibration des corrections |

Aucune permission n’est imposée : un refus laisse l’application pleinement
utilisable, et l’écran web « Autorisations » rappelle l’état de chacune.

## Reconstruire l’APK

```bash
pip install jdk4py                  # ou tout JRE/JDK 17+
export JAVA="$HOME/.local/lib/python3.11/site-packages/jdk4py/java-runtime/bin/java"
./scripts/setup-android-tools.sh    # aapt2, d8, apksigner, android.jar, ecj (déjà dans .cache/android-tools si présent)
./scripts/build-android-apk.sh      # → public/downloads/reussite-offline-57.apk
```

Le script construit d’abord la copie web embarquée :

```bash
npx vite build --base=./ --outDir=dist-mobile --emptyOutDir
```

puis l’assemble dans `assets/www` via `scripts/assemble-apk.py` (les fichiers
`downloads/` et `sw.js` sont exclus : l’APK ne s’embarque pas lui-même).

La clé `android/keystore/reussite-offline.jks` (mot de passe
`reussite-offline-2026`, alias `reussite-offline`) est celle de distribution
locale : conservez-la pour que les mises à jour s’installent **par-dessus**
l’application déjà installée.

## Installation sur le téléphone

1. Télécharger l’APK depuis l’application (bouton **Télécharger l’APK**) ou depuis
   `/downloads/reussite-offline-57.apk`.
2. Ouvrir le fichier, accepter « Installer des applications inconnues » pour le
   navigateur ou le gestionnaire de fichiers.
3. Lancer **Réussite Offline** : l’icône est sur l’écran d’accueil, l’application
   s’ouvre **même sans réseau**, propose la permission de rappels puis la
   connexion classique (e-mail + mot de passe, vérifiée localement hors ligne).
