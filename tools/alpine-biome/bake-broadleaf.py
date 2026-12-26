"""Build a rooted, multistem Alpine broadleaf understory with two mesh LODs."""
import gzip
from math import cos, pi, sin
from pathlib import Path
from random import Random
import struct
import sys

import bpy
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[2]
RUNTIME=ROOT/'assets/terrain/alpine-biome'
EDIT=Path(sys.argv[sys.argv.index('--')+1])


class Mesh:
    def __init__(self):
        self.points=[]
        self.uv=[]
        self.tint=[]
        self.faces=[]

    def vertex(self, p, u, v, tint):
        k=len(self.points)
        self.points.append(tuple(p))
        self.uv.append((u,v))
        self.tint.append(tint)
        return k

    def tube(self, a, b, ra, rb, radial, shade):
        direction=(b-a).normalized()
        ref=Vector((1,0,0)) if abs(direction.z)>.93 else Vector((0,0,1))
        side=ref.cross(direction).normalized()
        up=direction.cross(side)
        k=len(self.points)
        for ring,(point,radius) in enumerate(((a,ra),(b,rb))):
            for i in range(radial+1):
                phase=2*pi*i/radial
                radial_point=side*cos(phase)+up*sin(phase)
                self.vertex(point+radius*radial_point,i/radial,.31+ring*.61,shade*(.93+.07*cos(phase)))
        for i in range(radial):
            a0=k+i;b0=a0+radial+1
            self.faces.extend(((a0,a0+1,b0),(a0+1,b0+1,b0)))

    def leaves(self, a, b, w, roll, frame, shade, far):
        axis=(b-a).normalized()
        transverse=Vector((0,0,1)).cross(axis).normalized()
        normal=axis.cross(transverse)
        transverse=transverse*cos(roll)+normal*sin(roll)
        root=len(self.points)
        ribs=(0,1) if far else (0,.53,1)
        for t in ribs:
            mid=a.lerp(b,t)+normal*(.12*w*sin(pi*t))
            for index,side in enumerate((-1,0,1)):
                offset=.83+.17*sin(pi*t+.49)
                sag=normal*(abs(side)*w*(.32-.13*t))
                self.vertex(mid+transverse*side*w*offset-sag, (frame+.07+.43*index)/4, .015+.969*t,shade*(.86+.14*t))
        for j in range(len(ribs)-1):
            for i in range(2):
                a0=root+j*3+i;b0=a0+3
                self.faces.extend(((a0,b0,a0+1),(a0+1,b0,b0+1)))


def crown(seed, variant, far):
    rng=Random(seed)
    wood,leaves=Mesh(),Mesh()
    angular=2*pi*rng.random()
    radius=(2.15,1.76,2.37)[variant]
    trunk_count=(3,2,4)[variant]
    radial=5 if far else 7
    for k in range(trunk_count):
        az=angular+2*pi*k/trunk_count+rng.uniform(-.19,.19)
        sweep=Vector((cos(az),sin(az),0))
        trunk_height=(.65+.29*rng.random())*(5.6 if variant==1 else 5.0)
        girth=.10+.046*rng.random()
        bases=[]
        for stage,t in enumerate((-.058,0,.21,.45,.68,.84,1.0)):
            tilt=radius*(.095+.79*max(0,t)**1.63)*(1 if k else .55)
            p=sweep*tilt+Vector((.18*sin(8*t+k),.08*sin(9*t),trunk_height*t))
            bases.append(p)
            if stage:
                wood.tube(bases[-2],p,girth*(1.17-.99*max(0,t-.16)),girth*(1.02-.99*max(0,t)),radial,.79)
        if not far:
            for q in range(3):
                angle=az+2.13*q
                p=Vector((cos(angle)*.39,sin(angle)*.39,-.40))
                wood.tube(bases[1],p,girth*.47,girth*.062,5,.65)
        phase=rng.random()*2*pi
        for j in range(5):
            t=.37+.135*j
            a=bases[j+2].lerp(bases[j+1],.24)
            for branch in range(2 if j!=2 else 3):
                theta=phase+j*2.34+branch*2.79+rng.uniform(-.34,.34)
                heading=Vector((cos(theta),sin(theta),rng.uniform(.15,.52)))
                reach=radius*(.31+.52*(1-t))*(.73+.53*rng.random())
                elbow=a+heading*(reach*.51)+Vector((0,0,-.10+.18*t))
                tip=a+heading*reach+Vector((0,0,.06+.21*t))
                wood.tube(a,elbow,girth*(.31-.19*t),girth*.077,radial,.67)
                wood.tube(elbow,tip,girth*.078,girth*.026,radial,.68)
                for twig in range(4):
                    turn=theta+(.58+.31*rng.random())*(-1 if twig%2 else 1)
                    shoot=Vector((cos(turn),sin(turn),rng.uniform(.12,.83)))
                    start=elbow.lerp(tip,.05+.24*twig)
                    end=start+shoot*reach*(.42+.38*rng.random())
                    if not far or twig%2==0:
                        wood.tube(start,end,girth*.054,girth*.01,3 if far else 4,.72)
                    thickness=reach*(.34+.11*rng.random())*(.92+.20*(variant!=1))
                    leaves.leaves(start,end,thickness,rng.uniform(-1.28,1.28),rng.randrange(4),rng.uniform(.72,1),far)
                    if twig%2==0:
                        fork=start+shoot*.27*reach+Vector((-.29*shoot.y,.29*shoot.x,.18))*reach
                        wood.tube(start,fork,girth*.041,girth*.012,3,.62)
                        leaves.leaves(start,fork,thickness*.75,.73*sin(theta+twig),(k+j+twig)%4,.72,far)
                leaves.leaves(elbow,tip+Vector((0,0,.35)),reach*.32,.83*cos(theta),(branch+j)%4,.87,far)
    return wood,leaves


