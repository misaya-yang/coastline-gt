#!/usr/bin/env python3
"""Pack the Cliff Side CC0 surface into scale-preserving Red Mesa PBR maps."""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from build import NPS, linear_rgb, LUMA

OUTPUT = Path(__file__).resolve().parents[2]/'assets/terrain/mesa-beds'
ASSET = 'https://api.polyhaven.com/files/cliff_side'
MAPS = ('Diffuse','nor_gl','Rough','Displacement')
OYLER = '2FC8A920-079E-42C9-6DB2A9966C9EBC28.jpg'
PHOTO_HASH = '8e996b3b796810f2eed2b09f080f6ca0f4f88f15ceab1123bf745e867f05df08'
# Source pixels, clockwise from top left, excluding shrubs and mine entrances.
SLOPE = {'rills': [[206, 14], [1164, 154], [1170, 764], [235, 718]],
         'lenses': [[31, 1054], [1412, 1335], [1397, 1864], [51, 1592]]}


def weathering(log_y, quad):
    a,b,c,d = np.asarray(quad, dtype=np.float32)
    v,u = np.mgrid[0:1:768j,0:1:768j].astype(np.float32)[...,None]
    xy = (1-v)*((1-u)*a+u*b)+v*((1-u)*d+u*c)
    height = map_coordinates(log_y,xy[:,:,::-1].transpose(2,0,1),order=1)
    band = height-gaussian_filter(height, (38,25))
    # Blend just the perimeter against an offset copy. Leave the original
    # shape of the central ribs and recesses intact when the tile repeats.
    for axis in (0,1):
        t = np.linspace(0,1,len(band),dtype=np.float32)
        t = np.clip(np.minimum(t,1-t)*10,0,1)
        w = (t*t*(3-2*t)).reshape((-1,1) if axis==0 else (1,-1))
        band = w*band+(1-w)*np.roll(band,len(band)//2,axis)
    return .25+.226*np.tanh(.61*band/band.std())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache',type=Path,required=True)
    args = parser.parse_args()
    args.cache.mkdir(exist_ok=True,parents=True)
    meta = args.cache/'cliff_side.json'
    if not meta.exists():
        with urlopen(ASSET,timeout=24) as response:
            meta.write_bytes(response.read())
    source = json.loads(meta.read_text())
    specimen = args.cache/OYLER
    if not specimen.exists():
        with urlopen(NPS+OYLER,timeout=36) as response:
            specimen.write_bytes(response.read())
    if hashlib.sha256(specimen.read_bytes()).hexdigest()!=PHOTO_HASH:
        raise ValueError('Unexpected Oyler source')
    log_y = np.log(np.maximum(linear_rgb(Image.open(specimen).convert('RGB'))@LUMA,.001))
    slope = [weathering(log_y,quad) for quad in SLOPE.values()]
    inputs = {}
    files = {}
    for kind in MAPS:
        record = source[kind]['1k']['jpg']
        path = args.cache/f'cliff_side-{kind}.jpg'
        if not path.exists():
            with urlopen(record['url'],timeout=36) as response:
                path.write_bytes(response.read())
        digest = hashlib.md5(path.read_bytes()).hexdigest()
        if digest != record['md5']:
            raise ValueError(f'Source checksum mismatch for {path}')
        inputs[kind] = record
        files[kind] = Image.open(path)
    result = []
    for side,suffix in [(768,''),(384,'-lo')]:
        size=(side,side)
        # The old clast shader consumed only Y. Keep the calibrated Y in
        # red and store two independent weathering fields in green and blue.
        y=linear_rgb(files['Diffuse'].convert('RGB').resize((768,768),Image.Resampling.LANCZOS))@LUMA
        lanes=np.stack([y,*slope],axis=2)
        if side==384:
            lanes=lanes.reshape(384,2,384,2,3).mean(axis=(1,3))
        srgb=np.where(lanes<=.0031308,lanes*12.92,1.055*lanes**(1/2.4)-.055)
        rgb=Image.fromarray(np.rint(255*srgb).clip(0,255).astype(np.uint8))
        normal=files['nor_gl'].convert('RGB').resize(size,Image.Resampling.LANCZOS)
        rough=files['Rough'].convert('L').resize(size,Image.Resampling.LANCZOS)
        height=files['Displacement'].convert('L').resize(size,Image.Resampling.LANCZOS)
        packed=Image.merge('RGBA',(*normal.split()[:2],rough,height))
        for key,image in [('colour',rgb),('relief',packed)]:
            path=OUTPUT/f'cliff-side-{key}{suffix}.webp'
            image.save(path,format='WEBP',quality=87,lossless=True,method=5)
            result.append({'file':path.name,'dimensions':size,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),
                           'bytes':path.stat().st_size})
    rgb=np.asarray(files['Diffuse'].convert('RGB'),dtype=np.float32)/255
    linear=np.where(rgb<=.04045,rgb/12.92,((rgb+.055)/1.055)**2.4)
    mean=float((linear@np.array([.213,.715,.072])).mean())
    print(f'Diffuse mean scene-linear luma {mean:.7f}')
    (OUTPUT/'cliff-side.json').write_text(json.dumps({'source':ASSET,'widthMetres':1.8,
        'meanLuma':mean,'inputs':inputs,'outputs':result,
        'oyler':{'author':'NPS / E. Van Ness','license':'Public domain',
                 'page':'https://www.nps.gov/places/scenic-drive-stop-3.htm',
                 'source':NPS+OYLER,'sha256':PHOTO_HASH,'quads':SLOPE}},indent=2)+'\n')


if __name__=='__main__':
    main()
