"""Build editable broken andesite-like outcrops from three existing CC0 scans.

Run with Blender in background mode. An optional path after -- saves the
editable assembly with its source texture. Packed geometry retains source UV.
"""
from collections import namedtuple
import gzip
from pathlib import Path
import struct
import sys

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
REGION = ROOT / 'assets/terrain/regions'
DEST = ROOT / 'assets/terrain/haruna-geology'
Piece = namedtuple('Piece', 'source center size yaw pitch roll')


def scan(name):
    raw = (REGION / f'akina-moss-{name}.geo').read_bytes()
    magic, count, indices = struct.unpack_from('<4sII', raw)
    if magic != b'CLDG' or len(raw) != 12+14*count+2*indices:
        raise ValueError(f'Invalid geometry for rock moss {name}')
    vertex = [struct.unpack_from('<3h3b x 2H', raw, 12+14*i) for i in range(count)]
    corners = struct.unpack_from(f'<{indices}H', raw, 12+14*count)
    points = [Vector((x/3000, -z/3000, y/3000)) for x,y,z,*_ in vertex]
    min_x, max_x = min(v.x for v in points), max(v.x for v in points)
    min_y, max_y = min(v.y for v in points), max(v.y for v in points)
    min_z, max_z = min(v.z for v in points), max(v.z for v in points)
    center = Vector(((min_x+max_x)/2, (min_y+max_y)/2, (min_z+max_z)/2))
    width = max(max_x-min_x, max_y-min_y)
    mesh = bpy.data.meshes.new(f'Rock Moss Set 01 source {name}')
    mesh.from_pydata([(v-center)/width for v in points], [],
                     [corners[i:i+3] for i in range(0,len(corners),3)])
    mesh.update()
    uv = mesh.uv_layers.new(name='Photogrammetry')
    for loop in mesh.loops:
        *_, u, v = vertex[loop.vertex_index]
        uv.data[loop.index].uv = (u/65535,v/65535)
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    mesh.normals_split_custom_set_from_vertices([(x/127,-z/127,y/127) for _,_,_,x,y,z,*_ in vertex])
    return mesh


# Three different fracture layouts. Each shape's base and upslope seam are
# buried. The faces lean and overlap, but the upper plates are supported.
FORMATIONS = {
    'split': [
        Piece('a', (-.30,.06,.01), (1.39,1.42,1.89), .23,.09,-.27),
        Piece('c', (.42,-.03,-.02), (1.25,1.50,1.49), -.81,-.11,.22),
        Piece('b', (.03,.40,.43), (1.32,1.03,1.12), .51,.16,.14),
        Piece('b', (-.47,-.29,-.29), (.80,.62,.68), -.52,.11,-.16),
    ],
    'brow': [
        Piece('b', (-.18,.17,-.06), (1.49,1.62,2.20), -.34,.31,-.14),
        Piece('a', (.46,-.04,.04), (1.25,1.02,1.48), .72,-.22,.22),
        Piece('c', (.07,-.25,-.31), (1.67,1.14,1.12), -1.02,.20,-.16),
        Piece('a', (-.53,.42,.16), (.86,1.0,1.30), 1.18,.22,.18),
    ],
    'broken': [
        Piece('c', (-.35,.36,.25), (1.39,1.33,1.88), .71,.22,-.29),
        Piece('b', (.41,.34,.12), (1.09,1.17,1.47), -.51,.16,-.21),
        Piece('a', (-.07,-.06,-.28), (1.61,1.19,1.30), -.79,.16,.22),
        Piece('c', (.49,-.29,-.24), (.79,.82,1.19), 1.13,-.12,.12),
        Piece('b', (-.55,-.22,-.37), (.66,.75,.72), -.8,.25,.21),
    ],
}


def assemble(collection, templates, material, pieces):
    result = []
    for piece in pieces:
        mesh = templates[piece.source].copy()
        mesh.materials.append(material)
        obj = bpy.data.objects.new(f'Lens / scan {piece.source}', mesh)
        collection.objects.link(obj)
        obj.location = piece.center
        obj.rotation_euler = (piece.pitch, piece.roll, piece.yaw)
        obj.scale = piece.size
        result.append(obj)
    return result


def export(name, objects):
    packed = []
    index = []
    lookup = {}
    scene = bpy.context.evaluated_depsgraph_get()
    for obj in objects:
        built = obj.evaluated_get(scene)
        mesh = built.to_mesh()
        try:
            mesh.calc_loop_triangles()
            normals = built.matrix_world.to_3x3().inverted().transposed()
            # Keep the photographed UV islands and the split normals.
            for tri in mesh.loop_triangles:
                for loop in tri.loops:
                    point = built.matrix_world @ mesh.vertices[mesh.loops[loop].vertex_index].co
                    normal = (normals @ mesh.corner_normals[loop].vector).normalized()
                    uv = mesh.uv_layers.active.data[loop].uv
                    key = (
                        round(point.x*3000), round(point.z*3000), round(-point.y*3000),
                        round(normal.x*127), round(normal.z*127), round(-normal.y*127),
                        round(max(0,min(1,uv.x))*65535), round(max(0,min(1,uv.y))*65535),
                    )
                    if key not in lookup:
                        lookup[key] = len(packed)
                        packed.append(struct.pack('<3h3b x 2H', *key))
                    index.append(lookup[key])
        finally:
            built.to_mesh_clear()
    header = struct.pack('<4sII', b'CLDG', len(packed), len(index))
    data = header + b''.join(packed) + struct.pack(f'<{len(index)}H', *index)
    (DEST / f'{name}.geo.gz').write_bytes(gzip.compress(data,9,mtime=0))
    print(f'{name}: {len(packed)} vertices, {len(index)//3} triangles')


def make_material():
    mat = bpy.data.materials.new('Rock Moss Set 01 / diffuse and surface normals')
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    surface = nodes.get('Principled BSDF')
    surface.inputs['Roughness'].default_value = .94
    diffuse = nodes.new('ShaderNodeTexImage')
    diffuse.image = bpy.data.images.load(str(REGION / 'akina-moss-color.webp'))
    diffuse.image.pack()
    mat.node_tree.links.new(diffuse.outputs['Color'], surface.inputs['Base Color'])
    normal = nodes.new('ShaderNodeTexImage')
    normal.image = bpy.data.images.load(str(REGION / 'akina-moss-normal.webp'))
    normal.image.colorspace_settings.name = 'Non-Color'
    normal.image.pack()
    node = nodes.new('ShaderNodeNormalMap')
    node.inputs['Strength'].default_value = .65
    mat.node_tree.links.new(normal.outputs['Color'],node.inputs['Color'])
    mat.node_tree.links.new(node.outputs['Normal'],surface.inputs['Normal'])
    return mat


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scans = {name: scan(name) for name in 'abc'}
    material = make_material()
    for i,(name, pieces) in enumerate(FORMATIONS.items()):
        collection = bpy.data.collections.new(f'Haruna / {name}')
        bpy.context.scene.collection.children.link(collection)
        objects = assemble(collection, scans, material, pieces)
        bpy.context.view_layer.update()
        export(name+'-high', objects)
        for obj in objects:
            decimate = obj.modifiers.new('Distance detail', 'DECIMATE')
            decimate.ratio = .47
        bpy.context.view_layer.update()
        export(name+'-low', objects)
        for obj in objects:
            obj.modifiers.clear()
            obj.location.x += i*3.5
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if args:
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(args[0]).resolve()))


main()
