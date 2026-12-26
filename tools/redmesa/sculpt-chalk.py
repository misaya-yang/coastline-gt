"""Blender source for Chalk Narrows. Run from the Coastline GT root."""

from argparse import ArgumentParser
import gzip
import json
from math import sin, cos, floor
from pathlib import Path
import runpy
import sys

import bpy
from mathutils import Vector, Quaternion
from mathutils.bvhtree import BVHTree
from random import Random
from struct import unpack_from
import bmesh

SOURCE = Path.cwd() / "tools/redmesa"
TERRACES = runpy.run_path(str(SOURCE / "river-terraces.py"))
SECTIONS = (5265.0, 5366.0, 5466.0, 5566.0, 5666.0)
CENTRE = 5465.5
DATUM = json.loads(gzip.decompress(Path(__file__).with_name("chalk-datum.json.gz").read_bytes()))
CLIFF = runpy.run_path(str(SOURCE / "salt_return.py"))["source_cliff"]()
# Beds are defined by along-strike distances, position of the lower cliff break
# across the slope and absolute elevation of the rim. They cross the 8% road.
WINGATE = (
    (5265, 41, 90),
    (5301, 34, 103),
    (5313, 26, 110),
    (5332, 25, 109),
    (5350, 35, 102),
    (5361, 31, 111),
    (5380, 24, 116),
    (5388, 22, 116),
    (5410, 34, 108),
    (5421, 29, 112),
    (5440, 23, 119),
    (5453, 24, 119),
    (5467, 30, 109),
    (5482, 23, 114),
    (5493, 25, 115),
    (5511, 32, 118),
    (5535, 28, 128),
    (5555, 24, 135),
    (5574, 27, 136),
    (5595, 36, 124),
    (5615, 32, 124),
    (5633, 26, 128),
    (5651, 29, 127),
    (5666, 35, 121),
)
MARL = (
    (5265, 35, 91),
    (5308, 25, 96),
    (5329, 27, 100),
    (5355, 31, 102),
    (5374, 34, 101),
    (5394, 30, 105),
    (5404, 26, 108),
    (5426, 22, 106),
    (5442, 25, 103),
    (5464, 29, 104),
    (5476, 23, 106),
    (5486, 27, 109),
    (5514, 34, 119),
    (5531, 27, 120),
    (5552, 23, 119),
    (5570, 30, 116),
    (5596, 24, 118),
    (5610, 24, 119),
    (5635, 26, 121),
    (5666, 30, 122),
)
# Fissures, gorges and wider fans of debris issuing from the same heads.
CLEAVAGE = (
    (5309, 2.8, 0.36, -0.13),
    (5321, 1.4, 0.41, 0.06),
    (5339, 5.1, 0.67, -0.17),
    (5368, 1.45, 0.33, 0.13),
    (5382, 1.8, 0.34, 0.14),
    (5399, 5.4, 0.69, 0.21),
    (5410, 2.8, 0.40, -0.40),
    (5423, 1.3, 0.26, -0.14),
    (5432, 2.5, 0.51, 0.16),
    (5447, 1.4, 0.37, -0.19),
    (5465, 5.4, 0.85, -0.21),
    (5485, 2.85, 0.51, 0.09),
    (5491, 1.45, 0.27, 0.06),
    (5508, 5.32, 0.64, -0.26),
    (5524, 3.6, 0.53, 0.22),
    (5532, 1.74, 0.28, -0.13),
    (5548, 3.7, 0.47, 0.15),
    (5574, 2.35, 0.54, -0.17),
    (5589, 4.85, 0.71, 0.09),
    (5627, 4.36, 0.64, 0.13),
    (5638, 2.68, 0.39, -0.07),
)
# Offsets of competent and weak bands from their parent rock, metres.
CONTACTS = (
    (80, 0),
    (85, -0.1),
    (89, 0.58),
    (89.7, -0.3),
    (94.0, -0.41),
    (94.6, 0.51),
    (97, 0.1),
    (101.8, 0.0),
    (102.4, 0.95),
    (103.2, 0.85),
    (103.7, -0.73),
    (104.4, -0.62),
    (105.1, -0.37),
    (108, -0.3),
    (110.8, 0.1),
    (112, 0.54),
    (113.0, 0.67),
    (113.4, -0.39),
    (117, -0.31),
    (119.0, -0.12),
    (122.0, 0.61),
    (124.0, 1.14),
    (124.6, -0.4),
    (134.0, 0),
)


