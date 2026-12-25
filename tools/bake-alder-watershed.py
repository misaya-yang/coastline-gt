"""Build the editable Alder long-route landforms and bake their game fields.

Blender -b -t 4 --python tools/bake-alder-watershed.py -- \
  --editable /tmp/alder-watershed.blend

Blender XY is the survey's XZ plane. The sculpt meshes' Z coordinates are
relative to the existing Skagit-derived terrain. Keep their regular XY grid
when editing the .blend. Use --source to re-export its relief and attributes.
"""

import argparse
import base64
import json
import math
from pathlib import Path
from types import SimpleNamespace
import sys

import bpy


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUTPUT = ROOT / "assets/terrain/woodland-v98/alder-watershed-fields.mjs"
NORTH_FORK_OUTPUT = ROOT / "assets/terrain/woodland-v98/alder-north-fork-fields.mjs"
STEP = 12

# x, z, bank width, scour depth, shoulder height. The rows trace linked
# drainage heads and benches on the existing survey. Assignments are
# fictional forestry compartments, based on the DNR western stand guides.
REACHES = (
    ("Mill creek and alder flats", "riparian", (0, 1180), (
        (-419, -172, 53, 3.9, 2.5), (-329, -139, 67, 4.5, 3.6),
        (-265, -115, 53, 4.1, 2.9), (-207, -145, 50, 2.1, 2.5),
        (-124, -157, 58, 3.6, 2.2), (-58, -167, 59, 3.7, 2.8),
    )),
    ("West creek shoulder", "cedar", (315, 1080), (
        (-148, 93, 61, 3.3, 4.5), (-111, 177, 74, 5.8, 5.1),
        (-148, 264, 79, 7.4, 6.3), (-244, 348, 65, 5.6, 5.6),
        (-328, 440, 85, 5.3, 6.6), (-343, 540, 64, 3.0, 5.0),
    )),
    ("West divide retained draws", "cedar", (870, 1700), (
        (-681, 320, 94, 5.1, 6.8), (-723, 438, 81, 8.4, 7.0),
        (-697, 548, 92, 8.7, 7.7), (-715, 658, 69, 9.1, 7.2),
        (-648, 777, 85, 7.5, 5.8), (-565, 863, 81, 5.8, 4.6),
    )),
    ("West summit recent coupe", "harvest", (1340, 1750), (
        (-683, 719, 46, 3.8, 3.1), (-643, 784, 60, 6.4, 6.7),
        (-570, 806, 70, 7.8, 8.3), (-490, 804, 73, 7.1, 8.9),
        (-409, 776, 60, 5.4, 5.8), (-364, 743, 51, 3.0, 4.4),
    )),
    ("North cut and storm retention", "harvest", (1250, 2010), (
        (-585, 676, 60, 4.2, 3.8), (-503, 662, 77, 7.8, 4.3),
        (-427, 647, 84, 7.1, 5.4), (-373, 573, 90, 5.8, 7.5),
        (-355, 519, 63, 6.1, 5.4), (-281, 453, 59, 4.0, 6.3),
    )),
    ("North Fork retention and logging cut", "harvest", (2370, 3060), (
        (310, 735, 71, 4.4, 7.2), (327, 652, 92, 8.9, 10.2),
        (279, 551, 84, 9.8, 7.8), (238, 475, 80, 9.2, 7.2),
        (172, 423, 72, 7.7, 5.8), (91, 375, 67, 3.9, 5.4),
        (23, 345, 51, 3.2, 4.1),
    )),
    ("Interior headwater ravine", "riparian", (3070, 3910), (
        (-22, 357, 73, 6.7, 6.2), (51, 324, 81, 6.2, 5.4),
        (103, 266, 70, 7.7, 5.3), (157, 202, 64, 5.3, 4.4),
        (224, 153, 55, 4.9, 3.5), (262, 107, 49, 3.0, 3.3),
    )),
    ("Old side channel at the interior bend", "riparian", (3660, 3890), (
        (244, 375, 55, 3.9, 5.6), (280, 336, 66, 6.5, 8.3),
        (305, 292, 48, 6.9, 7.8), (301, 258, 40, 4.2, 4.3),
        (277, 201, 51, 4.1, 3.5),
    )),
    ("Eastern hemlock terraces", "cedar", (3610, 4310), (
        (296, 271, 69, 6.2, 6.1), (379, 289, 70, 6.8, 6.8),
        (459, 305, 86, 6.7, 7.6), (545, 292, 86, 7.1, 8.8),
        (602, 267, 67, 7.0, 7.2), (640, 222, 49, 3.2, 5.1),
    )),
    ("Headwall above the eastern traverse", "cedar", (3950, 4230), (
        (494, 433, 39, 3.3, 4.4), (545, 458, 51, 6.1, 7.8),
        (580, 446, 55, 8.4, 9.4), (631, 467, 59, 7.7, 8.7),
        (679, 414, 55, 4.9, 7.4), (747, 410, 68, 4.2, 5.1),
    )),
    ("East Fork above the steel bridge", "riparian", (4240, 5010), (
        (827, 248, 65, 4.4, 6.2), (888, 170, 77, 7.4, 8.8),
        (937, 104, 81, 7.8, 9.5), (943, -12, 100, 8.5, 8.8),
        (914, -137, 90, 7.8, 8.4), (858, -230, 79, 8.7, 7.0),
    )),
    ("East Fork terrace from old grove to pole timber", "harvest", (4485, 5090), (
        (811, 105, 47, 3.7, 4.5), (880, -14, 63, 7.1, 6.5),
        (897, -111, 69, 7.2, 8.7), (878, -208, 81, 8.1, 10.4),
        (841, -283, 66, 8.1, 7.3), (799, -339, 43, 4.4, 4.8),
    )),
    ("East Fork inner harvest slope", "harvest", (4730, 5110), (
        (904, -168, 51, 4.2, 6.2), (857, -211, 61, 6.7, 8.1),
        (807, -246, 59, 7.9, 9.6), (755, -281, 67, 7.6, 8.9),
        (718, -327, 62, 6.6, 7.0), (691, -354, 48, 3.7, 5.0),
    )),
    ("Windthrow headwall and retained woods", "cedar", (5080, 5730), (
        (955, -409, 89, 4.8, 7.2), (963, -516, 77, 9.9, 9.9),
        (939, -638, 94, 10.5, 9.7), (864, -741, 100, 9.7, 14.9),
        (764, -826, 91, 8.2, 11.9), (647, -878, 68, 5.3, 8.5),
    )),
    ("South descent through second growth", "harvest", (5790, 6330), (
        (592, -375, 79, 5.8, 7.3), (530, -331, 71, 7.7, 8.7),
        (463, -318, 72, 7.2, 10.3), (388, -343, 84, 7.4, 7.6),
        (318, -404, 77, 5.5, 5.7), (250, -433, 58, 3.9, 5.3),
    )),
    ("South Fork outwash and meander scrolls", "riparian", (6290, 7344), (
        (134, -616, 81, 4.6, 4.8), (83, -556, 68, 4.6, 6.0),
        (56, -476, 61, 3.8, 4.4), (69, -387, 67, 4.2, 3.7),
        (17, -328, 78, 4.1, 3.6), (-55, -277, 78, 3.2, 3.2),
        (-142, -277, 83, 3.9, 3.8), (-243, -236, 80, 3.8, 3.3),
    )),
    ("South Fork lower abandoned bend", "riparian", (6470, 7180), (
        (-111, -633, 69, 4.3, 6.7), (-83, -573, 80, 6.0, 8.1),
        (-52, -522, 62, 6.5, 6.2), (-62, -464, 61, 5.8, 5.9),
        (-28, -404, 65, 5.1, 4.0), (-14, -353, 59, 3.6, 3.4),
    )),
)

