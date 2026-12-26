"""Author the assembled Bayanbulak slopes and their linear normal map offline.

Use slope-reference.mjs to extract the current *unweathered* long-route mesh.
Blender's X/Y axes are game X/-Z in metres. Blender Z is elevation. The
intermediate drainage and slope fields contain no baked illumination.
"""
import argparse
import gzip
from pathlib import Path
import struct
import sys

import numpy as np

OUT = Path(__file__).resolve().parents[2] / 'assets/terrain/bayin'
NAME = 'Bayanbulak | road and watershed'
RADIUS = 2040


def smooth(a, b, x):
    f = np.clip((x-a)/(b-a), 0., 1.)
    return f*f*(3.-2.*f)


def reference(path):
    raw = path.read_bytes()
    magic, n = struct.unpack_from('<4sI', raw)
    if magic != b'BYG1' or len(raw) != 8+4*n*(1+2*n):
        raise ValueError('Invalid Bayanbulak grade')
    axis = np.frombuffer(raw, '<f4', n, 8)
    h, clearance = np.frombuffer(raw, '<f4', offset=8+4*n).reshape(2, n, n)
    if not (np.all(np.diff(axis) > 0.) and axis[0] == -RADIUS and axis[-1] == RADIUS):
        raise ValueError('Invalid grade extent')
    return axis, h, clearance


def resample(source, values, target, order=1):
    from scipy.ndimage import map_coordinates
    t = np.interp(target, source, np.arange(len(source))).astype('f4')
    return map_coordinates(values, np.meshgrid(t, t, indexing='ij'), order=order, mode='nearest')


def transport(h, pitch, slope):
    """Divide runoff among all descending faces and settle debris at breaks."""
    from scipy.ndimage import gaussian_filter as blur
    weights = []
    total = np.zeros_like(h)
    for dz, dx in ((1,0), (1,1), (0,1), (-1,1), (-1,0), (-1,-1), (0,-1), (1,-1)):
        grade = (h - np.roll(h, (-dz,-dx), (0,1))) / (pitch * (dx*dx+dz*dz)**.5)
        grad = np.maximum(grade, 0.)**3
        if dz:
            grad[-1 if dz > 0 else 0] = 0.
        if dx:
            grad[:, -1 if dx > 0 else 0] = 0.
        total += grad
        weights.append((dz, dx, grad))
    for _, _, w in weights:
        w /= np.maximum(1e-9, total)
    rain = .27 + .73*smooth(.035, .42, slope)
    water = rain.copy()
    mobile = smooth(.31, .85, slope) * smooth(-.7, 1.7, h-blur(h, 10./pitch))
    till = np.zeros_like(water)
    advect = smooth(.11, .53, slope) * .93
    for _ in range(23):
        slip = mobile * advect
        till += mobile - slip
        mobile = np.zeros_like(h)
        incoming = rain.copy()
        for dz, dx, w in weights:
            incoming += np.roll(.94*water*w, (dz,dx), (0,1))
            mobile += np.roll(slip*w, (dz,dx), (0,1))
        water = incoming
    return blur(water, .59), blur(till, 1.18)


def limestone(x, z, h):
    """Displacement only, two overlapping windows in the CC0 Aerial Rocks 02 scan."""
    from PIL import Image
    from scipy.ndimage import gaussian_filter as blur, map_coordinates
    source = Image.open(OUT.parent / 'regions/bayin-aerial-terrain.webp').getchannel('A')
    depth = np.asarray(source, dtype='f4') / 255.
    depth = blur(depth, 24, mode='wrap')
    depth = (depth - depth.mean()) / depth.std()
    # The crop changes on the scale of several full exposures. Both
    # projections have unit pitch and independent bedding directions.
    def layer(u, v):
        return map_coordinates(depth, [-v*(source.height/50), u*(source.width/50)],
                               order=1, mode='grid-wrap')
    share = .5+.38*np.tanh((h - blur(h, 15))*.23 + .63*np.sin(x*.034-z*.019))
    return share*layer(.83*x-.56*z, .56*x+.83*z) + (1.-share)*layer(.42*x+.91*z+3, .91*x-.42*z-18)


def sculpt(axis, h, d):
    from scipy.ndimage import gaussian_filter as blur
    sample = np.arange(-RADIUS, RADIUS+1, 4, dtype='f4')
    x, z = sample[None,:], sample[:,None]
    ground = resample(axis, h, sample)
    head = blur(ground, 1.05)
    dz, dx = np.gradient(head, 4.)
    grade = np.hypot(dx, dz)
    broken = limestone(x, z, head)
    # Weathering starts in the less resistant intervals. Convergence is
    # evaluated on this broken grade, not on the pre-road satellite DEM.
    rough = smooth(.047, .50, grade)
    exposed = smooth(.14, .58, grade)
    # Trace the upstream rock resistance backward in four-metre steps.
    # Convergent gradients build intersecting ribs instead of parallel
    # stripes. Keep some cross-slope shoulders where the grade falls.
    from scipy.ndimage import map_coordinates
    i, j = np.indices(head.shape, dtype='f4')
    step = 1.24/np.maximum(.088, grade)
    traced = broken.copy()
    for _ in range(6):
        traced = .24*broken+.76*map_coordinates(traced, [i+dz*step,j+dx*step], order=1, mode='nearest')
    spine = np.tanh(2.8*blur(traced,.78))
    drainage, load = transport(head + (.36+.79*rough)*spine, 4., grade)
    spring = smooth(5., 35., drainage)
    trunk = smooth(24., 106., drainage)
    convex = np.tanh((head - blur(head, 5.5))*.26)
    channel = spring*(.71-.26*convex) + .65*trunk
    chute = -4.33*channel*rough
    shoulder = (2.96*spine+1.46*np.tanh(broken))*(.17+.96*rough)*(.89-.33*spring)
    bedrock = 2.21*exposed*np.tanh((ground - blur(ground, 2.5))*.79)*(.74+.19*broken)
    deposit = 1.84*np.tanh(load*1.14)*(1.-.73*exposed)*(1.-.88*trunk)
    # Leave the active Kaidu river, pond grades and their banks alone. Keep
    # the floodplain bluffs lower and softer than the high headwaters.
    weight = smooth(24., 42., d)*smooth(23.5, 30., h)*(.59+.41*smooth(32., 76., h))
    weight *= smooth(0., 136., RADIUS-np.maximum(abs(axis[None,:]), abs(axis[:,None])))
    change = resample(sample, blur(chute+shoulder+bedrock+deposit, .61), axis)
    return h + weight*np.clip(change, -6.4, 4.35)


