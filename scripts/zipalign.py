#!/usr/bin/env python3
"""Alignement ZIP minimal façon zipalign.

Android 11+ exige que `resources.arsc` soit stocké sans compression et aligné
sur 4 octets (idem pour les bibliothèques natives). Ce script réécrit l'archive
en ajoutant le remplissage nécessaire dans le champ « extra » de l'en-tête
local, sans jamais modifier le contenu des fichiers.

Usage : python3 scripts/zipalign.py <entree.apk> <sortie.apk>
"""
import binascii
import struct
import sys
import zipfile
import zlib

ALIGN = 4
EXTRA_ID = 0xD935
STORE_NAMES = ("resources.arsc", "classes.dex")
DOS_TIME = 0
DOS_DATE = (2026 - 1980) << 9 | 11 << 5 | 22  # 2026-11-22


def deflate_raw(data: bytes) -> bytes:
    compressor = zlib.compressobj(9, zlib.DEFLATED, -15)
    return compressor.compress(data) + compressor.flush()


def build_extra(padding: int) -> bytes:
    """Champ extra dont la taille totale vaut exactement `padding` octets."""
    if padding <= 0:
        return b""
    size = padding if padding >= 4 else padding + 4
    payload = b"\x00" * (size - 4)
    return struct.pack("<HH", EXTRA_ID, len(payload)) + payload


def realign(src: str, dst: str) -> None:
    with zipfile.ZipFile(src) as archive:
        entries = [(info.filename, archive.read(info.filename)) for info in archive.infolist()]

    offset = 0
    central = []
    with open(dst, "wb") as out:
        for name, data in entries:
            raw_name = name.encode("utf-8")
            store = name in STORE_NAMES or name.endswith(".so")
            payload = data if store else deflate_raw(data)
            crc = binascii.crc32(data) & 0xFFFFFFFF

            extra = b""
            if store:
                base = offset + 30 + len(raw_name)
                extra = build_extra((-base) % ALIGN)

            local_offset = offset
            out.write(
                struct.pack(
                    "<IHHHHHIIIHH",
                    0x04034B50,
                    20,
                    0,
                    0 if store else 8,
                    DOS_TIME,
                    DOS_DATE,
                    crc,
                    len(payload),
                    len(data),
                    len(raw_name),
                    len(extra),
                )
            )
            out.write(raw_name)
            out.write(extra)
            out.write(payload)
            offset = out.tell()
            central.append((raw_name, store, crc, len(payload), len(data), extra, local_offset))

        central_offset = offset
        directory = b""
        for raw_name, store, crc, compressed_size, size, extra, local_offset in central:
            directory += struct.pack(
                "<IHHHHHHIIIHHHHHII",
                0x02014B50,
                20,
                20,
                0,
                0 if store else 8,
                DOS_TIME,
                DOS_DATE,
                crc,
                compressed_size,
                size,
                len(raw_name),
                len(extra),
                0,
                0,
                0,
                0,
                local_offset,
            )
            directory += raw_name + extra
        out.write(directory)
        out.write(
            struct.pack(
                "<IHHHHIIH",
                0x06054B50,
                0,
                0,
                len(central),
                len(central),
                len(directory),
                central_offset,
                0,
            )
        )


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print("usage: zipalign.py <entree.apk> <sortie.apk>", file=sys.stderr)
        sys.exit(2)
    realign(sys.argv[1], sys.argv[2])
    print("aligned", sys.argv[2])
