#!/usr/bin/env python3
"""Build the Red Mesa sample pavement maps from the CC0 Poly Haven originals."""
import argparse
import hashlib
import json
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

SOURCES = {
    "aerial_asphalt_01_diff_4k.jpg": ("aerial_asphalt_01", "4k", "Rob Tuytel", "albedo"),
    "aerial_asphalt_01_rough_2k.jpg": ("aerial_asphalt_01", "2k", "Rob Tuytel", "roughness"),
    "road_damaged_clean_diff_2k.jpg": ("road_damaged_clean", "2k", "Dimitrios Savva", "albedo"),
    "road_damaged_clean_nor_gl_2k.jpg": ("road_damaged_clean", "2k", "Dimitrios Savva", "normal"),
    "road_damaged_clean_rough_2k.jpg": ("road_damaged_clean", "2k", "Dimitrios Savva", "roughness"),
}

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def channels(image):
    return np.array(image).astype(np.float32) / 255

def quantize(floats):
    return np.uint8(np.rint(np.clip(floats, 0, 1) * 255))

def srgb_to_linear(a):
    return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055)**2.4)

def linear_to_srgb(a):
    a = np.maximum(0, a)
    return np.where(a <= .0031308, 12.92 * a, 1.055 * a**(1 / 2.4) - .055)

def encode(array, path, quality, alpha_quality, *, data=False):
    with tempfile.TemporaryDirectory() as directory:
        png = Path(directory) / "map.png"
        Image.fromarray(array).save(png)
        # Channel-packed maps keep the normal axes independent. YUV chroma
        # subsampling would average nearby normal and luminance measurements.
        format_options = ["-near_lossless", "46", "-exact"] if data else ["-alpha_q", str(alpha_quality)]
        subprocess.run(["cwebp", "-quiet", "-mt", "-m", "6", "-q", str(quality),
                        *format_options, str(png), "-o", str(path)], check=True)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("originals", type=Path, help="directory containing the five credited JPEGs")
    parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[2] / "assets/track/mesa-pavement")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    def get(name, size, mode):
        return Image.open(args.originals / name).convert(mode).resize((size, size), Image.Resampling.LANCZOS)
    luma = np.array([.2126, .7152, .0722])
    # One uniform exposure transform and a mild neutral balance. Preserve the
    # photographed crack, repair, aggregate and tyre patterns in RGB.
    macro_size = 1792
    macro_albedo = get("aerial_asphalt_01_diff_4k.jpg", macro_size, "RGB")
    detail_rgb = srgb_to_linear(channels(macro_albedo.filter(ImageFilter.GaussianBlur(.43))))
    base_rgb = srgb_to_linear(channels(macro_albedo.filter(ImageFilter.GaussianBlur(1.58))))
    # Average the high pass along rows, columns and the two diagonals.
    # An isolated pebble gets averaged away while an existing crack sustains
    # a dark signal across adjacent samples. Only keep source pixels.
    high = (detail_rgb - base_rgb) @ luma
    directional = []
    for dx, dy in ((1, 0), (0, 1), (1, 1), (1, -1)):
        trace = sum(np.roll(high, (i * dy, i * dx), axis=(0, 1)) for i in range(-2, 3)) / 5
        directional.append(trace)
    coherent = np.clip((-np.minimum.reduce(directional) - .004) / .015, 0, 1)
    linear = base_rgb + (detail_rgb - base_rgb) * (.43 + .65 * coherent[..., None])
    y = linear @ luma
    median = float(np.median(y))
    calibrated = (y[..., None] * .78 + linear * .22) * (.113 / median)
    rgb = linear_to_srgb(calibrated * np.array([1.047, .991, .945]))
    macro_r = channels(get("aerial_asphalt_01_rough_2k.jpg", macro_size, "L").filter(ImageFilter.GaussianBlur(1.7)))
    macro_r = np.rint(macro_r*52)/52
    rgba = quantize(np.dstack([rgb, macro_r]))
    encode(rgba, args.out / "aged-asphalt.webp", 79, 69)
    # RG keeps the GL tangent-space normal. B is measured high-frequency
    # albedo; A is measured roughness. The channels are non-colour data.
    normal = channels(get("road_damaged_clean_nor_gl_2k.jpg", 1024, "RGB"))
    chip = channels(get("road_damaged_clean_diff_2k.jpg", 1024, "L"))
    pebbles = np.asarray(Image.fromarray(chip).resize((96, 96), Image.Resampling.BOX)
                         .resize((1024, 1024), Image.Resampling.BICUBIC))
    clusters = np.asarray(Image.fromarray(chip).resize((26, 26), Image.Resampling.BOX)
                          .resize((1024, 1024), Image.Resampling.BICUBIC))
    # Millimetre-scale stone and the chip-course envelope have distinct
    # compression points. A smooth road still has fine minerals over a
    # visibly consolidated matrix.
    detail = np.tanh((chip - pebbles) * 3.9)
    grouping = np.tanh((pebbles - clusters) * 2.0)
    chip = .5 + detail * .66 + grouping * .30 + (clusters - np.median(clusters)) * .21
    rough = channels(get("road_damaged_clean_rough_2k.jpg", 1024, "L").filter(ImageFilter.GaussianBlur(.48)))
    slopes = .5 + np.rint((normal[:, :, :2] - .5) * 18) / 18
    chip = .5 + np.rint((chip - .5) * 20) / 20
    rough = np.asarray(Image.fromarray(rough).resize((240, 240), Image.Resampling.BOX)
                      .resize((1024, 1024), Image.Resampling.BILINEAR))
    rough = np.rint(rough * 11) / 11
    packed = quantize(np.dstack([slopes, chip, rough]))
    encode(packed, args.out / "aggregate.webp", 83, 100, data=True)
    sources = []
    for name, (asset, size, author, semantic) in SOURCES.items():
        sources.append(dict(file=name, source=f"https://polyhaven.com/a/{asset}",
                            url=f"https://dl.polyhaven.org/file/ph-assets/Textures/jpg/{size}/{asset}/{name}",
                            author=author, license="CC0-1.0", semantic=semantic, sha256=sha(args.originals / name)))
    outputs = {}
    for file, size, scale in [("aged-asphalt.webp",macro_size,30),("aggregate.webp",1024,2.2)]:
        path = args.out / file
        outputs[file] = dict(size=[size,size], physicalWidthMetres=scale, bytes=path.stat().st_size, sha256=sha(path))
    (args.out / "SOURCES.json").write_text(json.dumps(dict(sources=sources, outputs=outputs), indent=2) + "\n")
    print(json.dumps(outputs, indent=2))

if __name__ == "__main__":
    main()
