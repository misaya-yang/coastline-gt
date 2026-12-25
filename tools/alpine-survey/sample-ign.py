#!/usr/bin/env python3
"""Sample the original IGN grid to the Alpine Blender project's XY axes."""
import argparse
import importlib.util
from pathlib import Path
from struct import unpack
from urllib.parse import parse_qs, urlparse

import numpy as np
import rasterio
from rasterio.io import MemoryFile
from rasterio.transform import from_bounds

bake = Path(__file__).parents[1] / 'bake-alpine-survey.py'
spec = importlib.util.spec_from_file_location('bake_alpine_survey', bake)
survey = importlib.util.module_from_spec(spec)
spec.loader.exec_module(survey)

parser=argparse.ArgumentParser(description=__doc__)
for name in ('survey','grade','output'):
    parser.add_argument(name,type=Path)
parser.add_argument('--request',type=Path,help='Original WMS URL for raw BIL input')
args=parser.parse_args()
x0, z0, nx, nz, step = unpack('<hhHHf', args.grade.read_bytes()[:12])
x, z = np.meshgrid(x0 + step*np.arange(nx), z0 + step*np.arange(nz))

def write(dem):
    physical = survey.sample_dem(dem, survey.read_terrain(dem), x, z)
    survey.pass_height(physical).astype('<f4').tofile(args.output)

if args.survey.suffix.lower()=='.bil':
    if not args.request:
        parser.error('Raw WMS BIL requires --request')
    params=parse_qs(urlparse(args.request.read_text().strip()).query)
    nx,nz=int(params['WIDTH'][0]),int(params['HEIGHT'][0])
    transform=from_bounds(*survey.map_bounds(args.request),nx,nz)
    with MemoryFile() as memory, memory.open(driver='GTiff',width=nx,height=nz,count=1,
            dtype='float32',crs='EPSG:2154',transform=transform,nodata=-9999) as dem:
        dem.write(np.fromfile(args.survey,dtype='<f4').reshape(nz,nx),1)
        write(dem)
else:
    with rasterio.open(args.survey) as dem:
        write(dem)
