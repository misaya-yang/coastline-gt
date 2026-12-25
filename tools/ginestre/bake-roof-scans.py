"""Convert the pinned Poly Haven 1k Roof Tiles maps for the Vallone buildings."""
from hashlib import sha256
from pathlib import Path
import sys

from PIL import Image

SOURCES = {
    "diff": "1b30c1f0a9d3f761afb1354d95b36990fc670fac5f811889af8cb2ab682c8e66",
    "nor_gl": "1eb4e911e3d1b38c7c3b06bdecb6fde5f9646dca5498caf67ffa651cb6cb8d8c",
    "arm": "74f56737737e477f49c3c281ecc505a4457debb240d605cf50eaa2bfc5953bff",
}

if __name__ == "__main__":
    source, output = map(Path, sys.argv[1:])
    images = {}
    for key, digest in SOURCES.items():
        path = source / f"roof_tiles_{key}_1k.jpg"
        if sha256(path.read_bytes()).hexdigest() != digest:
            raise ValueError(f"Unexpected photograph derivative: {path}")
        images[key] = Image.open(path).convert("RGB")
    output.mkdir(parents=True, exist_ok=True)
    images["diff"].resize((512,512), Image.Resampling.LANCZOS).save(output / "roof-albedo.webp", quality=89, method=6)
    images["nor_gl"].resize((512,512), Image.Resampling.LANCZOS).save(output / "roof-normal.webp", lossless=True, method=6)
    images["arm"].getchannel("G").resize((256,256), Image.Resampling.LANCZOS).save(output / "roof-rough.webp", lossless=True, method=6)