def mix(a, b, t):
    return a + (b - a) * t


def ease(a, b, n):
    x = min(1.0, max(0.0, (n - a) / (b - a)))
    return x * x * (3 - 2 * x)


def profile(rows, s):
    for left, right in zip(rows, rows[1:]):
        if s <= right[0]:
            t = max(0.0, (s - left[0]) / (right[0] - left[0]))
            return tuple(mix(a, b, t) for a, b in zip(left[1:], right[1:]))
    return rows[-1][1:]


def grain(x, y=0.0):
    i, j = floor(x), floor(y)
    x, y = ease(0, 1, x - i), ease(0, 1, y - j)

    def f(a, b):
        return (sin(32.743 * a + 19.51 * b + 0.314) * 20867.395) % 1 - 0.5

    return mix(mix(f(i, j), f(i + 1, j), x), mix(f(i, j + 1), f(i + 1, j + 1), x), y)


def survey(s, side):
    rows = DATUM["rows"]
    k = (s - rows[0][0]) / DATUM["step"]
    i = floor(k)
    a, b = rows[i], rows[i + 1]

    def floor_y(d):
        u = (DATUM["extent"] + side * d) * 0.5
        j = floor(u)
        return 0.01 * mix(mix(a[2][j], a[2][j + 1], u - j), mix(b[2][j], b[2][j + 1], u - j), k - i)

    return floor_y, 0.01 * mix(a[1], b[1], k - i)


def rock_scan(s, h):
    # Frontal rather than overhead projection into the CC0 cliff geometry.
    # Different windows over the 20.23 m scan supply flutes on successive beds.
    patch = floor((s - 5265) / 26.7)
    u = (s - 5265) / 26.7 - patch
    x = (u - 0.5) * (0.84 if patch % 2 else -0.84)
    v = (
        0.144
        + 0.037 * sin(0.24 * h - 0.9 * patch)
        + 0.08 * sin(0.113 * h + 0.32 * patch)
        + 0.12 * grain(h * 0.12, s * 0.09)
    )
    cast = CLIFF.ray_cast(Vector((x, 1, v)), Vector((0, -1, 0)), 1.5)[0]
    if cast is None:
        return 0.0
    return (cast.y - 0.056) * ease(0.44, 0.29, abs(x)) * ease(0.02, 0.09, v) * ease(0.33, 0.27, v)


def fall_line(s, bank):
    joints = [(p, w, a, k) for p, w, a, k in CLEAVAGE if abs(s - p) < 26]

    def incision(h):
        worst = 0.0
        for station, w, amount, slope in joints:
            axis = station + h * slope + 0.74 * grain(0.28 * h, 0.63 * station)
            depth = ease(1.4, 0.02, abs(s - axis) / (w * (1 if s > axis else 0.65)))
            worst = max(worst, depth * amount)
        return worst

    def fan(t):
        tongue, gully = 0.0, 0.0
        for station, w, amount, slope in joints:
            axis = station + 2.6 * slope * (bank - 15) * (1 - t) + 2.1 * grain(station, t * 2.9)
            q = abs(s - axis) / (w + 0.52 * (1 - t) * (bank - 15))
            tongue = max(tongue, ease(1.29, 0.0, q) * amount)
            gully = max(gully, ease(0.55, 0.0, q) * amount)
        return tongue, gully

    return incision, fan


