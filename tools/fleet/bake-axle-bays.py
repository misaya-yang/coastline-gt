"""Build formed inner wheel housings in real metres. Run in Blender background mode.
Optional -- <directory> saves editable .blend files outside the site.
"""
import bpy
import gzip
import math
import struct
import sys
from mathutils import Vector
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
# Donor lip measured at 10 degree intervals in the left section with Blender
# BVH. The arch station angle is measured from vertical, positive forward.
# Each pair of rows gives half-width and rise above the loaded tyre, mm.
TUBS = {
    'f40':[
        (334.44,1261,575,
         [926,937,947,951,940,953,953,954,954,951,950,951,951,950,951,950,947,944,943,939,938,936,931],
         [78,52,38,30,28,26,24,22,22,20,18,18,20,22,24,26,28,32,36,40,46,58,78]),
        (334.44,-1261,570,
         [968,979,986,990,995,998,1000,999,1000,1001,1002,1001,1003,998,1002,1000,1000,996,981,988,982,975,967],
         [98,62,44,36,40,42,44,46,46,44,44,44,46,42,44,44,46,44,40,38,40,50,72])
    ],
    '930':[
        (318.35,1150.28,538,
         [811,825,841,863,875,883,888,891,894,895,895,895,895,895,895,894,893,890,884,878,867,850,827],
         [89,69,57,42,36,32,30,26,22,20,18,18,18,20,24,26,28,30,26,30,38,50,67]),
        (318.35,-1150.25,545,
         [882,880,886,906,918,923,927,929,930,929,929,929,928,929,929,928,925,922,917,909,899,909,875],
         [102,90,76,66,60,56,54,48,42,34,28,24,24,26,30,34,40,46,54,68,80,88,94])
    ]
}
MATERIALS = ['Wheelhouse shell', 'Return flange', 'Pressed reinforcement', 'Fasteners']

def bake(model, export):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for label in MATERIALS:
        m=bpy.data.materials.new(label)
        m.diffuse_color=(.026,.029,.031,1) if label!='Fasteners' else (.18,.19,.20,1)
        m.roughness=.73
    for axle,(radius,station,inboard,widths,gaps) in enumerate(TUBS[model]):
        for sign in (-1,1):
            verts,faces,groups=[],[],[]
            def add(x,y,z):
                verts.append((sign*x*.001,-z*.001,y*.001))
                return len(verts)-1
            def poly(v,k):
                faces.append(v if sign>0 else v[::-1])
                groups.append(k)
            def sample(row,t):
                i=min(len(row)-2,int(t))
                return row[i]+(row[i+1]-row[i])*(t-i)
            def profiles(t):
                a=math.radians(-110+10*t)
                ca,sa=math.cos(a),math.sin(a)
                outer=sample(widths,t)
                lip=sample(gaps,t)+radius+2.5
                # Set the crown back from the folded sheet and shoulder.
                # Taper the ends into the lower rocker without sealing its drain.
                crown=radius+max(45 if axle else 52, lip-radius-6)
                def p(x,r):return add(x,radius+r*ca,station+r*sa)
                crest=outer-55
                return [p(outer-6,lip+5),p(outer-10,lip),p(outer-17,lip+1.2),
                        p(crest, crown+4),p(crest-16,crown),
                        p(inboard+58,crown),p(inboard+39,crown-6),p(inboard+18,crown-27),
                        p(inboard+12,crown-48),p(inboard+8,208),p(inboard-4,155)]
            rings=[profiles(j/3) for j in range(67)]
            for row,nxt in zip(rings,rings[1:]):
                for k in range(len(row)-1):
                    poly([row[k],row[k+1],nxt[k+1],nxt[k]],1 if k<2 else 2 if k==6 else 0)
            # Pressed beads and recessed rivets along the inside return.
            for a in (-91,-65,-35,0,35,65,91):
                runs=[]
                for step in (-1,0,1):
                    angle=math.radians(a+.84*step)
                    row=[]
                    for r in (184,225,291,radius+4):
                        x=inboard+8+(6 if step==0 else -4)+max(0,r-225)*.047
                        row.append(add(x,radius+math.cos(angle)*r,station+math.sin(angle)*r))
                    runs.append(row)
                for r,s in zip(runs,runs[1:]):
                    for i in range(len(r)-1):poly([r[i],s[i],s[i+1],r[i+1]],2)
                rad=math.radians(a)
                x=sample(widths,11+a/10)-16
                r=sample(gaps,11+a/10)+radius+4
                cap=[]
                for off,w in ((2,4),(-1.5,4),(-2.8,2.7)):
                    ring=[]
                    for k in range(8):
                        h=k*math.pi/4
                        u=rad+w*math.sin(h)/r
                        ring.append(add(x+w*math.cos(h),radius+(r+off)*math.cos(u),station+(r+off)*math.sin(u)))
                    if cap:
                        for i in range(8):poly([ring[i-1],cap[i-1],cap[i],ring[i]],3)
                    cap=ring
                poly(cap,3)
            mesh=bpy.data.meshes.new(('front' if axle==0 else 'rear')+(' left' if sign==1 else ' right'))
            mesh.from_pydata(verts,[],faces)
            mesh.update()
            obj=bpy.data.objects.new('Wheel housing / '+mesh.name,mesh)
            bpy.context.collection.objects.link(obj)
            for label in MATERIALS:obj.data.materials.append(bpy.data.materials[label])
            for f,k in zip(mesh.polygons,groups):
                f.material_index=k
                f.use_smooth=k!=3
            assert not mesh.validate()
    packed,indices,shared=bytearray(),[],{}
    for obj in bpy.context.scene.objects:
        g=obj.data
        g.calc_loop_triangles()
        for tri in g.loop_triangles:
            assert tri.area>1e-9
            for j in tri.loops:
                p=g.vertices[g.loops[j].vertex_index].co
                n=g.corner_normals[j].vector
                key=struct.pack('<hhhbbbB',round(p.x*10000),round(p.z*10000),round(-p.y*10000),
                                round(n.x*127),round(n.z*127),round(-n.y*127),tri.material_index)
                if key not in shared:
                    shared[key]=len(shared)
                    packed.extend(key)
                indices.append(shared[key])
    data=struct.pack('<4sII',b'WEL1',len(shared),len(indices))+packed+struct.pack('<%sH'%len(indices),*indices)
    dest=ROOT/'assets/cars/axles'/(model+'.bin.gz')
    dest.write_bytes(gzip.compress(data,compresslevel=9,mtime=0))
    print(model,len(shared),len(indices)//3,dest.stat().st_size)
    if export:
        bpy.ops.wm.save_as_mainfile(filepath=str(export/(model+'-housings.blend')))

if __name__=='__main__':
    dest=Path(sys.argv[sys.argv.index('--')+1]).resolve() if '--' in sys.argv else None
    if dest:dest.mkdir(parents=True,exist_ok=True)
    for key in TUBS:bake(key,dest)
