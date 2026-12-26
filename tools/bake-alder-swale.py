"""Alder drainage-bank vegetation. Run Blender in the repository root with
--background --factory-startup --python tools/bake-alder-swale.py -- /output.
The seed bunch, emerging stalks and folded leaves are local to a single sod.
"""
import math
import random
import struct
import sys
from pathlib import Path
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
rng=random.Random(3178305)
out=Path(sys.argv[sys.argv.index('--')+1])
out.mkdir(parents=True, exist_ok=True)
bpy.context.scene.unit_settings.system='METRIC'
target=Path('assets/track/asphalt/alder-swale.bin')
vertices=[]
faces=[]
pigment=[]
species=[('Carex / folded rush leaves',(.384,.492,.138)),
         ('Foxtail / dry overwintering foliage',(.611,.47,.217)),
         ('Plantain / rough rosette',(.221,.393,.112))]
for i,(name,base) in enumerate(species):
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=(*base,1.)
    mat.roughness=.87
    angles=[rng.random()*math.tau for _ in range(6)]
    start=len(vertices)
    for shoot,a in enumerate(angles):
        x=math.sin(a)*(.08+.26*rng.random())
        z=math.cos(a)*(.05+.15*rng.random())
        blades=9 if i==0 else 6
        for k in range(blades):
            az=math.tau*k/blades+a+rng.random()*.41
            r=(.081+.179*rng.random())*(.71 if i==1 else 1.)
            h=(.15+.48*rng.random())*(.28 if i==2 else 1.)
            width=(.014,.010,.043)[i]*(.65+.5*rng.random())
            dry=1 if i==1 else int(rng.random()<.205)
            shade=rng.uniform(.68,1.14)
            s,c=math.sin(az),math.cos(az)
            prev=None
            for j,t in enumerate([0,.43,.79,1.]):
                bend=r*(t**1.6 if i<2 else t)
                lift=h*(t-.42*t**4)+(.06 if i==2 else .025)*math.sin(t*math.pi)-.044*(1.-t)
                w=width*((.72,.85,.54,.015) if i<2 else (.26,.98,.84,.016))[j]
                first=len(vertices)
                for side in (-1,1):
                    vertices.append((x+s*bend+c*side*w,z+c*bend-s*side*w,lift+side*.33*w))
                    pigment.append((dry if dry else i,shade*(.20+.80*math.sqrt(t))))
                if prev is not None:
                    faces.append((prev,prev+1,first+1))
                    faces.append((prev,first+1,first))
                prev=first
        if i==2:break
    cut=[f for f in faces if f[0]>=start]
    m=bpy.data.meshes.new(name)
    m.from_pydata(vertices[start:],[],[tuple(v-start for v in f) for f in cut])
    m.update()
    obj=bpy.data.objects.new(name,m)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
# Export indexed leaves in millimetres. Root occlusion and mixed winter
# stalks are per vertex, each planted colony controls colour and vigour.
data=bytearray(struct.pack('<4sHH',b'ASW1',len(vertices),len(faces)))
for (x,z,h),(kind,shade) in zip(vertices,pigment):
    data.extend(struct.pack('<hhhBB',round(1000*x),round(1000*h),round(-1000*z),kind,round(192*shade)))
for tri in faces:
    data.extend(struct.pack('<HHH',*tri))
target.write_bytes(data)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'drainage-sod.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(out/'drainage-sod.glb'),export_format='GLB')
print(len(vertices),len(faces),len(data))
