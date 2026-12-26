"""Build the nearby Alder Mill vine maple's stems and forked crown geometry.

Blender -b -t 4 --python tools/alder-north-fork/bake-maple.py -- --editable FILE
Pass --source FILE to export edited wood and leaf vertices without regenerating.
"""
import argparse
import gzip
import math
from pathlib import Path
import random
import struct
import sys

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[2]
DESTINATION = ROOT / 'assets/terrain/woodland-v98'


def vector(x, y, z):
    return Vector((x, y, z))


def add_tube(points, radii, verts, faces, count, bark_uv):
    base = len(verts)
    length = sum((b-a).length for a,b in zip(points,points[1:]))
    distance = 0.
    # Keep one UV seam along each stem. Duplicating the last vertex on
    # each ring lets the packed engine format keep a single UV per vertex.
    stride = count+1
    for j, (center, radius) in enumerate(zip(points, radii)):
        if j:
            distance += (center-points[j-1]).length
        axis = (points[min(j + 1, len(points) - 1)] - points[max(j - 1, 0)]).normalized()
        normal = axis.cross(vector(.17, -.95, .22)).normalized()
        tangent = axis.cross(normal).normalized()
        for i in range(stride):
            angle = math.tau * (i%count) / count
            verts.append(center + radius * (normal * math.cos(angle) + tangent * math.sin(angle)))
            bark_uv.append((i/count, distance/max(1.,length)))
            if j and i:
                a = base + (j - 1) * stride + i - 1
                faces.append((a,a+1,a+1+stride,a+stride))


def shoot(base, direction, length, twist, tile, verts, faces, uv, detailed=False):
    """Curve the tip and arch both flanks around a real twig axis."""
    axis = direction.normalized()
    side = axis.cross(vector(0, 0, 1)).normalized()
    up = side.cross(axis).normalized()
    first = len(verts)
    rows = (0.,.34,.68,1.) if detailed else (0.,.56,1.)
    for j,t in enumerate(rows):
        a = twist+.47*(t-.42)
        width = side*math.cos(a)+up*math.sin(a)
        height = width.cross(axis)
        at = base+axis*length*t+up*(length*(.09*math.sin(math.pi*t)-.13*t*t))
        for k in (-1,0,1):
            reach = k*length*(.48+.07*math.sin(j+tile))
            verts.append(at+width*reach-height*abs(reach)*(.43-.26*t))
            uv.append(((tile+.022+.956*(k+1)/2)/4,.02+.967*t))
        if j:
            n = first+3*j
            faces.extend(((n-3,n-2,n+1,n),(n-2,n-1,n+2,n+1)))


def make_mesh(name, verts, faces, tint, uv=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    if uv:
        layer = mesh.uv_layers.new(name='Tree Small 02 '+('bark' if 'wood' in name else 'leaf clusters'))
        for loop in mesh.loops:
            layer.data[loop.index].uv = uv[loop.vertex_index]
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*tint, 1)
    mesh.materials.append(mat)
    return obj


