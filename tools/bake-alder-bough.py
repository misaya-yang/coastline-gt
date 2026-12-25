"""Recompose our shipped Poly Haven pine photo into a load-bearing bough, not a single tip.
Run from checkout root; input is already in the repository (no network or authoring plug-in).
"""
from pathlib import Path
from PIL import Image, ImageOps, ImageDraw
import random
S=256
base=Path(__file__).resolve().parents[1]/'assets/terrain'
twig=Image.open(base/'detail-v9/douglas-spray.webp').convert('RGBA')
# Tilt and interleave photographic secondary shoots along one central axis. Point and
# butt register at the top and bottom of every tile. The geometry folds this strip.
out=Image.new('RGBA',(S*2,S))
for v in range(2):
    rng=random.Random(1208+v); im=Image.new('RGBA',(S,S)); stem=ImageDraw.Draw(im)
    stem.line([(125,247),(129,164),(128,55)],(79,77,54,230),3)
    def shoot(x,y,w,h,angle,scale,flip):
        p=ImageOps.mirror(twig) if flip else twig.copy()
        p=p.resize((int(w),int(h)),Image.Resampling.LANCZOS)
        r,g,b,a=p.split()
        # Blue-green shade is retained behind warmer, sun-facing shoot tips.
        p=Image.merge('RGBA',(r.point(lambda x:int(min(255,x*.94*scale+6))),
                              g.point(lambda x:int(min(255,x*1.05*scale+7))),
                              b.point(lambda x:int(min(255,x*1.08*scale+12))),a))
        p=p.rotate(angle,Image.Resampling.BICUBIC,expand=True)
        im.alpha_composite(p,(round(x-p.width/2),round(y-p.height/2)))
    # Distinct ends with holes between shoots. The old fourteen overlapping
    # copies formed a nearly opaque sheet once minified to a few screen pixels.
    bend=(-1,1)[v]
    shoot(131+bend*15,72,72,126,bend*-21,1.05,bool(v))
    shoot(83,133,82,117,46+rng.uniform(-7,7),.91,False)
    shoot(172,126+bend*14,86,126,-51+rng.uniform(-7,7),1.02,True)
    shoot(95+bend*11,182,65,94,61+rng.uniform(-7,7),.87,bool(v))
    shoot(160,181-bend*7,74,106,-63+rng.uniform(-7,7),.94,not bool(v))
    # Avoid black bleed in GPU-generated low mips: fill transparent fringe with
    # nearest comparable RGB (alpha remains the photographic cutout).
    rgb=im.convert('RGB'); bg=Image.new('RGB',im.size,(74,93,64));bg.paste(rgb,mask=im.getchannel('A'))
    bg.putalpha(im.getchannel('A'));out.paste(bg,(v*S,0))
folder=base/'woodland-v98';folder.mkdir(exist_ok=True)
out.save(folder/'bough.webp',quality=88,method=6,exact=True)

# Alder Mill's smaller, separate geometric branchlets use individual
# tips from the same photograph. Keep open space between the shoots.
split=Image.new('RGBA',(S*2,S))
for tile,side in enumerate((-1,1)):
    layer=Image.new('RGBA',(S,S))
    draw=ImageDraw.Draw(layer)
    draw.line([(125,251),(124,161),(134,56)],(70,70,49,212),2)
    source=ImageOps.mirror(twig) if tile else twig
    parts=[(134,82,102,151,-11*side),
           (89,142,87,118,45+8*side),
           (162,158,77,120,-43+10*side)]
    for x,y,w,h,angle in parts:
        elem=source.resize((w,h),Image.Resampling.LANCZOS)
        elem=elem.rotate(angle,Image.Resampling.BICUBIC,expand=True)
        layer.alpha_composite(elem,(round(x-elem.width/2),round(y-elem.height/2)))
    rgb=Image.new('RGB',layer.size,(68,80,53))
    a=layer.getchannel('A')
    rgb.paste(layer.convert('RGB'),mask=a)
    rgb.putalpha(a)
    split.paste(rgb,(tile*S,0))
split.save(folder/'alder-needles.webp',quality=90,method=6,exact=True)
