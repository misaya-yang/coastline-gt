#!/usr/bin/env python3
"""Crop metre-scale scans in Blender and export indexed, UV-preserving detail tiers."""
import argparse
import gzip
import json
import math
from pathlib import Path
import struct
import sys

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / 'assets/terrain/scanned-outcrops'
VARIANTS = (
    # Each cut plane points into the retained section. Flat bottom and back go below the terrain.
    ('headland', ((8.8, (1,.12,-.06)), (24.1, (-1,.15,.12)), (3.2, (0,-1,0))), None, 6500, 1380),
    ('undercut', ((-39.4, (1,.02,-.25)), (-27.05, (-1,.19,.14)), (4.8, (0,-1,0))), 6.20, 5000, 1620),
    ('rib', ((-22.4, (1,.14,-.12)), (-11.5, (-1,-.16,.15)), (3.5, (0,-1,0))), None, 4800, 1690),
)
UV_SCALE = 65535


def cut_surface(scan, variant):
    name, planes, ceiling, _, _ = variant
    mesh = scan.data.copy()
    mesh.name = f'Coastal Cliff 01 / {name} scan'
    geometry = bmesh.new()
    geometry.from_mesh(mesh)
    if not geometry.loops.layers.uv.active:
        raise RuntimeError('The source UV atlas is missing')
    # The glTF duplicates vertices on texture island boundaries. Weld only their
    # coincident positions before decimation, leaving the UVs on face corners.
    bmesh.ops.remove_doubles(geometry, verts=list(geometry.verts), dist=0.00001)
    for index, (bound, normal) in enumerate(planes):
        point = (bound, 0, 0) if index < 2 else (0, bound, 0)
        bmesh.ops.bisect_plane(
            geometry, geom=[*geometry.verts, *geometry.edges, *geometry.faces],
            dist=0.00001, plane_co=point, plane_no=normal, clear_inner=True,
        )
    if ceiling is not None:
        bmesh.ops.bisect_plane(
            geometry, geom=[*geometry.verts, *geometry.edges, *geometry.faces],
            dist=0.00001, plane_co=(0, 0, ceiling), plane_no=(0, -.18, -1), clear_inner=True,
        )
    loose = [v for v in geometry.verts if not v.link_faces]
    bmesh.ops.delete(geometry, geom=loose, context='VERTS')
    bmesh.ops.triangulate(geometry, faces=list(geometry.faces))
    geometry.normal_update()
    geometry.to_mesh(mesh)
    geometry.free()
    if not mesh.polygons:
        raise RuntimeError(f'Empty cut for {name}')
    bounds = [[f(v.co[axis] for v in mesh.vertices) for axis in range(3)] for f in (min, max)]
    lo, hi = bounds
    centre = Vector(((lo[0]+hi[0])/2, (lo[1]+hi[1])/2, lo[2]))
    for vertex in mesh.vertices:
        vertex.co -= centre
    # The world conversion is (x, z, -y), so the authored front faces runtime +Z.
    size = [hi[0]-lo[0], hi[2]-lo[2], hi[1]-lo[1]]
    return mesh, size, list(centre)


def add_object(name, mesh, collection):
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    return obj


def reduce(source, label, target, collection):
    obj = add_object(label, source.copy(), collection)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    modifier = obj.modifiers.new('Collapse original scan', 'DECIMATE')
    modifier.decimate_type = 'COLLAPSE'
    modifier.ratio = min(1, target / len(source.polygons))
    modifier.use_collapse_triangulate = True
    if label == 'rib / far':
        # Keep the two thin edges of the visible cleft from rounding away at low detail.
        profile = obj.vertex_groups.new(name='Fracture lips')
        profile.add(list(range(len(source.vertices))),1,'REPLACE')
        lips = [Vector((2.4,-1.4,4.65)),Vector((2.55,-1.02,5.51)),Vector((-3.9,-2.5,3.55))]
        flank = [v.index for v in source.vertices if min((v.co - p).length for p in lips)<.62]
        profile.add(flank,.24,'REPLACE')
        modifier.vertex_group = profile.name
        modifier.vertex_group_factor = .13
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    obj.select_set(False)
    if not obj.data.uv_layers.active:
        raise RuntimeError(f'The Blender collapse lost UVs for {label}')
    return obj


def packed_geometry(mesh, size):
    mesh.calc_loop_triangles()
    normals = mesh.corner_normals
    uvs = mesh.uv_layers.active.data
    factor = max(size[0], size[2])
    extent = max(1, size[1] / factor)

    def signed(value, maxval):
        return round(min(max(value, -1), 1) * maxval)

    def unsigned(value):
        return round(min(max(value, 0), 1) * UV_SCALE)

    lookup, packed_vertices, indices = {}, [], []
    for triangle in mesh.loop_triangles:
        for corner in triangle.loops:
            loop = mesh.loops[corner]
            x, y, z = mesh.vertices[loop.vertex_index].co / factor / extent
            nx, ny, nz = normals[corner].vector
            u, v = uvs[corner].uv
            fields = (signed(x,32767),signed(z,32767),signed(-y,32767),
                      signed(nx,127),signed(nz,127),signed(-ny,127),unsigned(u),unsigned(1-v))
            key = (loop.vertex_index, *fields[3:])
            if key not in lookup:
                lookup[key] = len(packed_vertices)
                packed_vertices.append(struct.pack('<3h3b2H', *fields))
            indices.append(lookup[key])
    width = 2 if len(packed_vertices) <= 65535 else 4
    encoded = struct.pack('<4sIIIf', b'MSO1',len(packed_vertices),len(indices),width,extent)
    encoded += b''.join(packed_vertices) + struct.pack(f'<{len(indices)}{"H" if width == 2 else "I"}',*indices)
    return gzip.compress(encoded,compresslevel=9,mtime=0),len(indices)//3


