"""Build low peaty bank lips, broken sod and exposed sediment sheets in Blender."""
from argparse import ArgumentParser
import gzip
import json
from math import cos, sin, pi
from pathlib import Path
import sys

import bpy


def smooth(lo, hi, x):
    t = min(1., max(0., (x-lo)/(hi-lo)))
    return t*t*(3.-2.*t)


def profile(kind, i, j, length, width):
    # Unit footprint and height. Runtime seats the outer skirt individually
    # to the actual rendered ground, then scales the thickness in metres.
    along = 2*i/length-1.
    across = 2*j/width-1.
    lobes = .61 + .25*sin(3.1*along+kind*.63)**2 + .14*cos(8.3*along-kind*.37)
    neck = .84 + .16*cos(4.4*along + 1.12*kind)
    wave = .15*sin(3.7*along + .84*kind) + .08*along + .052*sin(10.*along)
    x = .5*along
    y = .5*across*lobes + wave
    end = (1.-abs(along))**.68
    crest = -.18+.19*sin(5.4*along+kind)
    back = smooth(-.96, crest-.29, across)
    shear = 1.-smooth(crest + (.19 if kind==1 else .08), crest + .42/neck, across)
    rail = back*shear
    wrinkle = .86+.095*sin(13.4*along+7.1*across)+.045*sin(22.1*along-9.5*across)
    lip = end*rail*wrinkle
    if kind == 1:
        lip *= .66+.34*cos(5.1*along+2.6*across)**2
    if kind == 2:
        lip *= .78+.22*sin(6.1*along+4.4*across)**2
    elevation = 1.04*lip-.28
    exposed = end*back*smooth(crest-.17,crest+.32,across)*shear
    material = max(.03, min(.98, exposed*(1.7 if kind != 1 else .89)
                            + .23*(1.-lip) + (.29 if kind == 2 else .06)))
    return (x,y,elevation),material


def author():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    for tier, grid in [('high',(18,12)),('low',(9,6))]:
        steps, bands = grid
        group = bpy.data.collections.new('Bayanbulak bank lips / '+tier)
        scene.collection.children.link(group)
        for kind, label in enumerate(('Peat bank','Broken sod','Sediment tongue')):
            name = f'{label} / {tier}'
            vertices, faces, values = [], [], []
            for i in range(steps+1):
                for j in range(bands+1):
                    vert, soil = profile(kind,i,j,steps,bands)
                    vertices.append(vert)
                    values.append(soil)
                    if i and j:
                        k = i*(bands+1)+j
                        faces.extend([(k-bands-2,k-1,k),(k-bands-2,k,k-bands-1)])
            mesh = bpy.data.meshes.new(name)
            mesh.from_pydata(vertices, [], faces)
            mesh.update()
            node = bpy.data.objects.new(name,mesh)
            group.objects.link(node)
            node.location = (kind*1.75, 0 if tier=='high' else -1.8, 0)
            node['cgt_tier'] = tier
            node['cgt_form'] = kind
            mesh.attributes.new('Exposed soil', 'FLOAT', 'POINT').data.foreach_set('value', values)
            color = mesh.color_attributes.new(name='Sod and clay',type='FLOAT_COLOR',domain='POINT')
            color.data.foreach_set('color', [
                c for w in values for c in (.12+.22*w, .17-.072*w, .061+.014*w, 1.)
            ])
            for poly in mesh.polygons:
                poly.use_smooth = True
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                area.spaces.active.shading.color_type='VERTEX'
                area.spaces.active.region_3d.view_location=(1.75,-.9,0.)
                area.spaces.active.region_3d.view_distance=7.


def bake(destination):
    destination.mkdir(parents=True, exist_ok=True)
    for tier in ('high','low'):
        forms = []
        for obj in sorted(bpy.data.objects, key=lambda obj: obj.get('cgt_form', 0)):
            if obj.get('cgt_tier') != tier:
                continue
            mesh = obj.data
            mesh.calc_loop_triangles()
            # Blender XY maps to game X/-Z. The prototypes have no textures
            # and retain editable, per-point exposed-soil weights.
            positions = [round(w,4) for vert in mesh.vertices for w in (vert.co.x,vert.co.z,-vert.co.y)]
            soil = [round(w.value*255) for w in mesh.attributes['Exposed soil'].data]
            triangles = [k for face in mesh.loop_triangles for k in face.vertices]
            forms.append({'positions':positions,'triangles':triangles,'soil':soil})
        if len(forms)!=3:
            raise ValueError(f'Expected three editable bank lips for {tier}')
        path = destination/f'bank-lips-{tier}.json.gz'
        path.write_bytes(gzip.compress(json.dumps(forms,separators=(',',':')).encode(),mtime=0))
        print(path.name,path.stat().st_size)


if __name__ == '__main__':
    parser=ArgumentParser()
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--blend',type=Path)
    parser.add_argument('--input',type=Path)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    if args.input:
        bpy.ops.wm.open_mainfile(filepath=str(args.input.resolve()))
    else:
        author()
    if args.blend:
        args.blend.parent.mkdir(parents=True,exist_ok=True)
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()),compress=True)
    bake(args.output)
