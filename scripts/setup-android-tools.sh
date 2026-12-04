#!/usr/bin/env bash
# v50.0 — installe la chaîne de compilation Android locale dans .cache/android-tools
# (aucune dépendance permanente dans package.json, tout est épinglé via npm).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CACHE="$ROOT/.cache/android-tools"
mkdir -p "$CACHE/packs"

echo "→ Téléchargement des outils (aapt2, d8, apksigner, android.jar)…"
cd "$CACHE/packs"
npm pack aaptjs3 @drxiaozhi/minapk >/dev/null

rm -rf aaptjs3 minapk
mkdir -p aaptjs3 minapk
tar xzf aaptjs3-*.tgz -C aaptjs3
tar xzf drxiaozhi-minapk-*.tgz -C minapk

cp aaptjs3/package/bin/x64/linux/aapt2 "$CACHE/aapt2"
chmod +x "$CACHE/aapt2"
cp minapk/package/tools/d8.jar "$CACHE/d8.jar"
cp minapk/package/tools/apksigner.jar "$CACHE/apksigner.jar"
cp minapk/package/tools/android.jar "$CACHE/android.jar"
cp minapk/package/tools/ecj-*.jar "$CACHE/ecj.jar"

echo "→ Outils prêts dans $CACHE"
echo "   java requis (JRE 17+) : export JAVA_HOME=… ou installez jdk4py (pip install jdk4py)"
