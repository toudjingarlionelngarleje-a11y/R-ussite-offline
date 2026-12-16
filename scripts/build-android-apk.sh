#!/usr/bin/env bash
# v50.0 — construit, aligne et signe l'APK Android de Nova Éducation.
#
# Pré-requis :
#   • un JRE/JDK 17+ (java) — par exemple `pip install jdk4py` fournit un JRE complet
#   • scripts/setup-android-tools.sh déjà exécuté (.cache/android-tools)
#   • la clé de signature, fournie HORS du dépôt :
#       REUSSITE_KEYSTORE_PATH (défaut : android/keystore/reussite-offline.jks,
#       fichier ignoré par Git) et REUSSITE_KEYSTORE_PASSWORD (ou le fichier
#       android/keystore/keystore.pass, lui aussi ignoré par Git).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CACHE="$ROOT/.cache/android-tools"
OUT="$ROOT/.cache/apk-build"
JAVA="${JAVA:-$(command -v java || true)}"
if [ -z "$JAVA" ]; then echo "java introuvable : définissez JAVA."; exit 1; fi

AAPT2="$CACHE/aapt2"; D8="$CACHE/d8.jar"; SIGNER="$CACHE/apksigner.jar"; ANDROID_JAR="$CACHE/android.jar"
for f in "$AAPT2" "$D8" "$SIGNER" "$ANDROID_JAR"; do
  [ -f "$f" ] || { echo "outil manquant : $f (lancez scripts/setup-android-tools.sh)"; exit 1; }
done

VERSION_CODE=126
VERSION_NAME="80.18"
APK_NAME="reussite-offline-${VERSION_CODE}.apk"
RES="$ROOT/android/app/src/main/res"
MANIFEST="$ROOT/android/app/src/main/AndroidManifest.xml"
SRC="$ROOT/android/app/src/main/java"
# v75.0 — plus aucun secret dans le dépôt : le mot de passe de la clé vient de
# l’environnement ou d’un fichier local ignoré par Git.
KS="${REUSSITE_KEYSTORE_PATH:-$ROOT/android/keystore/reussite-offline.jks}"
KS_PASS="${REUSSITE_KEYSTORE_PASSWORD:-}"
if [ -z "$KS_PASS" ] && [ -f "$ROOT/android/keystore/keystore.pass" ]; then
  KS_PASS="$(tr -d '\r\n' < "$ROOT/android/keystore/keystore.pass")"
fi
if [ ! -f "$KS" ]; then
  echo "clé de signature absente : $KS (définissez REUSSITE_KEYSTORE_PATH)."; exit 1
fi
if [ -z "$KS_PASS" ]; then
  echo "mot de passe de la clé absent : définissez REUSSITE_KEYSTORE_PASSWORD."; exit 1
fi
if git -C "$ROOT" ls-files --error-unmatch "$KS" >/dev/null 2>&1; then
  echo "REFUS : la clé de signature est encore suivie par Git ($KS). Sortez-la du dépôt."; exit 1
fi

rm -rf "$OUT"; mkdir -p "$OUT"/{res,gen,classes,dex}

echo "→ 0/6 construction de la copie web embarquée"
rm -rf "$ROOT/dist-mobile"
( cd "$ROOT" && npx vite build --base=./ --outDir=dist-mobile --emptyOutDir >/dev/null )
[ -f "$ROOT/dist-mobile/index.html" ] || { echo "dist-mobile/index.html manquant"; exit 1; }
# L’APK n’embarque ni lui-même ni le Service Worker (inutile en local).
rm -rf "$ROOT/dist-mobile/downloads" "$ROOT/dist-mobile/get" "$ROOT/dist-mobile/sw.js"
# v80.1 — le manifeste de version n’est **pas** embarqué, et c’est volontaire :
# servi par le serveur local, il serait comparé à lui-même et l’application ne
# proposerait jamais de mise à jour. Sans le fichier, la vérification repasse par
# la version compilée dans le bundle et par le manifeste publié sur le réseau.
rm -f "$ROOT/dist-mobile/app-release.json"
# v69.0 — les visuels de la fiche de téléchargement (1024 px, bannière) ne
# servent qu’au site : inutile de les embarquer dans l’APK (≈ 0,7 Mo).
rm -f "$ROOT/dist-mobile/apk/feature-graphic-1024x500.png" \
      "$ROOT/dist-mobile/apk/icon-1024.png" \
      "$ROOT/dist-mobile/apk/adaptive-background.png" \
      "$ROOT/dist-mobile/apk/adaptive-foreground.png"