def transect(s, side, low):
    cut = side < 0
    u = s if cut else s - 15
    field = WINGATE if cut else MARL
    ground, y = survey(s, side)
    reach = ease(5265, 5297, s) * ease(5666, 5631, s)
    bank, rim = profile(field, s)
    trench, fan = fall_line(u, bank)
    cleft = trench(4)
    fracture = 4.2 * grain(u * 0.071, 104) + 2.13 * grain(u * 0.162, 8)
    # Different depths of stripping expose the lower member on the two
    # faces of the pass. Below each ruined buttress the face steps forward.
    cutback = 0.0
    for centre, half_width, depth in (
        (5321, 14.0, 3.61),
        (5363, 15.0, 4.72),
        (5396, 12.0, 6.18),
        (5429, 15.0, 5.15),
        (5457, 14.0, 5.67),
        (5487, 15.0, 6.9),
        (5527, 17.0, 5.27),
        (5553, 16.0, 6.1),
        (5618, 18.0, 5.23),
    ):
        cutback = max(cutback, depth * ease(half_width, 0.31 * half_width, abs(centre - u)))
    worn = (
        max(
            ease(5301, 5315, s) * ease(5373, 5340, s),
            ease(5388, 5397, s) * ease(5441, 5435, s),
            ease(5451, 5465, s) * ease(5516, 5496, s),
            ease(5519, 5527, s) * ease(5568, 5553, s),
            ease(5580, 5599, s) * ease(5631, 5610, s),
        )
        if not cut
        else 0.0
    )
    bank = max(17.5, bank + fracture + 3.5 * cleft - cutback)
    # Truncated, sloping siltstone on the inside of the pass. The resistant
    # underlayer is exposed where the overlying marl is washed out.
    lip = 17.7 + 3.90 * grain(s * 0.041, 0.57) + 1.16 * grain(s * 0.22, 8.0) + 5.62 * cleft
    bank = mix(bank, max(15.48, lip), worn)
    toe = ground(bank) + max(0.68, 1.60 + 0.96 * grain(u * 0.103) - 0.51 * cleft - 0.47 * worn)
    rise = max(2.3, rim - y - toe + 4.1 * grain(u * 0.051, 45) + 1.42 * grain(u * 0.28))
    slump = ease(-0.31, 0.4, grain(u * 0.034, 8) + 0.31 * grain(u * 0.083, 57))
    rise *= 1 - 0.42 * trench(8.2)
    rise *= 1.0 - 0.19 * slump
    if not cut:
        rise = min(13.4, rise * (0.64 + 0.29 * worn))
        # The upper marl step is absent on the uphill side of the dry gully.
        cutout = ease(5439, 5468, s) * ease(5502, 5483, s)
        rise *= 1.0 - 0.26 * cutout
    fluted = (
        max(
            ease(5346, 5374, s) * ease(5392, 5386, s),
            ease(5468, 5483, s) * ease(5517, 5498, s),
            ease(5537, 5549, s) * ease(5594, 5571, s),
        )
        if cut
        else 0.0
    )
    rise += fluted * (2.85 + 3.74 * grain(u * 0.132))
    points = []

    def add(d, h, stone, channel, rubble, iron, fade=1.0):
        solid = reach * fade
        base = ground(d)
        altitude = mix(base - 0.73, h, solid)
        pigment = (0.247, 0.119, 0.066) if cut else (0.203, 0.103, 0.056)
        soil = (0.247, 0.125, 0.060) if cut else (0.220, 0.113, 0.061)
        metal = (0.16, 0.071, 0.045) if cut else (0.151, 0.075, 0.047)
        oxide = [mix(a, b, iron) for a, b in zip(pigment, metal)]
        light = 1.0 - 0.27 * channel + 0.22 * grain(s * 0.21, h * 0.62) + 0.14 * grain(s * 0.091, h * 0.13)
        tint = [mix(a, b, stone) * light for a, b in zip(soil, oxide)]
        points.append(((s - CENTRE, d, altitude), tint, stone, min(1.0, channel), rubble))

    # Colluvial fans turn into rills at their crown. The outer row is always
    # buried and the shoulder beyond it retains the original grade and soil.
    near = 11.41 + grain(s * 0.117, 6) * 1.20
    n = (10 if low else 19) if cut else (9 if low else 16)
    for j in range(n + 1):
        t = j / n
        d = mix(near, bank, t)
        fan_mask, runoff = fan(t)
        lift = toe - ground(bank)
        fill = lift * ease(0, 0.97, t)
        relief = (
            1.44 * grain(0.21 * s + 0.066 * d, d * 0.16)
            + 0.72 * grain(0.53 * s, d * 0.51)
            + 2.43 * fan_mask
            - 1.81 * runoff
            + 0.58 * grain(s * 0.82, d * 0.79)
        )
        h = (
            ground(d)
            + fill
            + max(0.22, 0.29 + relief * (1.21 - 0.67 * worn)) * ease(0.06, 0.56, t) * ease(1.0, 0.71, t)
        )
        # Ribs and rills of the weak red member emerge near the foot.
        rib = ease(0.50, 0.05, abs(grain(u * 0.17 + d * 0.077, d * 0.10) + 0.33 * grain(s * 0.51, d * 0.09)))
        h += (0.15 + 0.83 * rib) * ease(0.22, 0.83, t) * ease(1.05, 0.66, t) * (1.0 - 0.53 * worn)
        gravel = ease(-0.15, 0.65, t + 0.59 * fan_mask - 0.63 * runoff + 0.53 * grain(0.283 * s, 0.28 * d))
        bed = 0.19 + 0.38 * grain(s * 0.041, t * 3.1)
        stone = ease(0.41, 0.97, t) * (0.54 + bed) + 0.55 * rib * ease(0.15, 0.70, t)
        stone = min(0.88, stone * (1.0 - 0.7 * fan_mask))
        add(d, h, stone, runoff, gravel * (1.0 - stone), 0.18, 0.0 if not j else ease(0, 0.165, t))
    m = (16 if low else 31) if cut else (14 if low else 28)
    prev = bank
    crown = toe + rise
    tilt = grain(u * 0.043, 5) * 0.35 + 0.11 + 0.44 * slump
    for j in range(1, m + 1):
        t = j / m
        h = toe + rise * t
        joint = trench(h - toe)
        band = y + h - 0.036 * (s - 5420) + 1.71 * grain(0.028 * u, 8.0) + 0.28 * grain(0.14 * u, h * 0.22)
        lens = profile(CONTACTS, band)[0]
        recess = joint * (6.07 if cut else 4.25)
        # The cumulative cut varies with the erosion resistance of one
        # member. Sloping marl is exposed where the sandstone pinches out.
        run = (2.94 + rise * tilt) * (1.0 - 0.76 * fluted) if cut else 2.83 + (0.62 + slump) * rise
        # Large blocks split on upright joints. Bottom ledges support
        # recesses while tilted fallen remnants expose new vertical faces.
        retreat = run * t + 1.59 * ease(0.86, 1.0, t) + 0.98 * ease(0.01, 0.28, t)
        # Break the leading weak-bed scarp obliquely across the landslip.
        step = 0.44 + 0.29 * grain(s * 0.045, 7.0) + 0.081 * grain(0.118 * s, t * 0.36)
        shaly = ease(0.04, 0.34, t) * 0.82 + ease(step - 0.09, step + 0.03, t) * 2.24
        shaly += 0.29 * rise * t + 4.87 * ease(0.76, 0.98, t)
        retreat = mix(retreat, shaly, worn)
        retreat += 2.74 * grain(u * 0.033, 0.058 * h) * ease(0, 0.73, t)
        block = grain(u * 0.129 + 0.019 * h, 0.036 * h)
        vertical = 2.17 * ease(0.061, 0.145, block) + 1.66 * ease(-0.38, -0.25, block)
        vertical += 0.69 * grain(0.28 * u + 0.042 * h, 0.143 * h) - 1.63
        flutes = 1.38 * grain(u * 0.29, h * 0.053) + 0.73 * grain(u * 0.63, h * 0.26)
        sample = rock_scan(s, h + y)
        weather = (
            (0.87 + 0.46 * worn) * lens * (0.67 + grain(u * 0.059, h * 0.047))
            + 1.29 * flutes
            - 12.53 * sample
            + vertical
            + recess * (0.81 + 0.47 * fluted)
            + 0.54 * grain(u * 0.81, h * 0.68)
        )
        # Recessed pockets below the upper sandstone are sampled from
        # full front-view 20.23 m scan windows and fade into weaker bands.
        survey_depth = 0.0
        for focus, pitch, level, reverse in (
            (5327, 1.23, 90.0, 1),
            (5378, 0.94, 97.0, -1),
            (5396, 1.26, 90.0, 1),
            (5433, 1.18, 101.0, -1),
            (5468, 1.25, 96.0, 1),
            (5489, 1.44, 104.0, -1),
            (5539, 1.22, 103.0, 1),
            (5554, 1.71, 116.0, -1),
            (5605, 0.95, 110.0, 1),
        ):
            if abs(s - focus) > 10.1 * pitch:
                continue
            local_x = (s - focus) * reverse / (20.23 * pitch)
            local_y = (y + h - level) / (20.23 * pitch)
            if 0.02 < local_y < 0.33:
                hit = CLIFF.ray_cast(Vector((local_x, 1.0, local_y)), Vector((0, -1, 0)), 1.5)[0]
                if hit is not None:
                    weight = (
                        ease(0.47, 0.35, abs(local_x)) * ease(0.02, 0.07, local_y) * ease(0.33, 0.28, local_y)
                    )
                    survey_depth += weight * (hit.y - 0.052) * 20.23 * pitch
        weather = weather * (1.0 - 0.39 * worn) - 0.61 * survey_depth
        d = bank + retreat + weather * ease(0, 0.21, t) * ease(1.20, 0.81, t)
        # Limit sudden steps between adjacent contours of a single face.
        d = max(14.1, max(prev - 0.91, min(d, prev + 1.69)))
        prev = d
        iron = ease(
            -0.4, 0.48, 0.62 * grain(s * 0.19, h * 0.045) + 0.34 * grain(s * 0.09, h * 0.28) + 0.31 * joint
        )
        stone = (0.99 - 0.13 * joint) * (0.88 + 0.12 * ease(0, 0.08, t)) * (1.0 - 0.16 * ease(0.91, 1.0, t))
        add(d, h, stone, joint, (1.0 - stone) * 0.65, iron)
    # Taper back into the survey in the lee of each exposure.
    n = 5 if low else 8
    for j in range(1, n + 1):
        t = j / n
        d = prev + mix(1.7, 21, t * t) + 6 * t
        h = crown + 1.51 * grain(u * 0.16, t * 2) * ease(0, 0.4, t) + 2.2 * t
        add(d, h, 0.64 - 0.53 * t, cleft * 0.26, 0.18 + 0.52 * t, 0.23, 1 - ease(0.19, 0.96, t))
    return points


