"""Bake the dense Bayanbulak slope-foot grass colonies in metre-scale Blender."""
from argparse import ArgumentParser
from math import cos, sin
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from graminoids import Plant, blend, export


# Basal foliage height, crown radius, leaf half-width, blade count, culms.
PLANTS = {
    'pasture-needle': ('needle', .47, .49, .0065, 48, 10),
    'pasture-turf': ('fescue', .35, .56, .010, 58, 6),
    'pasture-foxtail': ('meadow', .51, .51, .014, 43, 12),
}


def seed_head(plant, tip, direction, kind, lod, random):
    up = Vector((.39 * direction.x, .39 * direction.y, 1.)).normalized()
    if kind == 'pasture-needle':
        kernel = tip + .031 * up
        plant.tube([tip, kernel, tip + .083 * up], [.002, .011, .0017], 4,
                   blend(plant.tones[2], plant.tones[3], .62))
        if lod != 'far':
            awn = kernel + .067 * direction + .047 * up
            plant.tube([kernel, awn, awn + .088 * direction + .051 * up],
                       [.0019, .0010, .00038], 3, plant.tones[3])
    elif kind == 'pasture-foxtail':
        length = random.uniform(.072, .13)
        rib = .020 if lod == 'far' else random.uniform(.012, .016)
        nodes = [tip, tip + .16 * length * up, tip + .54 * length * up,
                 tip + .85 * length * up, tip + length * up]
        plant.tube(nodes, [rib*.48, rib*.80, rib, rib*.67, rib*.11], 5,
                   blend(plant.tones[2], plant.tones[3], .55))
        if lod == 'near':
            for i in range(6):
                a = i * 2.399963
                offset = Vector((cos(a), sin(a), .2)) * rib
                base = tip + up * ((.13+i*.121) * length)
                plant.tube([base, base + offset + .021 * up, base + 1.28 * offset + .037 * up],
                           [.0033, .004, .0007], 3, plant.tones[3])
    else:
        # A small open panicle above the dense mound of shorter fescue.
        for i in range(5 if lod == 'near' else 2):
            a = i * 2.399963
            side = Vector((cos(a), sin(a), .2)) * (.023 + .006 * (i % 3))
            base = tip + up * (.013 * i)
            node = base + side + .029 * up
            plant.tube([base, node, node + .025 * up],
                       [.0018, .0069, .0024], 3, plant.tones[3])


def make(kind, motif, lod, material, collection):
    palette, height, radius, width, leaves, heads = PLANTS[kind]
    seed = 61213 + 21371 * motif + sum((i+3)*ord(c) for i,c in enumerate(kind))
    random = Random(seed)
    plant = Plant(palette)
    # Three uneven basal crowns grow together on the moist side, with an
    # exposed dry face. Nested crown scales prevent a spherical silhouette.
    crowns = ((-.09, .01, 1.), (.24, .07, .69), (-.22, .19, .56))
    for i in range(leaves):
        j = i % len(crowns)
        cx, cy, strength = crowns[j]
        bearing = i*2.399963 + rnd_angle(random) + .58*motif
        root = (cx + cos(bearing)*random.uniform(.016, .102),
                cy + sin(bearing)*random.uniform(.021, .113))
        lean = random.uniform(.52, 1.2)*radius*(.76 + .26*strength)
        lift = random.uniform(.57, 1.14)*height*strength
        fold = random.uniform(.20, .59)
        spread = width*random.uniform(.65, 1.39)
        curl = random.uniform(-.57, .45)
        dry = random.uniform(.015, .47) + (.22 if j == (motif + 1) % 3 else 0.)
        if lod == 'mid' and i % 2 or lod == 'far' and i % 5:
            continue
        plant.blade(root, bearing, lean, lift, spread*(1 if lod == 'near' else 1.42 if lod == 'mid' else 2.20),
                    fold, curl, 5 if lod == 'near' else 3 if lod == 'mid' else 2,
                    lod == 'near', dry)
    for i in range(heads):
        bearing = i*2.399963 + rnd_angle(random)
        direction = Vector((cos(bearing), sin(bearing), 0))
        root = Vector((random.uniform(-.26, .25), random.uniform(-.16, .19), 0))
        lift = height*random.uniform(1.11, 1.48)
        lean = random.uniform(.068, .236)
        bend = root + .42*lean*direction + Vector((0, 0, .68*lift))
        tip = root + lean*direction + Vector((0, 0, lift))
        if lod == 'mid' and i % 2 or lod == 'far' and i % 4:
            continue
        stem = random.uniform(.0021, .0042)
        plant.tube([root, bend, tip] if lod == 'near' else [root, tip],
                   [stem, stem*.71, stem*.51] if lod == 'near' else [stem*1.31, stem*.68],
                   4 if lod == 'near' else 3, plant.tones[2])
        seed_head(plant, tip, direction, kind, lod, random)
    return plant.object(f'{kind}-{motif}-{lod}', material, collection)


def rnd_angle(random):
    return random.uniform(-.44, .44)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--blend', type=Path)
    parser.add_argument('--input', type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    args.output.mkdir(parents=True, exist_ok=True)
    lods = ('near', 'mid', 'far')
    if args.input:
        bpy.ops.wm.open_mainfile(filepath=str(args.input.resolve()))
        staged = {obj.name: obj for obj in bpy.data.objects if obj.type == 'MESH'}
        masters = {lod: [staged[f'{kind}-{motif}-{lod}'] for kind in PLANTS for motif in range(2)]
                   for lod in lods}
        for objects in masters.values():
            for obj in objects:
                obj.location = (0., 0., 0.)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.scene.unit_settings.system = 'METRIC'
        material = bpy.data.materials.new('Prairie cuticle / leaf pigments')
        material.use_nodes = True
        nodes = material.node_tree.nodes
        color = nodes.new('ShaderNodeVertexColor')
        color.layer_name = 'Leaf pigment'
        material.node_tree.links.new(color.outputs['Color'], nodes['Principled BSDF'].inputs['Base Color'])
        nodes['Principled BSDF'].inputs['Roughness'].default_value = .78
        masters = {}
        for lod in lods:
            collection = bpy.data.collections.new(lod.title())
            bpy.context.scene.collection.children.link(collection)
            masters[lod] = [make(kind, motif, lod, material, collection) for kind in PLANTS for motif in range(2)]
    export(args.output/'pasture-clumps-high.glb', masters['near'] + masters['mid'] + masters['far'])
    export(args.output/'pasture-clumps-low.glb', masters['mid'] + masters['far'])
    if args.blend:
        for lod_index, lod in enumerate(lods):
            for i, obj in enumerate(masters[lod]):
                obj.location = (i//2*2.0, lod_index*4.0+i%2*1.7, 0.0)
        args.blend.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()), compress=True)


if __name__ == '__main__':
    main()
