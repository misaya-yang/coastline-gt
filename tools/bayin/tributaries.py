"""Build the Bayanbulak watershed, tributary mesh and matching normal field.

Starts with the checked-in 4 m SRTM / Copernicus WorldDEM derivative. The
authoring mesh contains separate grade and weathering shape keys. Coordinates
on the Blender plane are X and -Z in game metres, with elevation along +Z.
Sources, licences and example commands are in assets/terrain/bayin/README.md.
"""
import argparse
import gzip
from pathlib import Path
import struct
import sys

import numpy as np

SIDE, STEP = 1021, 4
OUT = Path(__file__).resolve().parents[2]/'assets/terrain/bayin'
NAME = 'Bayanbulak | upper watershed'


def smooth(a, b, x):
    t = np.clip((x-a)/(b-a), 0., 1.)
    return t*t*(3.-2.*t)


def survey():
    raw = gzip.decompress((OUT/'tianshan-field.bin.gz').read_bytes())
    assert struct.unpack_from('<4sHh', raw) == (b'BYN1', SIDE, 2040)
    rows = np.frombuffer(raw, '<i2', SIDE**2, 8).reshape(SIDE, SIDE)
    return np.cumsum(rows, axis=1, dtype=np.float32)/8.


def regrade(h):
    """Keep the measured relief of the divides separately from the basin tilt."""
    from scipy.ndimage import gaussian_filter as blur

    # At 15.9:1 plan / 5.08:1 vertical compression even a moderate foothill
    # can hide the snowy ranges. The transfer at local wavelengths used to
    # be .26 against .95 at long wavelengths. This smoothed out every small
    # side valley but left its exaggerated, dome-shaped parent standing.
    # Reduce the bulk instead. Keep the local grade (including the fine
    # WorldDEM signal and the measured asymmetry of each drainage divide).
    head = blur(h, 2.1)
    bench = blur(h, 9.6)
    divide = blur(h, 33.)
    watershed = blur(h, 55.)
    # A broad glacial valley separates the meadows from the first exposed
    # high faces. Keep each valley's own lowest gradient as its base level.
    bank = smooth(35.,139.,watershed)
    lower = 24.+(.44+.45*bank)*(divide-24.)
    high = lower+.42*(bench-divide)+.32*(head-bench)+.33*(h-head)
    # Narrow ridges have a steeper upper lip and a long talus skirt.
    # Follow the convex side of the actual divide. A level field cannot
    # acquire a scarp and the foot approaches the original apron gradually.
    stress = (head-bench)+.22*(bench-divide)
    lip = smooth(.5,8.,stress)*smooth(.6,4.,h-blur(h,3.6))
    chute = smooth(1.,9.,-stress)*smooth(.3,4.,blur(h,3.6)-h)
    high += (2.5*lip-1.6*chute)*smooth(37.,86.,head)
    # The eastern watershed has an existing, independently authored fold.
    # Avoid cutting those already retreated slopes twice on the long route.
    east = np.zeros_like(h)
    patch = gzip.decompress((OUT/'east-wall.bin.gz').read_bytes())
    east[46:350, 530:882] = np.frombuffer(patch, 'i1').reshape(304, 352)
    retained = 1.-.87*smooth(5., 31., blur(abs(east), 5.2))
    return h + smooth(31., 58., head)*smooth(30., 47., h)*retained*(high-h)


def rills(h, pitch):
    """Route two scales of erosion along the local slope, across tile boundaries."""
    from scipy.ndimage import gaussian_filter as blur, map_coordinates

    z,x = np.indices(h.shape, dtype='f4')
    high = blur(h, 22./pitch)
    bank = blur(h, 6./pitch)
    dz,dx = np.gradient(bank, pitch)
    slope = np.hypot(dz,dx)
    grade = smooth(.06, .61, slope)
    hollow = smooth(-5., 7., high-bank)
    # Large and small tributaries have different contributing lengths.
    # Samples from upslope are traced through bends, so ribs bifurcate at
    # local divides and merge near the foot instead of forming parallel folds.
    source = (h-blur(h, 2.8/pitch))+.48*(bank-high)
    rng = np.random.default_rng(34051)
    fields = []
    for span,length in [(4.3, 53.), (1.74, 21.)]:
        scatter = blur(rng.standard_normal(h.shape, dtype=np.float32), span/pitch)
        scatter = scatter * (3.*span/pitch)
        signal = .27*np.tanh(source*.8)+.73*scatter
        step = min(6., 1.32*pitch)/np.maximum(.07, slope)/pitch
        receiver = [z + step*dz, x + step*dx]
        carry = signal.copy()
        for _ in range(round(length/min(6., 1.32*pitch))):
            carry = .16*signal + .84*map_coordinates(carry, receiver, order=1, mode='nearest')
        fields.append(carry)
    trunk, fork = fields
    bed = smooth(.13, .61, -.87*trunk-.38*fork)*(.53+.47*hollow)
    rib = np.tanh(2.15*trunk)+.50*np.tanh(2.6*fork)
    # Spurs retreat into their catchments. A short talus apron settles at
    # the first reduction in grade, on the downstream side of the break.
    cut = grade*bed
    load = cut.copy()
    deposit = np.zeros_like(h)
    for _ in range(7):
        load = .82*map_coordinates(load, receiver, order=1, mode='nearest')
        deposit += load
    weather = 2.55*grade*rib-4.2*cut+2.25*(1.-grade)*deposit
    return weather*smooth(34., 74., h)


