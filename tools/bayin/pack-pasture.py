#!/usr/bin/env python3
"""Pack the verified 90 m meadow capture for the Bayanbulak terrain."""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter


ROOT = Path(__file__).resolve().parents[2]
DEST = ROOT / "assets/terrain/bayin"


def read_map(source, record):
    path = source / record["url"].rsplit("/", 1)[-1]
    contents = path.read_bytes()
    if len(contents) != record["size"] or hashlib.md5(contents).hexdigest() != record["md5"]:
        raise ValueError(f"Unexpected Poly Haven file for {path.name}")
    return Image.open(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--dest", type=Path, default=DEST)
    args = parser.parse_args()
    license_data = json.loads((DEST / "pasture-sources.json").read_text())
    files = license_data["sourceFiles"]
    albedo = read_map(args.source, files["Diffuse"]).convert("RGB")
    displacement = np.asarray(read_map(args.source, files["Displacement"]), dtype=np.float32)
    # Remove UAV-scale grade. The rendered terrain owns the larger shape.
    # Differentiate the photographed high-pass depth at its actual 90 m span.
    pitch = license_data["spanM"] / albedo.width
    displacement *= 1.4 / 65535
    displacement -= gaussian_filter(displacement, 20, mode="wrap")
    displacement = gaussian_filter(displacement, .65, mode="wrap")
    dx = (np.roll(displacement, -1, axis=1) - np.roll(displacement, 1, axis=1)) / (2 * pitch)
    dz = (np.roll(displacement, -1, axis=0) - np.roll(displacement, 1, axis=0)) / (2 * pitch)
    # Store slopes rather than tangent vectors. Mipmaps then average slopes linearly.
    pack = lambda s: np.uint8(np.round(128 + 111 * np.clip(s, -1, 1)))
    rough = np.asarray(read_map(args.source, files["Rough"]).convert("L"))
    normal_and_roughness = Image.fromarray(np.stack((pack(dx), pack(dz), rough), axis=-1))
    args.dest.mkdir(parents=True, exist_ok=True)
    albedo.save(args.dest / "pasture-90m.webp", quality=83, method=6)
    albedo.resize((512, 512), Image.Resampling.LANCZOS).save(
        args.dest / "pasture-90m-lo.webp", quality=81, method=6)
    normal_and_roughness.resize((512, 512), Image.Resampling.BOX).save(
        args.dest / "pasture-90m-relief.webp", lossless=True, method=6)
    for path in sorted(args.dest.glob("pasture-90m*.webp")):
        print(path.name, path.stat().st_size, hashlib.sha256(path.read_bytes()).hexdigest())


if __name__ == "__main__":
    main()
