"""Convert two Poly Haven Shrub 02 forms to Coastline GT's local CLDG format.

Run Blender in background with shrub_02_1k.blend open and pass the output
directory after --. Use --atlas with Pillow to pack the original photo maps.
"""

import gzip
from collections import defaultdict
from pathlib import Path
import struct
import sys


def widen_leaves(mesh, positions):
    import numpy as np
    from mathutils import Vector

    # Poly Haven's leaf surfaces are separate connected components of at
    # most 22 vertices. Broaden each leaf around its own longitudinal axis
    # to suit the evergreen foliage while keeping its stem and atlas UVs.
    links = defaultdict(list)
    for edge in mesh.edges:
        a, b = edge.vertices
        links[a].append(b)
        links[b].append(a)
    remaining = set(links)
    while remaining:
        component = [remaining.pop()]
        for vertex in component:
            for next_vertex in links[vertex]:
                if next_vertex in remaining:
                    remaining.remove(next_vertex)
                    component.append(next_vertex)
        if len(component) > 28:
            continue
        points = np.array([positions[vertex] for vertex in component])
        middle = points.mean(axis=0)
        local = points - middle
        _, axes = np.linalg.eigh(local.T @ local)
        width = axes[:, 1]
        for vertex, point, offset in zip(component, points, local @ width):
            positions[vertex] = Vector(point + .51 * offset * width)


def bake_meshes(output):
    import bpy

    for variant in ('a', 'c'):
        for source_lod, tier in [(1, 'near'), (2, 'mid')]:
            obj = bpy.data.objects[f'shrub_02_{variant}_LOD{source_lod}']
            mesh = obj.data
            mesh.calc_loop_triangles()
            uvs = mesh.uv_layers.active.data
            rotation = obj.matrix_world.to_3x3()
            transform_normal = rotation.inverted().transposed()
            positions = [rotation @ vertex.co for vertex in mesh.vertices]
            widen_leaves(mesh, positions)
            ground = min(vertex.z for vertex in positions)
            keys = {}
            indices = []
            for face in mesh.loop_triangles:
                for corner in face.loops:
                    vertex = positions[mesh.loops[corner].vertex_index]
                    normal = (transform_normal @ mesh.corner_normals[corner].vector).normalized()
                    uv = uvs[corner].uv
                    data = (
                        round(3000 * vertex.x), round(3000 * (vertex.z - ground)), round(-3000 * vertex.y),
                        round(127 * normal.x), round(127 * normal.z), round(-127 * normal.y),
                        *(round(65535 * min(1, max(0, channel))) for channel in uv),
                    )
                    indices.append(keys.setdefault(data, len(keys)))

            payload = bytearray(struct.pack('<4sII', b'CLDG', len(keys), len(indices)))
            for key in keys:
                payload.extend(struct.pack('<3h3bx2H', *key))
            payload.extend(struct.pack(f'<{len(indices)}H', *indices))
            path = output / f'salal-{variant}-{tier}.geo.gz'
            path.write_bytes(gzip.compress(payload, compresslevel=9, mtime=0))
            print(path.name, len(indices) // 3, 'triangles', path.stat().st_size, 'bytes')


def bake_atlas(source, output):
    from PIL import Image

    color = Image.open(source / 'shrub_02_diff_1k.jpg').convert('RGBA')
    alpha = Image.open(source / 'shrub_02_alpha_1k.png').point(lambda value: value * (255 / 65535)).convert('L')
    # The left fifth of the atlas contains photographed twigs and bark.
    # Grade the leathery leaf surfaces separately before prefiltering.
    x = round(color.width * .218)
    swatch = color.crop((x, 0, color.width, color.height))
    red, green, blue, _ = swatch.split()
    color.paste(Image.merge('RGB', (
        red.point(lambda n: n * 1.02 + 4),
        green.point(lambda n: n * 1.10 + 9),
        blue.point(lambda n: n * 1.01 + 3),
    )), (x, 0))
    color.putalpha(alpha)
    color.thumbnail((768, 768), Image.Resampling.LANCZOS)
    color.save(output / 'salal-color.webp', quality=89, method=6, exact=True)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    if len(args) == 3 and args[0] == '--atlas':
        bake_atlas(Path(args[1]), Path(args[2]))
    elif len(args) == 1:
        bake_meshes(Path(args[0]))
    else:
        raise SystemExit(__doc__)
