"""Bayanbulak grass strata, in metres. See bayin/vegetation/CREDITS.md."""
from argparse import ArgumentParser
from math import cos, sin, sqrt
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from graminoids import Plant, blend, linear

# Lower leaf groups of the game's existing Poly Haven Grass Medium 01 atlas.
# Pixel edges are inset to keep neighbouring stems out of the lower mips.
LEAVES = [(155, 576, 370, 674), (454, 575, 623, 655),
          (194, 685, 374, 756), (444, 657, 602, 761)]
LAYERS = ('near', 'mid', 'far')
MATERIAL = 'Bent straw and subalpine sedge'


class Sward(Plant):
    def __init__(self, variant):
        super().__init__('meadow' if variant else 'fescue')
        self.uv = []

    def vertex(self, vertex, color, uv=(0., 0.)):
        self.uv.append(uv)
        vertex.z = max(0., vertex.z)
        return super().vertex(vertex, color)

    def crown(self, x, y, a, span, h, lean, arch, turn, tint, patch, level):
        """Root spread, lateral pleat and increasing bend on each leaf fan."""
        u0, v0, u1, v1 = LEAVES[patch]
        steps = {'near': 3, 'mid': 2, 'far': 1}[level]
        previous = None
        for j in range(steps + 1):
            t = j/steps
            row = []
            da = a + turn*t
            tangent = Vector((cos(da), sin(da), 0))
            side = Vector((-sin(da), cos(da), 0))
            for k in range(3):
                d = k-1
                centre = Vector((x+t*t*lean, y+t*t*.28*lean,
                                 h*t*(1+.10*d-.18*d*d)))
                centre += tangent * (span*d*(.35+.19*t))
                centre += side * (arch*(1-d*d) + turn*t*t*.29)
                pigment = blend(linear('566037'), linear('818951'), t**.85)
                pigment = blend(pigment, linear('99895f'), tint*t)
                row.append(self.vertex(centre, pigment,
                                       ((u0+(u1-u0)*k/2)/768, 1-(v1+(v0-v1)*t)/768)))
            if previous:
                self.strips(previous, row)
            previous = row

    def culm(self, origin, angle, height, lean, dry, level):
        # The tip of each culm is a separate, tapering spikelet. Slim straw
        # culms with light awns rise above the greener bent blades.
        toe = Vector((*origin, 0))
        arc = Vector((lean+.07*cos(angle), .3*lean+.07*sin(angle), 0))
        pale = blend(linear('ae9a64'), linear('c3a27b'), dry)
        end = toe + Vector((0, 0, height)) + arc
        rachis = Vector((.038*cos(angle)+.047, .035*sin(angle), .072))
        width = .0037 if level == 'near' else .0052
        self.tube([toe, toe+Vector((0, 0, height*.62))+arc*.27, end],
                  [width, width*.78, width*.59], 3, linear('99924e'))
        self.tube([end, end+rachis*.41, end+rachis],
                  [.004, .012, .0026], 3, pale)
        if level == 'near':
            for k in range(3):
                bearing = angle+2.4*k
                start = end + rachis*(.21*k)
                spray = Vector((.03*cos(bearing)+.039, .032*sin(bearing), .053))
                self.tube([start, start+spray*.56, start+spray],
                          [.0022, .0054, .001], 3, pale)

    def object(self, name, material, collection):
        obj = super().object(name, material, collection)
        uv = obj.data.uv_layers.new(name='Clump scan')
        for loop in obj.data.loops:
            uv.data[loop.index].uv = self.uv[loop.vertex_index]
        return obj


