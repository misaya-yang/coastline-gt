"""Build editable Blender conifers, glTF interchange and the runtime LOD packs."""
import gzip
import json
from pathlib import Path
import struct
import sys

import bpy

SOURCE, EDITABLE = map(Path, sys.argv[sys.argv.index('--') + 1:])
RUNTIME = Path(__file__).resolve().parents[2] / 'assets/terrain/alpine-biome'


def triples(values):
    return list(zip(values[0::3], values[1::3], values[2::3]))


def material(name, diffuse, normal, cutout):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = not cutout
    tree = mat.node_tree
    shader = tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = .9
    maps = []
    for file in (diffuse, normal):
        node = tree.nodes.new('ShaderNodeTexImage')
        node.image = bpy.data.images.load(str(RUNTIME/file), check_existing=True)
        node.image.pack()
        maps.append(node)
    color, bump = maps
    tree.links.new(color.outputs['Color'], shader.inputs['Base Color'])
    if cutout:
        tree.links.new(color.outputs['Alpha'], shader.inputs['Alpha'])
        mat.surface_render_method = 'DITHERED'
    bump.image.colorspace_settings.name = 'Non-Color'
    tangent = tree.nodes.new('ShaderNodeNormalMap')
    tangent.inputs['Strength'].default_value = .65 if cutout else .82
    tree.links.new(bump.outputs['Color'], tangent.inputs['Color'])
    tree.links.new(tangent.outputs['Normal'], shader.inputs['Normal'])
    return mat


def build(model, mats, collection):
    points = [(x, -z, y) for x, y, z in triples(model['position'])]
    faces = triples(model['index'])
    mesh = bpy.data.meshes.new(model['name'])
    mesh.from_pydata(points, [], faces)
    mesh.update()
    color = mesh.color_attributes.new(name='Shade', type='FLOAT_COLOR', domain='POINT')
    for item, rgb in zip(color.data, triples(model['color'])):
        item.color = (*rgb, 1)
    uv = mesh.uv_layers.new(name='UVMap')
    mapped = list(zip(model['uv'][0::2], model['uv'][1::2]))
    for polygon in mesh.polygons:
        polygon.use_smooth = True
        for loop in polygon.loop_indices:
            uv.data[loop].uv = mapped[mesh.loops[loop].vertex_index]
    obj = bpy.data.objects.new(model['name'], mesh)
    collection.objects.link(obj)
    species, variant, mode, _ = model['name'].split('-')
    obj.location = (('spruce', 'larch', 'juvenile', 'fir').index(species)*7.5,
                    int(variant)*6.5+16*(mode=='far'),0)
    surface = 'forks' if species != 'larch' and model['part'] == 'needles' else model['part']
    mesh.materials.append(mats[surface])
    scale_v = 5 if model['part'] == 'wood' else 1
    packed = bytearray(struct.pack('>4s', b'CLDG'))
    packed.extend(struct.pack('<II', len(points), len(model['index'])))
    for p, vert, uq, shade in zip(points, mesh.vertices, mapped, triples(model['color'])):
        x, z, y = p
        nx, nz, ny = vert.normal
        u, v = uq
        packed.extend(struct.pack('<hhhbbbBHH', round(x*3000), round(y*3000), round(-z*3000),
                                  round(nx*127), round(ny*127), round(-nz*127), round(min(1,max(0,shade[0]))*255),
                                  round(u*65535), round(max(0, v)*65535/scale_v)))
    packed.extend(struct.pack(f'<{len(model["index"])}H', *model['index']))
    return packed


bpy.ops.wm.read_factory_settings(use_empty=True)
EDITABLE.mkdir(exist_ok=True, parents=True)
mats = {
    'wood': material('Trunk photography / Tuytel CC0', 'limb-color.webp', 'limb-normal.webp', False),
    'needles': material('Fir needles / Tuytel CC0', 'needle-branch.webp', 'needle-normal.webp', True),
    'forks': material('Drooping branch forks / Tuytel CC0', '../woodland-v98/fir-laterals.webp',
                      '../woodland-v98/fir-sprays-normal.webp', True),
}
collections = {}
for mode in ('near', 'far'):
    col = bpy.data.collections.new(mode)
    bpy.context.scene.collection.children.link(col)
    collections[mode] = col
parts = {'near': [], 'far': []}
for model in json.loads(SOURCE.read_text()):
    mode = model['name'].split('-')[2]
    parts[mode].append(build(model, mats, collections[mode]))
for mode, slices in parts.items():
    data = bytearray(struct.pack('<4sI', b'ACG2', len(slices)))
    for piece in slices:
        data.extend(struct.pack('<I', len(piece)))
        data.extend(piece)
    (RUNTIME/f'{mode}.geo.gz').write_bytes(gzip.compress(bytes(data), compresslevel=9, mtime=0))
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(EDITABLE/'alpine-conifers.blend'), compress=True)
bpy.ops.export_scene.gltf(filepath=str(EDITABLE/'alpine-conifers.glb'), export_format='GLB', export_yup=True,
                          export_texcoords=True, export_normals=True, export_vertex_color='ACTIVE')
