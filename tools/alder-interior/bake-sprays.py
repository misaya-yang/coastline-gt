"""Pack Alder Mill's branch-scale PBR maps from credited local Poly Haven assets.

Usage: python tools/alder-interior/bake-sprays.py /path/to/fir-cache
The Fir Tree 01 cache naming and integrity checks are shared with Alpine.
The branch geometry in bake-hemlock.py uses two columns, butt at V=0.
"""
import argparse
import math
from pathlib import Path
import random
import runpy

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
TERRAIN = ROOT / 'assets/terrain'
OUT = TERRAIN / 'woodland-v98'


def source_sprays(cache):
    source = runpy.run_path(str(ROOT/'tools/alpine-biome/pack-textures.py'))['source']
    colour = source(cache, 'twig_diff', False).convert('RGB')
    coverage = source(cache, 'twig_alpha', False).convert('L')
    relief = source(cache, 'twig_nor_gl', False).convert('RGB')
    # Isolate forked laterals. Each clip stores its base in source pixels.
    pieces = []
    for rect, foot in [((188, 36, 452, 330), (312, 318)),
                       ((653, 31, 971, 388), (827, 377)),
                       ((643, 454, 998, 860), (808, 849)),
                       ((310, 405, 665, 804), (494, 794))]:
        alpha = coverage.crop(rect)
        if rect[0] == 310:
            ImageDraw.Draw(alpha).polygon([(0,0),(118,0),(113,56),(0,49)],fill=0)
            ImageDraw.Draw(alpha).polygon([(350,228),(355,226),(355,393),(329,390)],fill=0)
        pieces.append((colour.crop(rect), alpha, relief.crop(rect), foot[0]-rect[0], foot[1]-rect[1]))
    return pieces


def attach(colour, normal, photo, start, angle, length, width, tone):
    """Place a shoot by its origin and rotate the tangent vectors with it."""
    rgb, alpha, relief, foot_x, foot_y = photo
    scale = length / foot_y
    w, h = round(rgb.width*scale*width), round(rgb.height*scale)
    fit = Image.Resampling.LANCZOS
    a = alpha.resize((w,h),fit)
    if relief:
        a = a.filter(ImageFilter.MaxFilter(3))
    else:
        a = a.point(lambda x:min(255,round(x*1.16)))
    c = np.asarray(rgb.resize((w,h),fit),np.float32)
    c = np.clip(c*np.array(tone),0,255).astype('uint8')
    layer = Image.fromarray(c)
    layer.putalpha(a)
    co, si = math.cos(angle), math.sin(angle)
    theta = math.degrees(angle)
    layer = layer.rotate(theta,Image.Resampling.BICUBIC,expand=True)
    x0 = w*(foot_x/rgb.width-.5)
    y0 = h*(foot_y/rgb.height-.5)
    where = (round(start[0]-co*x0-si*y0-layer.width*.5),
             round(start[1]+si*x0-co*y0-layer.height*.5))
    colour.alpha_composite(layer,where)
    if normal is not None:
        data = np.asarray(relief.resize((w,h),fit),np.float32)-127.5
        x, y = data[:,:,0].copy(), data[:,:,1].copy()
        data[:,:,0], data[:,:,1] = co*x-si*y, co*y+si*x
        tangent = Image.fromarray(np.clip(127.5+data,0,255).astype('uint8'))
        tangent.putalpha(a)
        tangent = tangent.rotate(theta,Image.Resampling.BICUBIC,expand=True)
        normal.paste(tangent,where,tangent.getchannel('A'))


def cluster(pieces, column, fir):
    # Two fir species profiles, with alternating secondary shoots. Preserve
    # gaps through their outer third rather than filling a leaf-shaped blob.
    rng = random.Random(31513+181*column)
    colour = Image.new('RGBA',(512,512))
    normal = Image.new('RGB',colour.size,(128,128,255)) if fir else None
    leader = ImageDraw.Draw(colour)
    direction = 1 if column%2 else -1
    def stem(t):
        return (256+direction*24*t*t+15*math.sin(t*6.12+column)*t,506-470*t)
    for j in range(16):
        leader.line([stem(j/16),stem((j+1)/16)],(101,87,60,252),max(2,round((9 if fir else 6)*(1-j/16))))
    levels = 6 if fir else 4
    for j in range(levels):
        for side in (-1,1):
            t = (.083 if fir else .11)+(.112 if fir else .138)*j+rng.uniform(-.038,.038)
            if side == direction:
                t += .047
            size = math.sin(math.pi*(t+.17))**.75
            length = (117+107*size if fir else 105+103*size)*rng.uniform(.83,1.09)
            pitch = side*(1.21-.88*t+rng.uniform(-.17,.14))
            exposure = rng.uniform(.84,1.11)*(.97+.17*t)
            tone = (1.14,1.29,1.38) if fir else (1.03,1.05,.98)
            attach(colour,normal,rng.choice(pieces),stem(t),pitch,length,
                   rng.uniform(.63,.97),[x*exposure for x in tone])
    attach(colour,normal,pieces[column],stem(.59),-.11*direction,210,.92,
           (1.30,1.40,1.49) if fir else (1.12,1.13,1.05))
    # Store useful background RGB for mips, retaining the native alpha.
    alpha = colour.getchannel('A')
    pad = Image.new('RGB',colour.size,(73,94,56) if fir else (85,105,63))
    pad.paste(colour,mask=alpha)
    pad.putalpha(alpha)
    return pad,normal


def pack(cache):
    fir = source_sprays(cache)
    colour = Image.new('RGBA',(1024,512))
    relief = Image.new('RGB',colour.size)
    for i in range(2):
        c,n = cluster(fir,i,True)
        colour.paste(c,(512*i,0))
        relief.paste(n,(512*i,0))
    colour.save(OUT/'fir-sprays.webp',quality=88,method=6,exact=True)
    relief.resize((512,256),Image.Resampling.LANCZOS).save(OUT/'fir-sprays-normal.webp',quality=91,method=6)

    # A single photographed leaf on a three metre alder branch reads as
    # a giant paddle. Keep individual forks as the terminal, not the crown.
    leaf = Image.open(TERRAIN/'regions/akina-broadleaf.webp').convert('RGBA')
    parts = []
    for i in range(4):
        tile = leaf.crop((i*192,0,(i+1)*192,192))
        parts.append((tile.convert('RGB'), tile.getchannel('A'), None,96,184))
    atlas = Image.new('RGBA',(1536,384))
    for i in range(4):
        c,_ = cluster(parts,i,False)
        atlas.paste(c.resize((384,384),Image.Resampling.LANCZOS),(384*i,0))
    atlas.save(OUT/'alder-boughs.webp',quality=88,method=6,exact=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache',type=Path)
    pack(parser.parse_args().cache)
