#!/usr/bin/env python3
"""Ajoute classes.dex à l'APK produit par aapt2 (alignement appliqué ensuite)."""
import sys
import zipfile

if len(sys.argv) != 4:
    print("usage: assemble-apk.py <base.apk> <classes.dex> <sortie.apk>", file=sys.stderr)
    sys.exit(2)

base, dex, out = sys.argv[1:4]
with zipfile.ZipFile(base) as zin, zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as zout:
    for item in zin.infolist():
        info = zipfile.ZipInfo(item.filename, date_time=(1980, 1, 1, 0, 0, 0))
        info.external_attr = item.external_attr
        info.compress_type = zipfile.ZIP_DEFLATED
        zout.writestr(info, zin.read(item.filename))
    dex_info = zipfile.ZipInfo('classes.dex', date_time=(1980, 1, 1, 0, 0, 0))
    dex_info.compress_type = zipfile.ZIP_STORED
    with open(dex, 'rb') as handle:
        zout.writestr(dex_info, handle.read())
print('assembled', out)
