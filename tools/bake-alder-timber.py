#!/usr/bin/env python3
"""Bake the circular interior of ambientCG TreeEnd003 for the local log decks."""

import argparse
from pathlib import Path

from PIL import Image


def bake(source, output):
    for suffix, name, size in (("Color", "timber-end-color.webp", 384),
                               ("NormalGL", "timber-end-normal.webp", 256)):
        path = source / f"TreeEnd003_1K-JPG_{suffix}.jpg"
        with Image.open(path) as tex:
            # The circular end grain lies inside this crop. Mesh bark
            # supplies the irregular rim and edge silhouette.
            crop = tex.convert("RGB").crop((112, 112, 912, 912))
            crop.resize((size, size), Image.Resampling.LANCZOS).save(
                output / name, quality=88, method=6,
            )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Extracted ambientCG TreeEnd003 1K JPG directory")
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1]
                        / "assets/terrain/woodland-v98")
    options = parser.parse_args()
    bake(options.source, options.output)
