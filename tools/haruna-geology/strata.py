"""Build the welded lava beds and loose breccia for the Haruna course.

Run in Blender with the JSON produced by survey-strata.mjs and a .blend path:
blender -b --python-exit-code 4 -P tools/haruna-geology/strata.py -- survey.json haruna.blend
"""
import gzip
import json
from math import cos, hypot, sin
from pathlib import Path
from random import Random
import struct
import sys

import bpy
import bmesh


SOURCE = Path(__file__).resolve().parents[2] / 'assets/terrain'
OUTPUT = SOURCE / 'haruna-geology'


def survey_at(site, x, z):
    u = (x - site['left']) / site['step']
    v = (z - site['front']) / site['step']
    i, j = int(u), int(v)
    width = site['cols']
    if i < 0 or j < 0 or i >= width - 1 or j >= site['rows'] - 1:
        raise ValueError(f'{site["name"]}: model outside fitted survey at {(x,z)}')
    a, b = u - i, v - j
    start = j * width + i
    sources = [site['samples'][start + n] for n in (0, 1, width, width + 1)]
    weights = [(1-a)*(1-b), a*(1-b), (1-a)*b, a*b]
    return [sum(p[i]*w for p,w in zip(sources,weights)) for i in range(4)]


def terrain_coords(x,z,y):
    return (x,-z,y)


def make_material():
    mat = bpy.data.materials.new('Rock Moss Set 01 / Haruna welded andesite')
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    shader = nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = .93
    for kind in ('color','normal'):
        node = nodes.new('ShaderNodeTexImage')
        node.image = bpy.data.images.load(str(SOURCE / f'regions/akina-moss-{kind}.webp'), check_existing=True)
        node.image.pack()
        if kind=='normal':
            node.image.colorspace_settings.name='Non-Color'
            n=nodes.new('ShaderNodeNormalMap')
            n.inputs['Strength'].default_value=.65
            links.new(node.outputs['Color'],n.inputs['Color'])
            links.new(n.outputs['Normal'],shader.inputs['Normal'])
        else:
            links.new(node.outputs['Color'],shader.inputs['Base Color'])
    return mat


def scan_template(name, detail, *, ratio=None):
    raw=(SOURCE / 'regions' / f'akina-moss-{name}.geo').read_bytes()
    magic,count,corners=struct.unpack_from('<4sII',raw)
    if magic!=b'CLDG' or len(raw)!=12+14*count+2*corners:
        raise ValueError(f'Invalid Rock Moss Set 01 source {name}')
    vertices=[struct.unpack_from('<3h3b x 2H',raw,12+i*14) for i in range(count)]
    indices=struct.unpack_from(f'<{corners}H',raw,12+14*count)
    cloud=[terrain_coords(x/3000,z/3000,y/3000) for x,y,z,*_ in vertices]
    mesh=bpy.data.meshes.new(f'Rock Moss Set 01 source {name}')
    mesh.from_pydata(cloud,[],[indices[i:i+3] for i in range(0,corners,3)])
    mesh.update()
    uv=mesh.uv_layers.new(name='Original photographic UV')
    for loop in mesh.loops:
        *_,u,v=vertices[loop.vertex_index]
        uv.data[loop.index].uv=(u/65535,v/65535)
    model=bpy.data.objects.new(mesh.name,mesh)
    bpy.context.scene.collection.objects.link(model)
    # Keep the textured seams while welding vertices that represent the
    # same point of the photogrammetry. Decimate only after that operation.
    edit=bmesh.new()
    edit.from_mesh(mesh)
    bmesh.ops.remove_doubles(edit,verts=list(edit.verts),dist=.00045)
    edit.to_mesh(mesh)
    edit.free()
    modifier=model.modifiers.new('Strata detail','DECIMATE')
    modifier.ratio=(.55 if detail=='high' else .22) if ratio is None else ratio
    deps=bpy.context.evaluated_depsgraph_get()
    baked=model.evaluated_get(deps).to_mesh()
    baked.calc_loop_triangles()
    low=tuple(min(v.co[i] for v in baked.vertices) for i in range(3))
    high=tuple(max(v.co[i] for v in baked.vertices) for i in range(3))
    src=baked.uv_layers.active.data
    result=[]
    for triangle in baked.loop_triangles:
        points=[]
        for i in triangle.loops:
            point=baked.vertices[baked.loops[i].vertex_index].co
            x=(2*point.x-low[0]-high[0])/(high[0]-low[0])
            z=-(2*point.y-low[1]-high[1])/(high[1]-low[1])
            y=(point.z-low[2])/(high[2]-low[2])
            points.append((x,z,y,tuple(src[i].uv)))
        result.append(points)
    model.evaluated_get(deps).to_mesh_clear()
    bpy.data.objects.remove(model,do_unlink=True)
    return result


