"""Remove the dominant illumination signals from the registered Fruita orthoimage."""

import gzip
import math
import struct

import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, maximum_filter, shift


LUMA = np.asarray((.2126, .7152, .0722), dtype=np.float32)
SUN_AZIMUTH = 174  # UTM grid north, estimated from photographed terrain shadows
SUN_ELEVATION = 50

# Hand-traced geometric masks in the registered atlas at quarter resolution.
# They cover the most conspicuous real paved roads and parking pads.
PAVED = [
    (5, [(430,0),(430,22),(435,41),(436,58),(434,84),(425,105),(417,118),(411,129),
         (413,147),(425,165),(435,183),(443,199),(446,220),(445,248),(443,274),
         (442,308),(444,335),(451,356),(465,378),(475,398),(483,426),(490,445),
         (502,460),(521,475),(539,493),(550,514),(556,537),(566,562),(575,583),
         (583,602),(592,625),(595,651),(601,672),(608,698),(621,715),(626,735),
         (620,752),(606,774),(593,800),(577,819),(560,840),(547,860),(543,883),
         (542,905),(544,925),(558,945),(579,960),(596,985),(609,1009),(617,1024)]),
    (4, [(412,34),(399,49),(386,66),(381,81),(375,102),(373,127),(376,144),
         (382,161),(392,178),(404,194),(416,212),(418,228),(416,245),(404,267),
         (403,287),(407,306),(408,326),(402,342),(396,361),(390,380)]),
    (4, [(0,501),(37,476),(60,449),(94,424),(124,403),(154,384),(181,368),
         (206,360),(240,356),(265,351),(282,355),(304,367),(329,378),(354,383),(387,380)]),
]
PADS = [(411,33,8,5), (420,122,7,5), (290,356,7,5), (305,369,7,6), (352,382,5,4)]


def remove_paving(image):
    canvas = Image.new('L', image.size)
    paint = ImageDraw.Draw(canvas)
    for width, points in PAVED:
        paint.line([(x*4, y*4) for x,y in points], fill=255, width=width*4, joint='curve')
    for x,y,w,h in PADS:
        paint.ellipse(((x-w)*4,(y-h)*4,(x+w)*4,(y+h)*4), fill=255)
    rgb, mask = np.asarray(image), np.asarray(canvas)
    replaced = cv2.inpaint(rgb, mask, 5, cv2.INPAINT_TELEA)
    return Image.fromarray(replaced), float(np.count_nonzero(mask)/mask.size)


def srgb_linear(srgb):
    return np.where(srgb <= .04045, srgb / 12.92, ((srgb + .055) / 1.055)**2.4)


def linear_srgb(linear):
    linear = np.clip(linear, 0, 1)
    return np.where(linear <= .0031308, 12.92 * linear, 1.055 * linear**(1/2.4) - .055)


def resized(values, size):
    return np.asarray(Image.fromarray(values).resize(size, Image.Resampling.BILINEAR))


def survey_light(path, size, world_x, world_z):
    data = gzip.decompress(path.read_bytes())
    if data[:4] != b'MSG1':
        raise ValueError(f'Invalid Fruita elevation grid {path}')
    _, _, step, width, height = struct.unpack_from('<fffII', data, 12)
    dem = np.frombuffer(data, dtype='<i2', offset=32, count=width*height).reshape(height,width)
    dem = np.cumsum(dem, axis=1, dtype='int32').astype('float32') * .125
    dem = gaussian_filter(dem, .70)
    az = math.radians(SUN_AZIMUTH)
    east, north = math.sin(az), math.cos(az)
    sx = world_x[0]*east + world_x[1]*north
    sz = world_z[0]*east + world_z[1]*north
    elev = math.radians(SUN_ELEVATION)
    rise = math.tan(elev)
    horizon = np.full(dem.shape,-1.,dtype='float32')
    for distance in np.geomspace(6, 850, 32):
        higher = shift(dem, (-sz*distance/step, -sx*distance/step), order=1, mode='nearest', prefilter=False)
        np.maximum(horizon, (higher - dem)/distance, out=horizon)
    dz, dx = np.gradient(dem, step)
    facing = np.clip((-dx*sx-dz*sz+rise)*math.cos(elev)/np.sqrt(1+dx*dx+dz*dz), 0, 1)
    occluded = np.clip((horizon-rise+.12)/.34,0,1)
    return resized(facing, size), resized(occluded, size)


