#!/usr/bin/env python3
"""Pack the Galibier ground survey and land-cover observations for the alpine route."""

import argparse
import gzip
from pathlib import Path
from struct import pack
from urllib.parse import parse_qs, urlparse

import numpy as np
from PIL import Image
from pyproj import Transformer
import rasterio
from rasterio.io import MemoryFile
from rasterio.transform import from_bounds
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates, median_filter


LIMIT = 1824
STEP = 8
ORTHO_SIZE = 1024
# Align the Lambert-93 data to the measured formations already used in-game.
ORIGIN = (967353.45, 6444951.97)
BEARING = .624224
DISTANCE_SCALE = 3.752484
HEIGHT_DATUM = 2290.82
HEIGHT_SCALE = .303268
QUANTIZATION = 8


def map_bounds(path):
    params = parse_qs(urlparse(path.read_text().strip()).query)
    return tuple(map(float, params["BBOX"][0].split(",")))


def survey_coordinates(world_x, world_z):
    c, s = np.cos(BEARING), np.sin(BEARING)
    east = ORIGIN[0] + DISTANCE_SCALE * (c * world_x - s * world_z)
    north = ORIGIN[1] + DISTANCE_SCALE * (s * world_x + c * world_z)
    return east, north


def sample_dem(dataset, values, x, z):
    east, north = survey_coordinates(x, z)
    col, row = ~dataset.transform * (east, north)
    return map_coordinates(values, [row - .5, col - .5], order=1, mode="nearest")


def read_terrain(source):
    raw = source.read(1, masked=True).filled(-1).astype(np.float32)
    void = (raw < 500) | (raw > 5000) | ~np.isfinite(raw)
    if np.count_nonzero(void) > .025 * raw.size:
        raise ValueError("IGN survey does not cover this extent")
    if np.any(void):
        nearest = distance_transform_edt(void, return_distances=False, return_indices=True)
        raw[void] = raw[tuple(axis[void] for axis in nearest)]
    return raw


def pass_height(metres):
    # Compress the low glacier valley below the course datum instead of
    # clipping every lower return to a perfectly flat horizontal plane.
    # Both branches have a gradient of 1/6 at the join and retain the
    # high country's original scale. The road corridor is graded at runtime.
    signed = (metres - HEIGHT_DATUM)*HEIGHT_SCALE
    high = np.maximum(0, signed)
    return high+14*np.exp(np.minimum(0,signed)/84-high/16.8)


def pack_heights(source, raw, output):
    axis = np.arange(-LIMIT, LIMIT + STEP, STEP)
    x, z = np.meshgrid(axis, axis)
    metres = sample_dem(source, raw, x, z)
    raised = pass_height(metres)
    grid = np.rint(raised * QUANTIZATION).astype("<i2")
    # Predict along rows and down the first column; all arithmetic stays exact.
    delta = grid.copy()
    delta[:, 1:] -= grid[:, :-1]
    delta[1:, 0] -= grid[:-1, 0]
    output.write_bytes(gzip.compress(pack("<4sHhhBB", b"ALP1", len(axis), -LIMIT, -LIMIT, STEP, QUANTIZATION)
                                     + delta.tobytes(), mtime=0))
    print(f"{len(axis)}² samples / {STEP} game m / {np.max(raised):.1f} game m max elevation")


def land_cover(source, raw, photo, photo_bounds, output):
    axis = np.linspace(-LIMIT, LIMIT, ORTHO_SIZE, endpoint=False) + LIMIT / ORTHO_SIZE
    x, z = np.meshgrid(axis, axis)
    east, north = survey_coordinates(x, z)
    merc_x, merc_y = Transformer.from_crs(2154, 3857, always_xy=True).transform(east, north)
    west, south, east_bound, north_bound = photo_bounds
    rgb = np.asarray(Image.open(photo).convert("RGB"), dtype=np.float32) / 255
    row = (north_bound - merc_y) * rgb.shape[0] / (north_bound - south) - .5
    col = (merc_x - west) * rgb.shape[1] / (east_bound - west) - .5
    if np.any((row < 0) | (row >= rgb.shape[0] - 1) | (col < 0) | (col >= rgb.shape[1] - 1)):
        raise ValueError("Orthophoto is too small for the registered survey")
    red, green, blue = (map_coordinates(rgb[:, :, i], [row, col], order=1) for i in range(3))
    lum = .213 * red + .715 * green + .072 * blue
    dem = sample_dem(source, raw, x, z)
    dz, dx = np.gradient(gaussian_filter(dem, 1.3), DISTANCE_SCALE * 2 * LIMIT / ORTHO_SIZE)
    slope = np.hypot(dx, dz)
    # Preserve reflectance classes and relative texture. Neutral bright alpine
    # snow, green turf and warm scree are less sensitive to cast shadows than RGB.
    # Suppress residual mosaic seams and narrow roads by suppressing isolated
    # observations before reducing resolution.
    light = np.clip((lum - .49) * 3.8, 0, 1)
    snow = light * np.clip(1 - 6 * (abs(red - blue) + abs(green - blue)), 0, 1)
    snow *= np.clip((dem - 2430) / 470, 0, 1)
    grass = np.clip((green - blue - .014) * 15, 0, 1) * np.clip(1.28 - .65 * slope, 0, 1)
    grass *= np.clip(.54 + 4.6 * (green - red), 0, 1) * (1 - snow)
    scree = np.clip((lum - .23) * 2.1, 0, 1) * (1 - grass) * (1 - snow)
    screened = median_filter(lum, size=3)
    # Local texture stays centred at 0.5, removing captured low-frequency
    # exposure differences without forcing the game light to match survey sun.
    local = np.clip(.5 + 2.08 * (screened - gaussian_filter(screened, 4.0)), 0, 1)
    masks = [gaussian_filter(median_filter(band, size=3), 1.22) for band in (grass, snow, scree)]
    pixels = np.rint(np.stack([*masks, local], axis=-1) * 255).astype(np.uint8)
    image = Image.fromarray(pixels)
    image.save(output, quality=84, alpha_quality=96, method=6, exact=True)
    image.resize((512, 512), Image.Resampling.BOX).save(
        output.with_name("alpine-cover-low.webp"), quality=81, alpha_quality=90, method=6, exact=True)


