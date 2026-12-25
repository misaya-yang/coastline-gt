#!/usr/bin/env python3
"""Bake a small ground-return correction for Fruita's exposed canyon lip."""
import argparse
import gzip
from pathlib import Path
import struct

import numpy as np
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

from bake_relief import decode_survey
from fetch_wall import fetch_returns

SURVEY = Path('assets/terrain/mesa-survey/fruita-dem.bin.gz')
CROP = (-46,406,72,493)
WINDOW = (-52,388,78,498)
STEP = .5


def smooth(lo,hi,value):
    t = np.clip((value-lo)/(hi-lo),0,1)
    return t*t*(3-2*t)


def build_correction(points,detail,reference):
    bounds,spacing,heights = detail
    offset = reference-9
    origin = np.array(bounds[:2])
    gz,gx = np.gradient(heights,spacing,spacing)
    slope = np.hypot(gx,gz)
    px = points[:,:2]
    py = points[:,2]-offset
    i = ((px-origin)/spacing).T[::-1]
    grade = map_coordinates(slope,i,order=1)
    ref = map_coordinates(heights,i,order=1)
    # Remove isolated returns that cannot belong to the same rock face.
    plausible = np.abs(py-ref)<np.minimum(23,.85+1.25*grade)
    horizontal = px[plausible]
    values = py[plausible]
    x0,z0,x1,z1 = CROP
    x,z = np.meshgrid(np.arange(x0,x1+STEP,STEP),np.arange(z0,z1+STEP,STEP))
    locations = np.stack((x,z),axis=-1)
    uv = ((locations-origin)/spacing).transpose(2,0,1)[::-1]
    base = map_coordinates(heights,uv,order=1)
    grade = map_coordinates(slope,uv,order=1)
    guess = LinearNDInterpolator(horizontal,values)(locations)
    distance, _ = cKDTree(horizontal).query(locations)
    correction = np.nan_to_num(guess-base) * (1-smooth(.50,1.25,distance))
    # The top stays in the survey where the two are already in agreement.
    # Sharper differences are supported by both the measured slope and nearby returns.
    correction = gaussian_filter(np.clip(correction,-13,13),.63,mode='nearest')*smooth(.85,3.1,grade)
    print('Cliff delta in metres',np.percentile(correction,[0,.1,1,50,99,99.9,100]).round(2),flush=True)
    return correction


def add_level(survey,output,correction):
    raw = gzip.decompress(survey.read_bytes())
    cursor = 12
    for _ in range(2):
        _,_,_,width,height = struct.unpack_from('<fffII',raw,cursor)
        cursor += 20+width*height*2
    header = bytearray(raw[:cursor])
    struct.pack_into('<H',header,4,3)
    rows,cols=correction.shape
    header.extend(struct.pack('<fffII',CROP[0],CROP[1],STEP,cols,rows))
    diff = np.diff(np.rint(correction*8).astype(np.int32),axis=1,prepend=0)
    header.extend(diff.astype('<i2').tobytes())
    output.write_bytes(gzip.compress(header,compresslevel=7,mtime=0))


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache',type=Path,required=True)
    parser.add_argument('--survey',type=Path,default=SURVEY)
    parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args()
    layers,reference=decode_survey(args.survey)
    points=fetch_returns(args.cache,WINDOW,(1600,1920),ground_only=True,crop=False,max_depth=14)
    correction=build_correction(points[:,:3],layers[1],reference)
    add_level(args.survey,args.output,correction)


if __name__=='__main__':
    main()
