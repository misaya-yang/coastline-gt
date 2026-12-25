"""Bake the real outer basin using the same origin and orientation as the road DEM.

Input is Terrarium numerical elevation data, never an RGB land-cover texture.
Keep all caches outside the repository. See assets/terrain/bayin/README.md.
"""
import argparse
import gzip
import hashlib
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

from bake import projected, SCALE

N, ROWS = 1536, 48
SITE = Path(__file__).resolve().parents[2] / "assets/terrain/bayin"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache', type=Path)
    parser.add_argument('--output', type=Path, default=SITE)
    args = parser.parse_args()
    tiles = {}
    heights = np.empty((1024, 1024), dtype=np.float32)
    for x in range(374, 378):
        for j in range(187, 191):
            f = args.cache / f'{x}-{j}.png'
            tiles[f.name] = dict(
                source=f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/9/{x}/{j}.png',
                sha256=hashlib.sha256(f.read_bytes()).hexdigest())
            values = np.array(Image.open(f), dtype=np.float32)
            assert values.shape == (256, 256, 3)
            elevation = values[:, :, 0] * 256.0 + values[:, :, 1] + values[:, :, 2] / 256.0 - 32768.0
            a, b = (j - 187) * 256, (x - 374) * 256
            heights[a:a+256,b:b+256] = elevation

    # Polar resampling allows far terrain to have its own sparse radial LOD.
    # Five cross-sections within a cell preserve peaks between adjacent radii.
    bearing = np.arange(N)[None, :] * 2*np.pi/N
    along = np.arange(ROWS+1)[:,None]
    step = 90000 - 21600
    sections = []
    for delta in np.linspace(-.45, .45, 5):
        radius = (21600 + (along+delta) * step/ROWS) / SCALE
        latitude, longitude = projected(radius*np.sin(bearing), radius*np.cos(bearing))
        column = ((longitude/360 + .5)*512 - 374)*256-.5
        row = ((1-np.arcsinh(np.tan(np.radians(latitude)))/np.pi)*256-187)*256-.5
        assert min(row.min(),column.min()) > 0 and max(row.max(),column.max()) < 1023
        sections.append(map_coordinates(heights, [row,column], order=1))
    field = np.max(sections, axis=0)*.67 + np.mean(sections, axis=0)*.33
    # Latitude of each cell stays implicit in its azimuth and index.
    # A two-metre step is well below the input horizontal sampling pitch.
    data = np.rint((field-2385)/2).astype(np.int32)
    hdr = struct.pack('<4sHH',b'BYR1',N,ROWS)
    args.output.mkdir(exist_ok=True,parents=True)
    (args.output/'outer-range.bin.gz').write_bytes(gzip.compress(hdr+np.diff(data,axis=1,prepend=0).astype('<i2').tobytes(),mtime=0))
    # A second numeric product carries survey slope and curvature. No aerial
    # imagery, baked albedo, or solar direction is encoded in this normal map.
    xy = (np.arange(832) - 415.5) * (184000 / 832) / SCALE
    latitude, longitude = projected(xy[None,:], xy[:,None])
    column = ((longitude/360 + .5)*512 - 374)*256-.5
    row = ((1-np.arcsinh(np.tan(np.radians(latitude)))/np.pi)*256-187)*256-.5
    r = np.hypot(xy[None,:], xy[:,None]) * SCALE
    dem = map_coordinates(heights, [row, column], order=1, mode="nearest")
    nz, nx = np.gradient(gaussian_filter(dem, .53), 184000 / 832)
    curve = (dem - gaussian_filter(dem, 2.75))/143
    relief = np.stack((-nx*1.48, -nz*1.48, curve), axis=-1)
    relief[(r < 19200) | (r > 91700)] = 0
    normal = np.clip(np.rint(128 + 126*relief), 1, 255).astype('uint8')
    Image.fromarray(normal).save(args.output/'outer-slope.webp',quality=90,method=6)
    record = dict(tiles=tiles, metres=[21600,90000],azimuthSamples=N, radialIntervals=ROWS,
                  minMetres=float(field.min()),maxMetres=float(field.max()))
    (args.output/'outer-range-sources.json').write_text(json.dumps(record,indent=2)+'\n')


if __name__=='__main__':
    main()