NORTH_FORK = (
    ("Landing approach / shaded tributary toes", "cedar", (1940, 2200), (
        (-248, 616, 37, 3.3, 5.0), (-208, 612, 48, 5.4, 5.9),
        (-177, 587, 57, 6.6, 7.0), (-135, 552, 56, 7.6, 8.9),
        (-99, 524, 47, 6.7, 6.7), (-53, 498, 41, 3.7, 4.1),
    )),
    ("Log landing / retained till shelves", "cedar", (2100, 2540), (
        (-102, 659, 51, 3.6, 5.7), (-53, 640, 70, 5.7, 7.5),
        (1, 671, 75, 7.0, 8.8), (57, 705, 76, 8.8, 9.1),
        (99, 699, 73, 8.9, 8.2), (129, 658, 57, 6.0, 6.2),
        (151, 617, 41, 3.3, 4.0),
    )),
    ("North Fork / upland stronghold and young terraces", "harvest", (2320, 2840), (
        (93, 861, 54, 5.2, 6.1), (170, 843, 72, 7.2, 8.9),
        (240, 800, 73, 9.0, 11.7), (298, 762, 68, 8.4, 9.4),
        (341, 709, 76, 9.6, 11.4), (349, 644, 79, 10.5, 9.4),
        (316, 583, 70, 8.7, 7.3), (281, 530, 56, 5.5, 7.2),
        (233, 473, 54, 3.6, 5.6),
    )),
    ("North Fork / incised inner headwaters", "riparian", (2470, 2930), (
        (159, 678, 56, 4.8, 5.8), (166, 632, 58, 6.6, 7.3),
        (171, 596, 55, 7.9, 8.6), (151, 574, 59, 8.1, 9.1),
        (131, 552, 61, 8.4, 9.3), (105, 542, 59, 7.1, 8.2),
        (72, 530, 59, 6.8, 6.1), (29, 523, 51, 5.5, 6.2),
        (-18, 508, 43, 3.6, 4.7),
    )),
    ("Gravel creek / mixed-age terraces toward the interior", "riparian", (2790, 3230), (
        (114, 413, 49, 3.8, 5.5), (86, 407, 62, 6.5, 7.8),
        (55, 407, 62, 8.5, 8.5), (13, 391, 63, 7.9, 9.3),
        (-27, 364, 61, 7.1, 7.7), (-60, 331, 60, 5.9, 6.2),
        (-93, 284, 47, 4.4, 4.5),
    )),
    ("Roadside flood swale / interrupted gravel benches", "riparian", (2790, 3100), (
        (152, 444, 24, 2.4, 2.6), (120, 436, 27, 3.2, 2.6),
        (96, 431, 29, 3.8, 3.2), (67, 435, 31, 4.4, 3.5),
        (38, 438, 33, 4.4, 3.0), (15, 431, 31, 4.9, 3.4),
        (-8, 418, 29, 4.7, 3.3), (-33, 399, 22, 3.8, 2.6),
        (-57, 374, 23, 2.3, 2.3),
    )),
    ("Mouth of the North Fork / outwash stairs and old wood", "cedar", (2010, 2940), (
        (73, 591, 39, 4.2, 4.3), (20, 574, 49, 5.6, 7.1),
        (-27, 556, 63, 7.1, 7.7), (-76, 546, 60, 7.6, 8.9),
        (-122, 522, 46, 6.3, 5.7), (-162, 493, 38, 4.1, 4.9),
    )),
)


