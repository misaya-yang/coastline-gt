#!/usr/bin/env python3
"""Pack matching diffuse, GL normals and roughness for individual wall stones."""
import argparse
import hashlib
from pathlib import Path

from PIL import Image


DIGESTS = {
    'color': '947ae421c776517c7356565f2de05b6fe6f662bd5e2a331388b11e6943b97fb4',
    'normal': '52f5f0f19edb6f3fb6d64ded415407a89ae408c96e76d11e8362f11f312e82d8',
    'rough': '7ff201ddbddf1543221d9475dc4af3826f6355ada507372c5b82fe973636e117',
}
# Interiors of individual photographed stones, in 668 px source-preview
# coordinates. Omit the joins because Haruna's mortar is modeled separately.
STONES = [
    (387, 282, 406, 301), (36, 270, 55, 289), (225, 624, 244, 643),
    (135, 162, 154, 181), (438, 498, 457, 517), (579, 600, 598, 619),
    (333, 39, 352, 58), (573, 354, 592, 373),
]


def bake(source, output):
    output.mkdir(parents=True, exist_ok=True)
    for name, expected in DIGESTS.items():
        path = source / f'volcanic-{name}.jpg'
        if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
            raise ValueError(f'Unexpected Poly Haven 2K source {path}')
        with Image.open(path) as raw:
            image = raw.convert('RGB')
        tile = 128
        atlas = Image.new('RGB', (tile * 4, tile * 2))
        for index, crop in enumerate(STONES):
            rect = tuple(round(p * image.width / 668) for p in crop)
            stone = image.crop(rect).resize((tile, tile), Image.Resampling.LANCZOS)
            atlas.paste(stone, ((index % 4) * tile, (index // 4) * tile))
        atlas.save(output / f'volcanic-{name}.webp', quality=91, method=6,
                   lossless=name != 'color')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('--output', type=Path, default=Path('assets/terrain/haruna-masonry'))
    args = parser.parse_args()
    bake(args.source, args.output)