def geology(h):
    grade = regrade(h)
    return grade, grade+rills(grade, STEP)


def author(bpy, h):
    grade, weathered = geology(h)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mesh = bpy.data.meshes.new(NAME)
    z,x = np.indices(h.shape, dtype='f4')
    xy = np.stack([(x-510)*STEP,(510-z)*STEP,h], axis=-1)
    a = np.arange(h.size, dtype=np.int32).reshape(h.shape)[:-1,:-1].ravel()
    faces = np.stack([a,a+SIDE,a+SIDE+1,a+1],axis=-1)
    mesh.vertices.add(h.size)
    mesh.vertices.foreach_set('co', xy.ravel())
    mesh.loops.add(faces.size)
    mesh.loops.foreach_set('vertex_index', faces.ravel())
    mesh.polygons.add(a.size)
    mesh.polygons.foreach_set('loop_start', np.arange(0,faces.size,4,dtype='i4'))
    mesh.polygons.foreach_set('use_smooth', np.ones(a.size,dtype=bool))
    mesh.update(calc_edges=True)
    obj = bpy.data.objects.new(NAME, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    obj['source'] = 'SRTM / Copernicus WorldDEM-30. See assets/terrain/bayin/README.md'
    obj['metres_per_grid_step'] = STEP
    basis = obj.shape_key_add(name='Survey', from_mix=False)
    for name, level in [('Valley shoulders',grade),('Rills and fans',weathered)]:
        key = obj.shape_key_add(name=name, from_mix=False)
        key.relative_key = basis
        xy[:,:,2] = level
        key.data.foreach_set('co',xy.ravel())
        key.value = 1.
        basis = key
    return obj


def surface(bpy, options, h):
    if options.input:
        bpy.ops.wm.open_mainfile(filepath=str(options.input.resolve()))
        obj = bpy.data.objects[NAME]
    else:
        obj = author(bpy, h)
    if options.blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(options.blend.resolve()),compress=True)
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    points = np.empty((SIDE,SIDE,3),dtype='f4')
    evaluated.data.vertices.foreach_get('co',points.ravel())
    axis = np.arange(-2040,2041,STEP)
    if not (np.isfinite(points).all() and np.all(points[:,:,0]==axis[None,:])
            and np.all(points[:,:,1]==-axis[:,None])):
        raise ValueError('Only height edits on the survey lattice can be packed')
    return points[:,:,2]


def native_relief(cache, fine):
    """Recover short surveyed gullies between 4 m samples on the slope atlas."""
    from scipy.ndimage import gaussian_filter as blur
    from bake import sample_hgt
    import json

    raw,sources = sample_hgt(cache, step=STEP//2)
    if sources != json.loads((OUT/'survey-sources.json').read_text())['sources']:
        raise ValueError('Tian Shan SRTM source hash mismatch')
    # Extract only changes under 11 metres. The broad slopes and road
    # grades were already authored on the assembled terrain mesh.
    toe = blur(fine, 3.4)
    grade = np.hypot(*np.gradient(toe, STEP/2.))
    mask = smooth(31.,81.,toe)*smooth(.038,.47,grade)
    detail = raw-blur(raw,2.6)
    return mask*(.47*detail+.27*(raw-blur(raw,.96)))


def pack(output, original, edited, cache=None):
    from scipy.ndimage import gaussian_filter as blur, zoom
    from PIL import Image

    # Keep the wetland datum even after manual sculpt edits. The shared road
    # and river blend remains at runtime, after interpolation on both tiers.
    shift = np.where(original<=30., 0., edited-original)
    shift = np.clip(shift,-63.5,63.5)
    delta = np.rint(shift*2.).astype('i1')
    output.mkdir(exist_ok=True,parents=True)
    payload = b'BYT2'+delta.tobytes()
    (output/'tributaries.bin.gz').write_bytes(gzip.compress(payload,mtime=0))

    # Derive fine normals from this mesh before half-metre quantization.
    # Upper ridges get narrower flow-aligned cuts below the triangle pitch.
    fine = zoom(original+shift,(2*SIDE-1)/SIDE,order=3)
    if cache:
        fine += native_relief(cache,fine)
    fine += .23*rills(fine, STEP/2)
    for stride,suffix in [(1,''),(4,'-lo')]:
        surface = blur(fine,.55*stride)[::stride,::stride]
        step = STEP*stride/2
        dz,dx = np.gradient(surface,step)
        norm = np.sqrt(1+dx*dx+dz*dz)
        convex = .67*(surface-blur(surface,6.5/step))+.33*(surface-blur(surface,20./step))
        curve = np.tanh(convex/(.87+.24*norm))
        relief = np.stack([-dx/norm,-dz/norm,curve],axis=-1)
        image = np.clip(np.rint(128.+127.*relief),1,255).astype('u1')
        Image.fromarray(image).save(output/f'tianshan-relief{suffix}.jpg',
                                    quality=86,subsampling=0,optimize=True)


if __name__ == '__main__':
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--output',type=Path,default=OUT)
    p.add_argument('--input',type=Path)
    p.add_argument('--blend',type=Path)
    p.add_argument('--site-packages',type=Path)
    p.add_argument('--srtm',type=Path)
    args = p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else None)
    if args.site_packages:
        sys.path.append(str(args.site_packages))
    base = survey()
    if 'bpy' in sys.modules or args.input or args.blend:
        import bpy
        terrain = surface(bpy,args,base)
    else:
        terrain = geology(base)[1]
    pack(args.output, base,terrain,args.srtm)
