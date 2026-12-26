"""Author the assembled Bayanbulak slopes and their linear normal map offline.

Use slope-reference.mjs to extract the current *unweathered* route mesh.
For the inner valley use --classic on both scripts and the same source DEM.
Blender's X/Y axes are game X/-Z in metres. Blender Z is elevation. The
intermediate drainage and slope fields contain no baked illumination.
"""
import argparse
import gzip
from pathlib import Path
import struct
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from tributaries import native_relief, rills, survey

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


def valley_sides(axis, h, d, rock):
    """Trace talus ribs and dissect their toes before re-sampling the game grid."""
    from scipy.ndimage import gaussian_filter as blur, map_coordinates
    coords = np.arange(-RADIUS, RADIUS+1, 4, dtype='f4')
    base = resample(axis, rock, coords)
    # The long axes are the regional fall lines. Use a *broad* gradient
    # here, so adjacent ribs don't turn around each tiny stone in the scan.
    floor = blur(base, 4.8)
    dz, dx = np.gradient(floor, 4.)
    slope = np.hypot(dx, dz)
    i, j = np.indices(base.shape, dtype='f4')
    step = 1./np.maximum(.045, slope)
    up = [i+dz*step, j+dx*step]
    down = [i-dz*step, j-dx*step]
    convex = np.tanh((floor-blur(floor, 10.))*.16)
    # Distort two independent lengths of real fracture relief along bed
    # contacts. Bedding continues across neighbouring basins. It does not
    # repeat at a fixed interval along either the road or height contours.
    x, z = coords[None,:], coords[:,None]
    block = limestone(.229*x+.097*z+.57*floor, -.113*x+.247*z-.16*floor, floor)
    teeth = limestone(x+.72*floor, z-.31*floor, base)
    parent = blur(block+.43*teeth, 1.1)
    trunk = parent
    toes = parent
    for _ in range(14):
        trunk = .074*parent+.926*map_coordinates(trunk, up, order=1, mode='nearest')
        toes = .15*parent+.85*map_coordinates(toes, down, order=1, mode='nearest')
    crest = np.tanh(.86*parent+1.77*trunk+1.04*toes)
    roche = smooth(.06,.54,slope+.11*convex)
    wing = smooth(-.52,.76,crest)
    lip = np.tanh(.87*(base-blur(base, 2.8))+.61*teeth)
    # Tilt the resistant contacts through each face. The upland remnants
    # break into oblique ridges; the low valley retains open grazing flats.
    upland = smooth(28.,53.,floor)*smooth(.03,.39,slope+.14*convex)
    strike = np.tanh(.17*(base-blur(base,10.))+.65*block+1.31*trunk)
    ledge = smooth(-.58,.43,strike+.21*teeth)
    divide = (wing-.43)*(2.93+4.04*roche)+lip*(.40+1.54*roche)
    divide += upland*((ledge-.49)*4.65+1.07*lip)
    # An undulating, ice-scoured bench is dissected by the runoff from its
    # own face. Only the tributary and the toe receive the transported load.
    trial = blur(base+.85*divide, 1.)
    grade = np.hypot(*np.gradient(trial, 4.))
    flow, load = transport(trial, 4., grade)
    incision = smooth(3., 36., flow)*(.56+.44*smooth(.01,.37,grade))
    ravine = blur(incision, .86)*(1.53+3.24*roche+1.8*upland)
    # Small release scars cut transversely through the larger rock noses.
    # Avoid reinforcing already pointed summits on the compressed survey.
    score = np.tanh(1.7*teeth+1.6*(parent-blur(parent,2.4)))
    crags = (score-.84*blur(score,1.9))*(.38+2.22*upland)
    summit = smooth(.27,1.15,grade)*smooth(1.5,9.,base-blur(base,4.3))
    # Soft toes rise between the two bounding swales. Their lee edges fade
    # into the wet grass, rather than forming another continuous wall.
    apron = (1.-smooth(.21,.74,grade))*(1.-.84*incision)
    moraine = np.tanh(1.16*load)*apron*(1.2+1.9*wing)
    deposit = blur(divide-ravine+moraine, .68)+blur(crags,.51)-4.8*summit
    # The same broad positive lift on each divide swells the high ridges
    # into domes. Above the terraces keep the measured cross-section and
    # erode oblique joints into it, following the *local* downhill path.
    upper = smooth(29.,53.,floor)
    face = blur(base,1.53)
    vz,vx = np.gradient(face,4.)
    steepness = np.hypot(vx,vz)
    reach = 1.23/np.maximum(.09,steepness)
    source = [i+vz*reach, j+vx*reach]
    split = .68*(teeth-blur(teeth,1.6))+.32*(block-blur(block,2.8))
    seams = split
    for _ in range(7):
        seams = .17*split+.83*map_coordinates(seams,source,order=1,mode='nearest')
    # Restore the narrow cuts of the WorldDEM survey. Keep the river and
    # road blending zones on the reference grade.
    measured = survey()
    sharp = (measured-blur(measured,2.4))-.23*(measured-blur(measured,5.4))
    section = np.clip(2.13*seams+.078*sharp,-1.73,1.52)
    flutes = smooth(.10,.82,-section)*(.53+.47*incision)
    scar = smooth(.12,.55,steepness)
    teeth_height = (2.74*section-3.66*flutes)*scar
    upper_cut = (.14*crags+teeth_height-.29*ravine-.40*summit)
    # A narrow resistant rib survives only where a measured buttress
    # intersects a hard joint on a steep face. No uniform crest lift.
    buttress = smooth(.64,1.44,section)*smooth(.32,.82,steepness)
    upper_cut += 5.94*buttress*smooth(-.24,1.18,sharp)
    deposit += upper*(upper_cut-deposit)
    weight = smooth(24.,41.,d)*smooth(23.5,27.,h)
    weight *= smooth(0.,168.,RADIUS-np.maximum(abs(axis[None,:]),abs(axis[:,None])))
    cut = rock-h + weight*resample(coords,deposit,axis)
    # The valley contains several overlapping terrace edits. Where they
    # lift a low-lying piece of the original floodplain into a dome, expose
    # the resistant *uphill* rim and stretch its lower half out as turf.
    # The rim is a break in the cross section, not a periodic contour band.
    # Its direction changes slowly across the folded basin, then deflects
    # along each measured side valley. The same structure cuts the higher
    # terrace shoulders, with smaller scars on the grassier slopes.
    grade = resample(axis, h, coords)
    long = blur(grade, 7.8)
    mid = blur(grade, 2.4)
    mound = mid - long
    bound = np.maximum(.0,grade - blur(measured,4.2))
    # Offset the upper break down-dip. The full toes persist on the
    # sheltered side, while the exposed side is cut into a narrow face.
    dip = .61*dx-.79*dz + .026*block
    exposure = smooth(-.18,.19,dip)
    shoulder = smooth(-2.,4.,mound+.86*teeth+.51*block)
    back = smooth(-.14,.21,crest+.18*block)
    seam = smooth(.21,.62, .54*shoulder+.39*back+.33*exposure)
    bank = smooth(.016,.26,slope+.053*abs(mound))
    throat = smooth(2.,16.,flow)*smooth(-1.,3.3,long-mid)
    profile = bank*(3.6*(seam-.58)-3.9*throat+1.8*lip)
    profile *= smooth(1.3,11.,grade-23.5)*(1.-smooth(90.,143.,grade))
    reaches = smooth(24.,61.,d)*smooth(23.5,32.,h)
    cut += reaches*resample(coords,blur(profile,.59),axis)
    # Where the active floodplain opens into pasture, preserve the lower
    # bench. Spread the old peaks towards the valley in a broad fan. The
    # lee face retains a broken lip where two hard beds intersect. Do this
    # after the fine weathering so the scan cannot inflate the fans again.
    excess = smooth(.9,6.,bound)*(1.-smooth(31.,61.,grade))
    margin = smooth(2.5,7.,long-24.)*(1.-smooth(28.,61.,long))
    lip_mask = shoulder*back*(1.-exposure)
    terrace = blur(bound,8.3)*.38+bound*(.13+.35*lip_mask)+.47*lip
    bench = terrace-bound-.82*throat
    coast = np.minimum(1.,excess+.70*margin*smooth(.2,3.,bound))
    apron_shape = resample(coords,blur(bench,.49),axis)
    hold = reaches*resample(coords,coast,axis)
    cut = cut*(1.-hold)+apron_shape*hold
    # Saturate the signed 1/8 m edit smoothly. The driving envelope and
    # every wetland cell below 23.5 m retain the original datum.
    return h + 15.8*np.tanh(cut/15.8)