def stand(variant, level, material, collection):
    """All tiers retain identical roots and outer fans in the same wind."""
    plant = Sward(variant)
    rng = Random(7913 + variant*1031)
    for i in range(6):
        a = 2.39996323 * i + variant*.8
        r = .43 * sqrt(i/5)
        x, y = cos(a)*r, sin(a)*r*(.79 if variant else 1)
        lift = rng.uniform(.36, .55) * (1.-.18*r)
        lean = rng.uniform(.052, .132)
        dry = rng.uniform(.0, .43) * (.54 if variant else 1.)
        plant.crown(x, y, a+.62, rng.uniform(.51, .79), lift*.76, lean,
                    rng.uniform(.08, .18), rng.uniform(-.35, .35), dry,
                    (i+variant) % len(LEAVES), level)
        for j in range(5):
            bearing = a + 2.4*j + rng.uniform(-.27, .27)
            stem = (x+.063*cos(bearing), y+.05*sin(bearing))
            reach = rng.uniform(.06, .24)
            high = lift*rng.uniform(.79, 1.41)
            w = rng.uniform(.0056, .0093)
            bend, curl = rng.uniform(.08, .34), rng.uniform(-.43, .45)
            if level == 'near' or level == 'mid' and j in (0, 2):
                plant.blade(stem, bearing, reach, high, w*(1.28 if level == 'mid' else 1), bend, curl,
                            3 if level == 'near' else 2, False, dry)
        if level == 'near' and i in (0, 2, 5) or level == 'mid' and i == 0:
            plant.culm((x, y), a, lift+.10, lean, dry, level)
    return plant.object(f'tussock-{variant}-{level}', material, collection)


def authoring_material(material):
    """Pack the cutout into the work file only. The game shares the CC0 atlas."""
    material.use_fake_user = True
    preview = material.copy()
    preview.name = 'Editable turf with Grass Medium 01 opacity'
    texture = Path(__file__).resolve().parents[2] / 'assets/terrain/verge-grass.webp'
    nodes = preview.node_tree.nodes
    link = preview.node_tree.links.new
    photo = nodes.new('ShaderNodeTexImage')
    photo.image = bpy.data.images.load(str(texture))
    photo.image.pack()
    photo.location = (-770, -200)
    coord = nodes.new('ShaderNodeUVMap')
    coord.uv_map = 'Clump scan'
    coord.location = (-1050, -200)
    split = nodes.new('ShaderNodeSeparateXYZ')
    split.location = (-740, -550)
    stem = nodes.new('ShaderNodeMath')
    stem.location = (-500, -550)
    stem.operation = 'LESS_THAN'
    stem.inputs[1].default_value = .01
    opacity = nodes.new('ShaderNodeMath')
    opacity.location = (-260, -300)
    opacity.operation = 'MAXIMUM'
    link(coord.outputs[0], photo.inputs['Vector'])
    link(coord.outputs[0], split.inputs[0])
    link(split.outputs[0], stem.inputs[0])
    link(photo.outputs['Alpha'], opacity.inputs[0])
    link(stem.outputs[0], opacity.inputs[1])
    link(opacity.outputs[0], nodes['Principled BSDF'].inputs['Alpha'])
    return preview


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--blend', type=Path)
    parser.add_argument('--input', type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    names = [(level, variant) for level in LAYERS for variant in range(2)]
    if args.input:
        bpy.ops.wm.open_mainfile(filepath=str(args.input.resolve()))
        stands = [bpy.data.objects[f'tussock-{v}-{level}'] for level, v in names]
        for obj in stands:
            obj.location = (0, 0, 0)
            if MATERIAL in bpy.data.materials:
                obj.data.materials[0] = bpy.data.materials[MATERIAL]
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.scene.unit_settings.system = 'METRIC'
        mat = bpy.data.materials.new(MATERIAL)
        mat.use_nodes = True
        nodes = mat.node_tree.nodes
        pigment = nodes.new('ShaderNodeVertexColor')
        pigment.layer_name = 'Leaf pigment'
        mat.node_tree.links.new(pigment.outputs['Color'], nodes['Principled BSDF'].inputs['Base Color'])
        nodes['Principled BSDF'].inputs['Roughness'].default_value = .9
        stands = [stand(v, level, mat, bpy.context.collection) for level, v in names]
    args.output.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in stands:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = stands[0]
    bpy.ops.export_scene.gltf(filepath=str(args.output/'tussocks.glb'), export_format='GLB',
                              use_selection=True, export_yup=True, export_texcoords=True,
                              export_normals=True, export_vertex_color='ACTIVE',
                              export_materials='EXPORT', export_animations=False)
    if args.blend:
        args.blend.parent.mkdir(parents=True, exist_ok=True)
        preview = authoring_material(stands[0].data.materials[0])
        for i, obj in enumerate(stands):
            obj.data.materials[0] = preview
            obj.location = (2.1*(i % 2), 2.*(i//2), 0.)
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()), compress=True)


if __name__ == '__main__':
    main()