def smooth(lo, hi, x):
    t = min(1, max(0, (x - lo) / (hi - lo)))
    return t * t * (3 - 2 * t)


def interpolate_arcs(controls):
    """Sample a C1 branch centre line while keeping width and depth positive."""
    result = []
    for k, a in enumerate(controls[:-1]):
        b = controls[k + 1]
        p = controls[max(0, k - 1)]
        q = controls[min(len(controls) - 1, k + 2)]
        length = math.dist(a[:2], b[:2])
        pieces = math.ceil(length / 9)
        for i in range(pieces):
            t = i / pieces
            uv = [.5 * (2 * h + (-g + j) * t + (2 * g - 5 * h + 4 * j - m) * t**2
                         + (-g + 3 * h - 3 * j + m) * t**3)
                  for g, h, j, m in zip(p[:2], a[:2], b[:2], q[:2])]
            result.append((*uv, *[h + (j - h) * t for h, j in zip(a[2:], b[2:])]))
    return [*result, controls[-1]]


def branch_segments(controls):
    branch = interpolate_arcs(controls)
    segments, arc = [], 0
    for a, b in zip(branch[:-1], branch[1:]):
        dx, dz = b[0] - a[0], b[1] - a[1]
        length = math.hypot(dx, dz)
        segments.append(SimpleNamespace(a=a, b=b, ux=dx / length, uz=dz / length,
                                        length=length, arc=arc))
        arc += length
    return branch, segments, arc


