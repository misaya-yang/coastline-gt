"""Regenerate and verify the Haruna derivatives from the six original JPEGs."""
import argparse
import hashlib
import json
from pathlib import Path

from PIL import Image

asset_dir = Path(__file__).resolve().parents[2] / "assets/terrain/haruna-architecture"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("originals", type=Path,
                    help="Folder containing originals with their Poly Haven JPEG filenames")
args = parser.parse_args()

sources = json.loads((asset_dir / "SOURCES.json").read_text())
for surface, entry in sources.items():
    for channel, source in entry["maps"].items():
        original = args.originals / source["url"].rsplit("/", 1)[1]
        if hashlib.sha256(original.read_bytes()).hexdigest() != source["sourceSha256"]:
            raise ValueError(f"Original texture mismatch: {original}")
        with Image.open(original) as image:
            resized = image.resize((512, 512), Image.Resampling.LANCZOS).convert("RGB")
            resized.save(asset_dir / f"{surface}-{channel}.webp",
                         quality=92 if channel == "normal" else 88, method=6)