def author(bpy, axis, h, d):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    n = len(axis)
    xyz = np.stack((*np.meshgrid(axis, -axis), h), axis=-1)
    base = np.arange(h.size, dtype='i4').reshape(n, n)[:-1,:-1].ravel()
    # Match the game's diagonal, so a crest is visible as its exact
    # triangles when editing the shape key.
    faces = np.stack((base,base+n,base+1,base+1,base+n,base+n+1), axis=1)
    mesh = bpy.data.meshes.new(NAME)
    mesh.vertices.add(h.size)
    mesh.vertices.foreach_set('co', xyz.ravel())
    mesh.loops.add(faces.size)
    mesh.loops.foreach_set('vertex_index', faces.ravel())
    mesh.polygons.add(faces.size//3)
    mesh.polygons.foreach_set('loop_start', np.arange(0,faces.size,3,dtype='i4'))
    mesh.polygons.foreach_set('use_smooth', np.ones(faces.size//3,dtype=bool))
    mesh.update(calc_edges=True)
    obj = bpy.data.objects.new(NAME, mesh)
    bpy.context.collection.objects.link(obj)
    obj['source'] = 'SRTM / Copernicus WorldDEM, Aerial Rocks 02. See assets/terrain/bayin/README.md.'
    obj.shape_key_add(name='Assembled reference')
    edit = obj.shape_key_add(name='Dissected turf and talus')
    xyz[:,:,2] = sculpt(axis,h,d)
    edit.data.foreach_set('co', xyz.ravel())
    edit.value = 1.
    return obj


def edited_surface(bpy, args, axis, h, d):
    if args.input:
        bpy.ops.wm.open_mainfile(filepath=str(args.input.resolve()))
        obj = bpy.data.objects[NAME]
    else:
        obj = author(bpy, axis,h,d)
    if args.blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()), compress=True)
    obj = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    xyz = np.empty((*h.shape,3), dtype='f4')
    obj.data.vertices.foreach_get('co', xyz.ravel())
    if not (np.isfinite(xyz).all() and (xyz[:,:,0]==axis[None,:]).all() and (xyz[:,:,1]==-axis[:,None]).all()):
        raise ValueError('Only height edits are supported')
    return xyz[:,:,2]


def pack(dest, axis, h, d, final):
    from PIL import Image
    from scipy.ndimage import gaussian_filter as blur
    dest.mkdir(exist_ok=True, parents=True)
    delta = np.clip(np.rint(16.*(final-h)), -127, 127).astype('i1')
    delta[(h<=23.5)|(d<=24.)] = 0
    payload = struct.pack('<4sI', b'BYF1', len(axis)) + axis.tobytes() + delta.tobytes()
    (dest/'foothills.bin.gz').write_bytes(gzip.compress(payload,mtime=0))
    full = np.arange(-RADIUS,RADIUS+1,2,dtype='f4')
    field = resample(axis, h+delta.astype('f4')/16., full, order=3)
    # Add sub-grid rock relief in exposed slopes but preserve the surveyed
    # direction of large folds. No normal from the earlier coarse DEM.
    slope = np.hypot(*np.gradient(blur(field, 2.), 2.))
    weather = limestone(full[None,:], full[:,None], field)
    fine = field + (.135+.47*smooth(.048,.70,slope))*weather
    for step, suffix in [(1,''), (4,'-lo')]:
        y = blur(fine,.57*step)[::step,::step]
        pitch = 2.*step
        dz,dx = np.gradient(y,pitch)
        norm = np.sqrt(1.+dx*dx+dz*dz)
        local = y-blur(y,5.4/pitch)
        basin = y-blur(y,24./pitch)
        shelter = np.tanh((.94*local+.19*basin)/(.68+.16*norm))
        rgb = np.stack((-dx/norm,-dz/norm,shelter),axis=-1)
        rgb = np.clip(np.rint(128.+127.*rgb),1,255).astype('u1')
        Image.fromarray(rgb).save(dest/f'foothills{suffix}.jpg',quality=86,subsampling=0,optimize=True)


if __name__=='__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('grade',type=Path)
    p.add_argument('--output',type=Path,default=OUT)
    p.add_argument('--input',type=Path)
    p.add_argument('--blend',type=Path)
    p.add_argument('--site-packages',type=Path)
    args = p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else None)
    if args.site_packages:
        sys.path.append(str(args.site_packages))
    basis = reference(args.grade)
    if 'bpy' in sys.modules or args.input or args.blend:
        import bpy
        final = edited_surface(bpy,args,*basis)
    else:
        final = sculpt(*basis)
    pack(args.output,*basis,final)
