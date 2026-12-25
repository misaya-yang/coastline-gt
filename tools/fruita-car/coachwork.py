"""Build the F40's editable painted panels in Blender, then bake a road asset.

Blender --background --factory-startup --python-exit-code 1 --python tools/fruita-car/coachwork.py -- --blend /path/to/F40.blend
"""
from pathlib import Path
import argparse
import sys
import gzip
import struct
from math import pi, sqrt, cos, sin
# Keep embedded Python caches outside the signed application bundle.
sys.dont_write_bytecode = True
import bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parent))
from model_stream import ROOT, read_vehicle
from rear_bridge import rebuild_bridge

UP=Vector((0,0,1))
def to_blender(p):
    return np.column_stack((p[:,0],-p[:,2],p[:,1]))

def to_game(p):
    return np.column_stack((p[:,0],p[:,2],-p[:,1]))

def vecs(items,field):
    data=np.empty(3*len(items),dtype=np.float32)
    items.foreach_get(field,data)
    return data.reshape((-1,3))

def faces(mesh):
    mesh.calc_loop_triangles()
    idx=np.empty(3*len(mesh.loop_triangles),dtype=np.int32)
    mesh.loop_triangles.foreach_get('vertices',idx)
    return idx.reshape((-1,3))

def smoothstep(a,b,x):
    t=min(1,max(0,(x-a)/(b-a)))
    return t*t*(3-2*t)

def surface_cage(mesh,source_n):
    """Fit circular crown sections on both sides of each curved, shared edge.
    Keep the donor's sharp split vertices and panel outlines. Arc sagitta
    comes from the derivative of each tangent at the two fixed end points.
    """
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bm.normal_update()
    layer=bm.verts.layers.float_vector.new('CageNormal')
    for v in bm.verts:
        v[layer]=Vector(source_n[v.index]).normalized()
    curved=[]
    corrections={}
    for edge in bm.edges:
        if not edge.is_manifold: continue
        a,b=edge.verts
        d=b.co-a.co
        length=d.length
        if length<.025: continue
        na,nb=a[layer],b[layer]
        agreement=na.dot(nb)
        if agreement<.63 or agreement>.99994: continue
        f0,f1=edge.link_faces
        if f0.normal.dot(f1.normal)<.66: continue
        if min(na.dot(f0.normal),nb.dot(f0.normal),na.dot(f1.normal),nb.dot(f1.normal))<.68: continue
        mid=(a.co+b.co)*.5
        # The end tangents define a cubic Hermite patch. Never round the
        # wall of a duct into its mouth, or change the door opening.
        normal=(na+nb).normalized()
        sag=normal.dot(nb*d.dot(nb)-na*d.dot(na))*.125
        arch=smoothstep(.72,.92,abs(mid.x))*smoothstep(.48,.69,mid.z)
        allowance=min(.00115+arch*.0031,.030*length)
        sag=min(allowance,max(-allowance,sag))
        if abs(sag)<.000063: continue
        # Require both incident faces to have room for the displacement.
        clearance=min(f0.calc_area(),f1.calc_area())*2/length
        sag*=smoothstep(.0008,.018,clearance)
        if abs(sag)<.00005: continue
        curved.append(edge)
        corrections[tuple(round(v,5) for v in mid)]=normal*sag
    previous=set(bm.verts)
    bmesh.ops.subdivide_edges(bm,edges=curved,cuts=1,use_grid_fill=True)
    sculpt=[]
    bm.verts.index_update()
    for v in bm.verts:
        if v in previous: continue
        delta=corrections.get(tuple(round(c,5) for c in v.co))
        if delta is not None:
            sculpt.append((v,v.co.copy(),delta))
            v.co+=delta
    bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>3],quad_method='BEAUTY',ngon_method='BEAUTY')
    bm.normal_update()
    bm.verts.index_update()
    # Use Blender's angle-weighted limit normals on shallow curved fans.
    # The original normals are required at intentional hard splits and seams.
    normals=np.empty((len(bm.verts),3))
    co=np.empty_like(normals)
    for v in bm.verts:
        n=Vector(v[layer]).normalized()
        geometric=v.normal
        blend=.43*smoothstep(.89,.995,n.dot(geometric))
        if v.is_boundary: blend*=.14
        normals[v.index]=n.lerp(geometric,blend).normalized()
        co[v.index]=v.co
    for v,base,delta in sculpt: co[v.index]=base
    print(mesh.name,'reprofiled',len(sculpt),'edges, maximum sagitta',round(max(q[2].length for q in sculpt)*1000,3),'mm',flush=True)
    bm.verts.layers.float_vector.remove(layer)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    return normals,co

