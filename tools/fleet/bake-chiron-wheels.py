"""Author Chiron's Classique wheel in Blender and export the game meshes.

Blender --background --factory-startup --python tools/fleet/bake-chiron-wheels.py -- \
  assets/cars/chiron /tmp/chiron-classique.blend
"""
from array import array
import gzip
import math
from pathlib import Path
import struct
import sys

import bmesh
import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

TAU = math.tau
DISC_FACE = .103
DISC_DEPTH = .026


class MeshParts:
    def __init__(self):
        self.points = []
        self.faces = []

    def append(self, points, faces):
        offset = len(self.points)
        self.points.extend(points)
        self.faces.extend(tuple(offset + i for i in face) for face in faces)

    def loft(self, sections, wrap=False, caps=False):
        columns = len(sections[0])
        rows = len(sections)
        faces = []
        for row in range(rows if wrap else rows - 1):
            a, b = row * columns, ((row + 1) % rows) * columns
            for i in range(columns):
                j = (i + 1) % columns
                faces.append((a + i, a + j, b + j, b + i))
        if caps:
            faces.extend((tuple(reversed(range(columns))),
                          tuple(range((rows - 1) * columns, rows * columns))))
        self.append([point for section in sections for point in section], faces)

    def lathe(self, profile, sectors=112, center=(0, 0), caps=False, phase=0):
        self.loft([[
            (x, center[0] + radius * math.cos(phase + TAU * i / sectors),
             center[1] + radius * math.sin(phase + TAU * i / sectors))
            for i in range(sectors)
        ] for x, radius in profile], wrap=not caps, caps=caps)

    def disk(self, x, loop):
        # Blender's polygon tessellator handles the concave Classique face.
        local = [Vector((y, z, 0)) for y, z in loop]
        triangles = tessellate_polygon([local])
        self.append([(x(y, z), y, z) for y, z in loop], triangles)

    def mesh(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        edit = bmesh.new()
        edit.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(edit, faces=list(edit.faces))
        if name.endswith(':disc'):
            # The two ground faces are coplanar. Their vertices are independent
            # of the drill liners, so averaging never rounds the swept surface.
            for face in edit.faces:
                for plane, side in ((DISC_FACE, 1), (DISC_FACE-DISC_DEPTH, -1)):
                    if all(abs(v.co.x-plane)<1e-6 for v in face.verts) and face.normal.x*side<0:
                        face.normal_flip()
        edit.to_mesh(mesh)
        edit.free()
        for face in mesh.polygons:
            face.use_smooth = name.rsplit(':', 1)[-1] not in ('disc', 'badge')
        mesh.update()
        return mesh


def polar(radius, angle):
    return radius * math.cos(angle), radius * math.sin(angle)


def rounded(points, cut, segments=3):
    points = [Vector(point) for point in points]
    loop = []
    for i, point in enumerate(points):
        a = points[i - 1] - point
        b = points[(i + 1) % len(points)] - point
        start = point + a.normalized() * min(cut, a.length * .32)
        end = point + b.normalized() * min(cut, b.length * .32)
        for j in range(segments + 1):
            t = j / segments
            q = start.lerp(point, t).lerp(point.lerp(end, t), t)
            loop.append(tuple(q))
    return loop


def inset(points, width):
    points = [Vector(p) for p in points]
    area = sum(a.x * b.y - b.x * a.y for a, b in zip(points, points[1:] + points[:1]))
    handed = 1 if area >= 0 else -1
    result = []
    for i, point in enumerate(points):
        incoming = (point - points[i - 1]).normalized()
        outgoing = (points[(i + 1) % len(points)] - point).normalized()
        a = Vector((-incoming.y, incoming.x)) * handed
        b = Vector((-outgoing.y, outgoing.x)) * handed
        avg = (a + b).normalized()
        result.append(tuple(point + avg * width / max(.70, avg.dot(a))))
    return result


def cup_tyre(part, radius, bead, inner, outer):
    # Original rolling radii and outer face retained. The front casing has a
    # narrower footprint, with asymmetric profile grooves and a toroidal shoulder.
    c = (outer + inner) / 2
    w = (outer - inner) / 2
    section = [
        (-.82, bead-.009), (-.90, bead+.003), (-.961, bead+.017),
        (-.993, radius-.031), (-1, radius-.022), (-.982, radius-.014),
        (-.920, radius-.0073), (-.828, radius-.0026), (-.72, radius-.001),
    ]
    for at, depth, width in [(-.504, .0057, .042), (-.19, .0051, .034),
                              (.124, .0048, .029), (.44, .0042, .025)]:
        section.extend(((at-width-.007, radius), (at-width, radius-.00055),
                        (at-width*.67, radius-depth), (at+width*.70, radius-depth),
                        (at+width, radius-.00055), (at+width+.007, radius)))
    section += [
        (.70, radius-.001), (.805, radius-.0022), (.892, radius-.0048),
        (.949, radius-.0090), (.985, radius-.015), (1, radius-.023),
        (.993, radius-.029), (.952, bead+.016), (.912, bead+.006),
        (.884, bead+.005), (.88, bead+.003), (.827, bead-.006),
        (.759, bead-.012), (-.745, bead-.012)
    ]
    part.lathe([(c + x*w, r) for x, r in section], 112)


def classique(rim, face, hardware, badge, bead, inner, outer):
    # Forged Atlantic-blue barrel with circumferential tool lands, five milled
    # fork apertures and a concave diamond-cut face with a narrow rolled lip.
    rim.lathe([
        (inner-.004, bead-.015), (inner-.003, bead+.001), (inner+.008, bead+.003),
        (inner+.023, bead-.009), (outer-.101, bead-.017), (outer-.063, bead-.021),
        (outer-.025, bead-.015), (outer-.002, bead-.009), (outer+.007, bead-.003),
        (outer+.006, bead+.002), (outer-.009, bead+.003), (inner+.012, bead+.002)
    ])
    face.lathe([
        (outer-.006, bead-.009), (outer+.002, bead-.008), (outer+.008, bead-.004),
        (outer+.010, bead-.001), (outer+.008, bead+.002),
        (outer+.004, bead+.003), (outer-.006, bead+.001)
    ])

    def dish(y, z):
        r = math.hypot(y, z) / bead
        return outer - .038 + .048 * r**1.55

    # Radii and angular offsets trace one of the wheel's five split Ys. The
    # open V and the thin polished ears are continuous with the wheel dish.
    half = [
        (.226, -.23), (.305, -.24), (.365, -.245), (.442, -.285),
        (.55, -.302), (.72, -.323), (.86, -.344), (.999, -.36),
        (1.003, -.264), (.884, -.263), (.721, -.226), (.598, -.197),
        (.519, -.154), (.472, -.095), (.469, -.039)
    ]
    trace = half + [(r, -angle) for r, angle in reversed(half)]
    for i in range(5):
        a = (i + .50) * TAU / 5
        raw = [polar(r * bead, a + angle) for r, angle in trace]
        contour = rounded(raw, .0032)
        lit = inset(contour, .00195)
        flank = [
            [(dish(y, z)-.034, y*.998, z*.998) for y, z in contour],
            [(dish(y, z)-.008, y, z) for y, z in contour],
            [(dish(y, z)-.002, y, z) for y, z in contour],
            [(dish(y, z), y, z) for y, z in lit],
        ]
        rim.loft(flank, caps=False)
        rim.disk(lambda y, z: dish(y, z)-.034, [(y*.998, z*.998) for y, z in contour])
        face.disk(dish, lit)

    x = outer - .027
    rim.lathe([(x-.028,.052),(x-.022,.088), (x-.009,.099), (x+.001,.090),
               (x+.005,.069), (x+.006,.051), (x+.004,.040), (x-.026,.036)],caps=False)
    hardware.lathe([(x-.009,.032), (x+.004,.035), (x+.0105,.0353), (x+.013,.0325),
                    (x+.0135,.0297)],64,caps=True)
    for i in range(5):
        angle=(i+.50)*TAU/5
        at=polar(.066,angle)
        rim.lathe([(x-.008,.0173),(x+.006,.0161),(x+.008,.0134),
                   (x+.002,.0128),(x-.009,.0127)],24,center=at)
        hardware.lathe([(x-.015,.0118),(x+.003,.0096),
                         (x+.006,.0080)],12,center=at,caps=True,phase=angle)
    # The original reference has five visible bolt pockets and a small EB
    # badge. Own stroke geometry, built into the cap in thin brushed relief.
    x += .014
    def stroke(points,width):
        for a,b in zip(points,points[1:]):
            d=Vector((b[0]-a[0],b[1]-a[1])).normalized()*width*.5
            dy,dz=-d.y,d.x
            badge.append([(x,a[0]+dy,a[1]+dz),(x,b[0]+dy,b[1]+dz),
                          (x,b[0]-dy,b[1]-dz),(x,a[0]-dy,a[1]-dz)],[(0,1,2,3)])
    # y,z coordinates are placed as vertical, horizontal in the side view.
    stroke([(.011,.011),(.011,.001),(-.011,.001),(-.011,.012)],.0029)
    stroke([(0,.002),(0,.009)],.0027)
    stroke([(-.011,.001),(.011,.001),(.011,-.007),(.009,-.011),(.005,-.013),
            (.001,-.012),(0,-.007),(0,.001),(0,-.007),(-.003,-.013),
            (-.008,-.014),(-.011,-.008),(-.011,.001)],.00255)
    # Valve tube and squared cap at six o'clock on the wheel channel.
    at=polar(bead-.018,math.pi)
    hardware.lathe([(outer-.012,.0041), (outer+.001,.0042),
                     (outer+.008,.0032), (outer+.010,.0026)],12,center=at,caps=True)


def brakes(disc, hat, fasteners, caliper, fittings, radius, front):
    # Surface contains complete perforations with cylindrical linings. Openings
    # are staggered across a heat-swept carbon-ceramic annulus.
    x = DISC_FACE
    for r in (radius, radius-.085):
        disc.lathe([(x-.029,r-.001), (x-.027,r), (x-.002,r), (x,r-.0015)],112)
    r0=radius-.089
    segments=24
    for row in range(3):
        a,b = r0+.029*row,r0+.029*(row+1)
        for i in range(segments):
            low, high = TAU*i/segments,TAU*(i+1)/segments
            rc, angle = (a+b)/2, (low+high)/2 + (row-1)*.031
            yz = [polar(r, p) for r,p in [(a,low),(rc,low),(b,low),(b,(low+high)/2),
                  (b,high),(rc,high),(a,high),(a,(low+high)/2)]]
            center=Vector(polar(rc,angle))
            ring=[]
            for y,z in yz:
                direction=(Vector((y,z))-center).normalized()
                ring.append(tuple(center+direction*.00265))
            front_contour=[(x,y,z) for y,z in yz]
            front_hole=[(x,y,z) for y,z in ring]
            back_hole=[(x-DISC_DEPTH,y,z) for y,z in ring]
            back_contour=[(x-DISC_DEPTH,y,z) for y,z in yz]
            disc.loft([front_contour,front_hole])
            disc.loft([front_hole,back_hole])
            disc.loft([back_hole,back_contour])
    hat.lathe([
        (x-.059,.038),(x-.055,.115),(x-.022,.137), (x+.001,.127),
        (x+.011,.102),(x+.008,.073),(x+.004,.037)
    ],96)
    for i in range(12):
        a=i*TAU/12
        fasteners.lathe([(x-.007,.0048),(x+.003,.0045),(x+.005,.0036)],
                         7,center=polar(radius-.097,a),caps=True)

    # Eight pistons in the front casting, six in the rear. Shape and position
    # stay bolted to the knuckle while the ceramic and wheel rotate.
    middle=-1.66 if front else 1.74
    spread=.55 if front else .49
    profile=[(.078,radius-.042),(.131,radius-.044),(.150,radius-.035),(.157,radius-.016),
             (.156,radius+.003),(.147,radius+.014),(.126,radius+.019),(.074,radius+.017),
             (.058,radius+.007),(.055,radius-.022)]
    segments=19
    sections=[]
    for i in range(segments):
        t=i/(segments-1)
        a=middle+spread*(2*t-1)
        shoulder=math.sin(math.pi*t)**.4
        sections.append([(u-.010*(1-shoulder),*polar(r-.006*(1-shoulder),a)) for u,r in profile])
    caliper.loft(sections,caps=True)
    bosses=4 if front else 3
    for i in range(bosses):
        a=middle+spread*(2*(i+.5)/bosses-1)*.88
        at=polar(radius-.010,a)
        caliper.lathe([(.142,.012),(.151,.0127),(.157,.0094),
                       (.160,.0078)],24,center=at,caps=True)
    for a in (middle-spread*.82,middle+spread*.82):
        at=polar(radius+.004,a)
        fittings.lathe([(.145,.005),(.161,.005),(.165,.0038)],8,center=at,caps=True,phase=a)


def build(axle):
    front=axle=='front'
    radius, bead, inner, outer=(.366778,.301,-.125,.188) if front else (.367938,.307,-.175,.193)
    parts={name:MeshParts() for name in ('rim','face','badge','hardware','tyre',
              'disc','hat','bolts','caliper','fittings')}
    cup_tyre(parts['tyre'],radius,bead,inner,outer)
    classique(*(parts[name] for name in ('rim','face','hardware','badge')),bead,inner,outer)
    # 420/400 mm real discs, transferred into the donor's rolling radii.
    brakes(*(parts[name] for name in ('disc','hat','bolts','caliper','fittings')),
           .227 if front else .207,front)
    return parts


def lanes(channel_data,count,stride):
    packed=bytearray()
    for channel in range(stride):
        previous=0
        lo,hi=bytearray(count),bytearray(count)
        for row in range(count):
            value=channel_data[row*stride+channel]
            delta=(value-previous+32768)%65536-32768
            zigzag=(delta<<1)^(delta>>15)
            lo[row],hi[row]=zigzag&255,zigzag>>8
            previous=value
        packed.extend(lo)
        packed.extend(hi)
    return packed


def write(output, blend=None):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    colors={'rim':(.031,.081,.154),'face':(.57,.64,.68),'badge':(.57,.64,.68),
            'hardware':(.04,.049,.064),'tyre':(.021,.021,.023),'disc':(.26,.252,.238),
            'hat':(.084,.084,.10),'bolts':(.21,.22,.23),'caliper':(.037,.21,.44),
            'fittings':(.33,.35,.37)}
    materials={}
    for key,color in colors.items():
        material=bpy.data.materials.new(key)
        material.diffuse_color=(*color,1)
        materials[key]=material
    entries={}
    for axle in ('front','rear'):
        entries.update((axle+':'+name,part) for name,part in build(axle).items())
    payload=bytearray(b'CHW2'+struct.pack('<H',len(entries)))
    tris=0
    for name,part in entries.items():
        family,surface=name.split(':')
        mesh=part.mesh(name)
        mesh.calc_loop_triangles()
        n=len(mesh.vertices)
        indices=array('H',(index for tri in mesh.loop_triangles for index in tri.vertices))
        assert n<65536 and len(indices)%3==0 and n,name
        # 50 µm signed position channels and normalized signed normals.
        points=array('h',(round(component*scale) for vertex in mesh.vertices
                          for values,scale in ((vertex.co,20000),(vertex.normal,32767)) for component in values))
        tag=name.encode('ascii')
        payload.extend(struct.pack('<BII',len(tag),n,len(indices)))
        payload.extend(tag)
        payload.extend(lanes(points,n,6))
        payload.extend(lanes(indices,len(indices),1))
        tris+=len(indices)//3
        mesh.materials.append(materials[surface])
        obj=bpy.data.objects.new(name,mesh)
        bpy.context.collection.objects.link(obj)
        obj.location.z=0 if family=='front' else 1.1
    output.mkdir(parents=True,exist_ok=True)
    (output/'wheel-classique.bin.gz').write_bytes(gzip.compress(payload,mtime=0))
    print('Chiron Classique front/rear parts, export bytes and triangles:', len(entries),len(payload),tris)
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)


args=[Path(p).resolve() for p in sys.argv[sys.argv.index('--')+1:]]
write(args[0], args[1] if len(args)>1 else None)