def section(index, side, low):
    start, end = SECTIONS[index : index + 2]
    n = (90 if low else 169) if side < 0 else (69 if low else 157)
    arrays = [[], [], [], [], [], []]
    for i in range(n + 1):
        s = mix(start, end, i / n)
        row = transect(s, side, low)
        for j, values in enumerate(row):
            for lane, value in zip(arrays, values):
                lane.append(value)
            if i and j:
                a = (i - 1) * len(row) + j - 1
                arrays[5].append((a, a + len(row), a + len(row) + 1, a + 1))
    return arrays


def clast_forms(low):
    """Simplify each closed stone once, retaining its measured aspect ratio."""
    forms = []
    for name in ("rocks-01-a", "rocks-01-b", "rocks-01-c", "rocks-01-d", "boulder-02", "boulder-05"):
        path = Path.cwd() / f"assets/terrain/mesa-outcrops/{name}-far.geo.gz"
        raw = gzip.decompress(path.read_bytes())
        magic, n, ni, width, extent = unpack_from("<4sIIIf", raw)
        assert magic == b"MSO1" and width == 2
        coords = []
        for i in range(n):
            x, y, z = unpack_from("<hhh", raw, 20 + 13 * i)
            coords.append((x * extent / 32767, -z * extent / 32767, y * extent / 32767))
        index = unpack_from(f"<{ni}H", raw, 20 + 13 * n)
        faces = [index[i : i + 3] for i in range(0, ni, 3)]
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(coords, [], faces)
        edit = bmesh.new()
        edit.from_mesh(mesh)
        bmesh.ops.remove_doubles(edit, verts=list(edit.verts), dist=0.0002)
        edit.to_mesh(mesh)
        edit.free()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        reduce = obj.modifiers.new("Far silhouette", "DECIMATE")
        reduce.ratio = (49 if low else (198 if name.startswith("boulder") else 87)) / len(mesh.polygons)
        reduce.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=reduce.name)
        mesh.validate()
        mesh.update()
        mesh.calc_loop_triangles()
        points = [v.co.copy() for v in mesh.vertices]
        faces = [tuple(f.vertices) for f in mesh.loop_triangles]
        forms.append((points, faces, max(p.z for p in points)))
        bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.meshes.remove(mesh)
    return forms


