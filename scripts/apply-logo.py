#!/usr/bin/env python3
"""v69.0 — installe un logo dans TOUTE l'application, à partir d'une seule image.

Usage :
    python3 scripts/apply-logo.py mon-logo.png [--root RACINE] [--bg "#1D4ED8"]

À partir d'une image carrée (≥ 512 px, PNG ou JPEG), le script régénère :
  • l'icône PWA (public/icon-192.png, public/icon-512.png, public/icon.svg) ;
  • les visuels de la fiche APK (public/apk/icon-*.png, adaptive-*.png) ;
  • les icônes Android de toutes les densités (mipmap-*/ic_launcher*.png),
    y compris le calque « foreground » de l'icône adaptative (Android 8+),
    qui doit laisser respirer le motif (zone de sécurité de 66 %).

Aucune dépendance hors Pillow. Les fichiers sont écrits en RGBA pour que
l'icône adaptative conserve la transparence du calque avant-plan.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

try:
    from PIL import Image
except ImportError:  # pragma: no cover - message d'usage
    sys.exit("Pillow est requis : pip install pillow")

# Densités Android : (dossier, taille de l'icône historique, taille du calque 108 dp)
DENSITIES = [
    ("mdpi", 48, 108),
    ("hdpi", 72, 162),
    ("xhdpi", 96, 216),
    ("xxhdpi", 144, 324),
    ("xxxhdpi", 192, 432),
]

SAFE_ZONE = 0.66  # part du canevas occupée par le motif de l'icône adaptative


def load_square(path: Path, minimum: int = 512) -> Image.Image:
    if not path.is_file():
        sys.exit(f"image introuvable : {path}")
    image = Image.open(path)
    image.load()
    if image.mode not in ("RGB", "RGBA"):
        image = image.convert("RGBA")
    width, height = image.size
    if width != height:
        side = min(width, height)
        left = (width - side) // 2
        top = (height - side) // 2
        image = image.crop((left, top, left + side, top + side))
        print(f"→ image recadrée au carré : {side}×{side}")
    if min(image.size) < minimum:
        print(f"⚠ image source {image.size[0]} px : un rendu ≥ {minimum} px est conseillé")
    return image


def foreground_layer(source: Image.Image, side: int, safe_zone: float = SAFE_ZONE) -> Image.Image:
    """Motif réduit à la zone de sécurité, centré sur un canevas transparent."""
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    motif_side = max(1, round(side * safe_zone))
    motif = source.resize((motif_side, motif_side), Image.LANCZOS)
    offset = (side - motif_side) // 2
    canvas.paste(motif, (offset, offset), motif)
    return canvas


def write(path: Path, image: Image.Image) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "PNG", optimize=True)
    print(f"  ✓ {path}")


def rounded(image: Image.Image, radius_ratio: float = 0.22) -> Image.Image:
    """Coins arrondis, pour l'aperçu web (les icônes Android restent carrées)."""
    from PIL import ImageDraw

    side = image.size[0]
    mask = Image.new("L", (side, side), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        (0, 0, side - 1, side - 1), radius=round(side * radius_ratio), fill=255
    )
    result = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    result.paste(image, (0, 0), mask)
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description="Installe un logo dans l'application.")
    parser.add_argument("source", type=Path, help="image carrée (PNG/JPEG, ≥ 512 px)")
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parent.parent)
    parser.add_argument("--bg", default="#1D4ED8", help="couleur de fond de l'icône adaptative")
    parser.add_argument(
        "--safe-zone",
        type=float,
        default=SAFE_ZONE,
        help="part du calque occupée par le motif de l'icône adaptative (0.66 par défaut)",
    )
    args = parser.parse_args()

    root: Path = args.root
    source = load_square(args.source)

    print("→ icônes PWA")
    for size in (192, 512):
        write(root / "public" / f"icon-{size}.png", rounded(source.resize((size, size), Image.LANCZOS)))
    (root / "public" / "icon.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" '
        'aria-label="Nova">\n  <image href="icon-512.png" width="512" height="512"/>\n</svg>\n',
        encoding="utf-8",
    )
    print("  ✓ public/icon.svg")

    print("→ visuels de la fiche APK")
    for size in (192, 512, 1024):
        write(root / "public" / "apk" / f"icon-{size}.png", rounded(source.resize((size, size), Image.LANCZOS)))
    write(
        root / "public" / "apk" / "adaptive-foreground.png",
        foreground_layer(source, 1024, args.safe_zone),
    )
    write(root / "public" / "apk" / "adaptive-background.png", Image.new("RGBA", (1024, 1024), args.bg))

    print("→ icônes Android (toutes densités)")
    res = root / "android" / "app" / "src" / "main" / "res"
    for density, legacy, adaptive in DENSITIES:
        folder = res / f"mipmap-{density}"
        write(folder / "ic_launcher.png", rounded(source.resize((legacy, legacy), Image.LANCZOS), 0.18))
        write(folder / "ic_launcher_foreground.png", foreground_layer(source, adaptive, args.safe_zone))
        write(folder / "ic_launcher_background.png", Image.new("RGBA", (adaptive, adaptive), args.bg))

    print("\n✅ logo installé — relance `npm run build` puis `scripts/build-android-apk.sh`")


if __name__ == "__main__":
    main()
