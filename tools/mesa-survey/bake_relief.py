#!/usr/bin/env python3
"""Bake the Fruita world-space relief and curvature textures from the USGS survey."""
import argparse
import gzip
from pathlib import Path
import struct

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

from prepare import BROAD, fetch_tiles, mosaic, world_coordinates

SURVEY = Path('assets/terrain/mesa-survey')
MID = (-1780, -668, 1288, 3000)
LEVELS = ((3072,3520,'fruita-relief.jpg',90),(1536,1760,'fruita-relief-low.jpg',90))


def decode_survey(path):
    """Read the same gridded, decimetre-quantized height data used for geometry."""
    data = gzip.decompress(path.read_bytes())
    tag, count, _, reference = struct.unpack_from('<4sHHf', data)
    if tag != b'MSG1':
        raise ValueError('Not a Coastline GT field survey')
    levels = []
    cursor = 12
    for _ in range(count):
        x, z, step, width, height = struct.unpack_from('<fffII', data, cursor)
        cursor += 20
        diffs = np.frombuffer(data, dtype='<i2', count=width*height, offset=cursor)
        values = np.cumsum(diffs.reshape(height,width),axis=1,dtype=np.int32).astype(np.float32)*.125
        coords = (x,z,x+(width-1)*step,z+(height-1)*step)
        levels.append((coords,step,values))
        cursor += width*height*2
    return levels, reference


def pixel_centres(width,height):
    xmin,zmin,xmax,zmax = BROAD
    dx, dz = (xmax-xmin)/width,(zmax-zmin)/height
    x = xmin+(np.arange(width,dtype=np.float32)+.5)*dx
    z = zmin+(np.arange(height,dtype=np.float32)+.5)*dz
    return x,z,dx,dz


def interpolated(values, bounds, step, x, z):
    x0,z0,*_ = bounds
    u = np.clip((x-x0)/step,0,values.shape[1]-1)
    v = np.clip((z-z0)/step,0,values.shape[0]-1)
    i = np.minimum(u.astype('i'),values.shape[1]-2)
    j = np.minimum(v.astype('i'),values.shape[0]-2)
    f, g = (u-i).astype(np.float32), (v-j).astype(np.float32)[:,None]
    scan = values[:,i]*(1-f)+values[:,i+1]*f
    return scan[j]*(1-g)+scan[j+1]*g


def merge(result, layer, x, z, fade):
    bounds, step, raw = layer
    x0,z0,x1,z1 = bounds
    cols = np.flatnonzero((x >= x0)&(x <= x1))
    rows = np.flatnonzero((z >= z0)&(z <= z1))
    xx, zz = x[cols], z[rows]
    distance_x = np.minimum(xx-x0,x1-xx)
    distance_z = np.minimum(zz-z0,z1-zz)
    weight = np.clip(np.minimum(distance_x[None,:],distance_z[:,None])/fade,0,1)
    weight *= weight*(3-2*weight)
    block = np.ix_(rows,cols)
    values = gaussian_filter(raw, .48, mode='nearest')
    result[block] += (interpolated(values,bounds,step,xx,zz)-result[block])*weight


def pack(broad,mid,detail,width,height):
    x,z,dx,dz = pixel_centres(width,height)
    bounds, step, raw = broad
    heights = interpolated(gaussian_filter(raw,.56,mode='nearest'),bounds,step,x,z)
    if mid is not None:
        merge(heights,mid,x,z,104)
    if detail is not None:
        merge(heights,detail,x,z,48)
    smooth = gaussian_filter(heights,(1.45/dz,1.45/dx),mode='nearest')
    gz,gx = np.gradient(smooth,dz,dx)
    norm = np.sqrt(1+gx*gx+gz*gz)
    pack_byte = lambda value: np.clip(np.rint(128+127*value),1,255).astype(np.uint8)
    output = np.empty((height,width,3),dtype=np.uint8)
    output[...,0] = pack_byte(-gx/norm)
    output[...,1] = pack_byte(-gz/norm)

    # A point above the average of its neighbourhood belongs to a convex
    # spur. A point below it belongs to a hollow or erosion channel.
    curv = np.zeros_like(smooth)
    for radius,weight,scale in ((6,.44,1.0),(22,.35,4.2),(58,.21,11.5)):
        field = gaussian_filter(smooth,(radius/dz,radius/dx),mode='nearest',truncate=3)
        curv += (smooth-field)*(weight/scale)
    output[...,2] = pack_byte(np.tanh(curv/(.86+.14*norm)))
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, help='Use or populate the sparse USGS COG cache for the 2 m middle distance')
    parser.add_argument('--survey', type=Path, default=SURVEY/'fruita-dem.bin.gz')
    parser.add_argument('--output', type=Path, default=SURVEY)
    args = parser.parse_args()
    layers, reference = decode_survey(args.survey)
    broad, *details = layers
    detail = details[0] if details else None
    mid = None
    if args.cache:
        e,n = world_coordinates(MID,2)
        source = fetch_tiles(args.cache,[(0,e,n)])
        mid = (MID,2,mosaic(source,0,e,n)-reference+9)
    args.output.mkdir(parents=True,exist_ok=True)
    for width,height,name,quality in LEVELS:
        result = pack(broad,mid,detail,width,height)
        target = args.output/name
        Image.fromarray(result).save(target,quality=quality,subsampling=0,optimize=True)
        print(f'{target} {width}×{height} {target.stat().st_size / 1e6:.2f} MB',flush=True)


if __name__ == '__main__':
    main()
