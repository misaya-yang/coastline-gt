#!/usr/bin/env python3
"""Convert local CC0 Radiance originals to the regional game sky plates.

Requires NumPy, OpenCV and Pillow for this offline conversion only.
Usage: python3 tools/bake-regional-sky.py /path/to/hdr-originals
See assets/lighting/sky/CREDITS.md for verified originals.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image


PROFILES = {
    # route: (source identifier, source width, sky median linear luminance)
    "forest": ("kloppenheim_05_puresky", 4096, .36),
    "alpine": ("kloofendal_48d_partly_cloudy_puresky", 4096, .39),
    "desert": ("syferfontein_18d_clear_puresky", 4096, .40),
    "bayin": ("sunflowers_puresky", 2048, .44),
}
# High-grade clear lighting. Columns rotate only in whole source pixels.
# Keep the sky, specular probe, solar vector and water in the same azimuth.
CELESTIAL = {
    "ginestre": ("qwantani_afternoon_puresky", 4096, .255, 131),
    "city": ("industrial_sunset_02_puresky", 4096, .225, 126),
    "akina": ("kloppenheim_02_puresky", 4096, .26, -35),
}
HARUNA = {"haruna": ("kloofendal_43d_clear_puresky", 4096, .389, -115)}
FRUITA = {"canyon": ("rustig_koppie_puresky", 4096, .358, 62)}
SQUALL = {"squall": ("kloofendal_38d_partly_cloudy_puresky", 4096, .267, -141)}
GALIBIER = {"galibier": ("pizzo_pernice_puresky", 4096, .266, -97)}
ALDER = {"alder": ("kloofendal_28d_misty_puresky", 4096, .325, 61)}
LUMA = np.array([.2126, .7152, .0722], dtype=np.float32)


def digest(blob):
    return hashlib.sha256(blob).hexdigest()


def bake(source, expected_width, target_luma, heading=None, compact=False, *, preserve_rgb=False):
    data = cv2.imread(str(source), cv2.IMREAD_UNCHANGED)
    if data is None or data.shape != (expected_width // 2, expected_width, 3):
        raise ValueError(f"{source} is not the expected complete Radiance panorama")
    height, width, _ = data.shape
    sky = data[:height // 2, :, ::-1]
    luminance = sky @ LUMA
    row, col = np.unravel_index(luminance.argmax(), luminance.shape)
    sun_u = (col + .5) / width
    sun_altitude = 1 - (row + .5) / len(sky)
    if heading is not None:
        column = round((heading / 360 + .5) * width) % width
        sky = np.roll(sky, column - col, axis=1)
    if not .012 < sun_altitude < .97:
        raise ValueError(f"{source} sun is at {sun_altitude * 90:.2f} degrees")
    # Meter at racing-camera elevations (4–37°), bypass the disc and glare.
    meter = luminance[round(len(sky) * .59):round(len(sky) * .956)]
    exposure = target_luma / float(np.median(meter))
    if not np.isfinite(exposure) or exposure <= 0:
        raise ValueError(f"Missing sky radiance in {source}")
    # Keep the photographed solar disc in the view, with its radiance limited
    # for the display. There is no pre-applied tone curve or display encoding.
    linear = np.minimum(sky * exposure, 38.6)
    w = 2048 if compact else width if heading is not None else min(3072, width)
    h = w // 4
    resized = cv2.resize(linear, (w, h), interpolation=cv2.INTER_AREA)
    # A 7.6-stop logarithmic encoding for transport. Shader inverts it before
    # the global tone mapper, preserving the captured relative luminance.
    encoded = np.rint(np.log2(1 + 5 * resized) * (255 / 7.6)).clip(0, 255).astype(np.uint8)
    buf = io.BytesIO()
    # Re-expanding a dim sunset amplifies the block edges of 4:2:0 chroma.
    # VP8L keeps the original RGB log samples, including those sent to the IBL.
    Image.fromarray(encoded).save(buf, "WebP", lossless=preserve_rgb, quality=100, method=6)
    payload = buf.getvalue()
    return payload, dict(width=w, height=h, sourceAzimuthUV=sun_u,
                         sourceElevationDeg=sun_altitude * 90, linearExposure=exposure,
                         targetMeterLuminance=target_luma)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("originals", type=Path)
    parser.add_argument("--out", type=Path,
                        default=Path(__file__).resolve().parents[1] / "assets/lighting/sky")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--celestial", action="store_true", help="Rebuild the registered clear-sky lighting set")
    mode.add_argument("--haruna", action="store_true", help="Rebuild the Haruna clear daylight exposure")
    mode.add_argument("--fruita", action="store_true", help="Rebuild Fruita daylight only")
    mode.add_argument("--squall", action="store_true", help="Rebuild the Red Mesa cloud donor only")
    mode.add_argument("--galibier", action="store_true", help="Rebuild the high sun above the Galibier saddle")
    mode.add_argument("--alder", action="store_true", help="Rebuild the low-angle Alder Valley daylight")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    sources = {}
    if args.squall:
        profiles, manifest = SQUALL, "squall.sky.json"
    elif args.galibier:
        profiles, manifest = GALIBIER, "galibier.sky.json"
    elif args.alder:
        profiles, manifest = ALDER, "alder.sky.json"
    elif args.haruna:
        profiles, manifest = HARUNA, "haruna.sky.json"
    elif args.fruita:
        profiles, manifest = FRUITA, "canyon.sky.json"
    elif args.celestial:
        profiles, manifest = CELESTIAL, "CELESTIAL.json"
    else:
        profiles, manifest = PROFILES, "SOURCES.json"
    for region, (identifier, source_width, luma, *angle) in profiles.items():
        hdr = args.originals / (identifier + ".hdr")
        preserve_rgb = region in ("city", "alder", "ginestre", "galibier", "squall")
        payload, calibration = bake(hdr, source_width, luma, *angle, compact=args.squall, preserve_rgb=preserve_rgb)
        if angle:
            w = source_width
            calibration["worldAzimuthDeg"] = ((round((angle[0] / 360 + .5) * w) + .5) / w - .5) * 360
        variant = str(source_width // 1024) + "k"
        filename = region + ".sky.webp"
        (args.out / filename).write_bytes(payload)
        sources[region] = {
            "file": filename, "asset": "https://polyhaven.com/a/" + identifier,
            "download": f"https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/{variant}/{identifier}_{variant}.hdr",
            "license": "CC0-1.0", "originalSHA256": digest(hdr.read_bytes()),
            "sha256": digest(payload), "bytes": len(payload), **calibration,
        }
        if angle and not args.squall:
            small, settings = bake(hdr, source_width, luma, *angle, compact=True, preserve_rgb=preserve_rgb)
            lower = region + ".sky-low.webp"
            (args.out / lower).write_bytes(small)
            sources[region]["low"] = dict(file=lower, width=settings["width"], height=settings["height"],
                                           sha256=digest(small), bytes=len(small))
        print(region, len(payload), calibration)
    (args.out / manifest).write_text(json.dumps(sources, indent=2) + "\n")


if __name__ == "__main__":
    main()
