"""Author the metre-scale Bayanbulak grasses and export both runtime tiers.

Blender --background --factory-startup --python-exit-code 1 \
  --python tools/bayin/graminoids.py -- --output assets/terrain/bayin/vegetation \
  --blend /tmp/bayin-graminoids.blend
"""
from argparse import ArgumentParser
from math import cos, pi, sin, sqrt
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector


PALETTES = {
    'needle': ('5d5837', '818555', 'ad9b60', 'bba878'),
    'fescue': ('514e37', '7e844e', '9f9564', 'b6a875'),
    'meadow': ('49553a', '76884a', 'a7a867', 'b6ae74'),
    'sedge': ('3d4930', '647e43', '9da25b', '80734a'),
    'rush': ('41432c', '677846', 'a6a56d', '927a56'),
    'bank': ('474431', '68764a', '969d5f', 'ae975f'),
}
# Height, span and blade width are in metres. Runtime instance scales adapt
# these related clumps to dry benches, flood meadows and shoreline shelves.
SHAPES = {
    'needle': (.48, .25, .0085, 16, 4),
    'fescue': (.31, .35, .009, 19, 3),
    'meadow': (.27, .36, .014, 18, 3),
    'sedge': (.71, .40, .014, 17, 5),
    'rush': (.62, .25, .0075, 15, 5),
    'bank': (.22, .33, .012, 19, 2),
}
TAU = 2 * pi


def linear(hex_color):
    def convert(value):
        return value / 12.92 if value <= .04045 else ((value + .055) / 1.055) ** 2.4
    return tuple(convert(int(hex_color[i:i + 2], 16) / 255) for i in (0, 2, 4))