def angular_access(tree,positions,normals,samples=64):
    """Short-range cosine weighted diffuse visibility of adjacent body panels.
    Reject the casting point and decay continuously by 21 cm. Wheels and
    glazing don't cast a permanent dark imprint on the moving body.
    """
    kernel=[]
    for i in range(samples):
        phi=pi*(3-sqrt(5))*i
        r=sqrt((i+.5)/samples)
        kernel.append(Vector((cos(phi)*r,sin(phi)*r,sqrt(1-r*r))))
    values=np.empty(len(positions))
    bent=np.empty_like(positions)
    centre=sum(kernel,Vector((0,0,0)))
    for i,(p,n) in enumerate(zip(positions,normals)):
        n=Vector(n).normalized()
        origin=Vector(p)+n*.0017
        rot=UP.rotation_difference(n)
        blocked=0.
        moment=rot@centre
        for ray in kernel:
            direction=rot@ray
            point,hit,face,distance=tree.ray_cast(origin,direction,.21)
            if point is None:continue
            weight=(1-distance/.21)**2
            blocked+=weight
            moment-=direction*weight
        values[i]=1-blocked/samples
        bent[i]=(moment+n*.2).normalized()
    return values,bent

def material(slot,name,info):
    m=bpy.data.materials.new(name)
    params=info['materials'][slot].get('pbrMetallicRoughness',{})
    rgb=params.get('baseColorFactor',[.12,.12,.12,1])
    if slot==0:rgb=[.34,.007,.004,1.]
    if slot==27:rgb=[.021,.019,.018,1.]
    if slot in (10,11,25,26):rgb=[.039,.065,.076,.48]
    m.diffuse_color=rgb
    shader=m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=rgb
    shader.inputs['Metallic'].default_value=0 if slot==0 else params.get('metallicFactor',0)
    shader.inputs['Roughness'].default_value=.28 if slot==0 else params.get('roughnessFactor',.40)
    if slot==0:
        shader.inputs['Coat Weight'].default_value=.92
        shader.inputs['Coat Roughness'].default_value=.106
    if slot in (10,11,25,26):
        shader.inputs['Transmission Weight'].default_value=.86
        shader.inputs['Roughness'].default_value=.065
    return m