echo "→ 1/6 compilation des ressources"
"$AAPT2" compile --dir "$RES" -o "$OUT/res/resources.zip"

echo "→ 2/6 édition du manifeste et de la table de ressources"
# v80.1 — versionCode/versionName étaient figés dans le manifeste : tous les APK
# depuis la v77.1 se déclaraient « 87 / 77.1 », quel que soit le nom du fichier.
# Android distinguait donc mal les versions (et pouvait refuser une mise à jour).
"$AAPT2" link -o "$OUT/base.apk" -I "$ANDROID_JAR" --manifest "$MANIFEST" \
  -R "$OUT/res/resources.zip" --java "$OUT/gen" --auto-add-overlay \
  --min-sdk-version 24 --target-sdk-version 34 \
  --version-code "$VERSION_CODE" --version-name "$VERSION_NAME"

echo "→ 3/6 compilation Java (source 8)"
"$JAVA" -cp "$CACHE/ecj.jar" org.eclipse.jdt.internal.compiler.batch.Main \
  -source 8 -target 8 -bootclasspath "$ANDROID_JAR" -d "$OUT/classes" \
  $(find "$SRC" "$OUT/gen" -name "*.java")

echo "→ 4/6 conversion en DEX"
"$JAVA" -Xmx1g -cp "$D8" com.android.tools.r8.D8 --release --min-api 24 \
  --lib "$ANDROID_JAR" --output "$OUT/dex" $(find "$OUT/classes" -name "*.class")

echo "→ 5/6 assemblage et alignement"
python3 "$ROOT/scripts/assemble-apk.py" "$OUT/base.apk" "$OUT/dex/classes.dex" "$ROOT/dist-mobile" "$OUT/aligned.apk"
python3 "$ROOT/scripts/zipalign.py" "$OUT/aligned.apk" "$OUT/final-unsigned.apk"

echo "→ 6/6 signature (v2 + v3)"
"$JAVA" -jar "$SIGNER" sign --ks "$KS" --ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS" \
  --ks-key-alias reussite-offline --v1-signing-enabled true --v2-signing-enabled true \
  --out "$OUT/$APK_NAME" "$OUT/final-unsigned.apk"
"$JAVA" -jar "$SIGNER" verify --verbose "$OUT/$APK_NAME" | head -8

# v80.1 — refus de livrer un APK qui ne s’annonce pas comme la version publiée.
BADGING="$("$AAPT2" dump badging "$OUT/$APK_NAME")"
CODE_LU="$(printf '%s' "$BADGING" | sed -n "s/.*versionCode='\([0-9]*\)'.*/\1/p")"
NOM_LU="$(printf '%s' "$BADGING" | sed -n "s/.*versionName='\([^']*\)'.*/\1/p")"
if [ "$CODE_LU" != "$VERSION_CODE" ] || [ "$NOM_LU" != "$VERSION_NAME" ]; then
  echo "REFUS : l’APK s’annonce versionCode=$CODE_LU versionName=$NOM_LU, attendu $VERSION_CODE / $VERSION_NAME."
  exit 1
fi
echo "→ version embarquée vérifiée : versionCode=$CODE_LU versionName=$NOM_LU"

mkdir -p "$ROOT/public/downloads" "$ROOT/public/get"
cp "$OUT/$APK_NAME" "$ROOT/public/downloads/$APK_NAME"
# v58.0 — adresse stable : le bouton de téléchargement ne change plus de nom,
# et l’empreinte SHA-256 est publiée à côté du fichier.
cp "$OUT/$APK_NAME" "$ROOT/public/get/reussite-offline.apk"
( cd "$ROOT/public/get" && sha256sum reussite-offline.apk > reussite-offline.apk.sha256 )
echo "✅ APK prêt : public/downloads/$APK_NAME (+ public/get/reussite-offline.apk)"
sha256sum "$ROOT/public/downloads/$APK_NAME"
cat "$ROOT/public/get/reussite-offline.apk.sha256"