def scree(index, side, shape, forms, low, *, sections=SECTIONS, origin=CENTRE,
          joints=CLEAVAGE, trace=None, datum=survey, live=(5292, 5639), gravel_count=31, burial=4.25):
    """Sample the actual triangulated slope before locating a toe deposit."""
    shape.calc_loop_triangles()
    surface = BVHTree.FromPolygons(
        [v.co[:] for v in shape.vertices],
        [tuple(t.vertices) for t in shape.loop_triangles],
        all_triangles=True,
    )
    start, end = sections[index : index + 2]
    points, colours, rock, fissure, gravel, faces = [], [], [], [], [], []
    down = Vector((0.0, 0.0, -1.0))
    up = Vector((0.0, 0.0, 1.0))
    occupied = []

    def place(s, d, scale, style, rotation, tint, depth):
        if low and scale < 0.83:
            return
        if not start + 0.54 * scale < s < end - 0.54 * scale or d < 11.82 + 0.44 * scale:
            return
        if not live[0] < s < live[1]:
            return
        if any((s - x) ** 2 + (d - y) ** 2 < (0.30 * (scale + size)) ** 2 for x, y, size in occupied):
            return
        spot, normal, _, _ = surface.ray_cast(Vector((s - origin, d, 55)), down, 65)
        if spot is None or normal.z < 0.62:
            return
        ground, _ = datum(s, side)
        # A vertical projection can hit an overhang instead of a fan.
        # Keep fallen material below the elevated wall and its cap.
        if not -0.10 <= spot.z - ground(d) < burial:
            return
        original, tri, top = forms[style]
        spin = up.rotation_difference(normal) @ Quaternion(up, rotation)
        contact = spot - normal * (top * scale * (depth + 0.076 + 0.16 * (1 - normal.z)))
        # A scan can have a concave base after simplification. Test its
        # actual vertices against the host triangles rather than assuming
        # the pivot is solid. Never scale an axis to correct a footing.
        placed = [contact + spin @ (v * scale) for v in original]
        gaps = []
        for pt in placed:
            floor_point = surface.ray_cast(Vector((pt.x, pt.y, 55)), down, 65)[0]
            if floor_point is not None:
                gaps.append(pt.z - floor_point.z)
        if not gaps:
            return
        correction = max(0.0, min(gaps) + 0.065)
        if correction > scale * 0.44:
            return
        start_index = len(points)
        for pt, v in zip(placed, original):
            pt.z -= correction
            shade = 0.63 + 0.39 * ease(0.20, 0.66, v.z / top)
            points.append(pt[:])
            colours.append(tuple(shade * channel * tint for channel in (0.253, 0.119, 0.061)))
            rock.append(0.94)
            fissure.append(0.23 * (1 - ease(0.21, 0.7, v.z / top)))
            gravel.append(0.13)
        for face in tri:
            faces.append(tuple(start_index + i for i in face))
        occupied.append((s, d, scale))

    rng = Random(149 + index * 97 + side * 47)
    # The broadest sheets collect below a broken member. Narrow channels
    # have smaller clasts and fan out in a wider arc near their mouths.
    for axis, spread, depth, drift in joints:
        centre = axis + (0 if side < 0 or trace else 15)
        if centre < start - 6 or centre > end + 6:
            continue
        dist = profile(trace or (WINGATE if side < 0 else MARL), centre)[0]
        weight = 1 if side < 0 else 0.76
        for j in range(3):
            position = centre + rng.uniform(-5, 6)
            transverse = rng.uniform(14.4, min(dist - 1, 21.5))
            diameter = weight * (2.4 + depth * 3.37) * rng.uniform(0.49, 1.32)
            place(
                position,
                transverse,
                diameter,
                4 + j % 2,
                drift + rng.uniform(-0.71, 0.57),
                rng.uniform(0.68, 1.08),
                rng.uniform(0.28, 0.46),
            )
        for j in range(gravel_count):
            t = rng.random()
            position = centre + (spread * 0.6 + 6 * t + 1.13) * rng.uniform(-1, 1)
            transverse = mix(min(24, dist - 2), 12.44, t) + rng.uniform(-2.0, 2.32)
            size = weight * (0.28 + 2.13 * rng.random() ** 2.4) * (1.31 - 0.41 * t)
            place(
                position,
                transverse,
                size,
                rng.randrange(4),
                rng.uniform(-3, 3),
                rng.uniform(0.58, 1.13),
                rng.uniform(0.21, 0.51),
            )
    # A small number of larger isolated blocks below advancing ribs.
    for j in range(9):
        place(
            rng.uniform(start, end),
            rng.uniform(14, 21.3),
            rng.uniform(2.11, 5.79),
            rng.randrange(4, 6),
            rng.uniform(-0.44, 0.52),
            rng.uniform(0.76, 1.11),
            0.38,
        )
    print(index, side, "clasts", len(occupied), "triangles", len(faces), flush=True)
    return points, colours, rock, fissure, gravel, faces


