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


def lateral_cluster(parts, column, conifer):
    """Two generations of shoots. A contact point belongs to the parent
    rachis. It is shared by its opacity, photograph and tangent normal map.
    Keep the Haruna atlas independent of this much longer forest bough.
    """
    rng = random.Random(491741+861*column+int(conifer))
    colour = Image.new('RGBA',(512,512))
    normal = Image.new('RGB',colour.size,(128,128,255)) if conifer else None
    ink = ImageDraw.Draw(colour)
    side = (-1)**column
    def stem(t):
        return 256+side*(26.*t-41.*math.sin(5.*t+.4)*t),507-476*t
    def shoot(start, angle, distance):
        return start[0]-math.sin(angle)*distance, start[1]-math.cos(angle)*distance
    def twig(start, end, width):
        ink.line([start,end],(91,74,45,255),width)
    for j in range(16):
        twig(stem(j/16),stem((j+1)/16),max(2,round(7*(1-j/16))))
    for j in range(11 if conifer else 9):
        turn=side*(-1)**j
        t=.061+j*(.068 if conifer else .081)+rng.uniform(-.027,.029)
        pitch=turn*(1.22-.74*t+rng.uniform(-.16,.18))
        start=stem(t)
        # Broken lateral lengths open windows all the way to the midrib.
        r=(125+62*math.sin((.11+t)*math.pi))*rng.uniform(.72,1.11)
        r=min(r,(start[1]-16)/1.19)
        end=shoot(start,pitch,r*.77)
        twig(start,end,3)
        for k in range(6 if conifer else 4):
            angle=pitch+(-1)**k*turn*rng.uniform(.40,.85)
            u=(k+.27)/(7.9 if conifer else 5.7)
            base=shoot(start,pitch,min(.76,u)*r)
            if abs(base[0]-256)>121 and abs(math.sin(angle))>.9:
                angle-=.35*turn
            size=r*rng.uniform(.37,.65)
            if k==0:size*=.73
            tint=(1.08,1.25,1.39) if conifer else (1.08,1.10,1.04)
            light=rng.uniform(.77,1.18)*(.93+.22*u+.12*t)
            attach(colour,normal,rng.choice(parts),base,angle,size,
                   rng.uniform(.73,1.08),[x*light for x in tint])
        attach(colour,normal,rng.choice(parts),shoot(start,pitch,.51*r),pitch-.16*turn,
               .58*r,.88,(1.31,1.39,1.47) if conifer else (1.24,1.18,1.09))
    attach(colour,normal,parts[column],stem(.65),.09*side,153,.98,
           (1.37,1.46,1.47) if conifer else (1.25,1.21,1.12))
    # Zero opacity along every border, including the gutter between shoots.
    alpha=np.array(colour.getchannel('A'),dtype=np.float32)
    x=np.minimum(np.arange(512),np.arange(511,-1,-1))
    alpha*=np.clip((x-12)/24,0,1)[None,:]
    alpha*=np.clip((x-7)/19,0,1)[:,None]
    alpha=Image.fromarray(np.rint(alpha).astype('uint8'))
    bg=Image.new('RGB',colour.size,(76,95,67) if conifer else (89,103,54))
    bg.paste(colour,mask=alpha)
    bg.putalpha(alpha)
    return bg,normal


def pack(cache):
    fir = source_sprays(cache)
    colour = Image.new('RGBA',(1024,512))
    relief = Image.new('RGB',colour.size)
    for i in range(2):
        c,n = cluster(fir,i,True)
        colour.paste(c,(512*i,0))
        relief.paste(n,(512*i,0))
    colour.save(OUT/'fir-sprays.webp',quality=88,method=6,exact=True)
    for i in range(2):
        c,n = lateral_cluster(fir,i,True)
        colour.paste(c,(512*i,0))
        relief.paste(n,(512*i,0))
    colour.save(OUT/'fir-laterals.webp',quality=90,method=6,exact=True)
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
        c,_ = lateral_cluster(parts,i,False)
        atlas.paste(c.resize((384,384),Image.Resampling.LANCZOS),(384*i,0))
    atlas.save(OUT/'alder-boughs.webp',quality=88,method=6,exact=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache',type=Path)
    pack(parser.parse_args().cache)