def recover_diffuse(image, dem_path, world_x, world_z):
    image, filled = remove_paving(image)
    proxy_size = tuple(axis//4 for axis in image.size)
    srgb = np.asarray(image.resize(proxy_size, Image.Resampling.BOX),dtype=np.float32)/255
    luma = np.maximum(srgb_linear(srgb) @ LUMA, .002)
    y = np.log(luma)
    bright = gaussian_filter(maximum_filter(y, size=17), sigma=4)
    local = gaussian_filter(y, sigma=15)
    r,g,b = srgb.transpose(2,0,1)
    vegetation = np.clip((g-r+.012)/.045,0,1) * np.clip((g-b+.015)/.075,0,1)
    facing, terrain_shadow = survey_light(dem_path, proxy_size, world_x, world_z)
    low = np.clip((bright-y-.52)/.93,0,1)
    cool = np.clip((b/np.maximum(r,.035)-.53)/.35,0,1)
    photo_shadow = low * cool * np.clip((.22-luma)/.17,0,1)
    detected = np.maximum(terrain_shadow*low, photo_shadow*.84) * (1-.89*vegetation)
    # Divide out the smooth directional field, backed by the observed local
    # intensity. The shadow estimator also accounts for missing short ledges.
    incidence = np.clip(np.log(.78/(.21+.79*facing)), -.26, .80)
    elev_correction = incidence * (.63+.30*low) * (1-.70*vegetation)
    shadow_lift = np.clip(bright-y-.66,0,1.65) * detected
    residual = np.clip(local-y,-.25,.42) * .19 * (1-vegetation)
    gain = gaussian_filter(elev_correction + shadow_lift + residual, .69)
    shade = resized(gaussian_filter(detected,.70),image.size)
    scalar = resized(gain,image.size)
    original = np.asarray(image,dtype=np.float32)/255
    linear = srgb_linear(original)
    # Cool ambient colour in the deepest obscured areas is reduced separately
    # from scalar light, preserving warm deposited material and riparian green.
    for c, warmth in enumerate((.13,.035,-.14)):
        linear[...,c] *= np.exp(scalar + shade*warmth)
    linear /= np.maximum(1, linear.max(axis=2,keepdims=True))
    result = Image.fromarray(np.rint(linear_srgb(linear)*255).astype('uint8'))
    before = srgb_linear(srgb) @ LUMA
    after_proxy = srgb_linear(np.asarray(result.resize(proxy_size),dtype=np.float32)/255) @ LUMA
    evaluation = detected > .65
    return result, {
        'terrainViewSunAzimuth':SUN_AZIMUTH,
        'terrainViewSunElevation':SUN_ELEVATION,
        'pavingMaskFraction':filled,
        'confidentShadowFraction':float(evaluation.mean()),
        'confidenceShadowLumaBefore':float(np.median(before[evaluation])),
        'confidenceShadowLumaAfter':float(np.median(after_proxy[evaluation])),
    }


def downsample_linear(image):
    linear = srgb_linear(np.asarray(image,dtype=np.float32)/255)
    size = tuple(axis//2 for axis in image.size)
    picked = [np.asarray(Image.fromarray(linear[...,c]).resize(size,Image.Resampling.BOX)) for c in range(3)]
    return Image.fromarray(np.rint(linear_srgb(np.stack(picked,axis=-1))*255).astype('uint8'))
