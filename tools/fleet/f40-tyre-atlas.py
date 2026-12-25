"""Draw the original raised lettering mask for the local F40 art.

Usage: python3 tools/fleet/f40-tyre-atlas.py (Pillow).
Only the grayscale relief is shipped. No source model or logo texture is read.
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets/cars/f40/sidewall-relief.webp"
image = Image.new("L", (1024, 256))
draw = ImageDraw.Draw(image)


def type_at(u, y, text, size, strength):
    draw.text(
        (image.width * u, y),
        text,
        font=ImageFont.load_default(size),
        anchor="mm",
        fill=strength,
    )


for row, label in enumerate(("245/40 ZR 17", "335/35 ZR 17")):
    top = row * 128
    type_at(0.255, top + 54, "P ZERO", 40, 207)
    type_at(0.758, top + 59, label, 32, 179)
    type_at(0.254, top + 91, "RADIAL     TUBELESS", 16, 138)
    type_at(0.758, top + 91, "MADE IN ITALY", 15, 117)
    for u in (0.053, 0.454, 0.557, 0.950):
        x = round(image.width * u)
        draw.polygon([(x, top + 38), (x - 4, top + 49), (x + 4, top + 49)], fill=141)
        draw.line([(x, top + 49), (x, top + 58)], fill=94, width=2)

image.convert("RGB").save(OUT, "WEBP", lossless=True, method=6)
