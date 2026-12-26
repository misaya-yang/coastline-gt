"""Claron contacts, in metres along strike, setback, and elevation above the road."""
from argparse import ArgumentParser
import gzip
import json
from math import floor
from pathlib import Path
from random import Random
import runpy
import sys

import bpy
from mathutils import Vector

PATH = Path(__file__).parent
shared = runpy.run_path(str(PATH / 'sculpt-chalk.py'))
terraces = shared['TERRACES']
mix, ease, grain, profile = (shared[k] for k in ('mix', 'ease', 'grain', 'profile'))
CLIFF = shared['CLIFF']

# (station, lateral distance to foot of the bed, absolute surviving cap).
# The two sides record different levels of the same section. The higher
# sandstone behind the water tower and the eroded rest at the salt flats
# are deliberately left open. No mirrored road extrusion.
SECTIONS = [
    ('Tower', (48, 160, 272, 384), (
        ((48, 41, 6), (78, 27, 11), (96, 32, 12), (131, 28, 14), (156, 34, 16),
         (169, 31, 18), (190, 43, 27), (211, 46, 34), (230, 34, 31), (244, 31, 31),
         (256, 38, 23), (287, 28, 38), (305, 33, 36), (330, 42, 39), (365, 32, 31), (384, 44, 22)),
        ((48, 43, 7), (103, 36, 9), (122, 44, 10), (144, 32, 16), (162, 36, 17),
         (180, 26, 15), (195, 35, 14), (221, 28, 23), (244, 29, 22), (256, 41, 16),
         (286, 42, 21), (306, 27, 25), (329, 30, 26), (346, 38, 18), (384, 31, 19)))),
    ('Ferry', (1660, 1772, 1884, 1996), (
        ((1660, 32, 79), (1704, 31, 88), (1734, 22, 88), (1755, 24, 83), (1786, 23, 93),
         (1800, 27, 93), (1825, 29, 94), (1846, 25, 91), (1866, 33, 94), (1891, 35, 88),
         (1916, 24, 102), (1935, 28, 101), (1946, 27, 96), (1979, 34, 89), (1996, 39, 88)),
        ((1660, 42, 77), (1688, 30, 89), (1718, 29, 99), (1741, 22, 99), (1751, 26, 96),
         (1764, 27, 99), (1774, 19, 106), (1784, 25, 99), (1790, 28, 94), (1807, 32, 87),
         (1811, 39, 102), (1820, 31, 103), (1834, 24, 104), (1844, 24, 103),
         (1855, 26, 96), (1863, 37, 87), (1890, 32, 95), (1906, 36, 92),
         (1917, 27, 104), (1928, 24, 103), (1944, 31, 102), (1974, 27, 100), (1996, 35, 94)))),
    ('Salt Pan', (6900, 7012, 7124, 7236), (
        ((6900, 35, 50), (6937, 24, 50), (6958, 20, 48), (6977, 31, 53), (7003, 30, 53),
         (7022, 22, 54), (7044, 27, 51), (7066, 35, 43), (7099, 29, 42), (7124, 26, 45),
         (7137, 21, 43), (7168, 34, 34), (7204, 24, 42), (7236, 29, 39)),
        ((6900, 38, 50), (6924, 29, 57), (6951, 28, 58), (6973, 24, 61), (6990, 30, 58),
         (7014, 24, 63), (7025, 29, 58), (7032, 23, 63), (7039, 22, 62), (7045, 24, 60), (7054, 31, 52),
         (7062, 32, 50), (7082, 38, 55), (7096, 25, 60), (7105, 34, 49), (7122, 42, 42), (7141, 28, 41),
         (7166, 26, 38), (7193, 41, 31), (7236, 35, 37)))),
]

# Elevations of resistant beds. Roofs dip a little through each valley.
# Clay between two resistant members weathers back much farther.
BEDS = [(6, .53), (11, -.82), (12.3, -.74), (13, .58), (15, .21), (17.8, -.39),
        (18.7, -.63), (19.5, .59), (23.1, .22), (25, -.38), (26.4, .66),
        (29.7, .87), (31.5, -.73), (32.1, .42), (34, -.25), (37, -.77),
        (39, .71), (42.3, .19), (43.2, -.17), (44, .72), (45, .5),
        (48, -.26), (49, -.79), (49.72, .56), (52.7, .47), (53.1, -.26),
        (55, -.83), (56, .83), (60, .63), (61, -.32), (63, .37),
        (72, -.14), (78, -.57), (79, .23), (81.1, -.69), (82, .57),
        (83.6, .36), (84.2, -.24), (85, .65), (88.8, .51), (89.7, -.46),
        (91.6, -.73), (92.2, .84), (96.9, .35), (97.6, -.56), (99.3, -.62),
        (100, .87), (105, .21), (106.5, -.24), (107, .57), (110, .17)]


