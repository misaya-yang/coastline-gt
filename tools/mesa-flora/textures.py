"""Convert the pinned asset color, alpha and relief to local runtime WebP."""
from pathlib import Path
from PIL import Image, ImageEnhance
import sys

source=Path(sys.argv[1])
target=Path(__file__).resolve().parents[2]/'assets/terrain/mesa-flora'
recipes=[('river','searsia_burchellii')] if sys.argv[2:]==['river'] else [
    ('scrub','wild_rooibos_bush'),('grass','grass_medium_02'),('wood','dead_quiver_branch_02')]
for key,asset in recipes:
    repo=source/asset
    photo=repo/'dry.jpg' if key=='grass' else repo/'textures'/f'{asset}_diff_1k.jpg'
    color=Image.open(photo).convert('RGB')
    if key=='scrub':
        # Seasonal grey-green tint, retaining photographed structure and values.
        color=ImageEnhance.Color(color).enhance(.69)
        r,g,b=color.split()
        color=Image.merge('RGB',(r.point(lambda p:min(255,round(p*.94+1))),
                                 g.point(lambda p:min(255,round(p*1.02+3))),
                                 b.point(lambda p:min(255,round(p*1.09+4)))))
    mask=repo/'alpha.png'
    if mask.is_file():
        alpha=Image.open(mask)
        if alpha.mode.startswith('I;16'):
            # Converting 16-bit to L directly clips all values above 255.
            alpha=alpha.point(lambda value: value*(1/257))
        alpha=alpha.convert('L').resize(color.size,Image.Resampling.LANCZOS)
        color.putalpha(alpha)
    color.save(target/f'{key}-color.webp',quality=88,method=6,exact=True)
    tex=Image.open(repo/'textures'/f'{asset}_nor_gl_1k.jpg').convert('RGB')
    tex.thumbnail((768,768),Image.Resampling.LANCZOS)
    tex.save(target/f'{key}-normal.webp',quality=84,method=6,exact=True)
