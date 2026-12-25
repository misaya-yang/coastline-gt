"""Editable dry-stacked andesite check dams for Haruna's west ravine."""
from math import cos,sin
from random import Random
import struct
import gzip

import bpy

from strata import make_material,scan_template


def assemble(row, index, low, templates, material, terrain_y):
    rng=Random(991334+8779*index)
    vertices,faces,uvs=[],[],[]
    half=row['width']*.5
    top=row['rise']
    base=terrain_y(row['x'],row['z'])

    def stone(family, x,y,z,w,h,d,angle):
        c,s=cos(angle),sin(angle)
        first=len(vertices)
        for tri in templates[family]:
            for vx,vz,vy,uv in tri:
                sx,sz=vx*w*.5,vz*d*.5
                vertices.append((x+c*sx+s*sz,-(z-s*sx+c*sz),y+vy*h))
                uvs.append(uv)
        faces.extend((j,j+1,j+2) for j in range(first,len(vertices),3))

    # Offset the beds and the coarse upstream batter. The crest drops into
    # the centre so the spillway drains into the actual channel below.
    for bed in range(4):
        x=-half+.38*bed
        u=.18 if bed%2 else -.29
        while x<half-.22*bed:
            w=min(half+.3-x,1.04+1.29*rng.random())
            if w<.32:
                break
            a=x+w*.5
            recess=max(0.,1.-abs(a+.25)/2.3)*(-.28 if bed==3 else -.06)
            h=top*.301*(.87+.25*rng.random())
            z=-.78+.29*bed+row['taper']*(a/half)**2+.29*(rng.random()-.5)
            stone(rng.randrange(3),a,-.53+bed*top*.265+recess+.13*rng.random(),z,
                  w*1.07,h,1.73+.44*rng.random(),(rng.random()-.5)*.62)
            x+=w*.93
    # Short return wings retain the earth at the two corners.
    for side in (-1,1):
        for tier in range(3):
            for j in range(2):
                stone(rng.randrange(3),side*(half-.24-j*.48),-.49+tier*top*.258,
                      .44+j*1.31+.11*rng.random(),1.8+.36*rng.random(),
                      top*.34,1.58,.33*side)

    # Small angled stones follow the eroded apron, below the larger blocks.
    # The outermost row is only a few metres from the existing ditch.
    c,s=cos(row['angle']),sin(row['angle'])
    for i in range(17):
        x=8.6*(rng.random()+rng.random()-1)
        z=-1.9-(5.5 if index==0 else 3.9)*rng.random()
        px=row['x']+c*x+s*z
        pz=row['z']-s*x+c*z
        width=.43+.83*rng.random()
        y=terrain_y(px,pz)-base-.14
        stone(rng.randrange(3),x,y,z,width,.36*width+.09,1.26*width,rng.random()*2.2)

    mesh=bpy.data.meshes.new('Haruna west / check dam '+str(index+1))
    mesh.from_pydata(vertices,[],faces)
    mesh.materials.append(material)
    uv=mesh.uv_layers.new(name='Source scan UV')
    for loop in mesh.loops:
        uv.data[loop.index].uv=uvs[loop.vertex_index]
    mesh.update()
    data=pack_mesh(mesh)
    if low:
        bpy.data.meshes.remove(mesh)
    else:
        stonework=bpy.data.objects.new(mesh.name,mesh)
        bpy.context.scene.collection.objects.link(stonework)
        stonework.location=(row['x'],-row['z'],base)
        stonework.rotation_euler.z=row['angle']
    return data


def pack_mesh(mesh):
    lookup={}
    vertices,indices=[],[]
    mesh.calc_loop_triangles()
    for face in mesh.loop_triangles:
        for loop in face.loops:
            point=mesh.vertices[mesh.loops[loop].vertex_index].co
            n=mesh.corner_normals[loop].vector
            u,v=mesh.uv_layers.active.data[loop].uv
            key=(round(point.x*3000),round(point.z*3000),round(-point.y*3000),
                 round(n.x*127),round(n.z*127),round(-n.y*127),
                 round(max(0,min(1,u))*65535),round(max(0,min(1,v))*65535))
            if key not in lookup:
                lookup[key]=len(vertices)
                vertices.append(struct.pack('<3h3b x 2H',*key))
            indices.append(lookup[key])
    assert 0<len(vertices)<65536
    return (struct.pack('<4sII',b'CLDG',len(vertices),len(indices))+b''.join(vertices)
            +struct.pack(f'<{len(indices)}H',*indices))


def weave_weirs(grid, terrain_y, output):
    material=make_material()
    for detail in ('high','low'):
        ratio=.118 if detail=='high' else .041
        templates=[scan_template(letter,detail,ratio=ratio) for letter in 'abc']
        pieces=[]
        for i,row in enumerate(grid['stoneWeirs']):
            geometry=assemble(row,i,detail=='low',templates,material,terrain_y)
            pieces.append(struct.pack('<I',len(geometry))+geometry)
        target=output/f'west-weirs-{detail}.bin.gz'
        target.write_bytes(gzip.compress(b''.join(pieces),compresslevel=9,mtime=0))