def survey(s, side):
    i = 2 * floor(s / 2)
    a, b = datum[i], datum[i + 2]
    t = (s - i) / 2

    def surface(d):
        u = (side * d + 96) / 2
        k = floor(u)
        return .01 * mix(mix(a[1][k], a[1][k+1], u-k), mix(b[1][k], b[1][k+1], u-k), t)

    return surface, .01 * mix(a[0], b[0], t)


def joints(start, end, seed):
    """Non-periodic fissure planes. Their intersections feed the lower talus."""
    rng = Random(seed)
    pos = start + 14
    facets = []
    while pos < end - 9:
        facets.append((pos, rng.uniform(1.3, 4.6), rng.uniform(.33, 1), rng.uniform(-.31, .25)))
        pos += rng.uniform(10, 36)
    return facets


def scan_depth(s, h, formlines):
    """Sample actual exposed cliff relief in overlapping, tilted windows."""
    depth = 0.
    for x, width, strength, lean in formlines:
        extent = 16 + width * 1.91
        u = (s - x + lean * h + 3) / extent
        if abs(u) >= .49:
            continue
        z = (h + 3 * strength - 2.5 * lean * u) / extent
        z -= floor(z / .27) * .27
        z += .036
        ray = Vector((u if lean < 0 else -u, 1, z))
        hit = CLIFF.ray_cast(ray, Vector((0, -1, 0)), 1.6)[0]
        if hit is not None:
            rim = ease(.47, .22, abs(u)) * ease(.038, .093, z) * ease(.303, .224, z)
            depth += .75 * extent * (hit.y - .036) * rim
    return depth


