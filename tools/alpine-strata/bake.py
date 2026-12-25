"""Cut terrain-facing slabs from the original CC0 Mountainside scan in Blender."""
import gzip
import hashlib
import json
import math
from collections import Counter
from pathlib import Path
import struct
import sys

import bpy

CACHE, OUTPUT = map(Path, sys.argv[sys.argv.index('--') + 1:])
ROOT = Path(__file__).resolve().parents[2]
TERRAIN = ROOT / 'assets/terrain'
SCAN = TERRAIN / 'alpine-outcrops'
PACK = TERRAIN / 'alpine-strata'

# center x/y, capture-axis extent, and roll. Each capture window has
# its own bedding and keeps the original photographer's texel placement.
WINDOWS = (
    ('Serrated lower edge', -2.38, 2.31, 2.54, 2.19, -.19),
    ('Calcite-streaked top', -.44, 7.40, 2.59, 2.48, .19),
    ('Dark bed and central fold', 1.95, 5.31, 2.69, 2.58, -.11),
    ('Narrow weathered buttress', 3.21, 3.05, 1.75, 2.47, .26),
    ('Shallow talus sheet', -.44, 1.73, 2.14, 1.53, -.36),
    ('Pale riven scree', -3.20, 5.77, 1.60, 1.97, -.23),
)


def read_source():
    files=json.loads((SCAN/'sources.json').read_text())['assets'][0]['source'][:2]
    inputs={}
    for row in files:
        file=row['url'].rsplit('/',1)[-1]
        data=(CACHE/file).read_bytes()
        if hashlib.sha256(data).hexdigest()!=row['sha256']:
            raise ValueError(f'Source hash mismatch for {file}')
        inputs[file]=data
    gltf=json.loads(inputs['mountainside_1k.gltf'])
    data=inputs['mountainside.bin']

    def values(index,fmt):
        accessor=gltf['accessors'][index]
        view=gltf['bufferViews'][accessor['bufferView']]
        start=view.get('byteOffset',0)+accessor.get('byteOffset',0)
        end=start+struct.calcsize(fmt)*accessor['count']
        return list(struct.iter_unpack(fmt,data[start:end]))

    primitive=gltf['meshes'][0]['primitives'][0]
    positions=values(primitive['attributes']['POSITION'],'<fff')
    uv=values(primitive['attributes']['TEXCOORD_0'],'<ff')
    indices=[i for i, in values(primitive['indices'],'<I')]
    return positions,uv,list(zip(indices[0::3],indices[1::3],indices[2::3]))


def material():
    mat=bpy.data.materials.new('CC0 Mountainside / recorded reflectance')
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    links=mat.node_tree.links
    bsdf=nodes.get('Principled BSDF')
    for channel in ('albedo','normal','arm'):
        tex=nodes.new('ShaderNodeTexImage')
        tex.image=bpy.data.images.load(str(SCAN/f'mountainside-{channel}.webp'), check_existing=True)
        tex.image.pack()
        if channel=='albedo':
            links.new(tex.outputs['Color'],bsdf.inputs['Base Color'])
        else:
            tex.image.colorspace_settings.name='Non-Color'
            if channel=='normal':
                n=nodes.new('ShaderNodeNormalMap')
                links.new(tex.outputs['Color'],n.inputs['Color'])
                links.new(n.outputs['Normal'],bsdf.inputs['Normal'])
            else:
                split=nodes.new('ShaderNodeSeparateColor')
                links.new(tex.outputs['Color'],split.inputs['Color'])
                links.new(split.outputs['Green'],bsdf.inputs['Roughness'])
    return mat