def body(site, scan, x, z, strike, w, d, relief, freshness, clearance):
    dx,dz=cos(strike),sin(strike)
    verts,faces,attributes,lookup=[],[],[],{}
    for triangle in scan:
        face=[]
        for u,v,t,uv in triangle:
            key=(u,v,t)
            if key not in lookup:
                px,pz=x+w*u*dx-d*v*dz,z+w*u*dz+d*v*dx
                y,gap,_,_=survey_at(site,px,pz)
                if gap<clearance:
                    return None
                # The outlying flanks remain buried in the soil. Visible
                # pieces preserve the photographed network of cracks and
                # mineral grains while the broad strata follow the DEM.
                rim=min(1.,hypot(u,v))
                blend=max(0.,min(1.,(rim-.62)/.40))
                embed=.53+.61*blend
                weathered=(1.22-.20*freshness)*t
                elevation=relief*(weathered-embed)
                lookup[key]=len(verts)
                verts.append(terrain_coords(px,pz,y+elevation))
            face.append(lookup[key])
            attributes.append(uv)
        faces.append(tuple(face))
    if len(verts)<12:
        return None
    return verts,faces,attributes


def pieces(site, bed, seed, templates, detail, clearance):
    x,z,strike,w,d,rise,weathering=bed
    rng=Random(seed)
    dx,dz=cos(strike),sin(strike)
    gx=survey_at(site,x+1.7,z)[0]-survey_at(site,x-1.7,z)[0]
    gz=survey_at(site,x,z+1.7)[0]-survey_at(site,x,z-1.7)[0]
    grade=max(.01,hypot(gx,gz))
    downslope=(gx/grade,gz/grade)
    # The larger beds follow a broken seam. Some contacts retain a thin
    # overbank edge while tilted blocks and ash fill the interruptions.
    shapes=[
        (-.49,-.14,.56,.79,.93,.05),
        (.28,.04,.56,.75,1.02,-.10),
        (.03,.41,.36,.56,.69,.12),
    ]
    stones=[]
    for i,(across,up,width,depth,relief,twist) in enumerate(shapes):
        ac=across*w+(.5-rng.random())*.85
        uv=up*d+(.5-rng.random())*.67
        slip=(.9,3.3,5.8)[i]
        px=x+ac*dx-uv*dz-downslope[0]*slip
        pz=z+ac*dz+uv*dx-downslope[1]*slip
        template=templates[(i+seed)%3]
        w0=min((4.75,3.85,3.20)[i],w*width)
        d0=min((4.70,3.45,3.00)[i],d*depth)
        stone=body(site,template,px,pz,strike+twist+rng.uniform(-.34,.25),w0,d0,
                   rise*relief*rng.uniform(.63,.88),max(.06,min(.92,weathering+rng.uniform(-.16,.11))),
                   clearance)
        if stone:
            stones.append(stone)
    # Individual colluvial pieces fall below the source ledge. They keep
    # the same clear ground footprint as the coarse bedrock tier.
    for i in range(3 if detail=='high' else 2):
        span=rng.uniform(-.46,.56)*w
        slip=rng.uniform(3.8,9.1)
        px,pz=x+span*dx-downslope[0]*slip,z+span*dz-downslope[1]*slip
        length=rng.uniform(.70,1.86)
        template=templates[(i+seed+1)%3]
        stone=body(site,template,px,pz,strike+rng.uniform(-.9,.8),length,.72*length,
                   rng.uniform(.83,1.53),max(.14,min(.96,weathering+.15)),clearance)
        if stone:
            stones.append(stone)
    return stones