def sampled_deviation(source, reduced):
    def tree(mesh):
        return BVHTree.FromPolygons([v.co for v in mesh.vertices],
                                    [tuple(p.vertices) for p in mesh.polygons],all_triangles=True)

    metric = {}
    for label, first, second in (('scanToLOD', source, reduced), ('lodToScan', reduced, source)):
        bvh = tree(second)
        stride = max(1, len(first.vertices)//2000)
        distances = sorted(bvh.find_nearest(v.co)[3] for v in list(first.vertices)[::stride])
        metric[label] = {'sampleCount':len(distances),'p95M':round(distances[math.floor(len(distances)*.95)],4),
                         'maxM':round(distances[-1],4)}
    return metric


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('--output', type=Path, default=OUTPUT)
    parser.add_argument('--blend', type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(args.source.resolve()))
    (scan,) = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    bpy.context.scene.unit_settings.system = 'METRIC'
    bpy.context.scene.unit_settings.scale_length = 1.0
    tiers = {}
    for name in ('Working cuts','High / visible','Low / visible'):
        tiers[name] = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(tiers[name])
    manifest = []
    for variant in VARIANTS:
        name, _, _, high, low = variant
        source, size, offset = cut_surface(scan,variant)
        base = add_object(f'{name} / unclamped cut',source,tiers['Working cuts'])
        row = {'id':name,'sourceSize':[round(x,6) for x in size],
               'sourceOffsetBlender':[round(x,6) for x in offset],'sourceTriangles':len(source.polygons)}
        for suffix, collection, target in (('near',tiers['High / visible'],high),('far',tiers['Low / visible'],low)):
            obj = reduce(source,f'{name} / {suffix}',target,collection)
            data, triangles = packed_geometry(obj.data,size)
            filename = f'{name}-{suffix}.geo.gz'
            artifact = args.output / filename
            artifact.parent.mkdir(parents=True, exist_ok=True)
            artifact.write_bytes(data)
            row[suffix] = filename
            row['triangles' if suffix == 'near' else 'farTriangles'] = triangles
            row[suffix+'Error'] = sampled_deviation(source,obj.data)
            # Show the three authoring objects well separated in the saved project.
            obj.location.x = len(manifest) * 22
        base.location.x = len(manifest)*22
        manifest.append(row)
        print(name,row['sourceSize'],row['triangles'],row['farTriangles'],flush=True)
    imported_mesh = scan.data
    bpy.data.objects.remove(scan,do_unlink=True)
    bpy.data.meshes.remove(imported_mesh)
    tiers['Working cuts'].hide_viewport = True
    tiers['Working cuts'].hide_render = True
    tiers['Low / visible'].hide_viewport = True
    tiers['Low / visible'].hide_render = True
    (args.output/'catalog.mjs').write_text(
        '// Generated by tools/scanned-outcrops/sections.py\n'
        'export const coastalSections = '+json.dumps(manifest,indent=1)+';\n', encoding='utf8')
    if args.blend:
        bpy.context.preferences.filepaths.save_version = 0
        # Imported 4K photographs remain in the provenanced source folder. Use compact
        # shared maps in this editable derivative so it opens without external paths.
        for image in bpy.data.images:
            leaf = Path(image.filepath).name
            for source_suffix, local_name in (
                ('_diff_4k.jpg','coastal-albedo.webp'),('_nor_gl_4k.jpg','coastal-normal.webp'),
                ('_arm_4k.jpg','coastal-arm.webp'),
            ):
                if leaf.endswith(source_suffix):
                    if image.packed_file:
                        image.unpack(method='REMOVE')
                    image.filepath = str((args.output/local_name).resolve())
                    image.reload()
                    image.pack()
        high_material = tiers['High / visible'].objects[0].data.materials[0]
        low_material = high_material.copy()
        high_material.name = 'Coastal Cliff 01 / 2048px PBR'
        low_material.name = 'Coastal Cliff 01 / 512px PBR'
        for node in low_material.node_tree.nodes:
            if node.type != 'TEX_IMAGE' or not node.image:
                continue
            original = node.image
            base = Path(original.filepath).stem
            image = bpy.data.images.load(str((args.output/(base+'-low.webp')).resolve()),check_existing=True)
            image.colorspace_settings.name = original.colorspace_settings.name
            image.pack()
            node.image = image
        for obj in tiers['Low / visible'].objects:
            obj.data.materials[0] = low_material
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()),compress=True)


if __name__ == '__main__':
    main()