def pack_with_occlusion(mesh, neighbours):
    """Pack loose fraction and short-range sky loss into two half-byte fields."""
    vertices, triangles = [], []
    for obj in neighbours:
        offset = len(vertices)
        vertices.extend(v.co[:] for v in obj.vertices)
        obj.calc_loop_triangles()
        triangles.extend(tuple(offset + i for i in tri.vertices) for tri in obj.loop_triangles)
    solid = BVHTree.FromPolygons(vertices, triangles, all_triangles=True)
    up = Vector((0.0, 0.0, 1.0))
    rays = []
    for i in range(18):
        r = ((i + 0.5) / 18) ** 0.5
        rays.append(Vector((r * cos(i * 2.399963), r * sin(i * 2.399963), (1 - r * r) ** 0.5)))
    archive = bytearray(TERRACES["pack"](mesh))
    ambient = []
    for point in mesh.vertices:
        frame = up.rotation_difference(point.normal)
        origin = point.co + point.normal * 0.046
        penalty = 0.0
        for ray in rays:
            _, _, _, distance = solid.ray_cast(origin, frame @ ray, 3.7)
            if distance is not None:
                penalty += ease(3.7, 0.29, distance)
        amount = penalty / len(rays)
        ambient.append(amount)
        j = 4 + point.index * 12 + 11
        archive[j] = (round(amount * 15) << 4) | round(archive[j] / 17)
    field = mesh.attributes.new("Short range occlusion", "FLOAT", "POINT")
    field.data.foreach_set("value", ambient)
    return bytes(archive)


