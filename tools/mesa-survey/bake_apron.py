"""Fruita mudstone benches. The primary heights stay in the public-domain
DEM. The separate relief field contains the artistic erosion pass only."""
import argparse
import gzip
import struct
import subprocess
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter as blur, map_coordinates

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parents[1]/'assets/terrain/mesa-survey/fruita-apron.bin.gz'
WEST = (-946, -176, 960, 1184)
SOUTH = (-946, -720, 1568, 1430)


def ramp(a, b, v):
    t = np.clip((v-a)/(b-a), 0., 1.)
    return t*t*(3.-2.*t)


def measured_relief(scan, ground, bounds):
    X, Z, W, H = bounds
    # Interpolate residuals, never the absolute height of a point down a
    # steep slope. Isolated returns behind the visible cliff are rejected.
    x, z, y, kind = np.load(scan/'oriented.npy', mmap_mode='r').T
    ok = (kind == 2) & (x > X+1) & (x < X+W-2) & (z > Z+1) & (z < Z+H-2)
    x, z, y = x[ok]-X, z[ok]-Z, y[ok]-1646.
    err = y-map_coordinates(ground, [z, x], order=1)
    w = 1.-ramp(.32, 1.47, np.abs(err))
    index = np.rint(z).astype(int)*W+np.rint(x).astype(int)
    def smooth(v):
        return blur(np.bincount(index, weights=v, minlength=W*H).reshape(H, W), .51)
    print(scan.name, 'ground returns in crop', ok.sum())
    return (smooth(err*w)/(smooth(w)+.32)).astype('f')


def runoff(height, cmd):
    raw = subprocess.check_output(cmd+['trace'], input=height.astype('<f4').tobytes())
    return np.frombuffer(raw, dtype='<f4').reshape(height.shape)


