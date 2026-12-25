"""Model Haruna roadside structures in Blender and pack their evaluated meshes.

blender --background --factory-startup --python build.py -- OUTPUT [BLEND]
"""
import argparse
import gzip
import math
import random
import struct
import sys
from collections import defaultdict
from pathlib import Path

import bpy
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument("output", type=Path)
parser.add_argument("blend", nargs="?", type=Path)
def options():
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    args.output.mkdir(parents=True, exist_ok=True)
    return args
rng = random.Random(33023)

# These slots match the material table in structures.mjs. Colors are sRGB
# vertex tints, and Blender's editable clay scene uses the same mean colors.
OXIDE, ZINC, CONCRETE, DECK, PLANK, DARK, GLASS, PAINT = range(8)
specs = [
    ("Exposed oxide and painted steel", (.67, .62, .55), .69, .32),
    ("Galvanized brackets and fasteners", (.49, .50, .48), .64, .52),
    ("Cast concrete", (.41, .40, .37), .92, .0),
    ("Deck boards", (.76, .71, .63), .84, .0),
    ("Oil-stained timber", (.46, .38, .28), .87, .0),
    ("Dark housings and polymer gaskets", (.21, .24, .23), .72, .19),
    ("Tempered optical glass", (.54, .58, .56), .31, .02),
    ("Old light-grey enamel", (.62, .63, .58), .74, .13),
]


def linear(x):
    return x / 12.92 if x < .04045 else ((x + .055) / 1.055) ** 2.4


def b(p):
    """Road coordinate convention -> Blender z-up."""
    return Vector((p[0], -p[2], p[1]))


def road(p):
    return (p.x, p.z, -p.y)


def materials():
    mats = []
    for name, tint, rough, metal in specs:
        mat = bpy.data.materials.new(name)
        mat.diffuse_color = (*map(linear, tint), 1)
        mat.use_nodes = True
        node = mat.node_tree.nodes.get("Principled BSDF")
        node.inputs["Base Color"].default_value = mat.diffuse_color
        node.inputs["Roughness"].default_value = rough
        node.inputs["Metallic"].default_value = metal
        mats.append(mat)
    return mats


def setup(tier):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for collection in list(bpy.data.collections):
        bpy.data.collections.remove(collection)
    global mats, low, coll, variant
    mats = materials()
    low = tier == "low"


def component(name, model):
    global coll, variant
    variant = model
    coll = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(coll)


def finish(obj, name, slot, edge=0., shade=1.):
    obj.name = name
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    coll.objects.link(obj)
    obj.data.materials.append(mats[slot])
    obj["model"] = variant
    obj["surface"] = slot
    obj["tint"] = shade * rng.uniform(.92, 1.06)
    obj["uv_shift"] = [rng.random(), rng.random()]
    if edge and not low:
        bevel = obj.modifiers.new("Manufactured edge radius", "BEVEL")
        bevel.width = edge
        bevel.segments = 1
        bevel.affect = "EDGES"
        bevel.harden_normals = True
        weight = obj.modifiers.new("Weighted face normals", "WEIGHTED_NORMAL")
        weight.keep_sharp = True
    return obj


def block(name, p, dimensions, slot, edge=.012, shade=1., heading=0.):
    bpy.ops.mesh.primitive_cube_add(size=1, location=b(p), rotation=(0, 0, heading))
    obj = bpy.context.object
    obj.dimensions = dimensions[0], dimensions[2], dimensions[1]
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, name, slot, edge, shade)


def beam(name, start, end, width, depth, slot, edge=.006, shade=1.):
    a, c = b(start), b(end)
    obj = block(name, road((a + c) * .5), (width, (c - a).length, depth), slot, edge, shade)
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = (c - a).to_track_quat("Z", "Y")
    return obj


