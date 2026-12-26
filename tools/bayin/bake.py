#!/usr/bin/env python3
"""Bake the finer SRTM surface used by Bayanbulak Rally."""
import argparse
import gzip
import json
from pathlib import Path
import hashlib
import math
import struct

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

OUTPUT = Path('assets/terrain/bayin')
ORIGIN = (42.753,84.381)
ROTATION = 2.43
SCALE = 15.9
HALF = 2040
STEP = 4


def projected(x,z):
    east = (x*np.cos(ROTATION)-z*np.sin(ROTATION))*SCALE
    north = (x*np.sin(ROTATION)+z*np.cos(ROTATION))*SCALE
    lat=ORIGIN[0]+np.degrees(north/6371000)
    lon=ORIGIN[1]+np.degrees(east/(6371000*math.cos(math.radians(ORIGIN[0]))))
    return lat,lon


def sample_hgt(cache, step=STEP):
    xy=np.arange(-HALF,HALF+step,step,dtype=np.float64)
    lat,lon=projected(xy[None,:],xy[:,None])
    ilat,ilon=np.floor(lat).astype(int),np.floor(lon).astype(int)
    wanted = np.unique(np.stack([ilat,ilon],axis=-1).reshape(-1,2),axis=0)
    h=np.full(lat.shape,np.nan,dtype=np.float32)
    sources={}
    for la,lo in wanted:
        name=f'N{la:02}E{lo:03}.hgt.gz'
        path=cache/name
        data=path.read_bytes()
        grid=np.frombuffer(gzip.decompress(data),dtype='>i2').reshape(3601,3601).astype(np.float32)
        mask=(ilat==la)&(ilon==lo)
        row=3600*(1-(lat[mask]-la))
        col=3600*(lon[mask]-lo)
        h[mask]=map_coordinates(grid,[row,col],order=1)
        sources[name]={'url':f'https://s3.amazonaws.com/elevation-tiles-prod/skadi/{name[:3]}/{name}',
                       'sha256':hashlib.sha256(data).hexdigest()}
    if not np.isfinite(h).all() or h.min()<1500:
        raise ValueError('Incomplete SRTM source window')
    return 24+(h-2385)*.197,sources


def write_heights(output,h,hollow):
    q=np.rint(h*8).astype(np.int32)
    delta=np.diff(q,axis=1,prepend=0).astype('<i2')
    c=np.rint(255*hollow).astype(np.uint8)
    payload=struct.pack('<4sHh',b'BYN1',h.shape[0],HALF)+delta.tobytes()+c.tobytes()
    output.write_bytes(gzip.compress(payload,compresslevel=7,mtime=0))


def raw_relief(h,step):
    dz,dx=np.gradient(gaussian_filter(h,.66,mode='nearest'),step,step)
    norm=np.sqrt(1+dx*dx+dz*dz)
    curvature=np.tanh((.62*(h-gaussian_filter(h,23/step,mode='nearest'))+
                       .38*(h-gaussian_filter(h,59/step,mode='nearest')))/(3.45+.65*norm))
    return np.clip(np.rint(128+127*np.stack([-dx/norm,-dz/norm,curvature],axis=-1)),1,255).astype(np.uint8)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache',type=Path,required=True)
    parser.add_argument('--output',type=Path,default=OUTPUT)
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    field,sources=sample_hgt(args.cache)
    hollow=.5+.5*np.tanh((gaussian_filter(field,96.9/STEP,mode='nearest')-field)/13)
    write_heights(args.output/'tianshan-field.bin.gz',field,hollow)
    for stride,suffix in [(1,''),(2,'-lo')]:
        Image.fromarray(raw_relief(field[::stride,::stride],STEP*stride)).save(
            args.output/f'tianshan-relief{suffix}.jpg',quality=89,subsampling=0,optimize=True)
    (args.output/'survey-sources.json').write_text(json.dumps({
        'sources':sources,'axisHalfExtentMetres':HALF,'stepGameMetres':STEP,
        'referenceLatLon':ORIGIN,'rotation':ROTATION,'horizontalScale':SCALE,
        'heightGameFactor':.197,'heightDatumMetres':2385,'heightOriginGameMetres':24
    },indent=2)+'\n')
    print('Bayanbulak surveyed field',field.shape,field.min(),field.max())


if __name__=='__main__':
    main()