def soil_map(axis, final):
    """Estimate active wash and sorted scree on the *exported* surface."""
    from scipy.ndimage import gaussian_filter as blur
    coords = np.arange(-RADIUS, RADIUS+1, 4, dtype='f4')
    y = resample(axis, final, coords)
    head = blur(y,.77)
    grade = np.hypot(*np.gradient(head, 4.))
    flow, load = transport(head, 4., grade)
    broad = blur(y,5.7)
    hollows = smooth(-.55,2.8,broad-head)
    channel = smooth(2.1,24.,flow)
    wet = np.maximum(.81*channel, .53*blur(channel,2.4)+.40*hollows)
    wet *= 1.-.89*smooth(.19,.62,grade)
    slide = 1.-np.exp(-load*1.8)
    tongue = slide*(1.-.95*channel)*(1.-smooth(.46,1.14,grade))
    def quantize(field):
        values = resample(coords, blur(field,.84),axis)
        return np.rint(np.clip(values,0.,1.)*15).astype('u1')
    return (quantize(wet)<<4)|quantize(tongue)


def headwaters(axis, h, d, rock):
    """Trace the short alignment's hanging tributaries into a low terrace.

    Unlike the high pass, the inner route is cut into the foot of a
    substantial scarp. Trace stream heads along its local divide, settle
    a skirt of stone below each break of slope, and protect the oxbows.
    """
    from scipy.ndimage import gaussian_filter as blur, map_coordinates
    territory = np.arange(-RADIUS, RADIUS+1, 4, dtype='f4')
    bed = resample(axis, rock, territory)
    lo = blur(bed, 4.1)
    dz, dx = np.gradient(lo, 4.)
    slope = np.hypot(dz, dx)
    x, z = territory[None,:], territory[:,None]
    cuts = limestone(.19*x+.27*z+.52*bed, -.27*x+.19*z-.35*bed, bed)
    # Trace breaks along the slope rather than around each contour.
    i, j = np.indices(bed.shape, dtype='f4')
    scale = 1.1/np.maximum(.086, slope)
    up = [i+dz*scale, j+dx*scale]
    strata = blur(cuts, .89)
    ribs = strata
    for _ in range(10):
        ribs = .11*strata+.89*map_coordinates(ribs, up, order=1, mode='nearest')
    flow, till = transport(blur(bed,1.)+1.9*ribs, 4., slope)
    fork = smooth(4.,27.,flow) + .76*smooth(19.,90.,flow)
    side = np.tanh((blur(bed,1.3)-lo)*.33)
    cliff = smooth(.10,.38,slope+.06*side)
    head = (3.8*ribs+1.7*side-4.6*fork)*cliff
    toe = (1.-cliff)*np.tanh(till)*(3.1-2.8*smooth(.2,1.4,fork))
    # Relieve isolated high points left by the compact inner valley.
    # A harder spine survives on the lee side of each drainage divide.
    stress = bed-blur(bed, 1.56)
    release = np.clip(stress, -3.2, 6.5)*(.85-.31*np.tanh(ribs))
    delta = resample(territory, blur(head+toe,.66)-release, axis)
    high = smooth(23.5,36.,h)*smooth(33.,88.,d)
    high *= 1.-smooth(290.,495.,d)
    return rock+high*6.5*np.tanh(delta/6.5)


