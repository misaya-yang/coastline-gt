"""Bake the fictional Akina course's surveyed foothills from Copernicus GLO-30.

Offline dependencies numpy, scipy, tifffile and imagecodecs. Pass the source
GeoTIFF or skip the argument to fetch only the covered tiles using HTTP Range.
The browser uses the compact local grid and never requests geographic tiles.
"""
import argparse
import gzip
import hashlib
import json
import math
from pathlib import Path
import struct
from tempfile import TemporaryFile
from urllib.request import Request, urlopen

import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
import tifffile

SOURCE = (
    'https://copernicus-dem-30m.s3.amazonaws.com/'
    'Copernicus_DSM_COG_10_N36_00_E138_00_DEM/'
    'Copernicus_DSM_COG_10_N36_00_E138_00_DEM.tif'
)
DEST = Path(__file__).resolve().parents[2] / 'assets/terrain/haruna-geology'
RADIUS = 2040
DIMENSION = 321
ORIGIN = 36.4738, 138.8639
ROTATION = -.56
REAL_PER_GAME = 2.38
VERTICAL_SCALE = .47
NOTICE = (
    'produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence '
    'and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; '
    'all rights reserved.'
)


def download_range(start, size):
    request = Request(SOURCE, headers={'Range': f'bytes={start}-{start + size - 1}'})
    with urlopen(request, timeout=80) as response:
        if response.status != 206:
            raise RuntimeError(f'Expected an HTTP range for tile at {start}')
        data = response.read()
        if len(data) != size:
            raise RuntimeError(f'Incomplete TIFF range at {start}')
        return data


def sample_coordinates():
    u = np.linspace(-RADIUS, RADIUS, DIMENSION)
    x, z = np.meshgrid(u, u)
    east = REAL_PER_GAME * (math.cos(ROTATION) * x - math.sin(ROTATION) * z)
    north = REAL_PER_GAME * (math.sin(ROTATION) * x + math.cos(ROTATION) * z)
    latitude = ORIGIN[0] + np.degrees(north / 6371000)
    longitude = ORIGIN[1] + np.degrees(east / (6371000 * math.cos(math.radians(ORIGIN[0]))))
    return longitude, latitude


def bake(source):
    with (open(source, 'rb') if source else TemporaryFile()) as stream:
        if not source:
            stream.write(download_range(0, 16384))
            stream.seek(0)
        with tifffile.TiffFile(stream) as tif:
            page = tif.pages[0]
            lon, lat = sample_coordinates()
            lon_orig, lat_orig = page.tags['ModelTiepointTag'].value[3:5]
            d_lon, d_lat = page.tags['ModelPixelScaleTag'].value[:2]
            # PixelIsPoint GeoTIFF uses the data sample at the tie point.
            column, row = (lon - lon_orig) / d_lon, (lat_orig - lat) / d_lat
            if row.min() < 0 or row.max()+1 >= page.imagelength or column.min() < 0 or column.max()+1 >= page.imagewidth:
                raise ValueError('The survey window is outside the source GeoTIFF')
            h, w = page.tilelength, page.tilewidth
            min_row, max_row = int(row.min())//h, int(row.max()+1)//h
            min_col, max_col = int(column.min())//w, int(column.max()+1)//w
            per_row = math.ceil(page.imagewidth / w)
            grid = np.empty(((max_row-min_row+1)*h, (max_col-min_col+1)*w), dtype='f4')
            inputs = {}
            for i in range(min_row, max_row+1):
                for j in range(min_col, max_col+1):
                    segment = i*per_row + j
                    position, size = page.dataoffsets[segment], page.databytecounts[segment]
                    if source:
                        stream.seek(position)
                        tile = stream.read(size)
                    else:
                        tile = download_range(position, size)
                    if len(tile) != size:
                        raise ValueError(f'TIFF tile {segment} is incomplete')
                    inputs[str(segment)] = {'offset': position, 'bytes': size, 'sha256': hashlib.sha256(tile).hexdigest()}
                    values = page.decode(tile, segment)[0].squeeze()
                    a, b = (i-min_row)*h, (j-min_col)*w
                    grid[a:a+h, b:b+w] = values
    physical = map_coordinates(grid, [row-min_row*h, column-min_col*w], order=1)
    if not np.isfinite(physical).all() or physical.min() < 20:
        raise ValueError('Invalid elevation values in the Haruna window')
    # A modest low-pass suppresses canopy-scale height variation in the measured
    # surface. Preserve the larger actual drainage shape and volcanic spurs.
    clean = .73 * physical + .27 * gaussian_filter(physical, .84)
    earth = np.maximum(-28, 45 + (clean - 1080) * VERTICAL_SCALE)
    curvature = (gaussian_filter(earth, 6.2) - earth) / 7.2
    hollows = np.uint8(np.rint(127.5 + 127.5 * np.tanh(curvature)))
    payload = (
        struct.pack('<4sHh', b'HT95', DIMENSION, RADIUS)
        + np.rint(earth * 8).astype('<i2').tobytes()
        + hollows.tobytes()
    )
    output = gzip.compress(payload, 9, mtime=0)
    (DEST / 'haruna-elevation.bin.gz').write_bytes(output)
    (DEST / 'sources.json').write_text(json.dumps({
        'dataset': 'Copernicus DEM GLO-30 Public (AWS 2021 release)',
        'notice': NOTICE,
        'sourceURL': SOURCE,
        'licenceURL': 'https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM',
        'sourceTiles': inputs,
        'latLonOrigin': ORIGIN,
        'rotationRadians': ROTATION,
        'horizontalRealPerGameMetre': REAL_PER_GAME,
        'verticalGamePerRealMetre': VERTICAL_SCALE,
        'radiusGameM': RADIUS,
        'worldGridSpacingM': 2*RADIUS/(DIMENSION-1),
        'points': DIMENSION*DIMENSION,
        'bytes': len(output),
        'sha256': hashlib.sha256(output).hexdigest(),
    }, ensure_ascii=False, indent=2)+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, nargs='?', help='Optional local GLO-30 GeoTIFF')
    bake(parser.parse_args().source)
