#!/usr/bin/env python3
"""Pack Poly Haven's Mud Forest colour, normal and roughness for Alder Mill."""
import argparse
import hashlib
import json
from pathlib import Path

from PIL import Image


def load(source, receipt, field):
    item = receipt[field]["1k"]["jpg"]
    path = source / item["url"].rsplit("/", 1)[1]
    data = path.read_bytes()
    if len(data) != item["size"] or hashlib.md5(data).hexdigest() != item["md5"]:
        raise ValueError(f"Source receipt differs for {path.name}")
    print(path.name, hashlib.sha256(data).hexdigest())
    return Image.open(path).convert("RGB").resize((496, 496), Image.Resampling.LANCZOS)


def with_gutter(image):
    # Copy the opposite edges. Unlike a clamp gutter this continues the
    # photographed surface when a world-space tile crosses the atlas seam.
    tile = Image.new("RGB", (512, 512))
    for y in (-488, 8, 504):
        for x in (-488, 8, 504):
            tile.paste(image, (x, y))
    return tile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Directory containing the official 1K JPG maps")
    parser.add_argument("receipt", type=Path, help="Poly Haven files/mud_forest API receipt")
    args = parser.parse_args()
    receipt = json.loads(args.receipt.read_text())
    rgb = load(args.source, receipt, "Diffuse")
    nx, ny, _ = load(args.source, receipt, "nor_gl").split()
    _, roughness, _ = load(args.source, receipt, "arm").split()
    root = Path(__file__).resolve().parents[1]
    directory = root / "assets/terrain/woodland-v98"
    atlas = Image.new("RGB", (1024, 1024))
    for x, filename in ((0,"leaf-litter-color.webp"),(512,"leaf-litter-surface.webp")):
        litter=Image.open(directory/filename).convert("RGB").resize((496,496),Image.Resampling.LANCZOS)
        atlas.paste(with_gutter(litter),(x,0))
    atlas.paste(with_gutter(rgb),(0,512))
    atlas.paste(with_gutter(Image.merge("RGB",(nx,ny,roughness))),(512,512))
    output = directory / "floor-atlas.webp"
    atlas.save(output, quality=85, method=6)
    print(output.name, output.stat().st_size, hashlib.sha256(output.read_bytes()).hexdigest())


if __name__ == "__main__":
    main()
