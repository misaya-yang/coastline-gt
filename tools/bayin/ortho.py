#!/usr/bin/env python3
"""Reproject open Sentinel-2 true colour to the Bayanbulak survey's world grid."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import math
import os
from pathlib import Path

import numpy as np
from PIL import Image
from pyproj import Transformer
import rasterio
from rasterio.windows import Window
import requests
import tifffile

from bake import projected,HALF,OUTPUT

PATH='https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/'
IDS=('44/T/QN/2023/9/S2B_44TQN_20230908_0_L2A','45/T/UH/2023/9/S2B_45TUH_20230908_0_L2A')
LEVEL=1


def range_bytes(url,start,count):
    for attempt in range(4):
        try:
            response=requests.get(url,params={'bayin':f'{start}-{attempt}'},
                 headers={'Range':f'bytes={start}-{start+count-1}'},timeout=(10,25))
            response.raise_for_status()
            if response.status_code==206 and len(response.content)==count:
                return response.content,int(response.headers['Content-Range'].split('/')[-1])
        except requests.RequestException as error:
            print('retry COG range',start,error,flush=True)
    raise IOError(f'Incomplete COG range {start}+{count}')


def coordinates(path,lat,lon):
    with rasterio.open(path,overview_level=LEVEL) as s:
        p=Transformer.from_crs(4326,s.crs,always_xy=True)
        e,n=p.transform(lon,lat)
        x=(e-s.transform.c)/s.transform.a-.5
        z=(n-s.transform.f)/s.transform.e-.5
        valid=(x>=0)&(x<s.width-1)&(z>=0)&(z<s.height-1)
        return x,z,valid


def collect(cache,source,lat,lon):
    name=source.split('/')[-1]
    url=PATH+source+'/TCI.tif'
    path=cache/(name+'-TCI.tif')
    if not path.exists():
        head,size=range_bytes(url,0,65536)
        path.write_bytes(head)
        os.truncate(path,size)
    x,z,valid=coordinates(path,lat,lon)
    i,j=x[valid].astype(int),z[valid].astype(int)
    with tifffile.TiffFile(path) as tif:
        page=tif.pages[LEVEL+1]
        bw,bh=page.tilewidth,page.tilelength
        stride=math.ceil(page.imagewidth/bw)
        blocks=[row*stride+col for row in range(j.min()//bh,(j.max()+1)//bh+1)
                 for col in range(i.min()//bw,(i.max()+1)//bw+1)]
        fetch=[(page.dataoffsets[b],page.databytecounts[b]) for b in blocks]
    def get(block):
        offset,size=block
        marker=path.with_suffix(f'.{offset}.ok')
        if marker.is_file():return
        raw,_=range_bytes(url,offset,size)
        with open(path,'r+b',buffering=0) as f:
            f.seek(offset)
            f.write(raw)
        marker.touch()
    print(name,len(fetch),'blocks for mapped coverage',flush=True)
    with ThreadPoolExecutor(max_workers=18) as pool:
        list(pool.map(get,fetch))
    i0,j0=i.min(),j.min()
    with rasterio.open(path,overview_level=LEVEL) as s:
        pix=s.read([1,2,3],window=Window(i0,j0,i.max()-i0+2,j.max()-j0+2)).transpose(1,2,0)
    f,g=(x[valid]-i)[:,None],(z[valid]-j)[:,None]
    i,j=i-i0,j-j0
    a,b,c,d=pix[j,i],pix[j,i+1],pix[j+1,i],pix[j+1,i+1]
    supports=(a.sum(axis=1)>0)&(b.sum(axis=1)>0)&(c.sum(axis=1)>0)&(d.sum(axis=1)>0)
    rgb=(a*(1-f)+b*f)*(1-g)+(c*(1-f)+d*f)*g
    return (valid,supports,rgb,url)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--cache',type=Path,required=True)
    p.add_argument('--output',type=Path,default=OUTPUT)
    args=p.parse_args()
    args.cache.mkdir(parents=True,exist_ok=True)
    args.output.mkdir(parents=True,exist_ok=True)
    span=1536
    axis=(np.arange(span,dtype=np.float64)+.5)*(HALF*2/span)-HALF
    lat,lon=projected(axis[None,:],axis[:,None])
    result=np.zeros((span*span,3),dtype=np.uint8)
    with ThreadPoolExecutor(max_workers=2) as pool:
        surfaces=list(pool.map(lambda s:collect(args.cache,s,lat,lon),IDS))
    for mask,support,pixels,_ in surfaces:
        result[np.flatnonzero(mask)[support]]=np.rint(pixels[support]).astype(np.uint8)
    rgb=result.reshape(span,span,3)
    covered=np.any(rgb!=0,axis=-1)
    # Transparent support keeps satellite boundary gaps from becoming dark strips.
    display=Image.fromarray(np.dstack((rgb,covered.astype(np.uint8)*255)))
    display.save(args.output/'tianshan-sentinel.webp',quality=87,method=5)
    display.resize((768,768),Image.Resampling.LANCZOS).save(args.output/'tianshan-sentinel-lo.webp',quality=84,method=5)
    (args.output/'sentinel-sources.json').write_text(json.dumps({'sourceDate':'2023-09-08','images':[r[-1] for r in surfaces],
        'coverage':float(covered.mean()),'width':span,'height':span,'worldHalfExtent':HALF},indent=2)+'\n')
    print('Sentinel valid fraction',covered.mean(),flush=True)


if __name__=='__main__':
    main()
