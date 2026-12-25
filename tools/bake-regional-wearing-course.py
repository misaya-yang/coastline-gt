#!/usr/bin/env python3
"""Pack three Poly Haven scans for the regional road shader.

Usage: python3 tools/bake-regional-wearing-course.py <scan-directory>
Place the 1K JPG diffuse, OpenGL normal and roughness maps in that directory.
Needs Pillow and NumPy. SOURCES.json records all original and packed hashes.
"""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

SCANS = {
    "asphalt_03": ("dense", "Charlotte Baglioni and Dario Barresi", 2.05),
    "road_damaged": ("weathered", "Dimitrios Savva", 2.20),
    "worn_asphalt": ("woodland", "Amal Kumar", 2.00),
}
OUT = Path(__file__).resolve().parents[1] / "assets/track/asphalt"
SIZE = 768


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def bake(source):
    manifest = {"sources": [], "outputs": {}}
    for slug, (key, authors, metres) in SCANS.items():
        images = {}
        for layer in ("diff", "nor_gl", "rough"):
            filename = f"{slug}_{layer}_1k.jpg"
            file = source / filename
            with Image.open(file) as image:
                mode = "L" if layer == "rough" else "RGB"
                images[layer] = image.convert(mode).resize((SIZE, SIZE), Image.Resampling.LANCZOS)
            manifest["sources"].append({
                "file": filename,
                "source": f"https://polyhaven.com/a/{slug}",
                "url": f"https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{slug}/{filename}",
                "author": authors,
                "license": "CC0-1.0",
                "sha256": digest(file),
            })

        # Retain the high frequencies and some patch-scale colour without
        # hard-coding the source's mean exposure, which varies between sites.
        grey = images["diff"].convert("L")
        mono = np.asarray(grey, dtype=np.float32)
        wrap = 117
        padded = np.pad(mono, wrap, mode="wrap")
        blurred = Image.fromarray(padded.astype(np.uint8)).filter(ImageFilter.GaussianBlur(28))
        envelope = np.asarray(blurred, dtype=np.float32)[wrap:-wrap, wrap:-wrap]
        brightness = 128 + 2.25 * (mono - envelope) + 1.16 * (envelope - np.median(envelope))
        normals = np.asarray(images["nor_gl"], dtype=np.float32)[:, :, :2]
        normals = np.clip(np.rint(normals / 4) * 4, 0, 252)
        roughness = np.asarray(images["rough"], dtype=np.float32)
        roughness = np.clip(np.rint(roughness / 4) * 4, 0, 255)
        pixels = np.dstack((normals, np.rint(brightness / 3) * 3, roughness))
        # Channel-packed data. Lossless WebP preserves the two independent
        # normal axes and keeps the roughness alpha linear across mip levels.
        file = OUT / f"{key}-course.webp"
        Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8)).save(file, lossless=True, method=5)
        manifest["outputs"][file.name] = {
            "size": [SIZE, SIZE],
            "physicalWidthMetres": metres,
            "bytes": file.stat().st_size,
            "sha256": digest(file),
        }
    (OUT / "COURSE-SOURCES.json").write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    bake(parser.parse_args().source)