def transect(s, side, district, planes, low):
    name, bounds, shapes = district
    origin = (bounds[0] + bounds[-1]) / 2
    ground, y = survey(s, side)
    u = s - origin
    axis = s + 61.8 * side
    anchor, cap = profile(shapes[side > 0], s)
    local = [p for p in planes if abs(s - p[0]) < 30]
    weather = ease(-.34, .38, grain(axis * .023, 4) + .44 * grain(axis * .093, 12))
    block = ease(-.23, .25, grain(axis * .035, y * .035))
    salt = name == 'Salt Pan'
    tower = name == 'Tower'
    # Fracture fronts and stepped planes, oriented independently of the
    # centreline. The fan grows wider downhill from the broken contact.
    bank = max(18., anchor + 6.3 * grain(.041 * axis, 6.0) + 1.7 * grain(.105 * axis, 9.0))
    near = (14.66 if side > 0 else 12.65) + grain(.17 * s, side)
    near += 3.8 * ease(-.32, .34, grain(.053 * s, side + 8.))
    # The tower and pump shed occupy graded benches. Keep those gaps
    # in the cliff itself, including on the coarser mesh.
    if tower and side < 0:
        near += 29 * ease(35, 11, abs(s-112))
    if tower and side > 0:
        near += 27 * ease(36, 15, abs(s-345)) + 8 * ease(47, 17, abs(s-158))
    bank = max(near+7.5, bank)
    base = (.28 + .18 * weather) * (anchor - near) - .47
    if tower:
        base *= .64 if side < 0 else .26
    if salt:
        base *= 1.12 if side > 0 else .62
    toe = max(ground(bank) + .88, ground(near) + base)
    height = max(.72, cap - y - toe + 1.75 * grain(axis * .069, 9) + .44 * grain(axis * .51))
    slope = .025 + .26 * weather + (.28 if tower and side > 0 else 0)
    # Looser beds migrate downslope. The two sides are offset by the true
    # dip; several slots cut the entire face and break the silhouette.
    erosion = max((q * ease(w * 2.8, w * .17, abs(s - a - height * k))
                   for a, w, q, k in local), default=0)
    height *= 1 - .73 * erosion
    # Open the upper benches at the two washes. A remnant of the old
    # sloping banks survives where the cliffs have been stripped back.
    if salt:
        if side < 0:
            height *= .34 + .31 * weather
        else:
            height *= 1 - .85 * ease(24, 4, abs(s-7059))
    if tower and side > 0:
        height *= .19 + .68 * ease(165, 260, s)
    # The cross fault at Ferry removed a broad wedge between the upper
    # buttresses. The remnant dips towards a second, wider slide below it.
    slump = 0.
    if name == 'Ferry' and side > 0:
        slump = max(ease(1779, 1796, s)*ease(1818, 1806, s),
                    ease(1842, 1864, s)*ease(1918, 1887, s))
        slope += .96 * slump + .26 * ease(1813, 1840, s)*ease(1868, 1845, s)
        height *= 1 - .86 * slump
    if salt and side > 0:
        slump = max(ease(7006, 7027, s)*ease(7035, 7028, s),
                    ease(7035, 7049, s)*ease(7084, 7063, s),
                    ease(7093, 7119, s)*ease(7142, 7123, s))
        slope += .62 * slump
        height *= 1 - .68 * slump
        toe += (1.69 * grain(s*.10, 6.) - 1.42 * slump)
    competent = ease(1.5, 5.3, height)
    # Secondary tension fractures break only the upper jointed unit.
    # Oblique throw makes the same intact joint visible at different
    # heights on the two walls. A narrow crown can detach as a block.
    def tension(level):
        strike = axis - .10 * level + .73 * grain(.083 * axis, level * .07)
        cut = abs(grain(.118 * strike, 12.4) + .084 * grain(.6 * strike, level * .27))
        return ease(.168, .024, cut) * (.49 + .45 * block)

    upper = ease(4, 14, height)
    height -= upper * 3.7 * tension(height)
    # Erosion follows the underside of the hard member, leaving a
    # broad dipping top and a short broken nose on the surviving block.
    if side > 0 and name == 'Ferry':
        lip = ease(1807, 1816, s)*ease(1854, 1842, s)
        rim = 101.8 + .21*(s-1823) - 2.36*ease(1831, 1833, s) + grain(s*.24, 2.4)
        height = mix(height, max(1., rim-y-toe), .94*lip)
    if side > 0 and salt:
        lip = ease(7029, 7034, s)*ease(7049, 7043, s)
        height = mix(height, max(1., 57.85-y-toe-.29*(s-7037)+grain(s*.35, 5.4)), .76*lip)
    cap = toe + height
    used = ease(bounds[0], bounds[0] + 26, s) * ease(bounds[-1], bounds[-1] - 27, s)
    if tower and side > 0:
        used *= .36 + .64 * ease(100, 218, s)
    points = []

    def add(d, h, face, water, grit, iron, coverage=1.):
        bed = mix(ground(d) - .82, h, used * coverage)
        iron = min(1., max(0., iron))
        pigment = (.293, .133, .060) if not salt else (.322, .169, .083)
        paint = [mix(a, b, iron) for a, b in zip(pigment, (.147, .054, .028))]
        sun = 1 - .19 * water + .19 * grain(axis * .155, h * .49) + .09 * grain(.46 * axis, h * .13)
        colours = [mix(a, b, face) * sun for a, b in zip((.319, .168, .081), paint)]
        points.append(((u, d, bed), colours, face, min(1., water), grit))

    steps = 8 if low else 15
    for k in range(steps + 1):
        t = k / steps
        d = mix(near, bank, t)
        lobe = cut = 0.
        for a, w, q, lean in local:
            dist = abs(s - a - (bank - d) * lean * 1.8 - 1.19 * grain(d * .15, a))
            slit = w + .48 * (bank - d)
            lobe = max(lobe, q * ease(1.24, .14, dist / slit))
            cut = max(cut, q * ease(.38, .01, dist / slit))
        variation = (2.03 * lobe - 2.56 * cut + 1.20 * grain(.19 * axis + d * .12, d * .15)
                     + .84 * grain(.37 * axis, d * .62))
        # Collapsed material spreads obliquely down the wash, so the
        # half-buried rock contact retreats into its own apron.
        sand = mix(ground(near), toe, t ** (1.31 - .38 * slump))
        sand += slump*(2.1 + 1.87*grain(.17*s + .16*d, .09*d))*ease(.02, .54, t)*ease(1, .67, t)
        sand += variation * ease(0, .35, t) * ease(1, .82, t)
        h = max(sand, mix(ground(d) + .53, toe, t ** 2.3))
        h = mix(ground(d)-.23, h, ease(.0, min(.54, 5.8/(bank-near)), t))
        add(d, h, .08 + .63 * block * t * t, cut * .47, .33 + .55 * lobe,
            weather, ease(.0, .18, t))

    steps = 11 if low else 23
    prior = bank
    for k in range(1, steps + 1):
        t = k / steps
        h = mix(toe, cap, t)
        split = max((q * ease(w * 1.5, w * .05,
                              abs(s - a - (h - toe) * lean + .6 * grain(h * .11, a)))
                     for a, w, q, lean in local), default=0)
        fissure = tension(h-toe)*upper
        split = max(split, .80*fissure)
        band = h + y + (.025 if side > 0 else -.013) * u + .67 * grain(.031 * axis, 8)
        soft = profile(BEDS, band)[0]
        intact = 1 - ease(-.31, .32, grain(.091 * axis + .017 * h, .021 * h + 12))
        thickness = (.29 + .47 * block + .37 * grain(.092 * axis, .081 * h)) * ease(0, 6, height)
        # Tall joint sets persist from the foot to the cap. Their sharp
        # faults cut obliquely across the weaker bedding, leaving flat faces.
        joint_axis = axis + .118 * h + .46 * grain(.15 * axis, .19 * h)
        edge = ease(-.10, -.051, grain(.112 * joint_axis, 9))
        joints = (2.13 * intact + 2.24 * grain(.077 * axis + .014 * h, h * .047)
                  + 1.47 * grain(.231 * joint_axis, h * .032) + 1.81 * edge
                  + .56 * grain(.5 * axis, .33 * h) - 1.42)
        retreat = height * slope * t + .81 * ease(.86, 1., t)
        retreat += (joints + 4.7 * split - soft * thickness - .82 * scan_depth(s, h - toe, local)
                    ) * ease(0, .14, t) * (.23 + .77 * ease(0, 5, height))
        # Bare sandstone lenses disappear into the lower gravel where
        # the member thins. A constant minimum lip made an artificial seam.
        retreat = mix(5.4*t, retreat, competent)
        d = max(bank-1.3, max(prior - .28, min(bank + retreat, prior + 1.01)))
        prior = d
        add(d, h, (.99 - .22 * weather - .11 * split)*competent, split * .91, .18 * weather,
            .33 + .29 * block - .53 * soft + .39 * grain(.12 * axis, .38 * h))

    steps = 4 if low else 7
    width = 16 - 12 * ease(29, 8, abs(s-6954)) if salt and side < 0 else 16
    for k in range(1, steps + 1):
        t = k / steps
        d = prior + width * t
        h = cap + 1.7 * grain(axis * .16, .09 * d) - .81 * t
        add(d, h, (.73 - .35 * t)*competent, erosion * .32, .31 + .43 * t, .27, ease(.94, .18, t))
    return points


