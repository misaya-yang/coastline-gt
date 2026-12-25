#!/usr/bin/env python3
"""Crop the public USGS COG into world-space grids, fetching only intersecting TIFF blocks."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import gzip
import math
import os
from pathlib import Path
import struct

import numpy as np
import rasterio
from rasterio.windows import Window
import requests
import tifffile

PROJECT = 'UT_StatewideSouth_2020_A20'
BUCKET = 'https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects'
TILES = ('x47y424', 'x48y424', 'x47y425')
ORIGIN = (477975, 4237900)
X0, Z0 = -303, -170
AZIMUTH = math.radians(112)
REFERENCE = 1655.0  # NAVD88, local valley floor becomes y=9 m.
BROAD = (-2300, -1200, 1800, 3500)
DETAIL = (-768, -320, 328, 1120)


def filename(tile):
    return f'USGS_1M_12_{tile}_{PROJECT}.tif'


def world_coordinates(bounds, step):
    left, low, right, high = bounds
    x = np.arange(left, right + step, step, dtype=np.float64)[None, :] - X0
    z = np.arange(low, high + step, step, dtype=np.float64)[:, None] - Z0
    sin, cos = math.sin(AZIMUTH), math.cos(AZIMUTH)
    east = ORIGIN[0] - cos*x + sin*z
    north = ORIGIN[1] + sin*x + cos*z
    return east, north


def read_range(url, offset, size):
    headers = {'Range': f'bytes={offset}-{offset + size - 1}'}
    for attempt in range(3):
        try:
            response = requests.get(url, headers=headers, timeout=(8, 24))
            response.raise_for_status()
            if response.status_code == 206 and len(response.content) == size:
                return response.content, int(response.headers['Content-Range'].split('/')[-1])
        except requests.RequestException as error:
            if attempt == 2:
                raise
            print('Retrying COG request', offset, error, flush=True)
    raise ValueError(f'Incomplete COG range at {offset} ({size} bytes)')


def pixel_coordinates(source, east, north):
    u = (east-source.transform.c)/source.transform.a-.5
    v = (north-source.transform.f)/source.transform.e-.5
    inside = (u >= -.5)&(v >= -.5)&(u < source.width-.5)&(v < source.height-.5)
    return np.clip(u,0,source.width-1.00001), np.clip(v,0,source.height-1.00001), inside


def fetch_tiles(cache, levels):
    cache.mkdir(parents=True, exist_ok=True)
    tasks, local = [], []
    for tile in TILES:
        name = filename(tile)
        url = f'{BUCKET}/{PROJECT}/TIFF/{name}'
        path = cache/name
        if not path.exists():
            head, length = read_range(url, 0, 16384)
            path.write_bytes(head)
            os.truncate(path, length)
        local.append(path)
        with tifffile.TiffFile(path) as tif:
            for overview, east, north in levels:
                addr = 0 if overview is None else overview + 1
                page = tif.pages[addr]
                options = {} if overview is None else {'overview_level': overview}
                with rasterio.open(path, **options) as source:
                    rows, cols = source.shape
                    px, py, valid = pixel_coordinates(source, east, north)
                    if not np.any(valid):
                        continue
                    cw, rh = page.tilewidth, page.tilelength
                    u = np.floor(px[valid]).astype('i')
                    v = np.floor(py[valid]).astype('i')
                    width = math.ceil(cols / cw)
                    blocks = (i+j*width for j in range(v.min()//rh,(v.max()+1)//rh+1)
                              for i in range(u.min()//cw,(u.max()+1)//cw+1))
                    for block in blocks:
                        offset, size = page.dataoffsets[block], page.databytecounts[block]
                        tasks.append((path, url, offset, size))
    tasks = list(dict.fromkeys(tasks))
    counts = sum(size for _, _, _, size in tasks)
    print(f'{len(tasks)} COG blocks, {counts / 1e6:.2f} MB before any cache hits', flush=True)

    def fetch(job):
        path, url, offset, size = job
        marker = path.with_suffix(f'.{offset}.ok')
        if marker.exists():
            return
        payload, _ = read_range(url, offset, size)
        with open(path, 'r+b', buffering=0) as file:
            file.seek(offset)
            file.write(payload)
        marker.touch()

    with ThreadPoolExecutor(max_workers=24) as pool:
        list(pool.map(fetch, tasks))
    return local


def mosaic(paths, overview, east, north):
    output = np.full(east.shape, np.nan, dtype=np.float32)
    for path in paths:
        options = {} if overview is None else {'overview_level': overview}
        with rasterio.open(path, **options) as ds:
            px, py, has = pixel_coordinates(ds, east, north)
            if not np.any(has):
                continue
            u, v = px[has], py[has]
            i, j = np.floor(u).astype('i'), np.floor(v).astype('i')
            i0, j0 = i.min(), j.min()
            width, height = i.max()-i0+2, j.max()-j0+2
            data = ds.read(1, window=Window(i0, j0, width, height))
            f, g = u-i, v-j
            i, j = i-i0, j-j0
            a, b, c, d = data[j,i], data[j,i+1], data[j+1,i], data[j+1,i+1]
            covered = (a!=ds.nodata)&(b!=ds.nodata)&(c!=ds.nodata)&(d!=ds.nodata)
            indices = np.flatnonzero(has)[covered]
            output.flat[indices] = ((a+(b-a)*f)*(1-g)+(c+(d-c)*f)*g)[covered]
    if not np.isfinite(output).all():
        j, i = np.where(~np.isfinite(output))
        raise ValueError(f'{len(i)} grid points have no DEM coverage, first at UTM ({east[j[0],i[0]]}, {north[j[0],i[0]]})')
    return output


def write_grids(path, grids):
    path.parent.mkdir(parents=True, exist_ok=True)
    with gzip.GzipFile(filename=path, mode='wb', compresslevel=7, mtime=0) as binary:
        binary.write(struct.pack('<4sHHf', b'MSG1', len(grids), 0, REFERENCE))
        for bounds, step, heights in grids:
            rows, cols = heights.shape
            q = np.rint((heights-REFERENCE+9)*8).astype(np.int32)
            residual = np.diff(q, axis=1, prepend=0).astype('<i2')
            binary.write(struct.pack('<fffII', bounds[0], bounds[1], step, cols, rows))
            binary.write(residual.tobytes())
            print(f'{cols} × {rows}, {step}m, world height [{heights.min()-REFERENCE+9:.2f}, {heights.max()-REFERENCE+9:.2f}]')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, required=True)
    parser.add_argument('--output', type=Path, default=Path('assets/terrain/mesa-survey/fruita-dem.bin.gz'))
    parser.add_argument('--preview', action='store_true', help='Use only the 8 m COG overview')
    args = parser.parse_args()
    definitions = [(BROAD, 8, 2)] if args.preview else [(BROAD, 4, 1), (DETAIL, 1, None)]
    positions = [world_coordinates(bounds, step) for bounds, step, _ in definitions]
    paths = fetch_tiles(args.cache, [(overview, *xy) for (_, _, overview), xy in zip(definitions, positions)])
    grids = [(bounds, step, mosaic(paths, overview, *xy)) for (bounds, step, overview), xy in zip(definitions, positions)]
    write_grids(args.output, grids)
    print(f'{args.output} ({args.output.stat().st_size / (1024*1024):.2f} MiB)')


if __name__ == '__main__':
    main()