def couloirs(axis, h, d, rock):
    """Incise the upper pass above the drainage heads and meadow."""
    from scipy.ndimage import gaussian_filter as blur, map_coordinates
    scale = np.arange(-RADIUS, RADIUS+1, 4, dtype='f4')
    surface = resample(axis, rock, scale)
    floor = blur(surface, 3.5)
    dz, dx = np.gradient(floor,4.)
    slope = np.hypot(dx,dz)
    i,j = np.indices(floor.shape, dtype='f4')
    x,z = scale[None,:],scale[:,None]
    # Follow resistant bedding up the face of each glacial trough, with
    # corners split obliquely by fractures measured in the limestone scan.
    joint = limestone(.261*x+.155*z+.47*floor, .13*x-.25*z+.06*floor, floor)
    master = survey()
    short = master-blur(master,1.82)
    medium = blur(master,1.32)-blur(master,4.7)
    vein = np.tanh(.051*medium+.09*short+.55*joint)
    axis_step = 1.25/np.maximum(.09,slope)
    stream = [i+dz*axis_step, j+dx*axis_step]
    strike = vein
    for k in range(10):
        strike = .10*vein+.90*map_coordinates(strike,stream,order=1,mode='nearest')
    exposure = smooth(.07,.47,slope+.06*joint)
    flow,load = transport(blur(surface,.92)+3.1*strike,4.,slope)
    concave = np.tanh((floor-blur(surface,1.4))*.36)
    head = smooth(.08,.51,-strike-.24*vein)*(.72+.28*concave)
    gully = (6.8*smooth(3.,24.,flow)+3.1*smooth(11.,73.,flow))*exposure
    # Retreat the uphill edge of the dip slope. The frontal cliff
    # cuts back to successive resistant beds instead of raising the
    # centre of every steep ridge.
    dip = .31*x-.14*z-.86*floor
    block = limestone(.34*dip+.06*z-.05*x,.20*z+.13*x+.07*floor,floor)
    joint_break = np.tanh((block-.83*blur(block,2.23))*2.75)
    ridge = 3.15*joint_break+1.65*joint-3.3-4.25*smooth(.11,.69,-vein)
    edge = np.clip(.24*short+.082*medium,-5.2,4.)
    till = smooth(.04,.97,load)*(1.-exposure)*3.2
    crest = np.maximum(.0,surface-blur(surface,4.0))
    sharp = 4.6*np.tanh(3.5*(strike-blur(strike,1.77)))
    shift = blur((ridge-3.7*head+edge+sharp)*exposure-.74*gully+till,.51)-.44*crest
    # The less dissected southwest spur retains its full bedding thickness.
    # Follow the divide across the southern drainage area, including both
    # flanks of the saddle. Blend before quantization so the lip stays whole.
    southwest = (smooth(169.,552.,-x)*(1.-smooth(912.,1283.,-x))*
                 smooth(836.,1085.,-z+.14*floor))
    spine = 7.8*np.tanh(2.5*strike)+2.4*np.tanh(1.57*joint)
    broader = blur((spine-7.8*head+edge)*exposure-gully+till,.45)-.19*crest
    shift += southwest*(broader-shift)
    change = resample(scale,shift,axis)
    weight = smooth(34.,58.,d)*smooth(31.,65.,h)
    # The exposed rock teeth in the low inner basin already have fitted
    # footings. Stop the highland dissection above the fan and those ledges.
    weight *= smooth(656.,862.,np.hypot(axis[None,:],axis[:,None]))
    weight *= smooth(0.,88.,RADIUS-np.maximum(abs(axis[None,:]),abs(axis[:,None])))
    residual = rock-h
    return rock+weight*(15.62*np.tanh((residual+change)/15.62)-residual)


