#!/usr/bin/env python3
"""Pack the verified Rough Wood inputs for the Bayanbulak stock shelter."""

import argparse
import hashlib
import json
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[2]
DEST = ROOT / "assets/terrain/bayin"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--dest", type=Path, default=DEST)
    args = parser.parse_args()
    provenance = json.loads((DEST / "shelter-sources.json").read_text())

    def read(name):
        record = provenance["sourceFiles"][name]
        path = args.source / record["url"].rsplit("/", 1)[-1]
        data = path.read_bytes()
        if len(data) != record["size"] or hashlib.md5(data).hexdigest() != record["md5"]:
            raise ValueError(f"Unexpected Poly Haven file {path.name}")
        return Image.open(path).resize((512, 512), Image.Resampling.LANCZOS)

    args.dest.mkdir(parents=True, exist_ok=True)
    diffuse = args.dest / "shelter-timber.webp"
    read("Diffuse").convert("RGB").save(diffuse, quality=86, method=6)
    x, y, _ = read("nor_gl").convert("RGB").split()
    relief = args.dest / "shelter-timber-surface.webp"
    packed = Image.merge("RGB", (x, y, read("Rough").convert("L")))
    packed.resize((256, 256), Image.Resampling.BOX).save(relief, lossless=True, method=6)
    for file in [diffuse, relief]:
        print(file.name, file.stat().st_size, hashlib.sha256(file.read_bytes()).hexdigest())


if __name__ == "__main__":
    main()
