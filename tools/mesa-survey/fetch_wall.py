#!/usr/bin/env python3
"""Fetch original Fruita LiDAR returns for a measured canyon wall."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import io
import json
from pathlib import Path
from tempfile import NamedTemporaryFile

import laspy
import numpy as np
from pyproj import Transformer
import requests

from prepare import AZIMUTH, ORIGIN, X0, Z0

EPT = 'https://usgs-lidar-public.s3.amazonaws.com/UT_StatewideSouth_3_2020/'
# World X/Z extents followed by the original project elevation range in NAVD88.
WALLS = {
    'left': ((-185,0,150,700),(1600,1980)),
    'right': ((-790,512,20,1140),(1600,1920)),
}


def download(cache,folder,file):
    path = cache/file
    if path.is_file():
        return path.read_bytes()
    for attempt in range(4):
        try:
            query = {'mesa-ept-retry':attempt} if attempt else None
            response = requests.get(EPT+folder+file,params=query,timeout=(10,28))
            response.raise_for_status()
            with NamedTemporaryFile(dir=cache,prefix='.ept-',delete=False) as local:
                local.write(response.content)
            Path(local.name).replace(path)
            return response.content
        except requests.RequestException as error:
            if attempt==3:
                raise
            print(f'Retrying {file}: {error}',flush=True)


def fetch_returns(cache,window,altitudes,*,ground_only=False,crop=True,max_depth=None):
    """Return world x/z coordinates, source elevation, and LAS classification."""
    cache.mkdir(parents=True,exist_ok=True)
    data = json.loads(download(cache,'','ept.json'))
    extent = np.array(data['bounds'],dtype=float)
    x0,z0,x1,z1 = window
    to_ept = Transformer.from_crs(26912,3857,always_xy=True)
    to_survey = Transformer.from_crs(3857,26912,always_xy=True)
    east_z,north_z = np.sin(AZIMUTH),np.cos(AZIMUTH)
    corners = np.array([
        to_ept.transform(ORIGIN[0]-north_z*(x-X0)+east_z*(z-Z0),
                         ORIGIN[1]+east_z*(x-X0)+north_z*(z-Z0))
        for x in (x0,x1) for z in (z0,z1)
    ])
    lower = np.r_[corners.min(axis=0)-2,altitudes[0]]
    upper = np.r_[corners.max(axis=0)+2,altitudes[1]]

    def hierarchy(node):
        children = json.loads(download(cache,'ept-hierarchy/',node+'.json'))
        active,pending = [],[]
        for key,count in children.items():
            depth,*offset = map(int,key.split('-'))
            if max_depth is not None and depth>max_depth:
                continue
            size = (extent[3:]-extent[:3])/(1<<depth)
            low = extent[:3]+size*offset
            if np.any(low>=upper) or np.any(low+size<=lower):
                continue
            if count==-1 and key!=node:
                pending.append(key)
            elif count>0:
                active.append(key)
        return active,pending

    def read_node(node):
        raw = laspy.read(io.BytesIO(download(cache,'ept-data/',node+'.laz')))
        lex,ley = raw.x,raw.y
        valid = (lex>=lower[0])&(lex<=upper[0])&(ley>=lower[1])&(ley<=upper[1])
        if ground_only:
            valid &= raw.classification==2
        if not np.any(valid):
            return np.empty((0,4))
        ea,no = to_survey.transform(lex[valid],ley[valid])
        ea -= ORIGIN[0]
        no -= ORIGIN[1]
        x = -north_z*ea+east_z*no+X0
        z = east_z*ea+north_z*no+Z0
        height = raw.z[valid]
        classes = raw.classification[valid]
        if crop:
            inside=(x>=x0)&(x<=x1)&(z>=z0)&(z<=z1)&(height>=lower[2])&(height<=upper[2])
            return np.stack((x[inside],z[inside],height[inside],classes[inside]),axis=1)
        return np.stack((x,z,height,classes),axis=1)

    pending=['0-0-0-0']
    nodes=[]
    with ThreadPoolExecutor(max_workers=20) as pool:
        while pending:
            layer=list(pool.map(hierarchy,pending))
            pending=[]
            for active,children in layer:
                nodes.extend(active)
                pending.extend(children)
        print(f'{len(nodes)} EPT nodes in {window}',flush=True)
        if not nodes:
            raise ValueError(f'No EPT support for {window}')
        cloud=np.concatenate(list(pool.map(read_node,nodes)))
    print(f'{len(cloud):,} return records',flush=True)
    return cloud


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--wall',choices=tuple(WALLS),required=True)
    parser.add_argument('--cache',type=Path,required=True)
    args=parser.parse_args()
    world,levels=WALLS[args.wall]
    records=fetch_returns(args.cache,world,levels)
    with NamedTemporaryFile(dir=args.cache,prefix='.oriented-',delete=False) as file:
        np.save(file,records,allow_pickle=False)
    output=args.cache/'oriented.npy'
    Path(file.name).replace(output)
    print(f'{output}: class counts {np.unique(records[:,3],return_counts=True)}',flush=True)


if __name__=='__main__':
    main()
