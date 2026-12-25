"""Build original workshop rims, tyres and brake assemblies in Blender.

blender --background --factory-startup --python tools/workshop/wheels-bake.py -- \
    assets/workshop/wheels /tmp/coastline-wheel-authoring.blend
"""
from pathlib import Path
from math import cos, sin, pi, tau, atan2
from array import array
import gzip
import struct
import sys

import bpy
import bmesh

PRESETS = ('street', 'track', 'drift', 'rally')
TRACK_CARS = ('930', 'f40', 'gt3', 'chiron', 'amggt', 'r8', 'gtr', 'svj')


class Part:
    def __init__(self):
        self.points = []
        self.faces = []

    def add(self, points, faces):
        start = len(self.points)
        self.points.extend(points)
        self.faces.extend(tuple(start + i for i in face) for face in faces)

    def loft(self, sections, close=False, cap=False):
        width, count = len(sections[0]), len(sections)
        faces = []
        for row in range(count if close else count - 1):
            start = row * width
            end = ((row + 1) % count) * width
            for i in range(width):
                following = (i + 1) % width
                faces.append((start + i, start + following, end + following, end + i))
        if cap:
            faces.extend((tuple(range(width - 1, -1, -1)), tuple(range((count - 1) * width, count * width))))
        self.add([p for section in sections for p in section], faces)

    def lathe(self, profile, sectors, cap=False, phase=0, centre=(0, 0)):
        self.loft([
            [(x, centre[0] + r * cos(phase + tau * i / sectors), centre[1] + r * sin(phase + tau * i / sectors))
             for i in range(sectors)]
            for x, r in profile
        ], close=not cap, cap=cap)

    def mesh(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        edit = bmesh.new()
        edit.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(edit, faces=list(edit.faces))
        edit.to_mesh(mesh)
        edit.free()
        for face in mesh.polygons:
            face.use_smooth = not name.endswith(':disc')
        mesh.update()
        return mesh


def spoke(part, angle, section):
    # Each station includes the dish, taper and machined shoulder bevel.
    outline = ((-.5, -.74), (-.32, -1), (.28, -1), (.5, -.72),
               (.5, .68), (.32, 1), (-.28, 1), (-.5, .68))
    sections = []
    for radius, sweep, width, outer, depth in section:
        yaw = angle + sweep
        c, s = cos(yaw), sin(yaw)
        sections.append([(outer - depth * (.5 - u), radius * c - width * v * s, radius * s + width * v * c)
                         for u, v in outline])
    part.loft(sections, cap=True)


def wheel(style, low):
    n = 48 if low else 112
    paint, lip, center = Part(), Part(), Part()
    dish = {'street': .25, 'track': .31, 'drift': .245, 'rally': .38}[style]
    supports = (
        [(-.465,.917),(-.438,.903),(-.294,.892),(-.02,.866),(.26,.88),(.418,.912),(.46,.94),
         (.45,.957),(.22,.926),(-.04,.91),(-.30,.941),(-.464,.958)]
    )
    paint.lathe(supports,n)
    lip.lathe([(.407,.94),(.442,.935),(.473,.946),(.483,.967),(.482,.995),(.471,1.),
               (.430,1.),(.415,.986),(.428,.965)],n)
    lip.lathe([(-.474,.945),(-.47,.982),(-.446,.986),(-.427,.973),(-.433,.943)],n)
    paint.lathe([(dish-.09,.19),(dish-.05,.295),(dish+.018,.29),(dish+.048,.245),
                 (dish+.049,.158),(dish+.025,.154),(dish-.10,.16)],n)
    center.lathe([(dish-.10,.095),(dish+.05,.086),(dish+.095,.094),(dish+.104,.109),
                  (dish+.077,.131),(dish-.07,.133)],n,cap=True)
    if style == 'street':
        for i in range(10):
            bias = -1 if i % 2 == 0 else 1
            a = (i//2) * tau/5 + bias * .12
            spoke(paint,a,[(.21,0,.051,dish+.045,.124),(.40,bias*.02,.043,dish+.085,.111),
                (.66,bias*.059,.035,.345,.085),(.81,bias*.061,.038,.395,.067),(.952,bias*.056,.047,.443,.058)])
    if style == 'drift':
        for i in range(5):
            spoke(paint,i*tau/5,[(.20,-.10,.111,.324,.114),(.39,-.052,.119,.339,.109),
                (.62,.016,.099,.369,.089),(.82,.063,.104,.402,.077),(.95,.053,.117,.434,.073)])
    if style == 'rally':
        for i in range(8):
            spoke(paint,i*tau/8,[(.20,0,.096,dish+.045,.126),(.37,.023,.091,.43,.103),
                (.60,.054,.090,.419,.094),(.84,.06,.083,.388,.082),(.949,.048,.098,.439,.079)])
        paint.lathe([(.353,.317),(.417,.318),(.439,.359),(.423,.417),(.386,.419),(.361,.385)],n)
    pin = Part()
    centre_x = dish + .065
    for i in range(5):
        a = i*tau/5
        at = (.177*cos(a),.177*sin(a))
        pin.lathe([(centre_x-.047,.030),(centre_x-.01,.029),(centre_x+.018,.027),(centre_x+.026,.022)],
                  6,cap=True,phase=a,centre=at)
    pin.lathe([(dish+.088,.054),(dish+.107,.052),(dish+.119,.039),(dish+.119,.024),
               (dish+.104,.024),(dish+.093,.026)],12)
    if style in ('drift','rally') and not low:
        for i in range(24):
            a=i*tau/24
            at = (.872*cos(a),.872*sin(a))
            pin.lathe([(.397,.018),(.438,.018),(.445,.014)],6,cap=True,phase=a,centre=at)
    pin.lathe([(.44,.027),(.496,.025),(.507,.019)],8,cap=True,centre=(.902,0))
    return {'face':paint,'lip':lip,'hub':center,'bolts':pin}


def track_face(model):
    """Author one repeating spoke sector for the measured common barrel."""
    face = Part()
    if model in ('930', 'f40', 'gtr'):
        sequence = {
            '930': [(.19,.000,.093,.351,.096),(.37,-.018,.113,.407,.089),
                    (.62,-.020,.102,.451,.074),(.81,-.018,.085,.444,.059),(.952,0,.049,.443,.054)],
            'f40': [(.19,0,.123,.366,.108),(.38,0,.114,.394,.093),
                    (.65,0,.092,.417,.081),(.87,0,.066,.435,.065),(.952,0,.056,.444,.054)],
            'gtr': [(.19,0,.080,.348,.109),(.33,-.024,.105,.371,.096),
                    (.59,-.046,.081,.397,.072),(.81,-.029,.064,.424,.063),(.952,-.012,.060,.444,.052)],
        }
        spoke(face,0,sequence[model])
    elif model in ('amggt', 'r8'):
        for side in (-1,1):
            if model=='amggt':
                stations=[(.205,side*.207,.050,.344,.104),(.38,side*.167,.065,.391,.095),
                          (.64,side*.143,.047,.421,.073),(.952,side*.157,.039,.443,.059)]
            else:
                stations=[(.206,side*.155,.040,.348,.103),(.35,side*.203,.049,.392,.087),
                          (.59,side*.254,.039,.426,.067),(.811,side*.269,.033,.433,.061),
                          (.952,side*.274,.040,.444,.051)]
            spoke(face,0,stations)
    else:
        patterns = {
            'gt3': (.455,.081,.179,.031,0),
            'chiron': (.566,.098,.242,.038,.057),
            'svj': (.393,.069,.115,.028,-.048),
        }
        fork,root_width,spread,tip,sweep=patterns[model]
        spoke(face,0,[(.201,0,root_width,.345,.112),(.32,sweep*.42,root_width*.92,.379,.101),
                      (fork+.046,sweep*.66,root_width*.68,.410,.086)])
        for side in (-1,1):
            spoke(face,0,[(fork,sweep*.62,.049,.401,.088),((fork+.95)*.5,side*spread*.66+sweep,.039,.425,.069),
                          (.952,side*spread+sweep,tip,.443,.055)])
    return face


def centre_lock(model):
    collar, nut = Part(), Part()
    collar.lathe([(.266,.162),(.331,.186),(.388,.165),(.402,.139),(.393,.109),(.304,.105)],32)
    # Load-bearing taper and integral socket flats, with a small inner relief.
    # The valve stays on the rim circumference, outside the fastening pattern.
    flats = 12 if model=='gt3' else 6
    nut.lathe([(.326,.104),(.377,.127),(.400,.127),(.421,.105),(.456,.105),(.468,.088),
               (.466,.065),(.454,.051),(.437,.051),(.423,.067),(.343,.066)],flats)
    nut.lathe([(.403,.043),(.449,.042),(.451,.038)],16,cap=True)
    nut.lathe([(.44,.027),(.496,.025),(.507,.019)],8,cap=True,centre=(.902,0))
    return {'hub':collar,'bolts':nut}


def tyre(style, low):
    n = 112 if low else 224
    # The radial coordinate from .72 to 1 represents the tyre's section, not
    # a fixed real-world diameter. The runtime fits it to each original bead.
    profile = [(-.41,.720),(-.472,.736),(-.499,.779),(-.500,.836),(-.485,.906),(-.453,.956),
               (-.410,.983),(-.377,.995),(-.313,.999),(-.254,1),(-.197,1),(-.141,1),
               (-.083,1),(-.028,1),(.028,1),(.083,1),(.141,1),(.197,1),(.254,1),
               (.313,.999),(.377,.995),(.410,.983),(.453,.956),(.485,.906),(.500,.836),
               (.499,.779),(.472,.736),(.41,.72),(.368,.743),(-.368,.743)]
    def groove(x,a):
        if abs(x)>.454:
            return 0
        bands = {
            'street':(.16,.321,.014,.022,46),
            'track':(.11,.274,.010,.014,29),
            'drift':(.14,.345,.016,.020,38),
            'rally':(.095,.298,.026,.043,27),
        }
        inner,outer,width,step,repeat=bands[style]
        main = max(0,1-min(abs(abs(x)-inner),abs(abs(x)-outer))/width)
        angle = a/tau*repeat-abs(x)*(3.5 if style=='rally' else 2.0)
        stripe=abs(angle-round(angle))
        channels=max(0,1-stripe/(.125 if style=='rally' else .092))
        if style=='track' and abs(x)>.292:
            channels*=.29
        return step*max(main,channels*.81)
    part=Part()
    rings=[]
    for x,r in profile:
        points=[]
        for i in range(n):
            a=i*tau/n
            t=r-groove(x,a) if r>.95 else r
            points.append((x,t*cos(a),t*sin(a)))
        rings.append(points)
    part.loft(rings,close=True)
    return part


def steel(style, low):
    part = Part()
    n = 72 if low else 216
    radii = (.43,.52,.61,.68,.73,.78,.83,.88,.93,.96,1.)
    rows = len(radii)
    sides=[]
    for x in (-.16,.17):
        sides.append([(x,r*cos(i*tau/n),r*sin(i*tau/n)) for r in radii for i in range(n)])
    faces=[]
    holes=set()
    if not low and style != 'period':
        for i in range(0,n,18 if style=='race' else 27):
            for j,k in enumerate((3,5,7) if style=='race' else (4,6)):
                holes.add((k,(i+j*2)%n))
                if style=='sport':
                    holes.add((k,(i+j*2+1)%n))
    width = rows*n
    for j in range(rows-1):
        for i in range(n):
            nxt=(i+1)%n
            ids=(j*n+i,j*n+nxt,(j+1)*n+nxt,(j+1)*n+i)
            if (j,i) not in holes:
                faces.append(ids)
                faces.append(tuple(width+x for x in reversed(ids)))
            else:
                adjacent=((j-1,i),(j,nxt),(j+1,i),(j,(i-1)%n))
                for k,(u,v) in enumerate(zip(ids,ids[1:]+ids[:1])):
                    if adjacent[k] not in holes:
                        faces.append((u,v,v+width,u+width))
    for j in (0,rows-1):
        for i in range(n):
            u=j*n+i
            v=j*n+(i+1)%n
            faces.append((u,v,v+width,u+width))
    part.add(sides[0]+sides[1],faces)
    return part


def brakes(style, low):
    hat, body, slide = Part(),Part(),Part()
    n=48 if low else 96
    hat.lathe([(-.21,.265),(-.211,.447),(-.124,.505),(.08,.482),(.293,.382),
               (.335,.359),(.335,.261)],n,cap=True)
    # Two opposed piston housings and a bridge over the exposed rotor edge.
    # The two legs stand clear of the friction track.
    segments=12 if low else 30
    sweep={'period':.48,'sport':.58,'race':.73}[style]
    profile=[(-.53,.78),(-.54,.91),(-.51,1.054),(-.39,1.125),(.392,1.125),(.584,1.064),
             (.650,.965),(.644,.807),(.529,.778),(.380,.821),(.375,1.032),
             (-.297,1.032),(-.302,.810),(-.356,.786)]
    sections=[]
    for i in range(segments+1):
        t=i/segments
        a=sweep*(t-.5)*2
        soft=min(1,.58+2.6*min(t,1-t))
        sections.append([(x*soft,(1+(r-1)*soft)*cos(a),(1+(r-1)*soft)*sin(a)) for x,r in profile])
    body.loft(sections,cap=True)
    for ang in (-.75*sweep,.0,.75*sweep):
        centre=(.926*cos(ang),.926*sin(ang))
        slide.lathe([(.579,.043),(.657,.042),(.691,.031)],8,cap=True,centre=centre)
    return {'disc':steel(style,low),'hat':hat,'caliper':body,'fittings':slide}


def write(output, blend):
    output.mkdir(parents=True,exist_ok=True)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    roles={'face':(.44,.46,.49,1),'lip':(.58,.62,.65,1),'hub':(.10,.12,.13,1),
           'bolts':(.30,.31,.35,1),'rubber':(.035,.037,.039,1),'disc':(.35,.36,.38,1),
           'hat':(.08,.10,.10,1),'caliper':(.73,.18,.068,1),'fittings':(.38,.38,.39,1)}
    materials={}
    for role,color in roles.items():
        mat=bpy.data.materials.new(role)
        mat.diffuse_color=color
        materials[role]=mat
    for low in (False,True):
        sources={}
        for style in PRESETS:
            sources.update({f'{style}:rim:{part}':geometry for part,geometry in wheel(style,low).items()})
            sources[f'{style}:tyre:rubber']=tyre(style,low)
        for model in TRACK_CARS:
            sources[f'track-{model}:sector:face']=track_face(model)
        for model in ('gt3','f40'):
            sources.update({f'{model}-lock:rim:{part}':geometry for part,geometry in centre_lock(model).items()})
        for style in ('period','sport','race'):
            sources.update({f'{style}:brake:{part}':geometry for part,geometry in brakes(style,low).items()})
        payload=bytearray(b'CGW1'+struct.pack('<H',len(sources)))
        collection=bpy.data.collections.new('Low detail' if low else 'Showroom and high detail')
        bpy.context.scene.collection.children.link(collection)
        collection.hide_render=low
        collection.hide_viewport=low
        for name,source in sources.items():
            tag=name.encode('ascii')
            mesh=source.mesh(name)
            mesh.calc_loop_triangles()
            n=len(mesh.vertices)
            indices=array('H',(index for tri in mesh.loop_triangles for index in tri.vertices))
            assert n<65536 and len(indices)%3==0 and n
            inverse=16384
            vertices=array('h', (round(component*scale) for vertex in mesh.vertices
                            for values,scale in ((vertex.co,inverse),(vertex.normal,32767)) for component in values))
            payload.extend(struct.pack('<BII',len(tag),n,len(indices)))
            payload.extend(tag)
            payload.extend(vertices.tobytes())
            payload.extend(indices.tobytes())
            obj=bpy.data.objects.new(name,mesh)
            collection.objects.link(obj)
            obj.data.materials.append(materials[name.split(':')[-1]])
            family=name.split(':')[0]
            obj.location.z=2.5*PRESETS.index(family) if family in PRESETS else -2.5
            if family.startswith('track-'):
                obj.location.y=2.45*(TRACK_CARS.index(family[6:])+1)
                obj.location.z=2.5
            if family in ('sport','race'):
                obj.location.z=-5. if family=='sport' else -7.5
        (output/('wheelset-low.bin.gz' if low else 'wheelset.bin.gz')).write_bytes(gzip.compress(payload,mtime=0))
        print('wheel profiles',low,len(payload))
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)


args = [Path(p).resolve() for p in sys.argv[sys.argv.index('--')+1:]]
write(args[0],args[1] if len(args)>1 else None)
