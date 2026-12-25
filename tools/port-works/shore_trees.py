"""Recover broadleaf stand geometry from the existing CC0 street tree.

Use the project's reduced branch mesh and positions of complete leaf sprigs
on Rico Cilliers' Tree Small 02. The shore trees are seen in groups at 30+
metres. Fit folded sprays to the occupied branch tips, retain woody forks.
"""
from pathlib import Path
from math import sin, cos, pi
import os
import struct
import random

import bpy
from mathutils import Vector

ROOT=Path.cwd() / 'assets/terrain/port-industrial'
FMT='<hhhbbbBHH'


def read(part):
    data=(ROOT/f'street-tree-{part}.geo').read_bytes()
    tag,n,k=struct.unpack_from('<4sII',data)
    assert tag==b'CLDG'
    verts=list(struct.iter_unpack(FMT,data[12:12+14*n]))
    positions=[Vector((x/3000,-z/3000,y/3000)) for x,y,z,*_ in verts]
    faces=list(struct.iter_unpack('<HHH',data[12+14*n:]))
    assert len(faces)*3==k
    st=[(u/65535,v/65535) for *_,u,v in verts]
    return positions,faces,st


def components(p,faces):
    adjacent=[set() for _ in p]
    for f in faces:
        for i in f:adjacent[i].update(f)
    seen=set()
    for i in range(len(p)):
        if i in seen:continue
        todo=[i]
        group=set()
        while todo:
            j=todo.pop()
            if j in group:continue
            group.add(j)
            todo.extend(adjacent[j]-group)
        seen.update(group)
        yield group


def centres():
    p,faces,_=read('far')
    for group in components(p,faces):
        if len(group)>24:
            yield sum((p[i] for i in sorted(group)),Vector())/len(group)


def trunk():
    p,faces,uv=read('wood')
    # Thin isolated twig tips are already represented by the canopy sprays.
    retained=set().union(*(g for g in components(p,faces) if len(g)>=19))
    return p,[f for f in faces if f[0] in retained],uv


def create(label,p,faces,st):
    g=bpy.data.meshes.new(label)
    g.from_pydata(p,[],faces)
    g.update()
    uv=g.uv_layers.new()
    for i,loop in enumerate(g.loops):uv.data[i].uv=st[loop.vertex_index]
    obj=bpy.data.objects.new(label,g)
    bpy.context.collection.objects.link(obj)
    return obj


def export(obj,name):
    deps=bpy.context.evaluated_depsgraph_get()
    evaluated=obj.evaluated_get(deps)
    g=evaluated.to_mesh()
    g.calc_loop_triangles()
    uv=g.uv_layers.active.data
    vertices={}
    index=[]
    for f in g.loop_triangles:
        for loop in f.loops:
            i=g.loops[loop].vertex_index
            p,n=g.vertices[i].co,g.vertices[i].normal
            u,v=uv[loop].uv
            key=(round(p.x*3000),round(p.z*3000),round(-p.y*3000),
                 round(n.x*127),round(n.z*127),round(-n.y*127),0,
                 round(max(0,min(1,u))*65535),round(max(0,min(1,v))*65535))
            if key not in vertices:vertices[key]=len(vertices)
            index.append(vertices[key])
    data=bytearray(struct.pack('<4sII',b'CLDG',len(vertices),len(index)))
    for v in vertices:data.extend(struct.pack(FMT,*v))
    data.extend(struct.pack(f'<{len(index)}H',*index))
    (ROOT/f'shore-tree-{name}.geo').write_bytes(data)
    print(name,len(data),len(index)//3)
    evaluated.to_mesh_clear()


def canopy(anchors):
    rng=random.Random(3908)
    p,f,st=[],[],[]
    middle=Vector((.17,-.46,3.14))
    for i,c in enumerate(anchors):
        outward=(c-middle).normalized()
        a=rng.uniform(-pi,pi)
        along=Vector((cos(a),sin(a),rng.uniform(-.38,.96)))+outward
        along.normalize()
        side=along.cross(Vector((0,0,1))).normalized()
        up=side.cross(along)
        tilt=rng.uniform(-1.17,1.17)
        transverse=(side*cos(tilt)+up*sin(tilt))
        normal=along.cross(transverse)
        # Sprigs wrap around the end of each leader. Preserve the aperture
        # inside the fork and bend the opposite sides through different angles.
        dx=rng.uniform(.29,.53)
        dy=rng.uniform(.57,.93)
        j=len(p)
        tile=i%4
        for t,spread,bow in ((0,.74,0),(.53,1,.092),(1,.72,-.07)):
            for s in (-1,1):
                p.append(c+along*((t-.54)*dy)+transverse*(s*dx*spread)+normal*(bow+s*.063*t))
                st.append(((tile+(.985 if s==1 else .015))*.25,.015+.97*t))
        for start in (j,j+2):
            f.extend([(start,start+1,start+2),(start+2,start+1,start+3)])
    return create('Curved broadleaf sprays',p,f,st)


if __name__=='__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system='METRIC'
    wood=create('Measured fork structure',*trunk())
    reduce=wood.modifiers.new('Stand distance branch reduction','DECIMATE')
    reduce.ratio=.222
    anchors=list(centres())
    assert len(anchors)>160
    leaves=canopy(anchors)
    export(wood,'wood')
    export(leaves,'sprigs')
    if target:=os.getenv('MERIDIAN_BLEND_DIR'):
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(target)/'shore-tree.blend'),compress=True)
