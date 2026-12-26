"""Bake original Haruna canopy forms and the two understory meshes in Blender.

Blender --background --python tools/haruna-flora/biomes.py -- OUT ASSET
OUT receives the editable scene and GLB; ASSET receives the two small game packs.
"""
import gzip
import math
import random
import struct
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bake import Model, make_material, polar


def maple(light):
    rng = random.Random(6489)
    wood, foliage = Model(), Model()
    for i, (az, stretch, lean) in enumerate([(1.2, .89, .36), (3.22, 1, .23), (5.12, .81, .39)]):
        heights = [-.075, .058, .22, .42, .67, .86, 1.0]
        path = [polar(az + (.22 - i * .12) * h, lean * max(0, h) ** 1.58, stretch * h) for h in heights]
        wood.tube(path, [v * (.88 + stretch * .12) for v in [.029,.023,.017,.012,.008,.004,.0017]], 5 if light else 8, az)
        for branch in range(5):
            angle = az + .79 * branch + rng.uniform(-.44,.40)
            base = path[branch + 1].lerp(path[branch + 2], .43)
            span = (.275 - .023 * branch) * rng.uniform(.77,1.22)
            elbow = base + polar(angle, span * .53, .061)
            tip = base + polar(angle + rng.uniform(-.30,.29), span, .058 + .15*rng.random())
            wood.tube([base, elbow, tip], [.012 - .0012*branch,.0056,.0016], 3 if light else 5, angle)
            for twig in range(7):
                s = elbow.lerp(tip, twig / 7)
                side = angle + (.95 if twig % 2 else -.95) + rng.uniform(-.29,.31)
                end = s + polar(side,.072 + rng.random()*.055,.03 + rng.random()*.042)
                wood.tube([s,end], [.003, .0008], 3, side, pointed=light)
                for n in range(5):
                    leaf_az = side + rng.uniform(-1.96,1.96)
                    length = rng.uniform(.069,.142)
                    foot = s.lerp(end, .31 + n*.16)
                    pitch = rng.uniform(-1.24,1.19)
                    tilt = rng.uniform(-.091,.100)
                    if not light or (n + twig) % 3 == 0:
                        foliage.shoot(foot, foot + polar(leaf_az,length*(1.35 if light else 1.1),tilt),
                                      length*(.77 if light else .60),pitch,(n + twig + i) % 4,4,light)
    for i in range(6):
        az = i * 2.39996
        wood.tube([polar(az,.028,.066),polar(az,.095,.005),polar(az,.17,-.069)], [.031,.018,.003],
                  4 if light else 6,az)
    return wood, foliage


def basal_blade(form, root, az, length, width, lift, light):
    # A living blade springs up at the crown, then bends back towards the soil.
    # Three longitudinal points preserve its folded section at both tiers.
    rows = [(0,.19),(.49,1),(1,.04)] if light else [(0,.19),(.31,.94),(.68,.64),(1,.04)]
    start = len(form.points)
    across = polar(az+math.pi*.5, 1)
    for row,(t,spread) in enumerate(rows):
        center = root + polar(az,length*t,.12*t+lift*math.sin(math.pi*t))
        normal = polar(az,-.4*math.cos(math.pi*t),1).normalized()
        for edge in (-1,0,1):
            point = center + across * width * spread * edge
            point.z -= abs(edge)*width*.41*spread
            form.vertex(point,normal,((edge+1)*.5,t))
        if row:
            i=start+3*row
            form.tris.extend([(i-3,i-2,i),(i-2,i+1,i),(i-2,i-1,i+1),(i-1,i+2,i+1)])


