#!/usr/bin/env python3
"""Append the 2 m southern Fruita terrain window to the co-registered 3DEP pack."""
import argparse
import gzip
from pathlib import Path
import struct

import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

from fetch_wall import fetch_returns
from prepare import fetch_tiles, mosaic, world_coordinates

BOUNDS = (-506, -930, 704, 248)
STEP = 2
SCARP = (-276, -669, 370, -142)
ELEVATION = (1648, 2078)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def return_joints(cache, data):
    cloud_path = cache / 'oriented.npy'
    if not cloud_path.is_file():
        cloud = fetch_returns(cache, SCARP, ELEVATION, ground_only=True, max_depth=14)
        np.save(cloud_path, cloud)
    cloud = np.load(cloud_path)
    x = np.arange(SCARP[0], SCARP[2] + 1)
    z = np.arange(SCARP[1], SCARP[3] + 1)
    xx, zz = np.meshgrid(x, z)
    uv = np.stack(((zz - BOUNDS[1]) / STEP, (xx - BOUNDS[0]) / STEP))
    base = map_coordinates(data, uv, order=1)
    gy, gx = np.gradient(gaussian_filter(data, .8), STEP, STEP)
    slope = map_coordinates(np.hypot(gx, gy), uv, order=1)
    closest, ix = cKDTree(cloud[:, :2]).query(np.stack((xx, zz), axis=-1), k=7, workers=4)
    residual = cloud[ix, 2] - base[..., None]
    reliable = np.abs(residual) < 2.6 + 1.8 * slope[..., None]
    weights = reliable * (1 - smooth(.55, 2.15, closest)) / (.27 + closest * closest)
    best = np.sum(weights * residual, axis=-1) / np.maximum(.001, np.sum(weights, axis=-1))
    edge = np.minimum.reduce((xx - SCARP[0], SCARP[2] - xx, zz - SCARP[1], SCARP[3] - zz))
    supported = smooth(.24, .67, np.sum(weights, axis=-1)) * smooth(0, 16, edge)
    correction = gaussian_filter(np.clip(best, -6.8, 6.8) * supported * smooth(.48, 2.7, slope), .5)
    quantized = np.rint(correction * 8).astype(np.int32)
    print(f'{len(cloud):,} class-2 returns, correction [{correction.min():.2f}, {correction.max():.2f}] m')
    return quantized


def append_grid(encoded, bounds, step, values):
    height, width = values.shape
    encoded.extend(struct.pack('<fffII', *bounds[:2], step, width, height))
    encoded.extend(np.diff(values, axis=1, prepend=0).astype('<i2').tobytes())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', required=True, type=Path)
    parser.add_argument('--survey', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--ept-cache', required=True, type=Path)
    args = parser.parse_args()
    raw = gzip.decompress(args.survey.read_bytes())
    signature, count, _, reference = struct.unpack_from('<4sHHf', raw)
    if signature != b'MSG1' or count not in (3, 4, 5):
        parser.error('Supply the main 3DEP pack with the point-cloud lip correction')
    end = 12
    for _ in range(3):
        _, _, _, width, height = struct.unpack_from('<fffII', raw, end)
        end += 20 + width * height * 2
    x, z = world_coordinates(BOUNDS, STEP)
    data = mosaic(fetch_tiles(args.cache, [(0, x, z)]), 0, x, z)
    values = np.rint((data - reference + 9) * 8).astype(np.int32)
    height, width = values.shape
    encoded = bytearray(raw[:end])
    struct.pack_into('<H', encoded, 4, 5)
    append_grid(encoded, BOUNDS, STEP, values)
    append_grid(encoded, SCARP, 1, return_joints(args.ept_cache, data))
    args.output.write_bytes(gzip.compress(encoded, compresslevel=7, mtime=0))
    print(f'{width} × {height}, {STEP} m, {args.output.stat().st_size - len(args.survey.read_bytes()):+,} B')


if __name__ == '__main__':
    main()
