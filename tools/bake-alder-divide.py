"""Warp a window of the public USGS 3DEP Skagit survey into the original Alder road datum.

Requires NumPy, tifffile, imagecodecs, requests, SciPy, and Node 24. A
permitted byte-range cache avoids retrieving the full 479 MB GeoTIFF.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from io import BytesIO
import argparse
import json
import subprocess
import struct
import hashlib
import gzip
import requests
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
import tifffile

ROOT=Path(__file__).resolve().parents[1]
URL='https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n49w122/USGS_13_n49w122.tif'
ORIGINAL='a3c9ec337b4ce0645226452c16b63582c35c816b40a1dd712e68dd620be4ddb2'
PITCH=8
HALF=230


def source(cache):
    cache.mkdir(exist_ok=True,parents=True)
    def interval(filename,offset,length):
        file=cache/filename
        if not file.exists():
            r=requests.get(URL,headers={'Range':f'bytes={offset}-{offset+length-1}'},timeout=50)
            r.raise_for_status()
            if r.status_code!=206 or len(r.content)!=length:
                raise RuntimeError('Expected a GeoTIFF range response')
            file.write_bytes(r.content)
        return file.read_bytes()
    header=interval('header.tif',0,65536)
    with tifffile.TiffFile(BytesIO(header)) as tif:
        page=tif.pages[0]
        assert page.shape==(10812,10812) and page.tilewidth==page.tilelength==512
        def tile(k):
            buf=interval(f'{k}.bin',page.dataoffsets[k],page.databytecounts[k])
            return page.decode(buf,k)[0].reshape(512,512)
        with ThreadPoolExecutor(max_workers=3) as pool:
            tiles=list(pool.map(tile,[j*22+i for j in range(9,12) for i in range(11,14)]))
        grid=np.block([tiles[j*3:j*3+3] for j in range(3)])
    if hashlib.sha256(grid.astype('<f4').tobytes()).hexdigest()!=ORIGINAL:
        raise ValueError('USGS tile changed. Check datum and geometry before rebaking.')
    return grid


def terrain(grid):
    z,x=np.mgrid[-HALF:HALF+1,-HALF:HALF+1]*PITCH
    # Match the main stream with the local valley. The survey is compressed
    # horizontally and vertically. Preserve actual subsidiary spurs.
    h=map_coordinates(grid,[615-.277*z+.038*x,832+.383*x-.057*z],order=1,mode='nearest')
    h=(h-99)*.192+12
    route=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""
import * as T from './vendor/three/build/three.module.js';
import {createTrack} from './src/world/track.mjs';
console.log(JSON.stringify(createTrack(T,null,{circuitId:'forest',layout:'grand'}).points.map(q=>[q.x,q.y,q.z])));
"""],cwd=ROOT))
    east,y,north=np.array(route).T
    uv=np.array([north,east])/PITCH+HALF
    # Spread the road/ground residual across neighbouring spurs, then refine
    # near the cuts. Nearby switchback arms contribute to the same solution.
    indices=tuple(np.rint(uv).astype(int))
    weight=np.zeros_like(h)
    np.add.at(weight,indices,1)
    for width in (177,73,29):
        delta=y-.7-map_coordinates(h,uv,order=1)
        load=np.zeros_like(h)
        np.add.at(load,indices,delta)
        sigma=width/PITCH
        norm=gaussian_filter(weight,sigma)
        h+=gaussian_filter(load,sigma)/(norm+.085/sigma)
    return h


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache',type=Path)
    args=parser.parse_args()
    h=terrain(source(args.cache))
    levels=np.rint(h*32).astype('<i2')
    levels[:,1:]=np.diff(levels,axis=1)
    dst=ROOT/'assets/terrain/grand/alder-divide.bin.gz'
    data=struct.pack('<4sHH','ADR1'.encode(),len(h),PITCH)+levels.tobytes()
    dst.write_bytes(gzip.compress(data,compresslevel=9,mtime=0))
    print(dst.name,h.min(),h.max(),dst.stat().st_size)