def pipe(name, start, end, radius, slot, vertices=12, shade=1.):
    a, c = b(start), b(end)
    bpy.ops.mesh.primitive_cylinder_add(vertices=max(6, vertices // 2 if low else vertices),
                                       radius=radius, depth=(c - a).length, location=(a + c) * .5)
    obj = bpy.context.object
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = (c - a).to_track_quat("Z", "Y")
    for poly in obj.data.polygons:
        poly.use_smooth = len(poly.vertices) == 4
    return finish(obj, name, slot, shade=shade)


def tower():
    component("01 Yaseone | riveted water tower and valve house", 0)
    block("Buried stack foundation", (0., -.11, 0.), (3.66, .31, 3.48), CONCRETE)
    offset = 3.25
    block("Buried valve house slab", (0.3, -.16, offset), (2.99, .39, 2.43), CONCRETE)
    block("Independent valve room", (.3, .56, offset), (2.73, 1.32, 2.06), CONCRETE, .037)
    lean = block("Single-pitch corrugated roof", (.30, 1.27, offset), (2.98, .115, 2.23), PAINT, .015)
    lean.rotation_euler.y = .081
    for i in range(8 if low else 16):
        nx = .3 - 1.415 + (i + .5) * 2.83 / (8 if low else 16)
        block("Raised standing seam", (nx, 1.34 - .081 * (nx - .3), offset), (.024, .045, 2.20),
              PAINT, .006, .84 if i % 4 == 0 else .96)
    block("Road-facing access jamb", (-1.078, .59, offset - .20), (.054, 1.06, .71), DARK)
    block("Pressed service door", (-1.121, .59, offset - .20), (.062, 1.01, .64), PAINT, .008, .79)
    block("Lock hasp", (-1.16, .65, offset - .39), (.062, .08, .026), ZINC)
    block("Louvers frame", (-1.081, .86, offset + .59), (.053, .36, .37), DARK)
    if not low:
        for i in range(7):
            block(f"Louver {i + 1}", (-1.114, .71 + i * .05, offset + .59), (.046, .028, .34), ZINC, .002)
    cap = 6.17
    for x, z in [(-1.48, -1.56), (-1.48, 1.56), (1.48, -1.56), (1.48, 1.56)]:
        top = (x * .76, cap, z * .76)
        block("Tapered pier", (x, .13, z), (.45, .48, .49), CONCRETE, .014)
        block("Square shoe plate", (x, .39, z), (.29, .048, .30), OXIDE, .004)
        beam("Splayed angle upright", (x, .42, z), top, .125, .11, OXIDE)
        if not low:
            # Separated trim flange retains the open L section of a bolted tower leg.
            beam("Angle flange", (x + .069, .44, z), (top[0] + .069, cap, top[2]),
                 .028, .115, OXIDE, .002)
            for sign in [-1, 1]:
                pipe("Foundation stud", (x + .10 * sign, .38, z + .093), (x + .10 * sign, .438, z + .093),
                     .023, ZINC, 6)
    ring = [(-1.48, -1.56), (-1.48, 1.56), (1.48, 1.56), (1.48, -1.56)]
    for (a, c), (d, e) in zip(ring, ring[1:] + ring[:1]):
        def node(pair, h):
            scale = 1 - .24 * h / cap
            return (pair[0] * scale, h, pair[1] * scale)

        for base, top in [(1.43, 3.05), (3.05, 4.62), (4.62, 6.17)]:
            beam("Cross ties / angle channel", node((a, c), top), node((d, e), top),
                 .116, .10, OXIDE)
            beam("Left tension brace", node((a, c), base), node((d, e), top), .062, .047, OXIDE)
            beam("Right tension brace", node((d, e), base), node((a, c), top), .062, .047, OXIDE)
    block("Galvanised catwalk", (0., 6.185, 0.), (3.34, .18, 3.53), PAINT, .02)
    for x, z in [(-1.60, -1.68), (-1.60, 1.68), (1.60, -1.68), (1.60, 1.68)]:
        beam("Maintenance railing post", (x, 6.22, z), (x, 7.03, z), .065, .065, OXIDE)
    for y in [6.62, 7.03]:
        for a, c, d, e in [(-1.6, 1.68, 1.6, 1.68), (-1.6, -1.68, 1.6, -1.68),
                           (1.6, -1.68, 1.6, 1.68), (-1.6, -.95, -1.6, 1.68)]:
            pipe("Catwalk rail", (a, y, c), (d, y, e), .033, OXIDE)
    # Field photographs show a square corrugated steel cistern mounted
    # inside the access catwalk, topped by a thin raised lid and a standpipe.
    block("Bolted cistern sill", (0., 6.35, 0.), (1.99, .09, 1.92), OXIDE, .012)
    block("Rectangular steel cistern", (0., 7.106, 0.), (1.78, 1.43, 1.72), OXIDE, .047)
    block("Raised lid", (0., 7.836, 0.), (1.89, .082, 1.83), OXIDE, .011)
    block("Small raised inspection panel", (.54, 7.902, -.38), (.44, .055, .41), ZINC, .014, .64)
    for x in [-.91,.91]:
        for z in [-.716,-.474,-.234,.006,.251,.487,.723]:
            block("Rolled cistern channel", (x, 7.085, z), (.065, 1.36, .044), OXIDE, .012, .91)
    for z in [-.884,.884]:
        for x in [-.74,-.49,-.24,.01,.26,.51,.76]:
            block("Rolled cistern channel", (x, 7.085, z), (.044, 1.36, .063), OXIDE, .012, .91)
    pipe("Supply breather", (-.64, 7.85, -.47), (-.64, 8.71, -.47), .026, ZINC)
    pipe("Stack supply pipe", (.92, -.005, .98), (.92, 6.54, .98), .078, PAINT)
    for y in [1.67, 3.34, 5.20]:
        pipe("Bolted flange in riser", (.92, y, .98), (.92, y + .051, .98), .107, ZINC)
    # Ladder sits in front of the steel face. Landing remains open next to it.
    for z in [-1.29, -.86]:
        beam("Access ladder stringer", (-1.72, .36, z), (-1.72, 7.04, z), .052, .04, OXIDE)
    for rung in range(22):
        y = .47 + rung * .286
        pipe("Access ladder rung", (-1.72, y, -1.29), (-1.72, y, -.86), .022, OXIDE, 8)
    if not low:
        for y in [2.20, 2.92, 3.67, 4.39, 5.11, 5.83]:
            for i in range(9):
                a, c = 2 * math.pi / 3 + i * 2 * math.pi / 27, 2 * math.pi / 3 + (i + 1) * 2 * math.pi / 27
                pipe("Fall cage", (-1.72 + .37 * math.cos(a), y, -1.07 + .43 * math.sin(a)),
                     (-1.72 + .37 * math.cos(c), y, -1.07 + .43 * math.sin(c)), .018, OXIDE, 6)
        for a in [2.21, 3.14, 4.07]:
            x, z = -1.72 + .37 * math.cos(a), -1.07 + .43 * math.sin(a)
            beam("Cage stiffener", (x, 2.2, z), (x, 5.83, z), .03, .024, OXIDE, .003)


def overlook():
    component("02 Takane | open deck, boardwalk and view rail", 1)
    # Height zero is boardwalk level. Positive X is the valley edge,
    # negative X the entry from the pull-off. Foundations are terrain-fitted in game.
    for z in [-5.72, -2.91, -.08, 2.76, 5.60]:
        block("West to east bearers", (0., -.21, z), (5.67, .245, .195), PLANK)
    for x in [-2.3, 0., 2.3]:
        block("Running deck joist", (x, -.073, -.02), (.102, .137, 11.91), PLANK)
    for k in range(53):
        z = -5.94 + (k + .5) * .224
        end = rng.uniform(-.047, .045)
        split = (1.12 if k % 2 else -1.05) + rng.uniform(-.16, .16)
        shade = rng.uniform(.82, 1.08)
        for a, c in [(-2.82 + end, split - .003), (split + .003, 2.82 + end)]:
            block("Weathered deck plank", ((a + c) * .5, -.027 + rng.uniform(-.003, .001), z),
                  (c - a, .056, .217), DECK, .007, shade)
        if not low and not k % 2:
            for x in [-2.25, 2.25]:
                pipe("Countersunk decking screw", (x, -.003, z), (x, .0008, z), .009, DARK, 6)
    rails = [
        [(2.65, v) for v in [-5.73, -3.43, -1.14, 1.15, 3.44, 5.73]],
        [(v, 5.73) for v in [-2.60, -.86, .89, 2.65]],
        [(v, -5.73) for v in [-2.60, -.86, .89, 2.65]],
        [(-2.64, v) for v in [-5.73, -3.38, -1.38]],
        [(-2.64, v) for v in [1.45, 3.55, 5.73]],
    ]
    posts = set()
    for rail in rails:
        for x, z in rail:
            if any(abs(x-prevx)<.10 and abs(z-prevz)<.10 for prevx,prevz in posts):
                continue
            posts.add((x,z))
            block("Pressure-treated edge post", (x, .511, z), (.147, 1.12, .146), PLANK, .009)
            block("Cut post top", (x, 1.079, z), (.159, .042, .16), DECK, .008)
            if not low:
                for y in [.389, .721]:
                    pipe("Stainless bolt and washer", (x - .083, y, z), (x - .071, y, z), .022, ZINC, 8)
        for (x, z), (a, c) in zip(rail, rail[1:]):
            for y in [.384, .71, 1.012]:
                beam("Open landscape rail", (x, y, z), (a, y, c), .106, .091, PLANK, .009)
    # Two benches with unevenly weathered seat boards and bolted side bearings.
    for z in [-3.50, 3.38]:
        for dz in [-.60, .60]:
            block("Bench concrete leg", (1.52, .206, z + dz), (.45, .425, .137), CONCRETE)
        for x in [1.34, 1.50, 1.66]:
            block("Bench seat", (x, .459, z), (.148, .087, 1.66), DECK, .013)
    for z in [-.48, .75]:
        beam("Panorama plate bearers", (2.18, .015, z), (2.18, .901, z), .091, .092, PLANK)
    support = block("Canted weatherproof panorama case", (2.16, .88, .16), (.415, .078, 1.52), PLANK)
    support.rotation_euler.y = -.37
    frame = block("Recessed information plate", (2.153, .925, .16), (.35, .02, 1.44), PAINT)
    frame.rotation_euler.y = -.37


def fixture():
    component("03 Gunma | pressed road luminaire", 2)
    # +Z points over the road. The mounting tube enters the back,
    # and the photometric centre sits directly outside the sealed lens.
    block("Die-cast body", (0, .113, 2.085), (.315, .14, .620), DARK, .046)
    block("Seam with rubber gasket", (0, .06, 2.12), (.287, .041, .535), DARK, .022, .82)
    block("Tempered optical tray", (0, .036, 2.14), (.258, .042, .449), GLASS, .019)
    block("Shallow ballast housing", (0, .190, 1.993), (.282, .090, .36), PAINT, .028)
    pipe("Compression collar", (0, .096, 1.715), (0, .096, 1.835), .055, ZINC)
    for x in [-.13, .13]:
        for z in [1.95, 2.32]:
            block("Stamped retaining tabs", (x, .081, z), (.032, .065, .053), ZINC, .004)
    for z in [1.93, 2.20]:
        pipe("Top earth screw", (-.025, .234, z), (-.025, .244, z), .015, ZINC, 8)


def vertex_uv(local, norm, obj, slot):
    # Longer boards follow their grain. The diffuse is cyclic in gallery decking
    # and separately offset for every board and every steel strap.
    coords = [local[0], local[1], local[2]]
    limits = [max(abs(c[a]) for c in obj.bound_box) for a in range(3)]
    omit = max(range(3), key=lambda i: abs(norm[i]))
    available = [a for a in range(3) if a != omit]
    major, minor = sorted(available, key=lambda i: -limits[i])
    su, sv = obj["uv_shift"]
    if slot in [DECK, PLANK]:
        return coords[major] / 3.05 + su, coords[minor] / 3.05 + sv
    return coords[major] / 1.53 + su, coords[minor] / 1.73 + sv


def bake(output):
    by_material = defaultdict(lambda: ([], {}, []))
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for original in bpy.context.scene.objects:
        if original.type != "MESH" or "model" not in original:
            continue
        obj = original.evaluated_get(depsgraph)
        mesh = obj.to_mesh()
        mesh.calc_loop_triangles()
        normal_matrix = obj.matrix_world.to_3x3().inverted().transposed()
        slot = original["surface"]
        vertices, known, indices = by_material[(original["model"], slot)]
        tint = specs[slot][1]
        for tri in mesh.loop_triangles:
            for loop in tri.loops:
                index = mesh.loops[loop].vertex_index
                local = mesh.vertices[index].co
                norm = mesh.corner_normals[loop].vector
                pos = obj.matrix_world @ local
                nx, ny, nz = road((normal_matrix @ norm).normalized())
                x, y, z = road(pos)
                u, v = vertex_uv(local, norm, original, slot)
                # Broad stain and a subtle lower contact tone. Fine material
                # grain and local roughness come from the original photographs.
                weight = original["tint"] * (.88 + .12 * min(1, (y + .25) / 1.4))
                clr = [min(255, max(0, round(c * weight * 255))) for c in tint]
                key = (round(x*1000), round(y*1000), round(z*1000),
                       round(nx*127), round(ny*127), round(nz*127), *clr, round(u*4096), round(v*4096))
                if key not in known:
                    known[key] = len(vertices)
                    vertices.append(key)
                indices.append(known[key])
        obj.to_mesh_clear()
    raw = bytearray(struct.pack("<4sI", b"HRNA", len(by_material)))
    for (model, slot), (vertices, _, indices) in sorted(by_material.items()):
        if len(vertices) >= 65_536:
            raise ValueError("Geometry exceeds indexed 16-bit component capacity")
        # Eight-byte mesh header, followed by 16 bytes per packed vertex.
        raw.extend(struct.pack("<BBHI", model, slot, len(vertices), len(indices)))
        raw.extend(b"".join(struct.pack("<3h3b3B2h", *vertex) for vertex in vertices))
        raw.extend(struct.pack(f"<{len(indices)}H", *indices))
    output.write_bytes(gzip.compress(raw, compresslevel=9, mtime=0))
    print(output, sum(len(entry[2]) // 3 for entry in by_material.values()), "triangles", output.stat().st_size, "bytes")


if __name__ == "__main__":
    args = options()
    for tier in ["low", "high"]:
        setup(tier)
        tower()
        overlook()
        fixture()
        bake(args.output / f"structures-{tier}.bin.gz")

    if args.blend:
        # Keep the assets individually editable and separate in the Blender viewport.
        for obj in bpy.context.scene.objects:
            if obj["model"] == 1:
                obj.location.x += 12
            if obj["model"] == 2:
                obj.location.x -= 6
                obj.location.z += 2
        bpy.context.scene.unit_settings.system = "METRIC"
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()))