def panel(index, side, district, planes, low):
    start, end = district[1][index:index+2]
    steps = 53 if low else 122
    arrays = [[], [], [], [], [], []]
    for i in range(steps + 1):
        s = mix(start, end, i / steps)
        row = transect(s, side, district, planes, low)
        for j, point in enumerate(row):
            for lane, value in zip(arrays, point):
                lane.append(value)
            if i and j:
                a = (i - 1) * len(row) + j - 1
                arrays[5].append((a, a + len(row), a + len(row) + 1, a + 1))
    return arrays


def bake(args, low, preview):
    tier = 'low' if low else 'high'
    forms = shared['clast_forms'](low)
    group = bpy.data.collections.new('Claron / ' + tier)
    bpy.context.scene.collection.children.link(group)
    packed = []
    for name, district in enumerate(SECTIONS):
        label, bounds, pair = district
        count = len(bounds) - 1
        for side in (-1, 1):
            origin = (bounds[0] + bounds[-1]) * .5
            planes = joints(bounds[0], bounds[-1], 347 + name * 997 + side * 163)
            banks, rubble = [], []
            for index in range(count):
                start = bounds[index]
                prefix = f'{label} / {start} / {side} / {tier}'
                def put(tag, shape):
                    data = terraces['make'](prefix + tag, shape, (112, 86), int(low), group, preview, 0)
                    obj = group.objects[data.name]
                    obj.location = (name * 382, 0, 0)
                    obj.scale.y = -side
                    if low:
                        obj.hide_set(True)
                    return data

                bed = put(' / bed', panel(index, side, district, planes, low))
                banks.append(bed)
                gravel = shared['scree'](index, side, bed, forms, low, sections=bounds, origin=origin,
                                         trace=pair[side > 0], joints=planes, datum=survey,
                                         live=(bounds[0]+13, bounds[-1]-17), gravel_count=13, burial=8.4)
                rubble.append(put(' / deposits', gravel))
            for index, mesh in enumerate(banks + rubble):
                neighbours = [p for i, p in enumerate(banks + rubble) if abs(index % count - i % count) < 2]
                packed.append(shared['pack_with_occlusion'](mesh, neighbours))
    output = args.out / f'benches-{tier}.bin.gz'
    output.write_bytes(gzip.compress(b'RTM1' + bytes([len(packed)]) + b''.join(packed), mtime=0))
    print(tier, output.stat().st_size, flush=True)


if __name__ == '__main__':
    parser = ArgumentParser()
    parser.add_argument('--out', type=Path, default=Path('assets/terrain/desert-survey/claron'))
    parser.add_argument('--blend', type=Path, required=True)
    parser.add_argument('--datum', type=Path, required=True)
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    datum = {k: (y, row) for k, y, row in json.loads(args.datum.read_text())}
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    bpy.context.scene['Datum'] = 'X along strike, Y outward, Z above road, metres. Sections are unrolled.'
    bpy.context.scene['Sources'] = 'USGS 3DEP and Poly Haven CC0, documented in desert-survey/CREDITS.md'
    preview = runpy.run_path(str(PATH / 'northern_beds.py'))['preview_material']()
    args.out.mkdir(parents=True, exist_ok=True)
    for tier in (False, True):
        bake(args, tier, preview)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(args.blend), compress=True)
