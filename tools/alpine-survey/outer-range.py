"""Resample the outer Galibier divide. Source, CRS and licence in alpine-survey-CREDITS.md."""
import argparse
from pathlib import Path
from hashlib import sha256
from base64 import b64encode

import numpy as np
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates

def ease(a, b, value):
    t = np.clip((value-a)/(b-a), 0, 1)
    return t*t*(3-2*t)

def pack(path, output):
    raw = path.read_bytes()
    if sha256(raw).hexdigest() != '2ec3f4e393a9ad41a4597e0607965712299fc633150dc3ffea177ee358ade16f':
        raise ValueError('Expected IGN LiDAR HD 60 km Galibier response')
    values = np.frombuffer(raw, '<f4').reshape(1024, 1024)
    missing = (values < 500) | (values > 5000) | ~np.isfinite(values)
    source = values[tuple(distance_transform_edt(missing, return_distances=False, return_indices=True))]
    # Preserve the inner survey's geographic origin and bearing. Compress
    # the long approach to the next catchment as the road leaves the pass.
    u = np.arange(-2688, 2689, 16)
    x, z = np.meshgrid(u, u)
    r = np.hypot(x, z)
    scale = 3.752484 + 2.85*ease(1140, 2210, r)
    c, s = np.cos(.624224), np.sin(.624224)
    east = 967353.45+scale*(x*c-z*s)
    north = 6444951.97+scale*(z*c+x*s)
    coords = [(6474950-north)*1024/60000-.5, (east-937350)*1024/60000-.5]
    if np.min(coords)<0 or np.max(coords)>1023:
        raise ValueError('Target outside Lambert 93 source')
    h = map_coordinates(source, coords, order=1, mode='nearest')
    # The only contacts with the inner grid are feathered in the engine.
    # Retain separate relief in the valley floor instead of clipping to zero.
    rise = (h-1750)*.249
    y = 46+np.maximum(0, rise)+19*np.exp(np.minimum(0, rise)/73)
    fine = y-gaussian_filter(y, 1.15)
    broad = y-gaussian_filter(y, 3.7)
    y += np.clip(.55*fine+.18*broad, -19, 21)
    # Two metres per byte at a 16 m pitch. Skip the central rectangle,
    # already covered by the original grade, and unused corner samples.
    active = (np.maximum(abs(x),abs(z))>=1168) & (r<3220)
    y = np.clip(np.rint(y*.5), 0, 255).astype('u1')
    packed = b64encode(y[active].tobytes()).decode()
    output.write_text('// IGN LiDAR HD. See alpine-survey-CREDITS.md and tools/alpine-survey/outer-range.py.\n'
        + f'export const outerGalibier = atob("{packed}");\n')
    print(output, len(packed), 'encoded bytes')

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('input', type=Path)
    parser.add_argument('--out', type=Path, default=Path('assets/terrain/alpine-range-data.mjs'))
    args = parser.parse_args()
    pack(args.input, args.out)