def sculpt(bounds, scans, southern=False):
    X, Z, W, H = bounds
    cmd = ['node', str(HERE/'apron-support.mjs'), *map(str, bounds)]
    grid = np.frombuffer(subprocess.check_output(cmd), dtype='<f4').reshape(H, W, 3)
    dem, roadbed, setback = grid.transpose(2, 0, 1)
    z, x = np.mgrid[:H, :W].astype('f')
    margin = np.minimum.reduce((x, z, W-1-x, H-1-z))
    x += X
    z += Z
    original = dem+sum(measured_relief(scan, dem, bounds) for scan in scans)
    if southern:
        # The return is cut into the plateau. A rain path that follows the
        # old DEM there would climb the exposed bank on the way to the road.
        # Retain the short-scale texture of the rock at its new elevation.
        detail = original-blur(original, 1.9)
        moved = ramp(.25, 2., abs(roadbed-original))
        original += moved*(roadbed-original+.42*np.tanh(detail*1.46))
    hill = blur(original, 1.23)
    slope = np.hypot(*np.gradient(hill))
    # The lower apron, not the caprock or the engineered road prism.
    bank = ramp(.115, .39, slope)*(1-ramp(.77, 1.17, slope))
    bank *= ramp(33., 68., setback)*ramp(2., 42., margin)
    bank *= (1-ramp(.65, 4., abs(roadbed-hill)))*ramp(6., 18., hill)*(1-ramp(95., 148., hill))
    if southern:
        cliff = ramp(.67, 1.07, slope)*(1.-ramp(1.56, 2.68, slope))
        cliff *= ramp(38., 74., setback)*ramp(2., 42., margin)*ramp(18., 40., hill)
        bank = np.maximum(bank, cliff*.76)
        bank *= 1.-ramp(158., 213., hill)
        # Short-lived rivulets break the spoil along the man-made faces.
        # Colour/normal detail can reach closer to the road than relief.
        cut = ramp(.168, .52, slope)*(1.-ramp(1.72, 2.45, slope))
        cut *= ramp(2., 23., margin)*ramp(11.7, 23., setback)*(1.-ramp(43., 91., setback))
        cut *= ramp(5., 14., hill)
        bank = np.maximum(bank, cut*.88)
    rng = np.random.default_rng(4318 if southern else 2407)
    def grain(radius):
        a = blur(rng.standard_normal(hill.shape, dtype='f'), radius)
        return np.tanh(a/a.std())
    # Unevenly thick lenses at the mapped dip. Knee and free face are
    # asymmetric. The harder beds leave flat shelves above the gullies.
    resistance = grain(33)
    coarse, small, flake = grain(7.1), grain(2.41), grain(.79)
    dip = hill+.168*x+.114*z+2.3*resistance+.62*coarse+.24*small
    edges = -300.+np.cumsum(rng.uniform(4.5, 21., 120))
    i = np.searchsorted(edges, dip)
    up, down = edges[i]-dip, dip-edges[i-1]
    hard = rng.uniform(.21, 1., edges.size)[i]*(.75+.31*resistance+.26*coarse)
    step = hard*(1.36*np.exp(-down/4.1)-1.02*np.exp(-up/2.3))
    fins = (original-blur(original, 4.7))*.73+(hill-blur(hill, 12.))* .54
    mantle = bank*(np.clip(fins, -1.2, 1.35)+step+.24*coarse+.16*small+.083*flake)
    # Jointed harder units weather in short, flat-topped blocks instead of
    # acquiring the same elongated channels as the soft beds above them.
    strike = .56*x-.83*z
    breaks = np.cumsum(rng.uniform(2.5, 18.3, 700))-1800.
    offset = strike+.18*dip+1.4*coarse+.54*small
    b = np.searchsorted(breaks, offset)
    joint = np.minimum(breaks[b]-offset, offset-breaks[b-1])
    block = rng.uniform(-.76, .91, breaks.size)[b]*ramp(.43, 1.28, joint)
    fissure = 1.-ramp(.23, 1.57, joint)
    shelves = ramp(.05, .74, .61*hard+.28*coarse+.52*grain(15.3))
    mantle += bank*shelves*(block-.94*fissure+.67*step+.41*small+.29*flake)
    permeability = ramp(-.69, .67, .71*grain(23.2)+.37*coarse+.42*small)
    # Fans can bury entire ribs. Coarser sediment settles on the convex
    # shoulders beside active channels, leaving open, quiet patches below.
    fan = ramp(-.44, .77, .69*grain(41.2)-.31*resistance+.28*coarse+.29*small)
    mantle *= .53+.47*(1.-fan)
    mantle += bank*(.036+.063*shelves)*grain(.48)
    rills = np.zeros_like(hill)
    # Run the drainage again after the first incision. Low discharge
    # makes capillary channels. Larger basins cut broader V-shaped valleys.
    for radius, depth in ((1.42, 1.73), (.71, 1.34), (.46, .67)):
        area = runoff(blur(original+mantle-rills, radius), cmd)
        power = np.sqrt(np.maximum(0., area-7.))*slope
        major = blur(np.minimum(2.6, power/15.), 1.8)
        minor = blur(np.minimum(1.46, power/8.), .64)
        strength = (1.-.45*shelves)*(.43+.89*permeability)
        cut = depth*strength*bank*(.68*major+.73*minor)*(.93-.60*fan)
        rills += cut-.49*blur(cut, 4.3)*bank
    # Lateral diffusion of loose fines limits depth near sharp drop-offs.
    change = np.clip(mantle-blur(rills, .45), -4.75, 2.72)
    if southern:
        change *= .38+.62*ramp(17., 57., setback)
    height = original+change
    # Split the same sculpt into a mesh displacement and one-metre shading
    # normals. Curvature serves as a local indicator of exposed convex edges.
    height = blur(height, .35)
    nz, nx = np.gradient(height)
    m = np.sqrt(1.+nx*nx+nz*nz)
    lip = height-blur(height, 1.35)
    shape = .51*np.tanh(2.39*lip)+.21*np.tanh(.68*(height-blur(height, 5.1)))
    shape -= .18*ramp(.35, 1.77, rills)
    print('displacement, m', np.percentile(change[bank > .65], [0, 5, 50, 95, 100]).round(3))
    # Coverage is zero outside the footprint. One texel per world metre.
    packed = np.stack((-nx/m, -nz/m, shape), -1)
    rgb = np.clip(np.rint(128+127*packed), 1, 255).astype('u1')
    a = np.rint(bank*255).astype('u1')
    rgb[a == 0] = 128
    geom = np.rint(blur(change, .91)*24*ramp(21., 39., setback)).astype('i1')
    return np.dstack((geom.view('u1'), rgb, a))


def bake(args):
    west = sculpt(WEST, (args.right, args.left))
    south = sculpt(SOUTH, (args.south,), True)
    X, Z, W, H = SOUTH[0], SOUTH[1], SOUTH[2], WEST[1]+WEST[3]-SOUTH[1]
    grid = np.empty((H, W, 5), dtype='u1')
    grid[:] = (0, 128, 128, 128, 0)
    grid[:SOUTH[3]] = south
    # Blend over a broad strip in the valley, away from the cliff toes.
    offset = WEST[1]-Z
    overlap = grid[offset:, :WEST[2]]
    z, x = np.indices(west.shape[:2], dtype='f')
    weight = ramp(5., 94., z)*ramp(3., 86., WEST[2]-1-x)
    for k in range(5):
        dtype = 'i1' if k == 0 else 'u1'
        dst = overlap[..., k].view(dtype)
        dst[:] = np.rint(dst*(1.-weight)+west[..., k].view(dtype)*weight)
    a = grid[..., 4]
    body = struct.pack('<4shhHH', b'FAP1', X, Z, W, H)+grid[..., 0].tobytes()
    body += grid[..., 1:].tobytes()
    raw = gzip.compress(body, compresslevel=9, mtime=0)
    OUTPUT.write_bytes(raw)
    print('covered cells', (a > 0).sum(), 'bytes', len(raw))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for side in ('right', 'left', 'south'):
        parser.add_argument('--'+side, type=Path, required=True)
    bake(parser.parse_args())
