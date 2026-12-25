#!/usr/bin/env python3
"""Reproject Red Canyon 3DEP and NAIP to the Red Mesa game's metre grid."""
import argparse
import gzip
import hashlib
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image
import rasterio
from scipy.ndimage import gaussian_filter, map_coordinates

ROOT = Path(__file__).resolve().parents[2] / 'assets/terrain/desert-survey'
EDGE = 1320
STEP = 4
# Calibrated against the older survey at its 48 m sample locations. Both
# products get the same transform, so vegetation follows the actual gullies.
LON, LAT = -112.321, 37.743
HORIZONTAL, BEARING = 2.85, -.59
EAST, NORTH = 67, 247
VERTICAL, DATUM = .41, 2172
HEIGHT_QUANTUM = .0625


def grid(axis):
    x, z = np.meshgrid(axis, axis)
    co, si = np.cos(BEARING), np.sin(BEARING)
    lon = LON + ((co*x-si*z)*HORIZONTAL+EAST)/(111320*np.cos(np.deg2rad(LAT)))
    lat = LAT + ((si*x+co*z)*HORIZONTAL+NORTH)/110987
    return lon, lat


def sample(raster, lon, lat, channels):
    with rasterio.open(raster) as src:
        if src.crs.to_epsg() != 4326:
            raise ValueError(f'Expected EPSG:4326 in {raster}')
        transform = src.transform
        u = (lon-transform.c)/transform.a-.5
        v = (lat-transform.f)/transform.e-.5
        border = np.minimum.reduce((u, v, (src.width-1)-u, (src.height-1)-v))
        texels = np.stack([map_coordinates(src.read(i).astype('float32'), [v, u], order=1, mode='nearest')
                           for i in channels], axis=-1)
    return texels, border


def srgb(linear):
    return np.where(linear <= .0031308, linear*12.92, 1.055*np.maximum(linear, 0)**(1/2.4)-.055)


def linear(rgb):
    return np.where(rgb <= .04045, rgb/12.92, ((rgb+.055)/1.055)**2.4)


def vegetation_index(bands):
    red, infrared = bands[:,:,0],bands[:,:,3]
    value = (infrared-red)/np.maximum(1,infrared+red)
    return np.clip((value-.018)/.24, 0, 1)


def make_atlas(elevation, photo):
    axis = np.linspace(-EDGE, EDGE, 1024)
    lon, lat = grid(axis)
    terrain, _ = sample(elevation, lon, lat, [1])
    bands, edge = sample(photo, lon, lat, [1, 2, 3, 4])
    colors = linear(bands[:,:,:3]/255)
    lum = colors @ np.array([.2126, .7152, .0722])
    # The NAIP export provides near infrared as band four. A normalized
    # NIR minus red index resolves the canopy boundary in dark gullies.
    # This exported raster's band stretch is not a reflectance calibration.
    organic = gaussian_filter(vegetation_index(bands),1.1)
    north, east = np.gradient(gaussian_filter(terrain[:,:,0], 1.0), axis[1]-axis[0])
    # Shadow suppression at the source. Relatively gray rock in a steep,
    # shaded reentrant must retain albedo instead of a second solar shadow.
    exposure = np.maximum(0., (.24*east+.42*north+.84)/np.sqrt(1.+east**2+north**2))
    shadow = np.clip((.84-exposure)/.64, 0, 1)
    lum = lum*(1.+.39*shadow*(1.-organic))
    # Keep regional color and macro detail. Do not paste the exact photographed
    # asphalt or vegetation silhouettes over the fictional driving geometry.
    coarse = gaussian_filter(lum, 14)
    relative = np.clip((lum+.017)/(coarse+.017), .44, 1.54)
    red = colors[:,:,0] / (lum+.015)
    tan = np.clip((red-.980)*1.3, 0, 1)
    intensity = np.clip(.70+.58*(relative-.75)+.39*(coarse-.126), .55, 1.25)
    mineral = np.array([.307,.187,.112]) + tan[:,:,None]*np.array([.083,-.021,-.044])
    canopy = np.array([.078,.100,.055])
    ground = intensity[:,:,None]*(mineral+(canopy-mineral)*(.69*organic[:,:,None]))
    coverage = np.clip(edge/37, 0, 1)
    ground = np.clip(srgb(ground), 0, 1)*255
    # Alpha stores fractional canopy coverage. The elevation raster
    # independently masks the outer unsupported survey.
    alpha = np.round(np.clip(organic*coverage, 0, 1)*255)
    image = Image.fromarray(np.dstack((ground,alpha)).astype(np.uint8), 'RGBA')
    for size, name in [(1024, 'red-canyon-albedo.webp'), (512, 'red-canyon-albedo-low.webp')]:
        image.resize((size,size), Image.Resampling.LANCZOS).save(ROOT/name, 'WEBP', quality=88,
                                                                alpha_quality=95, method=6, exact=True)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('elevation', type=Path)
    parser.add_argument('photo', type=Path)
    parser.add_argument('--inner', type=Path)
    args = parser.parse_args()
    ROOT.mkdir(exist_ok=True)
    axis = np.arange(-EDGE, EDGE+STEP, STEP)
    lon, lat = grid(axis)
    elevation, border = sample(args.elevation, lon, lat, [1])
    if args.inner:
        escarpment, in_border = sample(args.inner, lon, lat, [1])
        blend = np.clip(in_border/18, 0, 1)
        blend *= blend*(3-2*blend)
        elevation += (escarpment-elevation)*blend[:,:,None]
    height = ((elevation[:,:,0]-DATUM)*VERTICAL)/HEIGHT_QUANTUM
    # RDS2 adds the near-infrared canopy mask in the same metre frame.
    bands, color_border = sample(args.photo, lon, lat, [1,2,3,4])
    vegetation = gaussian_filter(vegetation_index(bands), .56)*np.clip(color_border/16, 0, 1)
    shape = len(axis)
    planes = (
        np.clip(np.round(height), -32768, 32767).astype('<i2').tobytes(),
        np.round(np.clip(border/36, 0, 1)*255).astype('u1').tobytes(),
        np.round(vegetation*255).astype('u1').tobytes()
    )
    pack = struct.pack('<4siii',b'RDS2',-EDGE,STEP,shape)+b''.join(planes)
    dest = ROOT/'red-canyon-height.bin.gz'
    dest.write_bytes(gzip.compress(pack, 8, mtime=0))
    make_atlas(args.elevation,args.photo)
    sources = {'elevation': sha(args.elevation), 'photo': sha(args.photo),
               'inner': sha(args.inner) if args.inner else None}
    print(json.dumps({'inputs':sources,'outputs':{file.name:sha(file) for file in ROOT.iterdir()
         if file.suffix in {'.gz','.webp'}}}, indent=2))


if __name__ == '__main__':
    main()
