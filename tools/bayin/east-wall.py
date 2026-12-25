"""Re-grade the east catchment from the bundled SRTM/WorldDEM mesh.

The course compresses 15.9 horizontal metres into a metre against a vertical
factor of .197. Narrow spurs otherwise look three times as steep. Redistribute
that excess along the broad divides, and cut smaller thalwegs back towards the
measured saddles. Output is displacement in 1 m units, never a rendered map.
"""

import gzip
from pathlib import Path
import numpy as np
from scipy.ndimage import (
    gaussian_filter as blur,
    distance_transform_edt,
    maximum_filter,
    map_coordinates,
)

SITE = Path(__file__).resolve().parents[2] / "assets/terrain/bayin"
step = 4
x0, z0 = 80, -1856
width, height = 352, 304


def fade(a, b, x):
    u = np.clip((x - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def catchments(ground):
    # Route each cell along maximum downslope grade. The second pass uses
    # the same raised divides at the heads, and the actual valley bottoms.
    padded = np.pad(ground, 1, constant_values=np.inf)
    score = np.zeros_like(ground)
    ids = np.arange(ground.size).reshape(ground.shape)
    direction = ids.copy()
    for i, j in ((0, 1), (0, -1), (1, 0), (-1, 0), (-1, 1), (1, 1), (-1, -1), (1, -1)):
        sink = padded[1 + j : 1 + j + height, 1 + i : 1 + i + width]
        fall = (ground - sink) / np.hypot(i, j)
        take = fall > score
        score[take] = fall[take]
        direction[take] = ids[take] + i + j * width
    river = direction.ravel()
    area = np.ones(ground.size)
    for k in np.argsort(ground.ravel())[::-1]:
        if river[k] != k:
            area[river[k]] += area[k]
    return area.reshape(ground.shape)


def sculpt(y):
    x = x0 + step * np.arange(width)[None, :]
    z = z0 + step * np.arange(height)[:, None]
    # Correct aspect at two different scales. Retain the individual spurs
    # and bed exposures on the walls that separate the tributaries.
    flank = blur(y, 34 / step)
    massif = blur(y, 88 / step)
    local = blur(y, 9 / step)
    relief = y - local
    # Retreat the lower shoulder toward the watershed. The lowest saddle
    # drains NW while the eastern side approaches the divide from the SW.
    i, j = np.indices(y.shape)
    carry = fade(0, 110, np.maximum(0, massif - 68)) * (1 - fade(164, 264, flank))
    aspect = fade(390, 980, x)
    head = map_coordinates(
        flank,
        [i + carry * (7.0 - aspect * 4.0), j - carry * aspect * 9.0],
        order=1,
        mode="nearest",
    )
    shelf = 0.61 * head + 0.35 * massif + 0.04 * local
    shoulder = np.maximum(0, flank - 90)
    grade = shelf - 0.22 * shoulder + 0.61 * relief
    # The two largest groups of channels meet at the 536 m and 660 m
    # outlets. Avoid treating minor tributaries as competing mountain ranges.
    grade += 0.14 * (local - flank)
    divide = fade(330, 590, x) * (1 - fade(702, 913, x))
    grade -= divide * fade(-1600, -1320, z) * (1 - fade(-1010, -845, z)) * 29.0
    # Keep the prominent western divide, then the saddle where the two
    # catchments meet. Stepped resistant flanks lean with the measured beds.
    crest = fade(-1525, -1320, z) * (1 - fade(-1180, -1000, z))
    ridge = fade(218, 385, x) * (1 - fade(441, 622, x))
    grade += crest * ridge * (12 + 0.40 * (local - 127))
    chute = fade(500, 640, x) * (1 - fade(810, 1050, x)) * fade(-1420, -1190, z)
    grade -= 22 * chute * (1 - fade(-1030, -900, z))
    slope = np.hypot(*np.gradient(local, step))
    steep = fade(0.08, 0.54, slope)
    cut = catchments(blur(0.32 * flank + 0.68 * local, 0.76))
    # Differential retreat within watersheds. Carry portions of the
    # eroded material to the concave slopes below each channel.
    distance, nearest = distance_transform_edt(cut < 130, return_indices=True)
    depth = fade(130, 1450, cut[tuple(nearest)])
    gullies = (1 - fade(0.02, 4.75 + depth * 4.1, distance)) * (0.42 + 0.58 * depth)
    channels = blur(gullies, 0.73) * steep
    headwall = fade(0.6, 6.8, flank - local) * fade(0.1, 0.9, slope)
    grade -= 14.8 * channels + 2.1 * headwall
    apron = blur(maximum_filter(channels, 5), 2.1) * fade(0, 7, massif - flank)
    grade += apron * (1 - steep) * 5.8
    # Reduce lateral erosion on high, resistant beds. These outcrops have
    # the same dip used for the valley's field material.
    plane = grade - 0.11 * x + 0.073 * z
    bands = np.sin(0.238 * plane) + 0.94 * np.sin(
        0.112 * plane + 0.007 * (0.77 * x + 0.53 * z)
    )
    grade += steep * fade(-0.17, 0.73, bands) * 4.05 * (1 - channels)
    margin = (
        fade(96, 319, x)
        * (1 - fade(1160, 1464, x))
        * fade(-1824, -1576, z)
        * (1 - fade(-916, -692, z))
    )
    margin *= fade(69, 103, flank)
    return np.rint(margin * (grade - y)).clip(-127, 127).astype("i1")


if __name__ == "__main__":
    data = gzip.decompress((SITE / "tianshan-field.bin.gz").read_bytes())
    assert data[:4] == b"BYN1"
    full = (
        np.frombuffer(data, offset=8, count=1021**2, dtype="<i2")
        .reshape(1021, -1)
        .cumsum(1)
        * 0.125
    )
    i, j = (x0 + 2040) // step, (z0 + 2040) // step
    patch = sculpt(full[j : j + height, i : i + width])
    (SITE / "east-wall.bin.gz").write_bytes(gzip.compress(patch.tobytes(), mtime=0))
    print("cells", np.count_nonzero(patch), "height delta m", patch.min(), patch.max())