def maple(tier):
    low = tier == 'low'
    rng = random.Random(14613)
    wood, stems, leaves, leaf_faces, uv = [], [], [], [], []
    bark_uv = []
    for k in range(4):
        angle = 2.399963 * k + .34
        spread = .38 + .20 * rng.random()
        base = .78 + .20 * rng.random()
        wave = vector(math.cos(angle), math.sin(angle), 0)
        broad = vector(-wave.y, wave.x, 0)

        def sweep(t):
            tilt = (math.sin(t * 2.6) * .55 + .45 * t) * spread
            return wave * tilt + broad * (.091 * math.sin(t * 4.3 + k) * t) + vector(0, 0, base * t)
        trunk = [vector(wave.x * .045, wave.y * .045, -.043)]
        trunk.extend(sweep(t) for t in (.04, .18, .36, .51, .69, .86, 1))
        add_tube(trunk, [.025, .026, .021, .017, .014, .009, .004, .001], wood, stems, 5 if low else 7,bark_uv)
        for j, t in enumerate((.43, .57, .70, .83, .96)):
            turn = angle + (-1)**j * (.47 + j * .27)
            axis = vector(math.cos(turn), math.sin(turn), .33 + .28 * rng.random())
            origin = sweep(t)
            length = (.22 + .19 * math.sin(t * 3.7)) * (.81 + .38 * rng.random())
            elbow = origin + axis * length * .52
            fork = origin + axis * length * .82
            tip = origin + axis * length
            add_tube([origin, elbow, fork, tip], [.010, .006, .003, .001], wood, stems, 4 if low else 6,bark_uv)
            for n in range(4):
                heading = turn + (-1)**n * (.68 + .31 * n)
                side = vector(math.cos(heading), math.sin(heading), .27 + rng.random() * .47)
                spur = elbow.lerp(tip, (n + .42) / 4)
                reach = (.081 + .16 * rng.random()) * (1 - .25 * t)
                tail = spur + side * reach
                if not low or n % 2 == 0:
                    add_tube([spur, spur.lerp(tail, .56), tail], [.0033, .0023, .00085], wood, stems, 3 if low else 4,bark_uv)
                shoot(spur,side,reach*(1.49 if low else 1.23),.42*(-1)**n,
                      (j+n)%4,leaves,leaf_faces,uv,not low)
                for m in range(5):
                    yaw = heading + (-1)**m * (.46 + .86 * rng.random())
                    direction = vector(math.cos(yaw), math.sin(yaw), .11 + rng.random() * .56)
                    root = spur.lerp(tail, (m + 1) / 5)
                    radius = .052 + .036 * rng.random()
                    roll = rng.uniform(-.62, .62)
                    if not low or m==2 and n%2==0:
                        shoot(root, direction, radius * (2.67 if low else 1.89), roll,
                              (j+m+n)%4,leaves,leaf_faces,uv)
    return (make_mesh('vine maple wood / '+tier, wood, stems, (.24, .22, .14),bark_uv),
            make_mesh('vine maple leaves / '+tier, leaves, leaf_faces, (.22, .37, .10), uv))


def pack(obj):
    mesh = obj.data
    mesh.calc_loop_triangles()
    uv = [(0,0)]*len(mesh.vertices)
    if mesh.uv_layers.active:
        tex = mesh.uv_layers.active.data
        for loop in mesh.loops:
            uv[loop.vertex_index] = tuple(round(max(0., min(1., x))*65535) for x in tex[loop.index].uv)
    points = struct.pack('<4sII', b'CLDG', len(mesh.vertices), 3 * len(mesh.loop_triangles))
    for v in mesh.vertices:
        p, n = v.co, v.normal
        points += struct.pack('<hhhbbbBHH', *(round(3000*c) for c in (p.x, p.z, -p.y)),
                              *(round(127*c) for c in (n.x, n.z, -n.y)), 0, *uv[v.index])
    return points + b''.join(struct.pack('<HHH', *t.vertices) for t in mesh.loop_triangles)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--editable', type=Path)
    p.add_argument('--source', type=Path)
    p.add_argument('--output-dir', default=DESTINATION, type=Path)
    args = p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    if args.source:
        bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()), load_ui=False)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        for name in ['high', 'low']:
            maple(name)
    if args.editable:
        args.editable.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(args.editable.resolve()), compress=True)
    for name in ['high', 'low']:
        wood, leaves = [pack(bpy.data.objects['vine maple '+part+' / '+name]) for part in ('wood','leaves')]
        stream = gzip.compress(struct.pack('<I', len(wood)) + wood + leaves, mtime=0)
        (args.output_dir / f'vine-maple-{name}.bin.gz').write_bytes(stream)
        print(name, len(stream))


if __name__ == '__main__':
    main()