def surface(axis, h, d, rock, classic):
    final = valley_sides(axis, h, d, rock)
    if classic:
        return headwaters(axis, h, d, final)
    return couloirs(axis, h, d, final)


def author(bpy, axis, h, d, classic):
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
    rock = sculpt(axis,h,d)
    xyz[:,:,2] = rock
    edit.data.foreach_set('co', xyz.ravel())
    edit.value = 1.
    apron = obj.shape_key_add(name='Glacial ribs and alluvial fans')
    apron.relative_key = edit
    xyz[:,:,2] = valley_sides(axis,h,d,rock)
    apron.data.foreach_set('co', xyz.ravel())
    apron.value = 1.
    if classic:
        inner = obj.shape_key_add(name='Hanging tributaries and scree aprons')
        inner.relative_key = apron
        xyz[:,:,2] = headwaters(axis,h,d,xyz[:,:,2])
        inner.data.foreach_set('co', xyz.ravel())
        inner.value = 1.
    else:
        relief = obj.shape_key_add(name='Upper pass gullies and rock divides')
        relief.relative_key = apron
        xyz[:,:,2] = couloirs(axis,h,d,xyz[:,:,2])
        relief.data.foreach_set('co', xyz.ravel())
        relief.value = 1.
    return obj


def edited_surface(bpy, args, axis, h, d):
    if args.input:
        bpy.ops.wm.open_mainfile(filepath=str(args.input.resolve()))
        obj = bpy.data.objects[NAME]
    else:
        obj = author(bpy, axis,h,d,args.classic)
    if args.blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()), compress=True)
    obj = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    xyz = np.empty((*h.shape,3), dtype='f4')
    obj.data.vertices.foreach_get('co', xyz.ravel())
    if not (np.isfinite(xyz).all() and (xyz[:,:,0]==axis[None,:]).all() and (xyz[:,:,1]==-axis[:,None]).all()):
        raise ValueError('Only height edits are supported')
    return xyz[:,:,2]


