"""Paint four five-lobed vineyard shoots using the local CC0 broadleaf plate.

    python3 tools/bake-ginestre-vines.py
"""
from pathlib import Path
from random import Random
from math import cos, sin
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
ATLAS = ROOT / "assets/terrain/regions/akina-broadleaf.webp"
OUTPUT = ROOT / "assets/terrain/ginestre-vine-shoots.webp"
source = Image.open(ATLAS).convert("RGBA")
rng = Random(712288)
tile = 160
size = tile * 3
canvas = Image.new("RGBA", (size * 4, size))
draw = ImageDraw.Draw(canvas)

# Take the tonal range from the photographic leaves. The silhouette and vein
# fan below are original shapes for cultivated grape, not the source species.
tones = [q[:3] for q in source.getdata() if q[3] > 210 and q[1] > q[0]*1.06]
palette = sorted(tones, key=lambda c: c[1])[len(tones)//7:-len(tones)//7]
outline = [(-.073,.03),(-.46,-.08),(-.77,-.40),(-.79,-.61),(-.54,-.53),
           (-.65,-.84),(-.50,-1.09),(-.30,-.92),(-.38,-1.20),(-.16,-1.17),
           (0,-1.49),(.17,-1.22),(.34,-1.18),(.28,-.94),(.51,-1.09),
           (.69,-.78),(.53,-.53),(.80,-.64),(.79,-.39),(.51,-.18),(.12,.02)]
for k in range(4):
    centre = (k+.5)*size
    points = [(centre+cos(t*1.45+k)*t*.13*size, size*(.91-t*.76))
              for t in [i/25 for i in range(26)]]
    draw.line(points, (86,73,46,255), width=6)
    for i in range(24):
        t = (.03 + .88*i / 24)
        anchor = points[round(t*25)]
        side = (-1)**i
        a = side * (.31 + rng.random()*1.13)
        span = size*(.086 + rng.random()*.13)*(1.-.38*t)
        b = (anchor[0] + side*span*.72, anchor[1] - span*.31)
        draw.line([anchor,b], (106,95,55,255), width=4)
        r = palette[rng.randrange(len(palette))]
        strength = .9 + .23*rng.random()
        color = tuple(min(255,round(c*strength*bias)) for c,bias in zip(r,(1.04,1.04,.91)))
        def transform_point(p):
            x,y=p
            return (b[0]+span*(x*cos(a)-y*sin(a)),b[1]+span*(x*sin(a)+y*cos(a)))
        draw.polygon([transform_point(p) for p in outline],fill=(*color,255))
        vein_color = tuple(min(255,round(c*1.15+8)) for c in color)
        for end in [(0,-1.41),(-.51,-1),(.52,-1),(-.70,-.47),(.72,-.51)]:
            draw.line([b,transform_point(end)],(*vein_color,232),width=2)
canvas = canvas.resize((4*tile,tile),Image.Resampling.LANCZOS)
ImageDraw.Draw(canvas).rectangle((0,tile-6,5,tile-1),fill=(211,195,158,255))
canvas.save(OUTPUT,"WEBP",lossless=True,method=6)
