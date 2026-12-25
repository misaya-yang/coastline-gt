"""Bake sub-branches, not whole trees, for the Haruna hardwood mesh pack."""
from math import cos, sin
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
    bend=rng.uniform(-.086,.086)
    def spine(t):
        return Vector((bend*t*t+.022*sin(t*5+index),.013*sin(t*7.4),t-.475))
    levels=[.0,.087,.127,.213,.245,.316,.35,.41,.47,.51,.588,.665,.701,.778,.816]
    wood.tube([spine(t) for t in levels],[.009-.0077*t for t in levels],5,index)
    for j,t in enumerate(levels[1:-1]):
        sign=1 if (j+index)%2 else -1
        origin=spine(t)
        extent=(.104+.141*sin(t*3.84))*rng.uniform(.77,1.25)
        turn=rng.uniform(.33,1.28)
        angle=sign*(turn+.23-.37*t)
        depth=rng.uniform(-.09,.10)
        end=origin+Vector((sin(angle)*extent,depth,cos(angle)*extent))
        elbow=origin.lerp(end,.6)+Vector((sign*.018,-.013,-.022))
        wood.tube([origin,elbow,end],[.0048,.0028,.0014],4,turn)
        for k in range(4):
            root=origin.lerp(elbow,.21) if k==0 else elbow.lerp(end,.42*(k-1))
            aim=angle+sign*[.74,-.64,.40,-.23][k]+rng.uniform(-.51,.43)
            span=.305*rng.uniform(.82,1.13)*(1.-.43*t*t)
            bud=root+span*Vector((sin(aim),rng.uniform(-.4,.38),cos(aim)))
            foliage.spray(root,bud,span*.54,rng.uniform(-.59,.56),rng.randrange(4),4,False)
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


def main():
    dest=Path(sys.argv[sys.argv.index('--')+1]).resolve()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.device='CPU'
    scene.cycles.samples=4
    scene.cycles.use_denoising=False
    scene.render.film_transparent=True
    scene.render.image_settings.file_format='WEBP'
    scene.render.image_settings.color_mode='RGBA'
    scene.render.image_settings.quality=92
    scene.render.resolution_percentage=100
    scene.render.resolution_x=1536
    scene.render.resolution_y=384
    scene.view_settings.view_transform='Standard'
    bark=make_material('Small branch bark',ROOT/'port-industrial/street-tree-bark.webp',False)
    sprig=make_material('Tree Small 02 / CC0 leaf sprays',ROOT/'regions/akina-broadleaf.webp',True)
    for n in range(4):
        wood,leaves=grow(n)
        for model,material in [(wood,bark),(leaves,sprig)]:
            obj=model.mesh(f'Fork {n+1} / {material.name}',material)
            obj.location.x=n-1.5
    camera=bpy.data.objects.new('Orthographic atlas',bpy.data.cameras.new('Branch atlas'))
    scene.collection.objects.link(camera)
    scene.camera=camera
    camera.data.type='ORTHO'
    camera.data.ortho_scale=4.
    camera.location=(0,-4,0)
    camera.rotation_euler=(-camera.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath=str(ROOT/'haruna-flora'/'hardwood-shoots.webp')
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(dest))
    bpy.ops.render.render(write_still=True)


if __name__=='__main__':
    main()
