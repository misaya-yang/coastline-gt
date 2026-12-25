"""Shape the vertical return at the first bend and bake local sky access.

Run on the two intermediate FSC1 files produced by bake_scarps.py. Both
export tiers retain the same coordinates at every shared chart sample.
"""
import sys
sys.dont_write_bytecode = True
import gzip
import math
import struct
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np

source, project = map(Path, sys.argv[sys.argv.index('--')+1:])
output = Path(__file__).resolve().parents[2]/'assets/terrain/mesa-survey'
if source.resolve() == output.resolve():
    raise ValueError('Keep the intermediate chart separate from the runtime export')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.name = 'Fruita | Wingate stone · eastern return'
scene.unit_settings.system = 'METRIC'
scene['Source'] = 'USGS and UGRC, UT_StatewideSouth_3_2020 (3DEP public domain). Art-directed jointing by Coastline GT.'
scene['Coordinates'] = 'Game X, -Z, Y in metres. Toggle the fracture key to inspect original support.'
rng = np.random.default_rng(24569)


def read(filename):
    raw = gzip.decompress((source/filename).read_bytes())
    tag, stride, n = struct.unpack_from('<4sHH', raw)
    assert tag == b'FSC1' and n == 2
    _, _, w, h = struct.unpack_from('<hhHH', raw, 8)
    pos = 16+w*h*3
    u, v, w, h = struct.unpack_from('<hhHH', raw, pos)
    depth = np.frombuffer(raw, '<i2', w*h, pos+8).reshape(h, w)
    curve = np.frombuffer(raw, 'u1', w*h, pos+8+w*h*2).reshape(h, w)
    return raw[:pos+8], stride, u, v, depth, curve


def ramp(a, b, x):
    t = np.clip((x-a)/(b-a), 0., 1.)
    return t*t*(3.-2.*t)


def divide(x, lo, hi):
    stops = x.min()-50.+np.cumsum(rng.uniform(lo, hi, 1900))
    k = np.searchsorted(stops, x)
    return x-stops[k-1], stops[k]-x, k


def noise(a, b, pitch, span):
    # Metric control lattice for cross-bedding and lateral shifts.
    ax, bx = a/pitch+200, b/span+200
    i, j = np.floor(ax).astype(int), np.floor(bx).astype(int)
    f, g = ramp(0, 1, ax-i), ramp(0, 1, bx-j)
    values = rng.uniform(-1., 1., (int(j.max()+2), int(i.max()+2)))
    return ((1.-f)*values[j, i]+f*values[j, i+1])*(1.-g)+((1.-f)*values[j+1, i]+f*values[j+1, i+1])*g


_, _, u0, v0, old, curve = read('fruita-scarps.bin.gz')
valid = old != -32768
rows, cols = np.nonzero(valid)
u = cols+float(u0)
v = rows+float(v0)
d = old[valid]/16.
y = v-.6*d
# Collapse the displacement at unsupported margins and retain the crest.
border = valid.astype(float)
for _ in range(5):
    padded = np.pad(border, 1)
    border = .2*(border+padded[:-2, 1:-1]+padded[2:, 1:-1]+padded[1:-1, 2:]+padded[1:-1, :-2])
extent = ramp(146., 238., u)*(1.-ramp(569., 619., u))*ramp(29., 56., y)
extent *= (1.-ramp(129., 163., y))*ramp(.68, .995, border[valid])
# Preserve the pressure joints of the measured face. Mechanical breaks are
# controlled in the plane of bedding, with separate faults through the beds.
large = noise(u, v, 33., 46.)
grain = noise(u, v, 4.8, 3.1)
dip = y+.168*d+.114*u+1.26*large+.37*grain
bottom, top, layer = divide(dip, 3.2, 17.1)
strength = rng.uniform(.14, 1.20, 1900)[layer]
shift = rng.uniform(-.45, .73, 1900)[layer]
width = rng.uniform(.62, 2.07, 1900)[layer]
outcrop = strength*(1.-ramp(.02, 1.1, bottom/(top+bottom)))
undercut = np.exp(-np.minimum(bottom, top)/width)
joint = u-.114*d+.085*y+1.9*large+.35*grain+.59*shift
left, right, column = divide(joint, 5.1, 21.5)
spacing = left+right
edge = np.minimum(left, right)
segment = noise(u+.032*v, v, 17.7, 24.)
# Planar stepped faces alternate with deep exposed recesses. Differences
# terminate at joints. A subset of pillars is fractured across the grain.
tip = rng.uniform(-.9, 1.59, 1900)[column]
angle = rng.uniform(-.123, .13, 1900)[column]
exposure = ramp(-.93, .56, segment+.32*large)
block = tip+(left-.5*spacing)*angle+.41*grain
split = 1.-ramp(.13, rng.uniform(.91, 2.53, 1900)[column], edge)
scar = split*(.67+1.86*exposure)*(.46+.53*strength)
step = (.97*outcrop+shift-1.54*undercut)*(.48+.92*exposure)
plate = (.72*block+.22*segment+.31)*(.84+.39*large)
# Short, tapered secondary seams and breaking of the top corners.
s, t, _ = divide(dip-.073*u+.51*grain, 2.3, 5.2)
shake = noise(u, v, 1.37, 1.12)
flake = .34*shake-.57*np.exp(-np.minimum(s, t)/.35)*ramp(.16, .74, strength)
# Fit each side of a fracture independently to its measured points.
# Softer beds retain their rounded profile. A broken face is planar up to
# the chipped rim instead of having an inflated shoulder on every joint.
_, facet = np.unique(column*1900+layer, return_inverse=True)
def sums(a):
    return np.bincount(facet, weights=a)