def encode(index,p,n,tri,shade=None,bent=None):
    # Fixed point coordinates preserve the donor's units and sign. Delta
    # lanes are independently deflated for bounded decoding at selection.
    assert len(p)<65536 and len(p)==len(n)
    assert np.isfinite(p).all() and np.isfinite(n).all()
    attr=np.column_stack((p*10000,n*32767))
    v=np.rint(np.clip(attr,-32767,32767)).astype('<i2')
    a=tri.reshape((-1,1))
    def stream(z):
        d=np.diff(z.astype(np.int64),axis=0,prepend=np.zeros((1,z.shape[1]),dtype=np.int64)).astype('<i2').astype(np.int64)
        bits=((d<<1)^(d>>15)).astype('<u2')
        return bits[:,:,None].view(np.uint8).transpose(1,2,0).tobytes()
    geometry=struct.pack('<III',index,len(p),a.size)+stream(v)+stream(a)
    if shade is None:
        return geometry
    assert len(p)==len(shade)==len(bent)
    ao=np.rint(np.clip(shade,0,1)*255).astype(np.uint8)
    direction=np.rint(np.clip(bent,-1,1)*127).astype(np.int8)
    return geometry+ao.tobytes()+direction.tobytes()

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--blend',type=Path,required=True)
    parser.add_argument('--asset',type=Path,default=ROOT/'coachwork.bin.gz')
    parser.add_argument('--base-rear',type=Path,default=ROOT/'rear-clip.bin.gz')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.name='Fruita | F40 coachwork'
    scene.unit_settings.system='METRIC'
    scene['Attribution']='Black Snow · Ferrari f40 · CC BY 4.0 · panel edits by Coastline GT'
    scene['Original']='https://sketchfab.com/3d-models/ferrari-f40-52a66c41cfcd4f999fb1b1c49bf24d70'
    scene['License']='https://creativecommons.org/licenses/by/4.0/'
    info,vehicle=read_vehicle()
    materials={}
    groups={}
    raw=[]
    parts=[]
    base_rear=None
    def add_collection(key):
        group=bpy.data.collections.new(key)
        scene.collection.children.link(group)
        return group
    for id,slot,key,name,p,n,tri in vehicle:
        if slot not in materials:materials[slot]=material(slot,name,info)
        title=(('Front clip, cabin and doors' if id==7 else 'Rear clamshell and molded bridge') if slot==0 else name+' / '+key)
        tag='01  Painted shells' if slot==0 else '03  Running gear' if key!='body' else '02  Donor fittings'
        if tag not in groups:groups[tag]=add_collection(tag)
        if id==8:
            p,n,tri=rebuild_bridge(p,n,tri)
        mesh=bpy.data.meshes.new(title)
        mesh.from_pydata(to_blender(p).tolist(),[],tri.tolist())
        mesh.materials.append(materials[slot])
        mesh.update()
        obj=bpy.data.objects.new(title,mesh)
        groups[tag].objects.link(obj)
        obj['Stream index']=id
        normal=to_blender(n)
        if id==8:
            base_rear=encode(id,to_game(vecs(mesh.vertices,'co')),to_game(normal),faces(mesh))
        if slot==0:
            normal,cage=surface_cage(mesh,normal)
            obj.shape_key_add(name='Profiled')
            flat=obj.shape_key_add(name='Original chords')
            flat.data.foreach_set('co',cage.astype(np.float32).ravel())
            flat.value=0
            parts.append((id,mesh,normal))
        mesh.polygons.foreach_set('use_smooth',np.ones(len(mesh.polygons),dtype=np.bool_))
        mesh.normals_split_custom_set_from_vertices(normal.tolist())
        mesh.update()
        if key=='body' and slot not in (10,11,13,14,25,26,28):
            raw.append((vecs(mesh.vertices,'co'),faces(mesh)))
    points,polys=[],[]
    for p,f in raw:
        polys.extend((f+len(points)).tolist())
        points.extend(p.tolist())
    tree=BVHTree.FromPolygons(points,polys,all_triangles=True)
    payload=bytearray(b'F40B')
    for id,mesh,normals in parts:
        coords=vecs(mesh.vertices,'co')
        access,bent=angular_access(tree,coords,normals)
        ao=mesh.attributes.new('Panel sky access','FLOAT','POINT')
        ao.data.foreach_set('value',access.astype(np.float32))
        aperture=mesh.attributes.new('Sky direction','FLOAT_VECTOR','POINT')
        aperture.data.foreach_set('vector',bent.ravel())
        payload.extend(encode(id,to_game(coords),to_game(normals),faces(mesh),access,to_game(bent)))
        print(mesh.name,len(coords),len(mesh.polygons),'visibility',np.percentile(access,[1,10,50,95]),flush=True)
    # Frame the editable profile when opened in Blender, using material
    # swatches even on machines without a configured render device.
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type!='VIEW_3D':continue
            space=area.spaces.active
            space.overlay.show_overlays=False
            space.shading.color_type='MATERIAL'
            space.shading.show_cavity=True
            view=space.region_3d
            view.view_location=(0,0,.55)
            view.view_rotation=Vector((-4.,-5.,-1.58)).to_track_quat('-Z','Y')
            view.view_distance=6.5
    args.blend.parent.mkdir(parents=True,exist_ok=True)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(args.blend),compress=True)
    args.asset.write_bytes(gzip.compress(payload,compresslevel=8,mtime=0))
    args.base_rear.write_bytes(gzip.compress(b'F40R'+base_rear,compresslevel=8,mtime=0))
    print(args.asset.stat().st_size,args.base_rear.stat().st_size,'bytes',flush=True)

if __name__=='__main__':
    main()
