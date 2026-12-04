#!/usr/bin/env python3
"""Assemble l'APK : ressources aapt2 + classes.dex + assets web embarqués (v54.0).

usage: assemble-apk.py <base.apk> <classes.dex> <dossier-assets|-> <sortie.apk>

Le dossier d'assets (par exemple `dist-mobile`) est copié dans `assets/www/`
pour que l'application s'ouvre hors ligne depuis sa copie locale.
"""
import os
import sys
import zipfile

if len(sys.argv) != 5:
    print(
        "usage: assemble-apk.py <base.apk> <classes.dex> <assets-dir|-> <sortie.apk>",
        file=sys.stderr,
    )
    sys.exit(2)

base, dex, assets_dir, out = sys.argv[1:5]
ALREADY_COMPRESSED = (".png", ".jpg", ".jpeg", ".webp", ".woff", ".woff2", ".mp3", ".apk", ".gz")

with zipfile.ZipFile(base) as zin, zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zout:
    for item in zin.infolist():
        info = zipfile.ZipInfo(item.filename, date_time=(1980, 1, 1, 0, 0, 0))
        info.external_attr = item.external_attr
        info.compress_type = zipfile.ZIP_DEFLATED
        zout.writestr(info, zin.read(item.filename))

    dex_info = zipfile.ZipInfo("classes.dex", date_time=(1980, 1, 1, 0, 0, 0))
    dex_info.compress_type = zipfile.ZIP_STORED
    with open(dex, "rb") as handle:
        zout.writestr(dex_info, handle.read())

    count = 0
    if assets_dir and assets_dir != "-":
        for folder, _dirs, files in os.walk(assets_dir):
            for name in sorted(files):
                full = os.path.join(folder, name)
                rel = os.path.relpath(full, assets_dir).replace(os.sep, "/")
                arcname = "assets/www/" + rel
                info = zipfile.ZipInfo(arcname, date_time=(1980, 1, 1, 0, 0, 0))
                info.compress_type = (
                    zipfile.ZIP_STORED
                    if name.lower().endswith(ALREADY_COMPRESSED)
                    else zipfile.ZIP_DEFLATED
                )
                with open(full, "rb") as handle:
                    zout.writestr(info, handle.read())
                count += 1

print("assembled", out, "·", count, "fichier(s) web embarqué(s)")