def pack(dest, axis, h, d, final, cache=None, classic=False):
    name = 'headwaters' if classic else 'foothills'
    from PIL import Image
    from scipy.ndimage import gaussian_filter as blur
    dest.mkdir(exist_ok=True, parents=True)
    delta = np.clip(np.rint(8.*(final-h)), -127, 127).astype('i1')
    delta[(h<=23.5)|(d<=24.)] = 0
    quantized = h+delta.astype('f4')/8.
    soil = soil_map(axis, quantized)
    payload = struct.pack('<4sI', b'BYF2', len(axis)) + axis.tobytes() + delta.tobytes() + soil.tobytes()
    (dest/f'{name}.bin.gz').write_bytes(gzip.compress(payload,mtime=0))
    full = np.arange(-RADIUS,RADIUS+1,2,dtype='f4')
    field = resample(axis, quantized, full, order=3)
    # The outer gameplay lattice widens from 4.5 m to 29 m. Its bicubic
    # interpolation alone turns the side valleys into unbroken surfaces.
    # Recover the sub-grid portion of the same WorldDEM survey, removing
    # the component already represented by the edited mesh. This relief
    # is in world coordinates, including the steep walls of the cirques.
    coarse = np.arange(-RADIUS,RADIUS+1,4,dtype='f4')
    observed = survey()
    observed = resample(coarse,observed,full,order=3)
    registered = resample(axis,resample(full,observed,axis),full,order=3)
    broken = observed-registered
    broad = blur(observed,4.6)
    basin = smooth(32.,93.,field)
    gap = smooth(4.7,20.,np.interp(full,axis,np.gradient(axis))).astype('f4')
    sparse = np.maximum(gap[None,:],gap[:,None])
    field += basin*((.21+.21*sparse)*broken+.16*(observed-broad))
    if cache:
        field += native_relief(cache,field)
    # Add sub-grid rock relief in exposed slopes but preserve the surveyed
    # direction of large folds. No normal from the earlier coarse DEM.
    slope = np.hypot(*np.gradient(blur(field, 2.), 2.))
    weather = limestone(full[None,:], full[:,None], field)
    # Sub-grid runoff continues on the 2 m surface map. The high-pass
    # removes broad displacement already carried by the crest vertices.
    fine_cut = rills(field,2.)
    grade_cut = (fine_cut-blur(fine_cut,4.1))*smooth(.062,.45,slope)
    fine = field + (.090+.62*smooth(.048,.70,slope))*weather + .62*grade_cut
    if not classic:
        # Recover sub-grid fracture relief along the exposed face.
        strike = limestone(.64*full[None,:]+.24*full[:,None]-.39*field,
                           -.27*full[None,:]+.59*full[:,None]+.08*field,field)
        angled = (1.89*strike+.80*weather+.44*grade_cut)
        erosion = angled-blur(angled,3.9)
        high = smooth(656.,862.,np.hypot(full[None,:],full[:,None]))
        fine += high*smooth(31.,67.,field)*smooth(.14,.72,slope)*erosion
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
        Image.fromarray(rgb).save(dest/f'{name}{suffix}.jpg',quality=86,subsampling=0,optimize=True)


if __name__=='__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('grade',type=Path)
    p.add_argument('--output',type=Path,default=OUT)
    p.add_argument('--input',type=Path)
    p.add_argument('--blend',type=Path)
    p.add_argument('--site-packages',type=Path)
    p.add_argument('--srtm',type=Path)
    p.add_argument('--classic',action='store_true')
    args = p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else None)
    if args.site_packages:
        sys.path.append(str(args.site_packages))
    basis = reference(args.grade)
    if 'bpy' in sys.modules or args.input or args.blend:
        import bpy
        final = edited_surface(bpy,args,*basis)
    else:
        final = surface(*basis, sculpt(*basis), args.classic)
    pack(args.output,*basis,final,args.srtm,args.classic)