def landscape_height(x, z, segments, length, kind, incised=False):
    best, selected, heading, distance, along = math.inf, None, 0, 0, 0
    for s in segments:
        dx, dz = x - s.a[0], z - s.a[1]
        u = min(s.length, max(0, dx * s.ux + dz * s.uz))
        h, k = dx - u * s.ux, dz - u * s.uz
        r = h * h + k * k
        if r < best:
            best, selected, distance, along = r, s, u, s.arc + u
            heading = math.copysign(math.sqrt(r), k * s.ux - h * s.uz)
    point = distance / selected.length
    width, depth, rise = [a + (b - a) * point for a, b in zip(selected.a[2:], selected.b[2:])]
    edge = smooth(0, 49, along) * (1 - smooth(length - 61, length, along))
    if edge <= 0 or best > (width * 1.19)**2:
        return 0, 0, 0
    side = heading / width
    cross = abs(side)
    # Lateral shelves separate finer deposits in the floor from woody
    # ground above the scour. An asymmetric old terrace persists on one edge.
    flood = 1 - smooth(.12, .48, cross)
    old_bench = smooth(.19, .46, cross) * (1 - smooth(.72, 1.16, cross))
    younger_lobe = smooth(.13, .33, side) * (1 - smooth(.39, .64, side))
    drift = math.sin(along * .034 + .6) * .18 + math.sin(along * .081 + 1.3) * .085
    runnel = (1 - smooth(.025, .14, abs(side + .13 + drift))) * (1 - smooth(.25, .71, cross))
    ledge = rise * old_bench * (.77 + (.23 if side > 0 else -.16) + drift)
    grade = ledge + rise * .30 * younger_lobe - depth * (.74 * flood + .22 * runnel)
    shade = edge * old_bench * (.61 + .28 * math.sin(along * .018 + 4.1 + side * 3)**2)
    if kind == 'harvest':
        shade *= .45 + .55 * smooth(-.31, .79, side + drift)
        grade += rise * .13 * old_bench * math.sin(along * .14 + side * 2)
    if kind == 'harvest':
        # The harvest glade reaches across the shoulder, while its retained
        # shoulder stays dense. Separate these along real exposed topography.
        opening = smooth(.10, .39, side) * (1 - smooth(.79, 1.14, side))
        shade = max(shade, edge * opening * .51)
    if incised:
        # Break the main till shoulder into two interrupted lobes. The
        # smaller, oblique cut meets the lower terrace between those lobes.
        split = side + .37 + .15 * math.sin(along * .025 + 1.0)
        secondary = (1 - smooth(.04, .29, abs(split))) * math.sin(along * .025)**2
        saucer = smooth(.48, .79, cross) * (1 - smooth(.88, 1.17, cross))
        strike = .46 + .54 * math.sin(along * .059 + side * 5.2)**2
        grade += rise * saucer * (.13 + .23 * strike) - depth * secondary * .62
        flood = max(flood * .91, secondary * .60)
        shade = max(shade, edge * saucer * (.46 + .44 * strike))
    return grade * edge, flood * edge, shade