def material(name,file,foliage):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    root=m.node_tree.nodes.get('Principled BSDF')
    root.inputs['Roughness'].default_value=.89
    texture=m.node_tree.nodes.new('ShaderNodeTexImage')
    texture.image=bpy.data.images.load(str(ROOT/'assets/terrain'/file),check_existing=True)
    texture.image.pack()
    m.node_tree.links.new(texture.outputs['Color'],root.inputs['Base Color'])
    if foliage:
        m.surface_render_method='DITHERED'
        m.node_tree.links.new(texture.outputs['Alpha'],root.inputs['Alpha'])
    return m


def editable(data, name, collection, mat, variant):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(data.points,[],data.faces)
    mesh.update()
    uv=mesh.uv_layers.new(name='Atlas UV')
    color=mesh.color_attributes.new(name='Branch exposure',type='FLOAT_COLOR',domain='POINT')
    for i,shade in enumerate(data.tint):
        color.data[i].color=(shade,shade,shade,1)
    for polygon in mesh.polygons:
        polygon.use_smooth=True
        for i in polygon.loop_indices:
            uv.data[i].uv=data.uv[mesh.loops[i].vertex_index]
    obj=bpy.data.objects.new(name,mesh)
    collection.objects.link(obj)
    obj.location.x=9*variant
    mesh.materials.append(mat)
    return mesh


def packed(source, mesh):
    n,ni=len(source.points),len(source.faces)*3
    result=bytearray(struct.pack('<4sII',b'CLDG',n,ni))
    for p,uv,tint,vertex in zip(source.points,source.uv,source.tint,mesh.vertices):
        x,z,y=p
        nx,nz,ny=vertex.normal
        result.extend(struct.pack('<hhhbbbBHH',round(x*3000),round(y*3000),round(-z*3000),
                                  round(nx*127),round(ny*127),round(-nz*127),round(tint*255),
                                  round(uv[0]*65535),round(uv[1]*65535)))
    for face in source.faces:
        result.extend(struct.pack('<HHH',*face))
    return result


bpy.ops.wm.read_factory_settings(use_empty=True)
wood=material('Bark / Tree Small 02 / Cilliers CC0','port-industrial/street-tree-bark.webp',False)
leaves=material('Foliage / Tree Small 02 / Cilliers CC0','woodland-v98/alder-boughs.webp',True)
compact=material('Small leaves / Tree Small 02 / Cilliers CC0','regions/akina-broadleaf.webp',True)
for far in (False,True):
    tier='far' if far else 'near'
    group=bpy.data.collections.new('Alpine understorey / '+tier)
    bpy.context.scene.collection.children.link(group)
    group.hide_viewport=group.hide_render=far
    pieces=[]
    for variant,seed in enumerate((37,223,597)):
        for data,mat,label in zip(crown(seed,variant,far),(wood,compact if far else leaves),('alluvial stems','open crowns')):
            mesh=editable(data,f'{tier} {variant} / {label}',group,mat,variant)
            pieces.append(packed(data,mesh))
    payload=struct.pack('<4sI',b'AFB1',len(pieces))+b''.join(struct.pack('<I',len(p))+p for p in pieces)
    (RUNTIME/f'broadleaf-{tier}.geo.gz').write_bytes(gzip.compress(payload,compresslevel=9,mtime=0))
EDIT.parent.mkdir(exist_ok=True,parents=True)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(EDIT),compress=True)