def headwall_detail(source, raw, output):
    """Resolve gullies before decimating the original IGN heights to the game mesh."""
    size = 1216
    step = 2*LIMIT/size
    axis = (np.arange(size)+.5)*step-LIMIT
    x, z = np.meshgrid(axis,axis)

    def smooth(a,b,value):
        t = np.clip((value-a)/(b-a),0,1)
        return t*t*(3-2*t)

    def relief(x,z):
        measured = sample_dem(source,raw,x,z)
        return pass_height(measured)

    # The south-facing pass uses the same registered shoulders as the
    # runtime height path in alpineSouthernRidges.
    y = relief(x,z)
    front = smooth(590,910,-z)*(1-smooth(1120,1450,-z))
    rear = smooth(1200,1560,-z)*(1-smooth(1790,1910,-z))
    u = .59*front*(relief(.78*x+743,z+435)+24)
    v = .83*rear*(relief(.71*x-418,z+554)+24)
    y += np.maximum(u,v)*smooth(-183,-23,x)*(1-smooth(470,689,x))*(1-smooth(2,55,y))
    # Slope residuals omit the broad tilt already present in the mesh.
    # Keep both wind-scoured ribs and the concave gullies that trap snow.
    fine = gaussian_filter(y,.43)
    bank = gaussian_filter(y,13/step)
    massif = gaussian_filter(y,37/step)
    dz, dx = np.gradient(fine,step)
    vz, vx = np.gradient(fine-.75*bank-.25*massif,step)
    curvature = .68*(bank-fine)+.24*(massif-fine)
    steep = np.hypot(dz,dx)
    packed = np.stack([.5+.47*np.tanh(1.84*vx),.5+.47*np.tanh(1.84*vz),
                       .5+.48*np.tanh(.32*curvature),np.clip(.87*steep,.06,1)],axis=-1)
    # Quantise each channel before lossless compression. Slope zero must
    # survive at byte 128. The caster samples this field with trilinear mips.
    bits = np.array([4.,4.,4.,8.])
    encoded = np.clip(np.rint(255*packed/bits)*bits,0,255)
    Image.fromarray(encoded.astype(np.uint8)).save(
        output,lossless=True,method=5,exact=True)


def write_assets(source, args):
    if source.crs.to_epsg() != 2154:
        raise ValueError("Expected Lambert-93")
    terrain = read_terrain(source)
    pack_heights(source, terrain, args.output / "alpine-galibier.elev.gz")
    headwall_detail(source,terrain,args.output / "alpine-headwall.webp")
    land_cover(source, terrain, args.orthophoto, map_bounds(args.orthophoto_request_url),
               args.output / "alpine-cover.webp")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("survey", type=Path, help="Georeferenced Lambert-93 GeoTIFF or little-endian WMS BIL")
    parser.add_argument("orthophoto", type=Path)
    parser.add_argument("orthophoto_request_url", type=Path, help="File containing original WMS request URL")
    parser.add_argument("--survey-request-url", type=Path, help="Required for a raw WMS BIL input")
    parser.add_argument("--output", type=Path, default=Path("assets/terrain"))
    args = parser.parse_args()
    if args.survey.suffix.lower() == ".bil":
        if not args.survey_request_url:
            parser.error("Raw WMS BIL requires --survey-request-url")
        params = parse_qs(urlparse(args.survey_request_url.read_text().strip()).query)
        width,height = int(params["WIDTH"][0]),int(params["HEIGHT"][0])
        values = np.fromfile(args.survey,dtype="<f4").reshape((height,width))
        transform = from_bounds(*map_bounds(args.survey_request_url),width,height)
        with MemoryFile() as memory:
            with memory.open(driver="GTiff",width=width,height=height,count=1,dtype="float32",
                             crs="EPSG:2154",transform=transform,nodata=-9999) as dataset:
                dataset.write(values,1)
                write_assets(dataset,args)
    else:
        with rasterio.open(args.survey) as dataset:
            write_assets(dataset,args)


if __name__ == "__main__":
    main()