def build_reach(name, kind, interval, controls, step=STEP, incised=False):
    branch, segments, length = branch_segments(controls)
    rim = max(p[2] for p in branch) * 1.26
    lo_x = math.floor((min(p[0] for p in branch) - rim) / step) * step
    lo_z = math.floor((min(p[1] for p in branch) - rim) / step) * step
    hi_x = math.ceil((max(p[0] for p in branch) + rim) / step) * step
    hi_z = math.ceil((max(p[1] for p in branch) + rim) / step) * step
    nx, nz = 1 + (hi_x - lo_x) // step, 1 + (hi_z - lo_z) // step
    vertices, faces, wet, cover = [], [], [], []
    for j in range(nz):
        z = lo_z + j * step
        for i in range(nx):
            x = lo_x + i * step
            dy, moisture, retention = landscape_height(x, z, segments, length, kind, incised)
            vertices.append((x, z, dy))
            wet.append(moisture)
            cover.append(retention)
            if i and j:
                k = j * nx + i
                faces.append((k - nx - 1, k - nx, k, k - 1))
    sculpt = bpy.data.meshes.new(name)
    sculpt.from_pydata(vertices, [], faces)
    sculpt.update()
    for label, weights in (("wash", wet), ("retention", cover)):
        data = sculpt.attributes.new(label, 'FLOAT', 'POINT')
        data.data.foreach_set('value', weights)
    obj = bpy.data.objects.new(name, sculpt)
    bpy.context.collection.objects.link(obj)
    obj["reach-grid"] = [lo_x, lo_z, nx, nz, step]
    obj["stations"] = interval
    obj["habitat"] = kind
    material = bpy.data.materials.new(kind)
    material.diffuse_color = {"riparian": (.22, .36, .32, 1), "cedar": (.30, .44, .25, 1),
                              "harvest": (.58, .39, .24, 1)}[kind]
    sculpt.materials.append(material)
    return obj


def export(objects, output, symbol='alderWatershedFields'):
    fields = []
    for obj in sorted(objects, key=lambda obj: (obj['stations'][0], obj.name)):
        mesh = obj.data
        wet, cover = (mesh.attributes[name].data for name in ('wash', 'retention'))
        x, z, nx, nz, step = obj['reach-grid']
        if len(mesh.vertices) != nx * nz:
            raise ValueError(f'{obj.name}: preserve the grid topology when sculpting')
        values = []
        for i, p in enumerate(mesh.vertices):
            if abs(p.co.x - x - i % nx * step) > .03 or abs(p.co.y - z - i // nx * step) > .03:
                raise ValueError(f'{obj.name}: edit elevation only on the regular grid')
            grade = max(-127, min(127, round(10 * p.co.z)))
            shade = (round(15 * min(1, max(0, wet[i].value))) << 4 |
                     round(15 * min(1, max(0, cover[i].value))))
            values.append((grade + 128, shade))
        packed = bytearray()
        i = 0
        while i < len(values):
            if values[i] == (128, 0):
                stop = i + 1
                while stop < min(i + 255, len(values)) and values[stop] == (128, 0):
                    stop += 1
                packed.extend((0, stop - i))
                i = stop
            else:
                packed.extend(values[i])
                i += 1
        fields.append([obj.name, obj['habitat'], list(obj['stations']), *obj['reach-grid'],
                       base64.b64encode(packed).decode('ascii')])
    data = ',\n'.join(json.dumps(row, ensure_ascii=False, separators=(',', ':')) for row in fields)
    output.write_text('// Generated by tools/bake-alder-watershed.py.\n'
                      f'export const {symbol} = [\n' + data + '\n];\n')
    print(f'Exported {len(fields)} editable relief meshes, {output.stat().st_size} bytes to {output}')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--editable', type=Path)
    parser.add_argument('--source', type=Path)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--north-fork', action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    if args.source:
        bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()), load_ui=False)
        objects = [obj for obj in bpy.context.scene.objects if 'reach-grid' in obj]
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        objects = ([build_reach(*entry, step=8, incised=True) for entry in NORTH_FORK]
                   if args.north_fork else [build_reach(*entry) for entry in REACHES])
    if args.editable:
        args.editable.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(args.editable.resolve()))
    output = args.output or (NORTH_FORK_OUTPUT if args.north_fork else DEFAULT_OUTPUT)
    export(objects, output, 'alderNorthForkFields' if args.north_fork else 'alderWatershedFields')


if __name__ == '__main__':
    main()
