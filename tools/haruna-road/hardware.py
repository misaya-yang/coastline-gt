"""Model Japanese roadside hardware in Blender and export small, shared JS meshes.

Run Blender in background with --python tools/haruna-road/hardware.py.
Pass an optional target .blend path after -- to save the editable source as well.
"""
from pathlib import Path
import struct
import sys

import bpy
from mathutils import Matrix


ROOT = Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.unit_settings.system = 'METRIC'


def box(name, center, size, bevel):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    obj = bpy.context.object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = obj.modifiers.new('Cast edge radius', 'BEVEL')
        mod.width = bevel
        mod.segments = 1
    return obj


def disc(name, radius1, radius2, length, center, sides):
    bpy.ops.mesh.primitive_cone_add(
        vertices=sides, radius1=radius1, radius2=radius2, depth=length, location=center
    )
    obj = bpy.context.object
    obj.name = name
    return obj


def material(name, color, roughness, metalness):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.roughness = roughness
    mat.metallic = metalness
    return mat


def color_objects(objects, material):
    for obj in objects:
        obj.data.materials.append(material)


# Lower flange and load-bearing slats. Clear slots run through to the
# concrete. The top of the wear surface lies 3.5 mm above the local origin.
# Blender X is road lateral, Y goes down the road and Z is up.
span = .165
length = .515
grate = []
for side in [-1, 1]:
    grate.append(box('Cast rebate and longitudinal bar', (side * .078, 0, -.0105), (.019, length, .026), .002))
    grate.append(box('End crossbar', (0, side * .246, -.0095), (span, .023, .024), .002))
for i in range(10):
    station = -.215 + i * .0478
    grate.append(box(f'Ductile iron cross-slat {i+1}', (0, station, -.0095), (.143, .014, .026), .0016))
for end in [-1, 1]:
    grate.append(disc('Captive hex-head fastener', .010, .0095, .0051, (0, end * .246, .002), 6))
color_objects(grate, material('Ductile iron, black oxide with burnished wear faces', (.13, .12, .105), .59, .41))

# Sealed circular prism panel, rear bracket and black EPDM gland. Local
# Blender Z is the direction of irradiation, exported toward oncoming traffic.
shell = [
    disc('Pressed steel cup', .049, .0525, .022, (0, 0, 0), 24),
    disc('Recessed bezel', .0523, .0497, .008, (0, 0, .014), 24),
    box('Two-bolt mounting tab', (0, -.037, -.016), (.028, .093, .013), .002),
]
for x in [-.009, .009]:
    shell.append(disc('Mounting rivet', .0044, .0039, .0031, (x, -.071, -.007), 8))
color_objects(shell, material('Oxidised white zinc and grey gasket', (.28, .29, .28), .68, .48))

lens = [
    disc('Acrylic lens shoulder', .0486, .0452, .0051, (0, 0, .0164), 24),
    disc('Circular prism field', .0455, .034, .0032, (0, 0, .0194), 24),
    disc('Optical face', .034, .020, .001, (0, 0, .0214), 16),
]
color_objects(lens, material('Reflector acrylic over prismatic foil', (.68, .42, .15), .38, .0))

# Front-facing Blender disc (+Z) becomes negative Z in Three.js. The grate's
# +Z instead becomes +Y, preserving its road-relative axis and handedness.
grate_axes = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))
disc_axes = Matrix(((1, 0, 0), (0, -1, 0), (0, 0, -1)))


def pack(objects, axes):
    """Read evaluated bevelled face normals, with small indices and flat faces."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    points = []
    indices = []
    known = {}
    for obj in objects:
        evaluated = obj.evaluated_get(depsgraph)
        placed = evaluated.matrix_world
        mesh = evaluated.to_mesh()
        mesh.calc_loop_triangles()
        for tri in mesh.loop_triangles:
            face_normal = axes @ (placed.to_3x3() @ tri.normal).normalized()
            for i in tri.vertices:
                p = axes @ (placed @ mesh.vertices[i].co)
                vertex = tuple(round(x, 5) for x in (*p, *face_normal))
                index = known.get(vertex)
                if index is None:
                    index = len(points) // 6
                    known[vertex] = index
                    points.extend(vertex)
                indices.append(index)
        evaluated.to_mesh_clear()
    return {'points': points, 'indices': indices}


out = ROOT / 'assets' / 'track' / 'haruna' / 'hardware.bin'
with out.open('wb') as file:
    file.write(b'HRD1')
    for model in (pack(grate, grate_axes), pack(shell, disc_axes), pack(lens, disc_axes)):
        points, indices = model['points'], model['indices']
        file.write(struct.pack('<II', len(points) // 6, len(indices)))
        for k in range(0, len(points), 6):
            # Preserve the normals of the evaluated, bevelled panels.
            file.write(struct.pack('<6h', *(round(v * 10000) for v in points[k:k + 3]),
                                   *(round(v * 32767) for v in points[k + 3:k + 6])))
        file.write(struct.pack(f'<{len(indices)}H', *indices))
if '--' in sys.argv and sys.argv[-1].endswith('.blend'):
    bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1])
