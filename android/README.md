# Application Android (APK) — Réussite Offline

Coque Android officielle de l’application (WebView plein écran), avec **sa propre
icône** et les **demandes d’autorisation** de l’application.

| Élément | Valeur |
|---|---|
| Nom du paquet | `com.reussiteoffline.app` |
| Version | `50.0` (versionCode `50`) |
| APK publié | `public/downloads/reussite-offline-50.apk` (231 203 octets) |
| Empreinte SHA-256 | `2b81fed7c3ced143ce7183440d8ee76877982c1e6c2e9b0f196fb7b9610aeaaa` |
| Android minimal | 7.0 (API 24) · cible API 34 |
| Signature | v2 + v3, clé locale `android/keystore/reussite-offline.jks` |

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
| `INTERNET` / `ACCESS_NETWORK_STATE` | installation | premier chargement, synchronisation Cloud |
| `VIBRATE`, `WAKE_LOCK`, `RECEIVE_BOOT_COMPLETED` | installation | rappel quotidien et vibration des corrections |

Aucune permission n’est imposée : un refus laisse l’application pleinement
utilisable, et l’écran web « Autorisations » rappelle l’état de chacune.

## Reconstruire l’APK

```bash
pip install jdk4py                  # ou tout JRE/JDK 17+
export JAVA="$HOME/.local/lib/python3.11/site-packages/jdk4py/java-runtime/bin/java"
./scripts/setup-android-tools.sh    # aapt2, d8, apksigner, android.jar, ecj
./scripts/build-android-apk.sh      # → public/downloads/reussite-offline-50.apk
```

La clé `android/keystore/reussite-offline.jks` (mot de passe
`reussite-offline-2026`, alias `reussite-offline`) est celle de distribution
locale : conservez-la pour que les mises à jour s’installent **par-dessus**
l’application déjà installée.

## Installation sur le téléphone

1. Télécharger l’APK depuis l’application (bouton **Télécharger l’APK**) ou depuis
   `/downloads/reussite-offline-50.apk`.
2. Ouvrir le fichier, accepter « Installer des applications inconnues » pour le
   navigateur ou le gestionnaire de fichiers.
3. Lancer **Réussite Offline** : l’icône est sur l’écran d’accueil, l’application
   s’ouvre en plein écran et demande, comme Duolingo, l’autorisation d’envoyer des
   rappels de série.
