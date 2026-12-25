"""Bake a route-local field using Mapzen elevations and ESA WorldCover 2021.

Requires numpy, scipy and rasterio. Both paths are input GeoTIFFs (the optional
cropped WorldCover raster must retain georeferencing). Run from repository root.

    python3 tools/bake-ginestre-uplands.py DEM.tif WORLDCOVER.tif
"""
from pathlib import Path
from math import cos, sin, radians
from hashlib import sha256
from base64 import b64encode
from argparse import ArgumentParser

import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
import rasterio
from rasterio.warp import transform
from rasterio.windows import from_bounds

parser = ArgumentParser(description=__doc__)
parser.add_argument("dem", type=Path)
parser.add_argument("cover", type=Path)
args = parser.parse_args()


def sample(raster, lon, lat, order, filter_pixels=0, categories=()):
    """Read only the georeferenced window affected by the world transform."""
    with rasterio.open(raster) as src:
        east, north = transform(
            "EPSG:4326", src.crs, lon.ravel().tolist(), lat.ravel().tolist())
        dx, dy = src.res
        window = from_bounds(
            min(east) - 15 * dx, min(north) - 15 * dy,
            max(east) + 15 * dx, max(north) + 15 * dy,
            src.transform).round_offsets().round_lengths()
        if (window.row_off < 0 or window.col_off < 0 or
            window.row_off + window.height > src.height or
            window.col_off + window.width > src.width):
            raise ValueError(f"{raster} does not cover the projected field plus its filter margin")
        values = src.read(1, window=window)
        inverse = ~src.window_transform(window)
        cols, rows = inverse * (np.asarray(east), np.asarray(north))
        coords = (rows.reshape(lon.shape) - .5, cols.reshape(lon.shape) - .5)
        rasters = [values.astype(np.float32)] if not categories else [
            np.isin(values, allowed).astype(np.float32) for allowed in categories]
        if filter_pixels:
            rasters = [gaussian_filter(arr, filter_pixels) for arr in rasters]
        return [map_coordinates(values, coords, order=order) for values in rasters]


x0, z0, pitch, nx, nz = 224, -1336, 14, 82, 215
x, z = np.meshgrid(x0 + np.arange(nx) * pitch - 730, z0 + np.arange(nz) * pitch - 120)
angle, scale = .22, 3.80
east = scale * (cos(angle) * x - sin(angle) * z)
north = scale * (sin(angle) * x + cos(angle) * z)
lat0, lon0 = 44.1498, 9.7235
lat = lat0 + north / 111147
lon = lon0 + east / (111323 * cos(radians(lat0)))
real = sample(args.dem, lon, lat, order=1)[0]
woodland, grassland = sample(args.cover, lon, lat, order=1,
                             filter_pixels=3.1, categories=[(10,), (30, 40)])
height = 31 + .281 * np.maximum(0, real - 83)
fixed = np.uint16(np.rint(height * 4))
encoded = np.stack([fixed & 255, fixed >> 8, np.rint(woodland * 255),
                    np.rint(grassland * 255)], axis=-1).astype(np.uint8)
payload = b64encode(encoded.tobytes()).decode()
target = Path("assets/terrain/ginestre-uplands-data.mjs")
target.write_text(
    "// Baked Cinque Terre elevations and land cover. See ginestre-outcoast-CREDITS.md.\n"
    f"export const layout = [{x0},{z0},{pitch},{nx},{nz}];\n"
    f"export const cells = atob('{payload}');\n")
print(f"{nx}×{nz} samples. Height {height.min():.2f}–{height.max():.2f} m.")
for p in (args.dem,args.cover,target):
    print(sha256(p.read_bytes()).hexdigest(),str(p))
