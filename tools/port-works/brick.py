"""Prepare Jan Burghardt's CC0 Brick Wall 006 in source metres."""
import hashlib
import json
from io import BytesIO
from pathlib import Path
from urllib.request import urlopen
from PIL import Image

ROOT="https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brick_wall_006/"
SOURCES={
    "diff": "bca4cfee6a5aa6d4bac41e05dfc0cd40",
    "nor_gl": "499473e4ce673cdbfa1784d045f80521",
    "rough": "9e8cb428b9b630c14dcbc599e4c3cd00",
}
OUT=Path.cwd()/"assets"/"terrain"/"port-industrial"
source, images = {}, {}
for key, digest in SOURCES.items():
    url = f"{ROOT}brick_wall_006_{key}_1k.jpg"
    with urlopen(url,timeout=25) as response:
        raw = response.read()
    if hashlib.md5(raw).hexdigest() != digest:
        raise ValueError(f"Unexpected Poly Haven source {key}")
    images[key] = Image.open(BytesIO(raw)).convert("RGB")
    source[key] = dict(url=url,md5=digest,sha256=hashlib.sha256(raw).hexdigest(),size=len(raw))
color=OUT/"works-brick-color.webp"
finish=OUT/"works-brick-finish.webp"
images["diff"].resize((768,768), Image.Resampling.LANCZOS).save(color,quality=86,method=6)
normals = images["nor_gl"].resize((384,384), Image.Resampling.BOX)
roughness = images["rough"].resize((384,384), Image.Resampling.BOX).getchannel("R")
Image.merge("RGB",(*normals.split()[:2],roughness)).save(finish,lossless=True,method=6)
outputs = {p.name: dict(size=p.stat().st_size, sha256=hashlib.sha256(p.read_bytes()).hexdigest()) for p in (color, finish)}
(OUT/"works-brick.source.json").write_text(json.dumps(dict(source="https://polyhaven.com/a/brick_wall_006",
    author="Jan Burghardt",license="CC0-1.0",repeatMetres=3, originals=source, outputs=outputs),indent=2)+"\n")
