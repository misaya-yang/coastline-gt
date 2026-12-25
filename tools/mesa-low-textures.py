"""Derive low quality scan textures from the checked-in Red Mesa atlases.

Run with Python 3 and Pillow. The full resolution maps are the input and remain
unchanged. Each derived map is recorded beside the source's existing checksums.
"""

import hashlib
import json
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parent.parent / "assets" / "terrain"


def fingerprint(path):
    data = path.read_bytes()
    return {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}


def shrink(source, width, *, data_map=False):
    source = Path(source)
    path = source.with_name(f"{source.stem}-low.webp")
    with Image.open(source) as image:
        image.thumbnail((width, width), Image.Resampling.LANCZOS)
        # Keep packed BRDF channels and tangent normals independent through
        # encoding. Albedo can use lossy color compression with separate alpha.
        image.save(path, lossless=data_map, quality=86, method=6, exact=True)
    return {"file": path.name, **fingerprint(path)}


def save_manifest(manifest, obj):
    manifest.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n")


def outcrop_textures():
    directory = ROOT / "mesa-outcrops"
    manifest = directory / "sources.json"
    data = json.loads(manifest.read_text())
    for row in data["assets"]:
        use_large_color = row["kind"] in {"cliff", "face"}
        row["lowOutputs"] = [
            shrink(directory / name, 1024 if i == 0 and use_large_color else 512, data_map=i != 0)
            for i, name in enumerate(row["maps"])
        ]
    save_manifest(manifest, data)


def wash_textures():
    directory = ROOT / "mesa-wash"
    manifest = directory / "sources.json"
    data = json.loads(manifest.read_text())
    for row in data:
        outputs = row["outputs"]
        for name in list(outputs):
            if name.endswith("-low.webp"):
                continue
            result = shrink(directory / name, 512, data_map=name.endswith("relief.webp"))
            outputs[result.pop("file")] = result
    save_manifest(manifest, data)


def flora_textures():
    directory = ROOT / "mesa-flora"
    manifest = directory / "SOURCES.json"
    data = json.loads(manifest.read_text())
    for species, row in data.items():
        for lane in ("color", "normal"):
            result = shrink(directory / f"{species}-{lane}.webp", 512, data_map=lane == "normal")
            row["derivatives"][result["file"]] = result["sha256"]
    save_manifest(manifest, data)


if __name__ == "__main__":
    outcrop_textures()
    wash_textures()
    flora_textures()
