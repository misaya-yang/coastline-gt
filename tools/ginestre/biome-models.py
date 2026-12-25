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

    def crown_pad(self, root, direction, length, width, rise, colour):
        axis = Vector(direction).normalized()
        side = Vector((-axis.z, 0, axis.x)).normalized()
        above = side.cross(axis).normalized()
        # A low, scalloped cohort of older foliage keeps gaps between the
        # smaller new leaves. The silhouette varies in all three axes.
        rim = ((.03,-.21,-.13),(.20,-.72,.13),(.46,-.96,-.07),(.71,-.76,.16),
               (1,-.12,-.12),(.84,.47,.08),(.57,.85,-.07),(.32,.88,.04),(.13,.54,-.18))
        section = rim + ((.50,-.12,1),(.56,.15,-.58))
        points = [root+axis*(t*length)+side*(x*width)+above*(y*rise) for t,x,y in section]
        faces = [(j,(j+1)%len(rim),9) for j in range(len(rim))]
        faces.extend((j,10,(j+1)%len(rim)) for j in range(len(rim)))
        self.write(points, colour, faces, [(.5+.465*x,.025+.95*t,1) for t,x,y in section])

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
    """One shoot fan, with a lifted leader and older laterals below it.

    Use the same envelope on both detail levels. Broad, pointed lobes are
    separate shells with a photographed leaf mask, not a uniform solid ball.
    The trunk and forks are positioned by ginestre-crowns.mjs.
    """
    form=Form()
    rng=Random(941 if pine else 139)
    # The first three sprays also make the lower detail branch silhouette.
    for i,(az,reach,rise) in enumerate(((.12,.90,.56),(2.31,.75,-.26),
                                        (4.11,.78,1.01),(5.39,.81,-.38),
                                        (3.05,.86,.43),(1.22,.74,1.34),
                                        (4.78,.86,.31),(.66,.92,-.43))):
        if low and i>=3:
            break
        az += (0 if pine else .62) + rng.uniform(-.21,.21)
        if pine:
            rise = rise*.70+.21
        tip=Vector((reach*cos(az),rise,reach*sin(az)))
        start=Vector((-.17*tip.x,-.21,-.13*tip.z))
        gain=rng.uniform(.84,1.13)*(.91+.16*rise)
        tone=(.064,.102,.050) if pine else (.105,.133,.073)
        colour=tuple(v*gain for v in tone)
        width=(.49 if low else .36)*rng.uniform(.85,1.09)
        form.crown_pad(start,tip-start,(tip-start).length,width,.34 if low else .26,colour)
        # Younger shoots emerge above the denser, older parts of the crown.
        for j in range(1 if low else 2):
            angle=az+(.88 if j else -.61)
            lift=rng.uniform(.18,.84) if pine else rng.uniform(-.40,.71)
            direction=(cos(angle),lift,sin(angle))
            p=start.lerp(tip,.38+.30*j)
            light=rng.uniform(1.01,1.36)
            shoot=tuple(v*light for v in colour)
            form.blade(p,direction,.31,.05,.027,shoot)
            if not low and not pine and j==0:
                form.leaflet(p,(cos(angle-.54),lift-.32,sin(angle-.54)),.26,.04,.02,shoot)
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
