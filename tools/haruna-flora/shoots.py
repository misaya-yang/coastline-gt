"""Bake sub-branches, not whole trees, for the Haruna hardwood mesh pack."""
from math import cos, sin, pi
from pathlib import Path
import random
import sys

import bpy
from mathutils import Vector

sys.path.insert(0,str(Path(__file__).resolve().parent))
from bake import Model, make_material

ROOT=Path(__file__).resolve().parents[2]/'assets/terrain'


def grow(index):
    # Each unit-width fork carries sprays at alternating nodes. Work in
    # the XZ plane with varying depth so the source remains editable in 3D.
    wood,foliage=Model(),Model()
    rng=random.Random(763118+index*378)
    bend=rng.uniform(-.116,.116)
    def spine(t):
        return Vector((bend*t*t+.033*sin(t*5+index),.066*sin(t*7.4),t-.475))
    levels=[.0,.13,.176,.24,.302,.41,.45,.538,.61,.689,.735,.816]
    wood.tube([spine(t) for t in levels],[.007-.0064*t for t in levels],5,index)
    for j,t in enumerate(levels[1:-1]):
        sign=1 if (j+index)%2 else -1
        origin=spine(t)
        extent=(.115+.191*sin(t*3.84))*rng.uniform(.76,1.19)
        turn=rng.uniform(.65,1.39)
        angle=sign*(turn+.28-.39*t)
        depth=rng.uniform(-.13,.14)
        end=origin+Vector((sin(angle)*extent,depth,cos(angle)*extent))
        elbow=origin.lerp(end,.6)+Vector((sign*.018,-.013,-.022))
        wood.tube([origin,elbow,end],[.0048,.0028,.0014],4,turn)
        for k in range(3):
            root=origin.lerp(elbow,.54) if k==0 else elbow.lerp(end,.85*(k-1))
            aim=angle+sign*[.61,-.81,-.28][k]+rng.uniform(-.51,.43)
            span=.244*rng.uniform(.80,1.29)*(1.-.37*t*t)
            bud=root+span*Vector((sin(aim),rng.uniform(-.61,.53),cos(aim)))
            foliage.spray(root,bud,span*.62,rng.uniform(-1.14,1.20),rng.randrange(4),4,False)
    for n in range(4):
        t=.43+.094*n
        origin=spine(t)
        end=origin+Vector((.045*(-1)**n,-.098,.198))
        foliage.spray(origin,end,.103,-.19+.12*n,(n+index)%4,4,False)
    # Leave a margin for trilinear filtering, including the small mips.
    for axis in [0,2]:
        values=[p[axis] for part in (wood,foliage) for p in part.points]
        center=(max(values)+min(values))*.5
        scale=.933/(max(values)-min(values))
        for part in (wood,foliage):
            for i,p in enumerate(part.points):
                v=Vector(p)
                v[axis]=(p[axis]-center)*scale
                part.points[i]=v
    return wood,foliage


def flush(mesh,seed):
    # Variation within an individual shoot, independent of its exposure to
    # the sun. Photos stay in sRGB. Buds are paler than older interior leaves.
    rng=random.Random(seed+781)
    pigment=mesh.color_attributes.new(name='Flush',type='FLOAT_COLOR',domain='POINT')
    for i,v in enumerate(mesh.vertices):
        if i%9==0:
            age=rng.uniform(.06,1.)
            value=.47+.66*age+.16*(v.co.z+.5)
        gain=value*(.83+.135*((i%9)//3))
        pigment.data[i].color=(gain*(.82+.37*age),gain*(.96+.06*age),gain*(1.41-.53*age),1.)


def shoot_material(material):
    tree=material.node_tree
    pigment=tree.nodes.new('ShaderNodeVertexColor')
    pigment.layer_name='Flush'
    mul=tree.nodes.new('ShaderNodeVectorMath')
    mul.operation='MULTIPLY'
    tree.links.new(tree.nodes['Image Texture'].outputs['Color'],mul.inputs[0])
    tree.links.new(pigment.outputs['Color'],mul.inputs[1])
    tree.links.new(mul.outputs[0],tree.nodes['Emission'].inputs[0])


def normal_pass(material):
    # The orthographic camera faces +Y. X is texture U, Z is texture V.
    # Rotate to this right-handed frame and leave the vector in linear RGB.
    tree=material.node_tree
    rotate=tree.nodes.new('ShaderNodeVectorRotate')
    rotate.rotation_type='X_AXIS'
    rotate.inputs['Angle'].default_value=-pi/2
    tree.links.new(tree.nodes.new('ShaderNodeNewGeometry').outputs['Normal'],rotate.inputs['Vector'])
    encode=tree.nodes.new('ShaderNodeVectorMath')
    encode.operation='MULTIPLY_ADD'
    encode.inputs[1].default_value=(.5,.5,.5)
    encode.inputs[2].default_value=(.5,.5,.5)
    tree.links.new(rotate.outputs[0],encode.inputs[0])
    tree.links.new(encode.outputs[0],tree.nodes['Emission'].inputs[0])


def main():
    dest=Path(sys.argv[sys.argv.index('--')+1]).resolve()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.device='CPU'
    scene.cycles.samples=12
    scene.cycles.use_denoising=False
    scene.render.film_transparent=True
    scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGBA'
    scene.render.resolution_percentage=100
    scene.render.resolution_x=1536
    scene.render.resolution_y=384
    scene.view_settings.view_transform='Standard'
    bark=make_material('Small branch bark',ROOT/'port-industrial/street-tree-bark.webp',False)
    sprig=make_material('Tree Small 02 / CC0 leaf sprays',ROOT/'regions/akina-broadleaf.webp',True)
    shoot_material(sprig)
    for n in range(4):
        wood,leaves=grow(n)
        for model,material in [(wood,bark),(leaves,sprig)]:
            obj=model.mesh(f'Fork {n+1} / {material.name}',material)
            if material==sprig:
                flush(obj.data,n)
            obj.location.x=n-1.5
    camera=bpy.data.objects.new('Orthographic atlas',bpy.data.cameras.new('Branch atlas'))
    scene.collection.objects.link(camera)
    scene.camera=camera
    camera.data.type='ORTHO'
    camera.data.ortho_scale=4.
    camera.location=(0,-4,0)
    camera.rotation_euler=(-camera.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath=str(dest.parent/'hardwood-shoots.png')
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(dest))
    bpy.ops.render.render(write_still=True)
    normal_pass(bark)
    normal_pass(sprig)
    scene.view_settings.view_transform='Raw'
    scene.render.filepath=str(dest.parent/'hardwood-normal.png')
    bpy.ops.render.render(write_still=True)


if __name__=='__main__':
    main()
