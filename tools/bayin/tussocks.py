"""Model two overlapping stands of short pasture for the rolling near-field pool."""
from argparse import ArgumentParser
from math import cos, sin, sqrt
from pathlib import Path
from random import Random
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from graminoids import Plant, export


def stand(variant, level, material, collection):
    """Use the same crown centres, wind and lead leaves at both resolutions."""
    plant = Plant('meadow' if variant else 'fescue')
    rng = Random(7913 + variant*1031)
    far = level == 'far'
    for clump in range(8):
        direction = 2.399963 * clump
        spread = .42 * sqrt(clump / 7)
        x = cos(direction) * spread
        y = sin(direction) * spread * (.58 if variant else .86)
        lift = rng.uniform(.29, .69) * (1.-.32*spread)
        slope = rng.uniform(.08, .31)
        dry = rng.uniform(.0, .41)
        for j in range(5):
            a = 2.399963 * j + direction + rng.uniform(-.38, .38)
            # Denser at the crown and shorter at the spreading dry edge.
            stem = (x+.036*cos(a), y+.026*sin(a))
            reach = rng.uniform(.12,.38)
            high = lift * rng.uniform(.69,1.17)
            width = rng.uniform(.007,.015)
            bend = slope + .11 * j / 4
            curl = rng.uniform(-.46,.51)
            tilt = .38 * sin(a)
            if far and (j in (1,3) or (j == 4 and clump % 2)):
                continue
            plant.blade(stem, a-tilt, reach, high, width * (1.47 if far else 1.),
                        bend, curl, 2, False, dry)
    # The tallest grass leans farther in the prevailing direction, without
    # moving the root footprint from the actual ground.
    for point in plant.vertices:
        point.x += point.z * point.z * (.46 if variant else .78)
        point.y += point.z * .17
    return plant.object(f'tussock-{variant}-{level}', material, collection)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--blend', type=Path)
    parser.add_argument('--input', type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    names = [(level, variant) for level in ('mid','far') for variant in range(2)]
    if args.input:
        bpy.ops.wm.open_mainfile(filepath=str(args.input.resolve()))
        stands = [bpy.data.objects[f'tussock-{v}-{level}'] for level,v in names]
        for obj in stands:
            obj.location = (0,0,0)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.scene.unit_settings.system = 'METRIC'
        mat = bpy.data.materials.new('Waxed blade cuticle')
        mat.use_nodes = True
        nodes = mat.node_tree.nodes
        pigment = nodes.new('ShaderNodeVertexColor')
        pigment.layer_name = 'Leaf pigment'
        mat.node_tree.links.new(pigment.outputs['Color'],nodes['Principled BSDF'].inputs['Base Color'])
        nodes['Principled BSDF'].inputs['Roughness'].default_value = .88
        stands = [stand(v,level,mat,bpy.context.collection) for level,v in names]
    args.output.mkdir(parents=True,exist_ok=True)
    export(args.output/'tussocks.glb',stands)
    if args.blend:
        for i,obj in enumerate(stands):
            obj.location = (1.7*(i%2),2.*(i//2),0.)
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()), compress=True)


if __name__ == '__main__':
    main()