def build_object(site, bed, index, detail, collection, material, templates, clearance):
    seed=51671+2119*index+int((bed[0]+701)*119)+int((bed[1]+332)*57)
    data=pieces(site,bed,seed,templates,detail,clearance)
    if not data:
        return None
    verts,faces,labels=[],[],[]
    for v,f,uv in data:
        faces.extend(tuple(i+len(verts) for i in face) for face in f)
        verts.extend(v)
        labels.extend(uv)
    mesh=bpy.data.meshes.new(f'{site["name"]} bed {index+1:02d} {detail}')
    x,z,strike,*_=bed
    origin_y=survey_at(site,x,z)[0]
    mesh.from_pydata([(a-x,b+z,c-origin_y) for a,b,c in verts],[],faces)
    mesh.update()
    # The two bands are editable as separate bed objects in the source file.
    obj=bpy.data.objects.new(mesh.name,mesh)
    collection.objects.link(obj)
    obj.location=terrain_coords(x,z,origin_y)
    mesh.materials.append(material)
    uv=mesh.uv_layers.new(name='Original photographic UV')
    for polygon in mesh.polygons:
        polygon.use_smooth=True
        for i in polygon.loop_indices:
            uv.data[i].uv=labels[i]
    return obj


def pack(site, objects):
    lookup, corners, verts = {}, [], []
    cx=(site['left'] + .5*site['step']*(site['cols']-1))
    cz=(site['front'] + .5*site['step']*(site['rows']-1))
    # Standard CLDG records, local relative coordinates in a 3 km basis
    # with a uniform interval. Y stores relief above the fitted terrain.
    metres=10.0
    for obj in objects:
        mesh=obj.data
        mesh.calc_loop_triangles()
        for tri in mesh.loop_triangles:
            for i in tri.loops:
                world=mesh.vertices[mesh.loops[i].vertex_index].co+obj.location
                px,pz=world.x,-world.y
                base=survey_at(site,px,pz)[0]
                ny=world.z-base
                normal=mesh.corner_normals[i].vector
                ux,uy=mesh.uv_layers.active.data[i].uv
                key=(round((px-cx)*3000/metres),round(ny*3000/metres),
                     round((pz-cz)*3000/metres),round(normal.x*127),
                     round(normal.z*127),round(-normal.y*127),
                     round(ux*65535),round(uy*65535))
                if key not in lookup:
                    lookup[key]=len(verts)
                    verts.append(struct.pack('<3h3b x 2H',*key))
                corners.append(lookup[key])
    size=len(verts)
    assert 0<size<65536, site['name']
    geom=struct.pack('<4sII',b'CLDG',size,len(corners))+b''.join(verts)
    geom+=struct.pack(f'<{len(corners)}H',*corners)
    return struct.pack('<3fI',cx,cz,metres,len(geom))+geom, len(corners)//3


def main():
    args=sys.argv[sys.argv.index('--')+1:]
    if len(args)!=2:
        raise ValueError('Give the terrain survey JSON and the editable .blend output.')
    survey=json.loads(Path(args[0]).read_text())
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    material=make_material()
    for detail in ('high','low'):
        templates=[scan_template(name,detail) for name in 'abc']
        lod_collection=bpy.data.collections.new(f'Haruna {detail} strata')
        bpy.context.scene.collection.children.link(lod_collection)
        results=[]
        for site in survey['packs']:
            collection=bpy.data.collections.new(site['name']+' / editable beds')
            lod_collection.children.link(collection)
            objects=[obj for i, bed in enumerate(site['beds'])
                     if (obj:=build_object(site,bed,i,detail,collection,material,templates,survey['roadWidth']+11.8))]
            bpy.context.view_layer.update()
            result,tri=pack(site,objects)
            print(f'{detail:4} {site["name"]:12} {len(objects):2} beds / {tri:5} triangles')
            results.append(result)
        binary=struct.pack('<4sI',b'HGST',len(results))+b''.join(results)
        (OUTPUT / f'strata-{detail}.bin.gz').write_bytes(gzip.compress(binary,9,mtime=0))
        lod_collection.hide_viewport=detail=='low'
        lod_collection.hide_render=detail=='low'
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(args[1]).resolve()))


if __name__=='__main__':
    main()
