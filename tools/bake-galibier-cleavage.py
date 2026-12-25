"""Blender in background mode. Original jointed limestone/schist geometry.
Run from the project root using blender -b --factory-startup -P tools/bake-galibier-cleavage.py
The packed meshes use a right-handed Y-up frame. No input asset files.
"""
from pathlib import Path
import gzip
import math
import random
import struct
import bmesh
import bpy
from mathutils import Vector

dest=Path(__file__).resolve().parents[1]/'assets/terrain/alpine-schist'
rng=random.Random(31180)
bpy.ops.wm.read_factory_settings(use_empty=True)

def split(bm, axis, at):
    result = bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
        plane_co=Vector(at),plane_no=Vector(axis).normalized(),clear_outer=True,dist=1e-6)
    cut=[e for e in result['geom_cut'] if isinstance(e,bmesh.types.BMEdge) and e.is_boundary]
    if cut:bmesh.ops.holes_fill(bm,edges=cut,sides=0)

def make(index):
    bm=bmesh.new()
    bmesh.ops.create_cube(bm,size=1.0)
    for x in [-1,1]:
        for y in [-1,1]:
            split(bm,(x*rng.uniform(.26,1.6),y,rng.uniform(-.43,.43)),
                  (x*rng.uniform(.28,.45),y*rng.uniform(.24,.47),.0))
    for j in range(9):
        a=math.tau*j/9
        v=Vector((math.sin(a),math.cos(a),rng.choice([-1,1])*rng.uniform(.45,2.5)))
        split(bm,v,(v.x*.39,v.y*.39,math.copysign(rng.uniform(.22,.47),v.z)))
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bmesh.ops.bevel(bm,geom=list(bm.edges),offset=rng.uniform(.016,.036),
                    segments=1,profile=.32,affect='EDGES',clamp_overlap=True)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.003)
    bmesh.ops.triangulate(bm,faces=list(bm.faces))
    # A broad diagonal fracture plane across the face, narrow flakes along strike.
    a,b=rng.uniform(-.2,.2),rng.uniform(-.25,.25)
    for v in bm.verts:
        x,y,z=v.co
        v.co.x+=.085*math.sin(7*y+.8*index)+z*a
        v.co.y+=b*z
        v.co.z+=.026*math.sin(9*x+3*y)+.013*math.sin(15*y+6*x)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.normal_update()
    me=bpy.data.meshes.new('Shear block %02d'%index);bm.to_mesh(me)
    ob=bpy.data.objects.new(me.name,me);bpy.context.collection.objects.link(ob)
    ob.location.y=1.65*index
    bm.verts.index_update()
    buf=bytearray(struct.pack('<HH',len(bm.verts),len(bm.faces)))
    for v in bm.verts:
        x,y,z=v.co
        buf.extend(struct.pack('<3h',*[round(k*10000) for k in (x,z,-y)]))
    for f in bm.faces:
        buf.extend(struct.pack('<3H',*(v.index for v in f.verts)))
    bm.free()
    return buf

data=bytearray(b'CLE1')+struct.pack('<H',8)
for index in range(8):data+=make(index)
(dest/'jointed-limestone.bin.gz').write_bytes(gzip.compress(data,mtime=0))