def sasa_leaf(form, root, az, length, roll, lift, light):
    # Lanceolate bamboo blades splay from a narrow sheath. A rolled
    # midrib carries the weight of the drooping points.
    axis = polar(az, 1)
    transverse = polar(az+math.pi*.5, math.cos(roll), math.sin(roll))
    normal = axis.cross(transverse).normalized()
    n = len(form.points)
    form.vertex(root, normal, (.5,0))
    for step,t in enumerate([.42] if light else [.31,.69]):
        center=root+axis*(length*t)
        center.z+=length*(lift*t+.15*math.sin(math.pi*t)-.22*t*t)
        for edge in [-1,0,1]:
            v=center+transverse*(length*edge*(.112 if step==0 else .088))
            v.z-=abs(edge)*length*.048
            form.vertex(v,(normal+transverse*(.52*edge)).normalized(),(.5+.5*edge,t))
    b=len(form.points)-3
    form.vertex(root+axis*length+Vector((0,0,length*(lift-.23))),normal,(.5,1))
    form.tris.extend([(n,n+1,n+2),(n,n+2,n+3),(b,b+3,b+1),(b+1,b+3,b+2)])
    if not light:
        form.tris.extend([(n+1,b,n+2),(b,b+1,n+2),(n+2,b+1,n+3),(b+1,b+2,n+3)])


def grass(kind, light):
    form = Model()
    stems = 12 if kind == 0 else 14
    for i in range(stems):
        if light and i not in (0,1,3,5,7,9,11,13):
            continue
        rng = random.Random(4264 + 627 * kind + 811 * i)
        az = i * 2.39996 + rng.uniform(-.34,.34)
        length = rng.uniform(.36,1.12)
        reach = (.58 if kind == 0 else .36) * rng.uniform(.64,1.19)
        root = polar(az,.13*rng.random(),-.075)
        middle = polar(az,reach*.37,length*.61)
        head = polar(az,reach,length)
        form.tube([root,middle,head], [.010,.006,.003] if kind == 0 else [.006,.004,.0015],
                  3,az)
        if kind == 1:
            basal_blade(form,root.lerp(middle,.21),az-.49,.51,.044,.23,light)
            if not light or i%3==0:
                basal_blade(form,root.lerp(middle,.32),az+.72,.63,.039,.29,light)
        for k in range(7):
            t = .19 + .79*k/6
            base = root.lerp(middle,t*1.8) if t < .55 else middle.lerp(head,(t-.55)/.45)
            leaf_az = az + (-1 if k % 2 else 1)*rng.uniform(.33,1.17)
            extent = rng.uniform(.16,.33) * (1 if kind == 0 else 1.39)
            roll = rng.uniform(-.81,.81)
            if not light or k % 2 == 0:
                if kind == 0:
                    lift=.23+.35*math.sin(1.67*i+.93*k)
                    sasa_leaf(form,base,leaf_az,extent*1.12,roll,lift,light)
                else:
                    form.spray(base,base+polar(leaf_az,extent,-.16*extent),extent*.052,roll,0,1,light)
        if kind == 1 and i % 4:
            # Branch the pale panicle from the silvergrass culm, in three dimensions.
            tail = head + polar(az,.18,.22)
            form.tube([head,tail],[.0033,.0012],3,az)
            for j in range(4 if light else 8):
                t = .092 + j*.11
                foot = head.lerp(tail,t)
                bearing = az + j*2.39996
                amount = .074*(1-.73*t)
                form.spray(foot,foot + polar(bearing,amount,.054*(1-t)),amount*.19,.54,0,1,True)
    return form


