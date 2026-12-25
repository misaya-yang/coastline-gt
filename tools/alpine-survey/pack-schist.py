#!/usr/bin/env python3
"""Preserve the captured colour and pack GL normals, roughness and AO together."""
from pathlib import Path
from sys import argv

from PIL import Image

source, output = (Path(a) for a in argv[1:])

def band(name):
    return Image.open(source/(name+'.jpg'))

photo=band('diff').convert('RGB')
normal_x,normal_y,_=band('normal').convert('RGB').split()
relief=Image.merge('RGBA',(normal_x,normal_y,band('rough').convert('L'),band('ao').convert('L')))
for suffix,size in (('',2048),('-low',1024)):
    width=photo.width
    for data, name, quality in ((photo,'schist-color',89),(relief,'schist-relief',92)):
        image=data if width==size else data.resize((size,size),Image.Resampling.LANCZOS)
        if data is relief:
            image.save(output/(name+suffix+'.webp'),lossless=True,method=6,exact=True)
        else:
            image.save(output/(name+suffix+'.webp'),quality=quality,method=6,exact=True)