def capture_window(source, uv, triangles, window, mat, group, limit):
    name,cx,cy,rx,ry,angle=window
    c,s=math.cos(angle),math.sin(angle)
    coords=[]
    for x,y,z in source:
        u,v=(x-cx)*c+(y-cy)*s,(y-cy)*c-(x-cx)*s
        coords.append((u/rx,v/ry,z))
    mask=[u*u+v*v<1.05 for u,v,_ in coords]
    faces=[face for face in triangles if all(mask[i] for i in face)]
    used=sorted({i for face in faces for i in face})
    key={value:index for index,value in enumerate(used)}
    mid=sorted(coords[i][2] for i in used)[len(used)//2]
    # Scan height and original overhang both contribute to the new surface.
    # The slab is opened out to join a hillside on all sides.
    points=[(u,v*.93+(depth-mid)*.075,(depth-mid)*.39+v*.24)
            for u,v,depth in (coords[i] for i in used)]
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(points,[],[[key[i] for i in face] for face in faces])
    obj=bpy.data.objects.new(name,mesh)
    group.objects.link(obj)
    mesh.materials.append(mat)
    texcoords=mesh.uv_layers.new(name='Scan UV').data
    for loop in mesh.loops:
        u,v=uv[used[loop.vertex_index]]
        texcoords[loop.index].uv=(u,1-v)
    for face in mesh.polygons:
        face.use_smooth=True
    # Keep true texture seams and recesses under both geometry budgets.
    bpy.context.view_layer.objects.active=obj
    mod=obj.modifiers.new('Retain photographed discontinuities','DECIMATE')
    mod.ratio=min(1,limit/len(faces))
    mod.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    obj['source_faces']=len(faces)
    obj['source']='Poly Haven Mountainside / Dario Barresi, Rico Cilliers / CC0'
    return mesh


def export(mesh):
    mesh.calc_loop_triangles()
    verts,indices,lookup=[],[],{}
    coords=[tuple(round(component,5) for component in v.co) for v in mesh.vertices]
    edges=Counter()
    for triangle in mesh.loop_triangles:
        a,b,c=(coords[i] for i in triangle.vertices)
        for side in ((a,b),(b,c),(c,a)):
            edges[tuple(sorted(side))]+=1
    boundary={p for side,count in edges.items() if count==1 for p in side}
    for triangle in mesh.loop_triangles:
        for i in triangle.loops:
            loop=mesh.loops[i]
            uv=tuple(mesh.uv_layers.active.data[i].uv)
            key=(loop.vertex_index,*uv)
            if key not in lookup:
                u,v,y=mesh.vertices[loop.vertex_index].co
                # Keep an exposed center and bury the irregular scan border.
                radius=math.hypot(u+.13*v,v)
                edge=0 if coords[loop.vertex_index] in boundary else min(1,max(0,(.97-radius)/.36))
                lookup[key]=len(verts)
                verts.append((u,y,-v,*uv,edge*edge*(3-2*edge)))
            indices.append(lookup[key])
    blob=bytearray(struct.pack('<HH',len(verts),len(indices)))
    for x,y,z,u,v,edge in verts:
        blob.extend(struct.pack('<hhhHHB',round(x*8192),round(y*8192),round(z*8192),
                                round(min(1,max(0,u))*65535),round(min(1,max(0,1-v))*65535),round(edge*255)))
    blob.extend(struct.pack('<'+'H'*len(indices),*indices))
    return blob,len(indices)//3


def main():
    source,uv,triangles=read_source()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mat=material()
    for tier,target in (('high',2900),('low',690)):
        family=bpy.data.collections.new(f'Refuge moraine / {tier} scanned rock windows')
        bpy.context.scene.collection.children.link(family)
        packs=[]
        for index,window in enumerate(WINDOWS):
            mesh=capture_window(source,uv,triangles,window,mat,family,target)
            family.objects[-1].location.x=(index%3)*3.2
            family.objects[-1].location.y=(index//3)*3.4
            data,faces=export(mesh)
            packs.append(data)
            print(tier,window[0],faces,flush=True)
        family.hide_render=family.hide_viewport=(tier=='low')
        payload=struct.pack('<4sH',b'ASC1',len(packs))+b''.join(packs)
        (PACK/f'limestone-{tier}.bin.gz').write_bytes(gzip.compress(payload,9,mtime=0))
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT),compress=True)


if __name__=='__main__':
    main()
