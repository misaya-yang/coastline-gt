"""Editable Ligurian landforms for Ginestre. Source and rebuild in GINESTRE-SOURCES.md."""
from argparse import ArgumentParser
from base64 import b64encode
from gzip import decompress
from hashlib import sha256
from pathlib import Path
import sys

import bpy
from mathutils.bvhtree import BVHTree
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
TERRAIN = ROOT / 'assets' / 'terrain'
HGT_SHA = '4d5392dd3ee786c30c7fdf9f4a062a0a9b66ab3bc7f380bfb5b6380397ac218f'


def ease(a, b, x):
    t = np.clip((x-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def average(data, radius):
    """Five-tap low pass in each direction, using reflected survey margins."""
    for axis in (0, 1):
        margin = [(0, 0), (0, 0)]
        margin[axis] = (radius, radius)
        padded = np.pad(data, margin, mode='reflect')
        slices = np.arange(data.shape[axis])
        data = (6*data + sum(w*np.take(padded, slices+i, axis=axis)
            for i, w in ((0, 1), (radius//2, 4), (radius+radius//2, 4), (radius*2, 1))))/16
    return data


def bilinear(field, u, v):
    x = np.floor(u).astype(int)
    y = np.floor(v).astype(int)
    du, dv = u-x, v-y
    if x.min() < 0 or y.min() < 0 or x.max()+1 >= field.shape[1] or y.max()+1 >= field.shape[0]:
        raise ValueError('Out of survey bounds')
    return ((1-dv)*((1-du)*field[y, x]+du*field[y, x+1]) +
            dv*((1-du)*field[y+1, x]+du*field[y+1, x+1]))


def heights(source, east, north, lon=9.7235, lat=44.1498):
    latitudes = lat+north/111147
    longitudes = lon+east/(111323*np.cos(np.radians(lat)))
    return bilinear(source, (longitudes-9)*3600, (45-latitudes)*3600)


def spurs(source, x, z):
    # Keep the transform of the old WorldCover map. Retain the measured
    # stream heads and saddle of the next basin beyond the old east edge.
    u, v = x-730, z-120
    a = .22
    h = heights(source, 3.8*(np.cos(a)*u-np.sin(a)*v), 3.8*(np.sin(a)*u+np.cos(a)*v))
    margin = np.maximum(ease(800, 1710, x), ease(940, 1830, abs(z)))
    base = 28 + (.297+.185*margin)*np.maximum(0, h-55)
    # In the south the rotated real shoreline crosses the *inland* game
    # valley. Replace that sea plateau with a second measured divide, not
    # an extrapolation of the last flat row or a mirrored skyline.
    secondary = heights(source, 4.2*(x-423), -4.2*(z+1360), lon=9.753, lat=44.199)
    back = ease(912, 1230, -z)*(1-ease(670, 980, x))
    divide = 24+(.37+.07*ease(1280, 1840, -z))*np.maximum(0, secondary)
    base += back*np.maximum(0, divide-base)
    # Channel concavity at 24, 96 and 240 m. Width grows downslope.
    local = base-average(base, 2)
    basin = base-average(base, 8)
    large = base-average(base, 20)
    lift = np.clip(local*.71+basin*.47+large*.21, -19, 19)
    return base, base+lift


def inlet(source, x, z):
    # A second window faces the Foce. The weak seams drain NE to the inlet.
    # Pin the toe to the existing channel, leaving the strandline untouched.
    u, v = x+217, -z-522
    h = heights(source, 8.9*(.884*u+.468*v), 8.9*(.884*v-.468*u),
                lon=9.7223, lat=44.1251)
    base = h*.123
    dissected = base+.92*(base-average(base, 4))+.35*(base-average(base, 14))
    return base, dissected


def mesco(source, x, z):
    # Punta Mesco between Levanto and Monterosso. The exposed east
    # face looks across the inlet towards the upper road.
    h = heights(source, 7*(x+335), 7*(z-858), lon=9.625, lat=44.151)
    base = np.maximum(0, .172*h-6)
    # Recess short, narrow points while retaining the larger branching spur.
    return base, np.maximum(0, .63*base+.37*average(base, 4)+.23*(base-average(base, 8)))


def rock(section):
    """Sample the front of an actual cliff, keeping the weathered fracture relief."""
    obj = bpy.data.objects[section+' / unclamped cut']
    tree = BVHTree.FromPolygons([v.co for v in obj.data.vertices],
                                [f.vertices[:] for f in obj.data.polygons])
    z, x = np.mgrid[.14:.80:64j, -.365:.365:96j]
    h = np.full(x.shape, np.nan)
    for j, i in np.ndindex(h.shape):
        origin = (float(x[j, i]*obj.dimensions.x), -12, float(z[j, i]*obj.dimensions.z))
        p = tree.ray_cast(origin, (0, 1, 0), 24)[0]
        if p is not None:
            h[j, i] = -p.y
    valid = np.isfinite(h)
    if valid.mean() < .50:
        raise ValueError(f'cliff crop misses source: {section}')
    # Regress out cliff rotation, fill gaps behind ledges from adjacent rock
    # and retain a small band of the main fold at the edge of each block.
    fit = np.stack((x, z, np.ones_like(x)), axis=-1)
    h -= fit @ np.linalg.lstsq(fit[valid], h[valid], rcond=None)[0]
    while np.isnan(h).any():
        neighbors = average(np.nan_to_num(h), 2)
        weight = average(np.isfinite(h).astype(float), 2)
        heal = (~np.isfinite(h)) & (weight > 0)
        h[heal] = neighbors[heal]/weight[heal]
    residual = .45*h+.55*(h-average(h, 12))
    return residual / np.percentile(np.abs(residual), 96)


def editable_grid(name, x, z, base, sculpt):
    """Make true metre-scale Z-up meshes with a non-destructive relief key."""
    height, width = x.shape
    y = -z
    points = np.stack((x, y, base), axis=-1).reshape(-1, 3)
    corners = np.arange(x.size).reshape(x.shape)[:-1, :-1].ravel()
    quads = np.stack((corners, corners+width, corners+width+1, corners+1), axis=-1)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points.tolist(), [], quads.tolist())
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj['grid'] = [float(x.min()), float(z.min()), float(x[0, 1]-x[0, 0]), width, height]
    obj.shape_key_add(name='Measured')
    key = obj.shape_key_add(name='Drainage')
    points[:, 2] = sculpt.ravel()
    key.data.foreach_set('co', points.astype('f').ravel())
    key.value = 1
    mesh.update()
    return obj


def export(path):
    bpy.context.view_layer.update()
    graphs = bpy.context.evaluated_depsgraph_get()
    output = ['// Generated by tools/ginestre/topography.py. See GINESTRE-SOURCES.md.']
    for name in ('Serra', 'Foce', 'Mesco', 'Headland', 'Rib', 'Undercut'):
        obj = bpy.data.objects[name]
        x0, z0, step, w, h = obj['grid']
        w, h = int(w), int(h)
        mesh = obj.evaluated_get(graphs).data
        points = np.empty(3*len(mesh.vertices), dtype='f')
        mesh.vertices.foreach_get('co', points)
        data = points.reshape(h, w, 3)
        if not np.allclose(data[:, :, 0], x0+step*np.arange(w)) or not np.allclose(
                data[:, :, 1], -(z0+step*np.arange(h)[:, None])):
            raise ValueError('Edit heights only, preserve X/Y registration')
        q = data[:, :, 2].astype(float)
        if name in ('Serra', 'Foce', 'Mesco'):
            # One half-metre per count inland, one eighth on the coast.
            scale = .50 if name == 'Serra' else .125
            source = np.rint(q/scale)
            if source.min() < -64 or source.max() > 1023:
                raise ValueError(f'{name} outside range {source.min()}..{source.max()}')
            packed = np.maximum(0, source).astype('<u2').tobytes()
        else:
            scale = .016
            packed = np.clip(np.rint(q/scale), -127, 127).astype('i1').tobytes()
        token = b64encode(packed).decode()
        output.append(f'export const {name}=[{x0},{z0},{step},{w},{h},{scale},atob("{token}")];')
        print(name, w, h, q.min(), q.max(), len(packed))
    path.write_text('\n'.join(output)+'\n')


def build(source, blend):
    raw = source.read_bytes()
    if sha256(raw).hexdigest() != HGT_SHA:
        raise ValueError('Expected original Mapzen N44E009.hgt.gz')
    survey = np.frombuffer(decompress(raw), dtype='>i2').reshape(3601, 3601)
    bpy.ops.wm.open_mainfile(filepath=str(TERRAIN / 'scanned-outcrops/rebuild/coastal-cliff-sections.blend'),
                             load_ui=False, use_scripts=False)
    reliefs = [rock(s) for s in ('headland', 'rib', 'undercut')]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for name, func, x0, z0, step, w, h in (
        ('Serra', spurs, -216, -2160, 12, 229, 389),
        ('Foce', inlet, -420, -900, 3, 151, 149),
        ('Mesco', mesco, -648, 660, 4, 114, 115),
    ):
        x, z = np.meshgrid(x0+step*np.arange(w), z0+step*np.arange(h))
        base, sculpt = func(survey, x, z)
        editable_grid(name, x, z, base, sculpt)
    for name, relief in zip(('Headland', 'Rib', 'Undercut'), reliefs):
        x, z = np.meshgrid(np.arange(96)*.125, np.arange(64)*.125)
        grid = editable_grid(name, x, z, np.zeros_like(x), relief)
        grid.location.z = 360
        grid.location.x = {'Headland':-21, 'Rib':0, 'Undercut':21}[name]
    if blend:
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(blend.resolve()), compress=True)


if __name__ == '__main__':
    p = ArgumentParser()
    p.add_argument('--hgt', type=Path)
    p.add_argument('--blend', type=Path)
    p.add_argument('--out', type=Path, default=TERRAIN / 'ginestre-topography-data.mjs')
    args = p.parse_args(sys.argv[sys.argv.index('--')+1:])
    if args.hgt:
        build(args.hgt, args.blend)
    export(args.out)
