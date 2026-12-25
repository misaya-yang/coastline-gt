#!/usr/bin/env python3
"""Pack verified Poly Haven albedo and displacement into a regional RGBA texture."""
import argparse
import hashlib
import io
import json
from pathlib import Path

from PIL import Image


def verify(path, expected_md5):
    data = path.read_bytes()
    if hashlib.md5(data).hexdigest() != expected_md5:
        raise ValueError(f"Unexpected source checksum for {path}")
    return Image.open(io.BytesIO(data))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Directory with downloaded <slug>.jpg and <slug>.png files")
    parser.add_argument("--output", type=Path, default=Path("assets/terrain/regions"))
    parser.add_argument("--only", choices=("alpine", "desert", "bayin", "forest"), help="Rebuild one route")
    args = parser.parse_args()
    manifest = json.loads((Path(__file__).resolve().parents[1] / "assets/terrain/regions/AERIAL-SOURCES.json").read_text())
    for asset in manifest["assets"]:
        if args.only and args.only != asset["route"]:
            continue
        slug = asset["slug"]
        image = verify(args.source / (slug + ".jpg"), asset["diffuse"]["md5"]).convert("RGB")
        height = verify(args.source / (slug + ".png"), asset["displacement"]["md5"])
        if height.mode.startswith("I;16") or height.mode == "I":
            height8 = Image.frombytes("L", height.size, bytes(128 + (int(p) >> 9) for p in height.getdata()))
        else:
            height8 = height.convert("L").point(lambda p: 128 + (p >> 1))
        # Alpha stays above 50% to preserve dark colours in image decoders.
        # The shader recovers the displacement value and derives a surface gradient.
        height8 = height8.resize(image.size, Image.Resampling.BILINEAR)
        image.putalpha(height8)
        dest = args.output / asset["file"]
        image.save(dest, "WEBP", quality=82, alpha_quality=100, method=6, exact=True)
        print(dest, dest.stat().st_size, hashlib.sha256(dest.read_bytes()).hexdigest())


if __name__ == "__main__":
    main()