def blend(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


class Plant:
    def __init__(self, kind):
        self.vertices = []
        self.faces = []
        self.colors = []
        self.tones = [linear(value) for value in PALETTES[kind]]

    def vertex(self, vertex, color):
        index = len(self.vertices)
        self.vertices.append(vertex)
        self.colors.append((*color, 1))
        return index

    def strips(self, a, b):
        self.faces.extend((a[i], a[i + 1], b[i + 1], b[i]) for i in range(len(a) - 1))

    def tube(self, positions, radii, sides, color):
        previous = None
        for i, (point, radius) in enumerate(zip(positions, radii)):
            forward = (Vector(positions[min(i + 1, len(positions) - 1)]) -
                       Vector(positions[max(0, i - 1)])).normalized()
            side = forward.cross(Vector((1, 0, 0))).normalized()
            across = side.cross(forward)
            ring = [self.vertex(Vector(point) + radius * (side * cos(a * TAU / sides) +
                     across * sin(a * TAU / sides)), color) for a in range(sides)]
            if previous:
                self.strips(previous + [previous[0]], ring + [ring[0]])
            previous = ring
        self.faces.append(tuple(previous))

    def blade(self, origin, bearing, reach, height, width, fold, curl, steps, broad, tint):
        previous = None
        for i in range(steps + 1):
            t = i / steps
            direction = bearing + curl * t * t
            travel = reach * t ** 1.47
            lift = height * (t - fold * t ** 3)
            centre = Vector((origin[0] + travel * cos(direction),
                             origin[1] + travel * sin(direction), lift))
            leaf_side = Vector((-sin(direction), cos(direction), .10 * sin(t * 3)))
            w = width * (.19 + 1.1 * sin(pi * min(.999, t)) ** .72)
            green = blend(self.tones[0], self.tones[1], min(1, .21 + t * 2.1))
            color = blend(green, self.tones[2], min(.82, tint + .30 * t ** 1.7))
            if i == steps:
                point = self.vertex(centre, color)
                self.faces.extend((previous[j], previous[j + 1], point) for j in range(len(previous) - 1))
                break
            left, right = self.vertex(centre - leaf_side * w, color), self.vertex(centre + leaf_side * w, color)
            current = [left, self.vertex(centre + Vector((0, 0, .22 * w)), blend(color, self.tones[2], .14)), right] if broad else [left, right]
            if previous:
                self.strips(previous, current)
            previous = current

    def seed(self, root, height, bearing, heft, kind, detail, rnd):
        east, north = cos(bearing), sin(bearing)
        r = .0018 + heft * .16
        tip = Vector((root[0] + east * .095, root[1] + north * .095, height))
        start = Vector((*root, 0))
        bend = Vector((root[0] + east * .024, root[1] + north * .024, height * .61))
        self.tube([start, bend, tip] if detail else [start, tip],
                  [r, r * .63, r * .36] if detail else [r, r * .46], 3, self.tones[2])
        if kind == 'needle':
            # Long reflexed awns balance the short kernel on each Stipa culm.
            kernel = tip - Vector((east * .003, north * .003, .025))
            shoulder = tip + Vector((east * .013, north * .013, .011))
            self.tube([kernel, shoulder, tip + Vector((east * .029, north * .029, .026))],
                      [heft * .47, heft * .52, heft * .19], 3, self.tones[3])
            if detail:
                a = shoulder + Vector((east * .072, north * .072, .064))
                b = a + Vector((east * .100, north * .100, .046))
                self.tube([shoulder, a, b], [.0014, .0008, .00034], 3, self.tones[3])
        elif kind in ('sedge', 'rush', 'fescue', 'meadow', 'bank'):
            count = (4 if detail else 2) if kind in ('rush', 'sedge') else (3 if detail else 1)
            for j in range(count):
                a = j * 2.4 + bearing
                offset = heft * rnd.uniform(.5, 1.9)
                lower = tip - Vector((0, 0, .014 + j * .037))
                knot = lower + Vector((cos(a) * offset, sin(a) * offset, offset * 1.20 + .026))
                apex = knot + Vector((cos(a) * offset * .5, sin(a) * offset * .5, offset * .9 + .017))
                self.tube([lower, knot, apex], [heft * .21, heft * .50, heft * .095], 3, self.tones[3])

    def object(self, name, material, collection):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.validate(verbose=False)
        mesh.update()
        paint = mesh.color_attributes.new(name='Leaf pigment', type='BYTE_COLOR', domain='POINT')
        for i, tone in enumerate(self.colors):
            paint.data[i].color = tone
        for face in mesh.polygons:
            face.use_smooth = True
        mesh.materials.append(material)
        obj = bpy.data.objects.new(name, mesh)
        collection.objects.link(obj)
        obj['root_plane_m'] = 0.0
        return obj


def make(kind, motif, lod, material, collection):
    height, radius, width, leaves, heads = SHAPES[kind]
    seed = 4811 + motif * 4211 + sum(ord(c) * j for j, c in enumerate(kind, 1))
    rnd = Random(seed)
    p = Plant(kind)
    for i in range(leaves):
        bearing = i * 2.399963 + motif * .31 + rnd.uniform(-.36, .36)
        origin = (cos(bearing) * rnd.uniform(.012, .09), sin(bearing) * rnd.uniform(.015, .10))
        lift = height * rnd.uniform(.31, .89) * (1.1 if kind in ('sedge', 'rush') and i % 3 == 0 else 1)
        reach = radius * rnd.uniform(.48, 1.27)
        w = width * rnd.uniform(.62, 1.24)
        fold = rnd.uniform(.17, .59) if kind != 'rush' else rnd.uniform(.07, .22)
        curl = rnd.uniform(-.46, .49)
        tint = rnd.uniform(.04, .41) + (.17 if i % 5 == 1 and kind in ('needle', 'fescue') else 0)
        if (lod == 'mid' and i % 3 == 0) or (lod == 'far' and i % 3 != 1):
            continue
        p.blade(origin, bearing, reach, lift, w * (1 if lod == 'near' else 1.35 if lod == 'mid' else 1.85),
                fold, curl, 5 if lod == 'near' else 3 if lod == 'mid' else 2,
                lod == 'near' and kind in ('meadow', 'sedge', 'bank'), tint)
    for i in range(heads):
        bearing = TAU * i / heads + rnd.uniform(-.38, .38)
        root = (rnd.uniform(-.10, .10), rnd.uniform(-.09, .09))
        lift = height * rnd.uniform(.72, 1.09)
        heft = rnd.uniform(.007, .019)
        if (lod == 'far' and i > 0) or (lod == 'mid' and i % 3 == 2):
            continue
        p.seed(root, lift, bearing, heft, kind, lod == 'near', rnd)
    return p.object(f'{kind}-{motif}-{lod}', material, collection)


def export(target, objects):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(filepath=str(target), export_format='GLB', use_selection=True,
                              export_yup=True, export_texcoords=False, export_normals=True,
                              export_vertex_color='ACTIVE', export_materials='EXPORT', export_animations=False)


def main():
    p = ArgumentParser(description=__doc__)
    p.add_argument('--output', type=Path, required=True)
    p.add_argument('--blend', type=Path, required=True)
    args = p.parse_args(sys.argv[sys.argv.index('--') + 1:])
    args.output.mkdir(parents=True, exist_ok=True)
    args.blend.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    material = bpy.data.materials.new('Matte graminoid cuticles')
    material.diffuse_color = (.28, .31, .17, 1)
    material.roughness = .86
    material.use_nodes = True
    shader_nodes = material.node_tree.nodes
    color = shader_nodes.new('ShaderNodeVertexColor')
    color.layer_name = 'Leaf pigment'
    material.node_tree.links.new(color.outputs['Color'], shader_nodes['Principled BSDF'].inputs['Base Color'])
    shader_nodes['Principled BSDF'].inputs['Roughness'].default_value = .86
    masters = {}
    for lod in ('near', 'mid', 'far'):
        collection = bpy.data.collections.new(f'{lod.title()} meshes')
        bpy.context.scene.collection.children.link(collection)
        masters[lod] = [make(kind, motif, lod, material, collection) for kind in SHAPES for motif in range(2)]
    export(args.output / 'graminoids-high.glb', masters['near'] + masters['mid'] + masters['far'])
    export(args.output / 'graminoids-low.glb', masters['mid'] + masters['far'])
    for lod, objects in masters.items():
        for i, obj in enumerate(objects):
            obj.location.x = (i // 2) * 1.32
            obj.location.y = (i % 2) * 1.5 + {'near': 0, 'mid': 4, 'far': 8}[lod]
    bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()), compress=True)


if __name__ == '__main__':
    main()