def main():
    p = ArgumentParser()
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--blend", type=Path, required=True)
    args = p.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.scene["Datum"] = (
        "Chalk Narrows / station 5265–5666 m / x strike, y bank, z elevation above road"
    )
    bpy.context.scene["Sources"] = (
        "Poly Haven CC0 / Namaqualand cliff 02, boulders 02, 05 and rocks 01. See desert-survey/CREDITS.md."
    )
    preview = runpy.run_path(str(SOURCE / "northern_beds.py"))["preview_material"]()
    args.out.mkdir(parents=True, exist_ok=True)
    args.blend.parent.mkdir(parents=True, exist_ok=True)
    for low in (False, True):
        name = "low" if low else "high"
        col = bpy.data.collections.new("Chalk Narrows / " + name)
        bpy.context.scene.collection.children.link(col)
        data, stone = [], []
        forms = clast_forms(low)
        for side in (-1, 1):
            for i in range(4):
                label = ("East buttress" if side < 0 else "West marl") + f" {SECTIONS[i]:.0f} / {name}"
                bank = section(i, side, low)
                mesh = TERRACES["make"](label, bank, (101, 84), int(low), col, preview, 0)
                obj = col.objects[label]
                obj.scale.y = -side
                if low:
                    obj.hide_set(True)
                data.append(mesh)
                clasts = scree(i, side, mesh, forms, low)
                rubble = TERRACES["make"](label + " / debris", clasts, (101, 84), int(low), col, preview, 0)
                rock = col.objects[rubble.name]
                rock.scale.y = -side
                if low:
                    rock.hide_set(True)
                stone.append(rubble)
        data.extend(stone)
        packed = []
        for index, mesh in enumerate(data):
            # Include both bankside pieces at every boundary for crack-free AO.
            neighbours = [
                obj
                for i, obj in enumerate(data)
                if (index % 8) // 4 == (i % 8) // 4 and abs(index % 4 - i % 4) < 2
            ]
            packed.append(pack_with_occlusion(mesh, neighbours))
        body = b"RTM1" + bytes([len(packed)]) + b"".join(packed)
        (args.out / f"cliffs-{name}.bin.gz").write_bytes(gzip.compress(body, mtime=0))
        print(name, len(body))
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(args.blend), compress=True)


if __name__ == "__main__":
    main()
