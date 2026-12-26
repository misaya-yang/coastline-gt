"""Build original Ligurian plant, sandstone and roof profiles in Blender.

Blender -b -t 2 --factory-startup --python-exit-code 1 \
    --python tools/ginestre/biome-models.py -- OUTPUT_DIR [--runtime FILE]
"""
import argparse
import json
from math import cos, sin, pi
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector


class Form:
    def __init__(self):
        self.points = []
        self.faces = []
        self.tones = []
        self.sprigs = []

    def write(self, points, colour, faces, sprigs=None):
        offset = len(self.points)
        self.points.extend(points)
        self.faces.extend([offset + index for index in face] for face in faces)
        self.tones.extend([colour] * len(points))
        self.sprigs.extend(sprigs or [(0,0,0)] * len(points))

    def blade(self, root, direction, length, width, rise, colour):
        axis = Vector(direction).normalized()
        side = Vector((-axis.z, 0, axis.x)).normalized()
        tip = root + axis * length
        middle = root.lerp(tip, .42)
        normal = axis.cross(side)
        self.write((root, middle - side * width, middle + normal * rise,
                    middle + side * width, tip), colour,
                   ((0, 1, 2), (0, 2, 3), (1, 4, 2), (2, 4, 3)))

    def leaflet(self, root, direction, length, width, cup, colour):
        axis = Vector(direction).normalized()
        side = Vector((-axis.z, 0, axis.x)).normalized()
        above = side.cross(axis).normalized()
        shape = ((0,0,0),(.29,-.86,0),(.48,.04,1),(.34,.98,0),
                 (.64,-.67,-.21),(.72,.59,-.12),(1,.16,-.53))
        points = [root + axis*(t*length) + side*(across*width) + above*(height*cup)
                  for t, across, height in shape]
        self.write(points, colour, ((0,1,2),(0,2,3),(1,4,2),(2,4,6),(2,6,5),(2,5,3)))

    def crown_pad(self, root, tip, width, arch, roll, colour):
        axis=(tip-root).normalized()
        lateral=Vector((-axis.z,0,axis.x)).normalized()
        above=lateral.cross(axis)
        side=lateral*cos(roll)+above*sin(roll)
        points,uv,faces=[],[],[]
        for j,(run,girth,bend) in enumerate(((0,.16,0),(.34,.96,.86),
                                            (.68,1,1),(1,.54,.21))):
            anchor=root.lerp(tip,run)
            for k in (-1,0,1):
                curl=arch*(bend-.84*abs(k)*girth)
                points.append(anchor+side*(width*k*girth)+above*curl)
                uv.append((.5+.48*k,.016+.968*run,1))
            if j:
                for i in range(2):
                    a=3*j+i
                    faces.extend(((a-3,a,a+1),(a+1,a-2,a-3)))
        self.write(points,colour,faces,uv)
        for j in range(12):
            exposure=.66+.25*(j//3)/3+.13*(j%3==1)
            self.tones[-12+j]=tuple(c*exposure for c in colour)

    def wedge(self, base, end, width, rise, colour):
        axis = (end - base).normalized()
        side = Vector((-axis.z, 0, axis.x)).normalized() * width
        middle = base.lerp(end, .56)
        normal = axis.cross(side).normalized() * rise
        self.write((base, middle - side, middle + normal, middle + side, middle - normal * .50, end),
                   colour, ((0, 2, 1), (0, 3, 2), (1, 2, 5), (2, 3, 5),
                            (0, 1, 4), (0, 4, 3), (1, 5, 4), (3, 4, 5)))

    def ring_body(self, rings, sides, colours, bend=.03):
        points, faces = [], []
        for j, (cx, y, cz, width, depth) in enumerate(rings):
            for index in range(sides):
                phase = index * 2 * pi / sides
                r = 1 + .12*sin(index*2.47+.25*j)
                points.append((cx + r*width*cos(phase), y + bend*cos(phase*2+j*.31),
                               cz + r*depth*sin(phase)))
                if j:
                    left = (j-1)*sides + index
                    right = (j-1)*sides + ((index+1)%sides)
                    faces.extend(((left, left+sides, right), (right, left+sides, right+sides)))
        faces.extend((0,k,k+1) for k in range(1,sides-1))
        top = len(points)-sides
        faces.extend((top,top+k+1,top+k) for k in range(1,sides-1))
        self.write(points, colours[0], faces)
        self.tones[-len(points):] = [colour for colour in colours for _ in range(sides)]


def branch_packet(low, pine):
    """A fan of recurved needle sprays or pendent olive twigs.

    Each folded shoot faces a different part of the sky, with root and
    growing tip on the axis and the two shoulders rolled off the side.
    Preserve the four largest forks in both models.
    """
    form=Form()
    rng=Random(941 if pine else 139)
    for i,(az,reach,lift) in enumerate(((.17,1.04,.58),(2.44,.90,-.06),
            (4.57,.91,1.03),(5.72,.69,-.57),(3.32,1.08,.41),(1.47,.79,.89),
            (4.28,.85,-.49),(.72,.91,-.12),(2.17,.64,1.18),(5.39,.93,.42),
            (3.92,.77,.24),(1.40,.98,-.48))):
        if low and i>=4:
            break
        angle=az+(0 if pine else .35)+rng.uniform(-.17,.17)
        scale=1.14 if low else 1.
        up=lift*.84+.04 if pine else lift*.89-.03
        tip=Vector((reach*scale*cos(angle),up,reach*scale*sin(angle)))
        start=Vector((-.16*tip.x,-.19-.08*(i%2),-.14*tip.z))
        gain=rng.uniform(.79,1.12)*(.94+.26*up)
        tone=(.071,.109,.047) if pine else (.099,.126,.064)
        colour=tuple(v*gain for v in tone)
        width=(.74 if low else .53)*rng.uniform(.85,1.06)
        roll=(-1 if i%2 else 1)*rng.uniform(.19,.99)
        form.crown_pad(start,tip,width,.30 if pine else .23,roll,colour)
        if not low:
            mid=start.lerp(tip,.71)
            side=angle+rng.uniform(-.84,.78)
            rise=rng.uniform(.14,.86) if pine else rng.uniform(-.51,.57)
            form.blade(mid,(cos(side),rise,sin(side)),.28,.045,.023,
                       tuple(v*1.23 for v in colour))
    return form


def mastic(low, exposed):
    rng = Random(837 if exposed else 1003)
    form = Form()
    sites = [(rng.uniform(.18,.57), rng.uniform(.38,.92),rng.uniform(.65,1.26)) for _ in range(12)]
    for i,(r,h,shade) in enumerate(sites[:7] if low else sites):
        a = .45+i*2.4
        bx,bz = r*cos(a),r*sin(a)
        bx += .23*h if exposed else -.05*h
        h *= .62 if exposed else 1.08
        root,tip=Vector((bx*.20,-.10,bz*.20)),Vector((bx,h,bz))
        form.wedge(root,tip,.029,.023,(.104,.084,.061))
        for j in range(4 if low else 8):
            b=a+j*2.4
            width = .38 if exposed else .29
            off=Vector((width*cos(b),rng.uniform(-.23,.43),width*sin(b)))
            cp=root.lerp(tip,rng.uniform(.57,.99))
            start=cp+off*.24
            if exposed:
                colour=(.102*shade,.134*shade,.073*shade)
                form.wedge(start,cp+off,.051 if low else .031,.047,colour)
                if not low:
                    form.leaflet(start,(cos(b+.64),.15,sin(b+.64)),.17,.019,.013,colour)
                    form.blade(cp+off*.60,(cos(b-.56),.51,sin(b-.56)),.16,.022,.012,
                               tuple(c*1.15 for c in colour))
            else:
                colour=(.070*shade,.117*shade,.054*shade)
                form.wedge(start,cp+off,.060 if low else .038,.046,colour)
                if not low:
                    form.leaflet(start,(cos(b+.64),.37,sin(b+.64)),.17,.029,.019,colour)
                    form.blade(cp+off*.67,(cos(b-.53),.53,sin(b-.53)),.17,.030,.016,
                               tuple(c*1.19 for c in colour))
    return form


def sandstone(low, buried):
    form = Form()
    sides = 6 if low else 11
    base = (.215,.180,.138) if buried else (.245,.210,.164)
    matrix = (.128,.111,.091) if buried else (.105,.096,.079)
    top = (.204,.189,.145) if buried else (.273,.241,.186)
    rings = [(0,-.45,0,.58,.52),(-.08,-.16,.03,1.02,.82),(.03,.01,0,.88,.81),
             (-.09,.08,.04,.86,.69),(-.11,.21,.04,.93,.71),
             (-.19,.30,.06,.71,.60),(-.26,.40,.07,.37,.36)]
    colours = [matrix,base,top,matrix,base,top,top]
    if low:
        rings = [rings[i] for i in (0,1,3,4,6)]
        colours = [colours[i] for i in (0,1,3,4,6)]
    form.ring_body(rings,sides,colours,bend=.044)
    return form


def roof_tile(low):
    form = Form()
    n=4 if low else 7
    for i in range(n):
        w0,w1=(i/n-.5)*2,((i+1)/n-.5)*2
        height=lambda w:.17*(1-w*w)
        # A thin leading cut at the open eave, then the ceramic web.
        first=(0,height(w0),w0)
        second=(0,height(w1),w1)
        c=(.238,.137,.091)
        form.write((first,second,(1,height(w1)*.83,.92*w1),(1,height(w0)*.83,.92*w0)),
                   c,((0,1,2),(0,2,3)))
        form.write((first,(0,height(w0)-.05,w0),(0,height(w1)-.05,w1),second),
                   (.154,.082,.056),((0,1,2),(0,2,3)))
    return form


def runtime_tuple(form):
    data = dict(p=[round(value,5) for point in form.points for value in point],
                c=[round(value,5) for point in form.tones for value in point],
                i=[index for face in form.faces for index in face])
    if any(sample[2] for sample in form.sprigs):
        data['s'] = [round(value,5) for sample in form.sprigs for value in sample]
    return data


def editable_object(name, form, collection):
    # Convert game Y-up coordinates to Blender Z-up.
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata([(p[0],-p[2],p[1]) for p in form.points], [], form.faces)
    mesh.update()
    if any(sample[2] for sample in form.sprigs):
        layer=mesh.uv_layers.new(name='CutoutSprig')
        layer.uv.foreach_set('vector',[value for loop in mesh.loops
                                      for value in form.sprigs[loop.vertex_index][:2]])
    colour=mesh.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='POINT')
    obj=bpy.data.objects.new(name,mesh)
    collection.objects.link(obj)
    for item,tone in zip(colour.data,form.tones):
        item.color=(*tone,1)
    material=bpy.data.materials.new(name.split('-')[0]+' / modelled surface')
    tree=material.node_tree
    vertex=tree.nodes.new('ShaderNodeVertexColor')
    vertex.layer_name=colour.name
    surface=tree.nodes.get('Principled BSDF')
    tree.links.new(vertex.outputs['Color'],surface.inputs['Base Color'])
    surface.inputs['Roughness'].default_value=.82
    material.diffuse_color=(*form.tones[0],1)
    mesh.materials.append(material)
    return obj


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('destination',type=Path)
    parser.add_argument('--runtime',type=Path)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    args.destination.mkdir(parents=True,exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    runtime={}
    authored={'pine':lambda low:branch_packet(low,True),'olive':lambda low:branch_packet(low,False),'mastic':lambda low:mastic(low,False),
              'saltScrub':lambda low:mastic(low,True),'flysch':lambda low:sandstone(low,False),
              'talus':lambda low:sandstone(low,True),'roofPan':roof_tile}
    for row,(name,build) in enumerate(authored.items()):
        group=bpy.data.collections.new(name)
        scene.collection.children.link(group)
        models=[]
        for low in (False,True):
            form=build(low)
            obj=editable_object(name+('-low' if low else '-high'),form,group)
            obj.location=(2.8*low,3.4*row,0)
            models.append(runtime_tuple(form))
        runtime[name]=models
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(args.destination/'ligurian-biome-models.blend'))
    bpy.ops.export_scene.gltf(filepath=str(args.destination/'ligurian-biome-models.glb'),
                            export_format='GLB',export_vertex_color='MATERIAL')
    if args.runtime:
        content='// Generated by tools/ginestre/biome-models.py. Positions use Y up.\nexport const coastForms = '
        args.runtime.write_text(content+json.dumps(runtime,separators=(',',':'))+';\n')


if __name__=='__main__':
    main()
