#!/usr/bin/env python3
"""Reproject public-domain USGS NAIP imagery to the Red Mesa world axes."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
from io import BytesIO
import json
import math
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

import numpy as np
from PIL import Image
from delight import LUMA, downsample_linear, recover_diffuse, srgb_linear


ENDPOINT = 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage'
CRS = 26912  # UTM 12N, NAD83, metres
ORIGIN_WORLD = (-303, -170)
ORIGIN_UTM = (477975, 4237900)
WORLD_X_UTM = (0.374606593415912, 0.927183854566787)
WORLD_Z_UTM = (0.927183854566787, -0.374606593415912)
BOUNDS = (-2300, -1200, 1800, 3500)
SIZE = (3584, 4096)
ASSET = Path(__file__).resolve().parents[2] / 'assets/terrain/mesa-orthophoto/fruita-base.webp'
DEM = ASSET.parent.parent / 'mesa-survey/fruita-dem.bin.gz'


def project(x, z):
    dx, dz = x - ORIGIN_WORLD[0], z - ORIGIN_WORLD[1]
    return tuple(origin + ax * dx + az * dz for origin, ax, az in zip(ORIGIN_UTM, WORLD_X_UTM, WORLD_Z_UTM))


def request_tile(job):
    rect, size, position, cache = job
    query = urlencode({
        'f': 'image', 'bbox': ','.join(map(str, rect)), 'bboxSR': CRS, 'imageSR': CRS,
        'size': ','.join(map(str, size)), 'format': 'jpg', 'compressionQuality': 95,
        'interpolation': 'RSP_BilinearInterpolation', 'adjustAspectRatio': 'false',
    })
    url = f'{ENDPOINT}?{query}'
    key = hashlib.sha256(url.encode()).hexdigest()[:16]
    file = cache / f'{key}.jpg'
    if file.exists():
        data = file.read_bytes()
    else:
        for attempt in range(3):
            try:
                with urlopen(url, timeout=45) as response:
                    data = response.read()
                break
            except OSError:
                if attempt == 2:
                    raise
    try:
        image = Image.open(BytesIO(data)).convert('RGB')
    except OSError as exc:
        raise RuntimeError(f'ImageServer returned {data[:250]!r} for {rect}') from exc
    if image.size != size or all(low == high for low, high in image.getextrema()):
        raise RuntimeError(f'ImageServer tile {rect} has invalid size or no coverage')
    if not file.exists():
        file.write_bytes(data)
    return image, position, {'url': url, 'sha256': hashlib.sha256(data).hexdigest()}


def source_image(cache):
    xmin, zmin, xmax, zmax = BOUNDS
    corners = [project(x, z) for x in (xmin, xmax) for z in (zmin, zmax)]
    east, north = zip(*corners)
    # A 4-metre buffer supports cubic interpolation beyond target corner centres.
    left, right = math.floor(min(east)) - 4, math.ceil(max(east)) + 4
    bottom, top = math.floor(min(north)) - 4, math.ceil(max(north)) + 4
    width, height = right - left, top - bottom
    jobs = []
    for y in range(0, height, 3000):
        for x in range(0, width, 3000):
            w, h = min(3000, width - x), min(3000, height - y)
            jobs.append(((left+x, top-y-h, left+x+w, top-y), (w, h), (x, y), cache))
    image = Image.new('RGB', (width, height))
    downloads = []
    with ThreadPoolExecutor(max_workers=4) as work:
        for tile, position, receipt in work.map(request_tile, jobs):
            image.paste(tile, position)
            downloads.append(receipt)
            print('Received', position, tile.size, flush=True)
    return image, left, top, downloads


def align(image, left, top):
    xmin, zmin, xmax, zmax = BOUNDS
    e0, n0 = project(xmin, zmin)
    dx = (xmax - xmin) / SIZE[0]
    dz = (zmax - zmin) / SIZE[1]
    xe, xn = WORLD_X_UTM
    ze, zn = WORLD_Z_UTM
    # Pillow transforms pixel centres from a pixel-edge coordinate system.
    transform = (dx * xe, dz * ze, e0 - left, -dx * xn, -dz * zn, top - n0)
    return image.transform(SIZE, Image.Transform.AFFINE, transform, Image.Resampling.BICUBIC)


def write_texture(image, output):
    image.save(output, format='WEBP', quality=86, method=5)
    rgb = srgb_linear(np.asarray(Image.open(output).convert('RGB'), dtype=np.float32)/255)
    mean = rgb.mean(axis=(0,1), dtype=np.float64)
    return {'filename': output.name, 'size': image.size, 'sha256': hashlib.sha256(output.read_bytes()).hexdigest(),
            'linearMean': mean.tolist(), 'linearLuma': float(mean @ LUMA)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, required=True, help='Outside-project directory for downloaded tiles')
    parser.add_argument('--output', type=Path, default=ASSET)
    parser.add_argument('--dem', type=Path, default=DEM, help='Registered 3DEP world elevation grid')
    parser.add_argument('--source-only', action='store_true', help='Download and verify projected source tiles')
    parser.add_argument('--uncorrected', type=Path, help='Optional PNG of the aligned input for comparison')
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)

    source, left, top, downloads = source_image(args.cache)
    if args.source_only:
        print('Source window complete', source.size, flush=True)
        return
    aligned = align(source, left, top)
    if args.uncorrected:
        aligned.save(args.uncorrected)
    corrected, correction = recover_diffuse(aligned, args.dem, WORLD_X_UTM, WORLD_Z_UTM)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    high = write_texture(corrected, args.output)
    low = write_texture(downsample_linear(corrected), args.output.with_stem(args.output.stem + '-lo'))
    receipt = {
        **high,
        'epsg': CRS,
        'bounds': BOUNDS,
        'size': SIZE,
        'originWorld': ORIGIN_WORLD,
        'originUtm': ORIGIN_UTM,
        'worldXUtm': WORLD_X_UTM,
        'worldZUtm': WORLD_Z_UTM,
        'pixelsPerMetre': (SIZE[0] / (BOUNDS[2] - BOUNDS[0]), SIZE[1] / (BOUNDS[3] - BOUNDS[1])),
        'shadowCorrection': correction,
        'demSha256': hashlib.sha256(args.dem.read_bytes()).hexdigest(),
        'low': low,
        'downloads': downloads,
    }
    args.output.with_name('fruita-base.source.json').write_text(json.dumps(receipt, indent=2) + '\n')
    print('Wrote', high, low, correction, flush=True)


if __name__ == '__main__':
    main()