def cedar(light):
    rng = random.Random(35176)
    wood, foliage = Model(), Model()
    def trunk(h):
        return polar(1.23 + .41 * h, .041 * h * h, h)
    heights = [-.075,.024,.15,.39,.59,.78,.917,1.015]
    wood.tube([trunk(h) for h in heights],[.034,.026,.020,.015,.012,.008,.004,.001],6 if light else 9,1.8)
    for i in range(5):
        az=2.39996*i
        wood.tube([trunk(.055),polar(az,.061,.010),polar(az,.137,-.074)],[.026,.013,.002],3 if light else 5,az)
    for i in range(7):
        az=2.39996*i + .65
        fork = trunk(.102 + i*.044)
        length=rng.uniform(.026,.075)
        wood.tube([fork,fork + polar(az,length,-.019)],[.006,.0024],3 if light else 5,az)
    for ring in range(17):
        t = ring/16
        height = .36 + .630*t
        for i in range(4):
            az = ring*2.39996 + i*math.tau/4 + rng.uniform(-.26,.26)
            span = (.243*(1-.88*t)**.62)*rng.uniform(.81,1.23)
            span *= 1-.44*max(0,math.cos(az+1.71))**3+.15*math.cos(2.3*az+7*t)
            foot = trunk(height + rng.uniform(-.021,.019))
            elbow = foot + polar(az-.14,span*.56,span*(-.34+.28*t))
            tip = foot + polar(az+.20,span,span*(rng.uniform(-.28,.11)+.24*t))
            wood.tube([foot,elbow,tip],[.008*(1-.62*t),.0041*(1-.62*t),.0012],3 if light else 5,az,pointed=light)
            for twig in range(7):
                base = foot.lerp(elbow, .50+.34*twig) if twig<2 else elbow.lerp(tip,.07+(twig-2)*.212)
                wind = az+(-1 if twig%2 else 1)*rng.uniform(.37,1.22)
                length = span*rng.uniform(.52,.93)
                dip = length*(rng.uniform(-.94,.41)+.68*t)
                twist = rng.uniform(-1.25,1.25)
                if not light or (twig+i)%3==0:
                    foliage.shoot(base,base + polar(wind,length*(1.24 if light else 1),dip),
                                  length*(.86 if light else .61),twist,twig%2,2,light)
    for i in range(4):
        foot=trunk(.935 + .017*i)
        foliage.shoot(foot,foot+polar(i*2.39996,.054,.064),.034,.39,i%2,2,light)
    return wood,foliage


def save(model, material, label, position):
    obj = model.mesh(label, material)
    obj.location = position
    return obj


def main():
    out, assets = (Path(p).resolve() for p in sys.argv[sys.argv.index('--') + 1:])
    out.mkdir(parents=True,exist_ok=True)
    assets.mkdir(parents=True,exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    root=Path(__file__).resolve().parents[2]/'assets'/'terrain'
    leaves=make_material('Maple leaf clusters - CC0 dressing', root/'haruna-flora'/'hardwood-shoots.webp',True)
    wood=make_material('Branch ridges - CC0 bark',root/'port-industrial'/'street-tree-bark.webp',False)
    needle=make_material('Planted cedar needle clusters - CC0 fir twig photograph',root/'woodland-v98'/'fir-sprays.webp',True)
    cedar_bark=make_material('Planted cedar ridged bark - CC0 proxy',root/'pine-bark.webp',False)
    sasa=bpy.data.materials.new('Sasa borealis leaf and culm');sasa.diffuse_color=(.21,.30,.092,1)
    plume=bpy.data.materials.new('Miscanthus sinensis silver panicles');plume.diffuse_color=(.45,.38,.18,1)
    models = [*maple(False),*cedar(False),grass(0,False),grass(1,False)]
    materials = [wood,leaves,cedar_bark,needle,sasa,plume]
    labels = ['Shade maple / root and branching','Shade maple / open leaf clusters',
              'Plantation sugi / tall bole and raised crown','Plantation sugi / hanging needle sprays',
              'Dwarf bamboo / folded foliage','Silvergrass / folded leaves and branching panicles']
    positions = [(0,0,0),(0,0,0),(2.2,0,0),(2.2,0,0),(0,2,0),(2.2,2,0)]
    for model,material,label,position in zip(models,materials,labels,positions):
        save(model,material,label,position)
    for light in [False,True]:
        pack=bytearray()
        for model in [grass(0,light),grass(1,light)]:
            packed=model.pack()
            pack.extend(struct.pack('<I',len(packed)))
            pack.extend(packed)
        name = 'biomes-low.bin.gz' if light else 'biomes-high.bin.gz'
        (assets/name).write_bytes(gzip.compress(pack,compresslevel=9,mtime=0))
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'haruna-biomes.blend'))
    bpy.ops.export_scene.gltf(filepath=str(out/'haruna-biomes.glb'),export_format='GLB')


if __name__=='__main__':
    main()