def centre(a):
    return a-(sums(a)/counts)[facet]
counts = np.bincount(facet)
du, dv, dd = map(centre, (u, v, d))
uu, vv, uv = sums(du*du)+.3, sums(dv*dv)+.3, sums(du*dv)
ud, vd = sums(du*dd), sums(dv*dd)
det = uu*vv-uv*uv
bu, bv = (vv*ud-uv*vd)/det, (uu*vd-uv*ud)/det
residual = dd-bu[facet]*du-bv[facet]*dv
support = ramp(8., 36., counts[facet])*(1.-ramp(1.45, 3.8, abs(residual)))
facet_weight = support*ramp(.12, .57, edge)*(.55+.34*exposure)
planar = np.clip(residual, -1.64, 1.64)*facet_weight
change = extent*(step+plate-scar+flake+planar)
depth = np.where(valid, old/16., 0.)
carved = depth.copy()
carved[valid] -= np.clip(change, -2.2, 3.7)
# Suture chart seams before triangulation. Never create an extra rejected
# panel in the game's 7 m discontinuity guard, in either sampling tier.
for stride in (2, 1):
    for _ in range(5):
        q = (slice(None, -stride), slice(None, -stride))
        a, b = (q[0], slice(stride, None)), (slice(stride, None), q[1])
        c = (slice(stride, None), slice(stride, None))
        def span(h):
            return np.maximum.reduce([h[i] for i in (q,a,b,c)])-np.minimum.reduce([h[i] for i in (q,a,b,c)])
        bad = valid[q] & valid[a] & valid[b] & valid[c] & (span(depth) <= 7*stride) & (span(carved) > 7*stride)
        if not np.any(bad):
            break
        for window in (q, a, b, c):
            carved[window][bad] = depth[window][bad]
# Build native Blender topology and the sculptable relative shape key.
lookup = np.full(valid.shape, -1, dtype=int)
lookup[valid] = np.arange(len(u))
usable = valid[:-1, :-1] & valid[:-1, 1:] & valid[1:, :-1] & valid[1:, 1:]
j, i = np.nonzero(usable)
faces = np.stack((lookup[j, i], lookup[j, i+1], lookup[j+1, i+1], lookup[j+1, i]), 1)
h = carved[valid][faces]
faces = faces[np.ptp(h, axis=1) <= 7.]
mesh = bpy.data.meshes.new('Wingate | registered tilted EPT grid')
mesh.from_pydata(np.column_stack((d, -u, y)).tolist(), [], faces.tolist())
mesh.update()
wall = bpy.data.objects.new('Eastern escarpment / bedding planes', mesh)
scene.collection.objects.link(wall)
mat = bpy.data.materials.new('Fruita | red sandstone working swatch')
mat.diffuse_color = (.32, .117, .061, 1.)
mesh.materials.append(mat)
wall.shape_key_add(name='Original EPT reconstruction')
key = wall.shape_key_add(name='Differential weathering and fractured shoulders')
offset = carved[valid]
coords = np.column_stack((offset, -u, v-.6*offset)).astype('f')
key.data.foreach_set('co', coords.ravel())
key.value = 1.
bpy.context.view_layer.objects.active = wall
wall.select_set(True)
bpy.context.view_layer.update()
deps = bpy.context.evaluated_depsgraph_get()
evaluated = wall.evaluated_get(deps).data
bvh = BVHTree.FromObject(wall, deps)
rays = []
for k in range(24):
    up = (k+.5)/24.
    a = 2.39996323*k
    r = math.sqrt(1.-up*up)
    rays.append(Vector((r*math.cos(a), r*math.sin(a), up)))
# Sky visibility in the bent hemisphere at each actual surface point.
# This field carries local occlusion only. Direct light remains dynamic.
sky = np.ones_like(u)
for k in np.flatnonzero(extent > .001):
    vertex = evaluated.vertices[int(k)]
    n = vertex.normal
    origin = vertex.co+n*.13
    incident = open_sky = 0.
    for ray in rays:
        a = n.dot(ray)
        if a <= 0.:
            continue
        incident += a
        hit = bvh.ray_cast(origin, ray, 19.)[3]
        open_sky += a*(1. if hit is None else min(1., .05*hit))
    sky[k] = open_sky/max(.01, incident)
attribute = mesh.attributes.new('Local sky access', 'FLOAT', 'POINT')
attribute.data.foreach_set('value', sky.astype('f'))
final = old.copy()
evaluated.vertices.foreach_get('co', coords.ravel())
final[valid] = np.rint(16.*coords[:, 0]).astype('<i2')
assert np.max(abs(coords[:, 2]+.6*coords[:, 0]-v)) < .001
convex = curve.copy()
relative = (curve[valid].astype(float)-128)/127.
recess = (.65*relative+.32*np.tanh(change)-1.14*(1.-sky)+.064)
convex[valid] = np.clip(np.rint(128+127*(relative+(recess-relative)*extent)), 0, 255).astype('u1')
print('Wingate | adjusted points', int((final != old).sum()), 'sky access P10/P50/P90', np.percentile(sky[extent > .5], (10, 50, 90)))
for suffix in ('', '-low'):
    name = 'fruita-scarps'+suffix+'.bin.gz'
    header, stride, _, _, _, _ = read(name)
    encoded = header+final[::stride, ::stride].tobytes()+convex[::stride, ::stride].tobytes()
    (output/name).write_bytes(gzip.compress(encoded, compresslevel=9, mtime=0))
bpy.ops.wm.save_as_mainfile(filepath=str(project), compress=True)
