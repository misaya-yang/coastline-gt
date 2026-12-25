"""Original automotive hall CAD. Run inside Blender to rebuild the two scene LODs."""
import bpy
import gzip
import math
import struct
import sys
from pathlib import Path
from mathutils import Vector

DEST = Path(sys.argv[sys.argv.index('--') + 1])
SOURCE = Path(sys.argv[sys.argv.index('--') + 2])
TAU = math.tau
H, W, D = 8.10, 15.2, 16.0
PAINT, METAL, LIT, CONTACT = range(4)
PAL = {
    'slab': 0x535660, 'upper': 0x434853, 'panel': 0x666770, 'rib': 0x424958,
    'baffle': 0x353b43, 'gasket': 0x2d3036, 'reveal': 0x313742, 'frame': 0x4b515a,
    'sil': 0x595f65, 'door': 0x565a60, 'flats': 0x45494f, 'glass': 0x9ca8ae,
    'warm': 0xbfb4a1, 'column': 0x616771, 'steel': 0x747a7c, 'zinc': 0x91928b,
    'mech': 0x525d65, 'rubber': 0x36393a, 'tool': 0x756451, 'wood': 0x806d56,
}
BATCH = {}
COLORS = {}
LOW = False


def lin(byte):
    s = byte / 255
    return s / 12.92 if s < .04045 else ((s + .055) / 1.055) ** 2.4


def cp(color):
    value = PAL[color] if isinstance(color, str) else color
    return tuple(lin((value >> s) & 255) for s in (16, 8, 0))


def mat(color, family):
    rgb = cp(color)
    key = (color, family)
    if key in COLORS:
        return COLORS[key]
    material = bpy.data.materials.new(str(color))
    material.diffuse_color = (*rgb, 1)
    material.roughness = .57 if family == METAL else .83
    material.metallic = .24 if family == METAL else 0
    COLORS[key] = material
    return material


def coords(p):
    x, y, z = p
    return Vector((x, -z, y))


def piece(name, mesh, color, family, corner=0, detail=False):
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if obj.data.materials:
        obj.material_slots[0].link = 'OBJECT'
        obj.material_slots[0].material = mat(color, family)
    else:
        obj.data.materials.append(mat(color, family))
    if corner >= .018 and not LOW and not detail:
        bevel = obj.modifiers.new('Rolled or chipped edge', 'BEVEL')
        bevel.width = corner
        bevel.segments = 1
    BATCH[obj] = (cp(color), family)
    return obj


def box(name, p, size, color, *, yaw=0, corner=0, family=PAINT, detail=False):
    if detail and LOW:
        return
    x, y, z = (v / 2 for v in size)
    mesh = bpy.data.meshes.new(name)
    verts = [(i*x,j*z,k*y) for i,j,k in ((-1,-1,-1),(-1,1,-1),(1,1,-1),(1,-1,-1),
                                       (-1,-1,1),(-1,1,1),(1,1,1),(1,-1,1))]
    faces=[(0,1,2,3),(4,7,6,5),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)]
    mesh.from_pydata(verts,[],faces)
    obj = piece(name, mesh, color, family, corner, detail)
    obj.location = coords(p)
    obj.rotation_euler.z = yaw
    return obj


def pipe(name, a, b, radius, color, segments=12):
    direction = coords(b) - coords(a)
    z = direction.length / 2
    n = min(8, segments) if LOW else segments
    faces = [tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]
    faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    vertices = [(radius*math.cos(TAU*i/n),radius*math.sin(TAU*i/n),height)
                for height in (-z,z) for i in range(n)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    for polygon in list(mesh.polygons)[2:]:
        polygon.use_smooth = True
    obj = piece(name,mesh,color,METAL)
    obj.location = (coords(a) + coords(b)) / 2
    obj.rotation_euler = Vector((0,0,1)).rotation_difference(direction).to_euler()
    return obj


def contact(name, x, z, width, length, opacity):
    vertices = [
        coords((x+math.cos(TAU*i/12)*width*r,.010,z+math.sin(TAU*i/12)*length*r))
        for r in (.05,.52,1) for i in range(12)
    ]
    faces = [tuple(range(11,-1,-1))]
    faces += [(r*12+(i+1)%12,(r+1)*12+(i+1)%12,(r+1)*12+i,r*12+i)
              for r in range(2) for i in range(12)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    alpha = mesh.attributes.new('Opacity','FLOAT','POINT')
    for i,v in enumerate(alpha.data):
        v.value = (opacity,opacity*.5,0)[i//12]
    piece(name,mesh,0x151916,CONTACT)


class Wall:
    def __init__(self,name,x,z,yaw,length):
        self.name,self.x,self.z,self.yaw,self.length = name,x,z,yaw,length
        self.c,self.s = math.cos(yaw),math.sin(yaw)

    def p(self,x,y,z):
        return self.x+x*self.c+z*self.s,y,self.z-x*self.s+z*self.c

    def add(self,label,x,y,z,w,h,d,color,**options):
        return box(self.name+' / '+label,self.p(x,y,z),(w,h,d),color,yaw=self.yaw,**options)

    def tube(self,name,a,b,r,color):
        return pipe(self.name+' / '+name,self.p(*a),self.p(*b),r,color)

    def backdrop(self):
        self.add('reinforced concrete envelope',0,H/2,-.19,self.length,H,.36,'slab')
        self.add('concrete plinth',0,.13,.08,self.length,.26,.19,'rib',corner=.018)
        self.add('rail base',0,.28,.015,self.length,.045,.035,'gasket')
        self.add('high charcoal plaster',0,6.81,.009,self.length,2.57,.09,'upper')
        for i in (-2,-1,0,1,2):
            t = i * 5.76
            self.add('rolled concrete support',t,H/2,.14,.27,H,.38,'column',corner=.024)
            self.add('column shoe',t,.20,.21,.37,.40,.46,'rib',corner=.020)
            self.add('headwall beam flange',t,4.72,.14,.63,.15,.42,'rib',corner=.012)
        span=self.length/5
        for i in range(5):
            left=(i-2.5)*span
            if i:
                self.add('wall panel open joint',left,1.44,.012,.020,2.87,.053,'gasket',detail=True)
            self.add('interlocking wall cassette',left+span/2,1.6,.018,span-.042,2.64,.076,
                     ('flats','slab','panel')[i%3])
        self.add('galvanized cable tray',0,4.86,.29,self.length-.19,.075,.20,'sil',corner=.014,family=METAL)
        for x in (-10.6,-3.4,2.7,9.8):
            self.add('upper bracket',x,4.78,.18,.14,.08,.4,'rib',corner=.01,detail=True)

    def lintel(self,x,w,height):
        self.add('perimeter steel lintel web',x,height,.39,w,.22,.17,'frame',corner=.02,family=METAL)
        for edge in (-1,1):
            self.add('hot rolled flange',x,height+edge*.112,.386,w,.056,.42,'steel',family=METAL)
        for edge in (-1,1):
            self.add('bolt-on bearing plate',x+edge*(w/2-.14),height-.155,.26,.29,.24,.36,'sil',corner=.018)

    def drain(self,x,w,depth):
        self.add('recessed service drain body',x,.004,depth,w,.012,.194,'gasket')
        self.add('drain grate',x,.011,depth,w-.06,.015,.133,'flats',family=METAL)
        for side in (-1,1):
            self.add('recessed stainless grate rail',x,.012,depth+side*.072,w,.012,.019,'steel',family=METAL)
        for i in range(round(w/.24)):
            u=x-w*.5+i*.24+.116
            self.add('grate slot',u,.02,depth,.13,.002,.073,'gasket',detail=True)

    def glazing(self,x,y,w,h,columns,glow):
        self.add('recess behind industrial glazing',x,y,.108,w+.13,h+.14,.088,'reveal')
        self.add('etched opal safety glass',x,y,.177,w,h,.032,glow,family=LIT)
        for offset in (-1,1):
            self.add('glazing sash',x+offset*(w/2+.009),y,.24,.089,h+.17,.15,'frame',corner=.012,family=METAL)
            self.add('glazing head and drip',x,y+offset*(h/2+.027),.25,w+.14,.081,.19,'frame',corner=.012,family=METAL)
        for i in range(1,columns):
            self.add('zinc mullion',x-w/2+i*w/columns,y,.235,.066,h,.111,'sil',corner=.009,family=METAL)
        self.add('folded sill',x,y-h/2-.084,.27,w+.22,.055,.29,'sil',corner=.012,family=METAL)

    def door(self,x,w,h,personnel=False):
        self.add('deep door rebate',x,h/2,.170,w+.31,h+.16,.20,'gasket')
        self.add('pressed steel industrial door',x,h/2,.285,w,h,.101,'door',corner=.012,family=METAL)
        for a in (-1,1):
            self.add('galvanized track',x+a*(w/2+.046),h*.50,.354,.109,h+.15,.18,'sil',corner=.017,family=METAL)
        self.add('industrial header',x,h+.10,.351,w+.19,.21,.18,'frame',corner=.017)
        self.add('rubber threshold',x,.037,.381,w,.059,.156,'rubber')
        if personnel:
            self.add('kick plate',x,.21,.35,w-.09,.25,.023,'sil',corner=.012,family=METAL)
            self.add('lever',x-.31,1.045,.423,.131,.031,.102,'zinc',corner=.01,family=METAL)
            self.glazing(x+.078,h-.51,w*.45,.51,1,0x777f82)
        else:
            for i in range(1,int(h/.245)):
                y = i*.245
                self.add('rolled sectional hinge line',x,y,.344,w-.112,.017,.041,'flats',corner=.005)
                self.add('section lip',x,y-.032,.343,w-.102,.018,.038,'sil',detail=True)
            self.add('shaft motor cover',x+w/2+.28,h-.18,.34,.28,.39,.24,'sil',corner=.04,family=METAL)
            self.add('lift control housing',x-w/2-.27,1.29,.25,.12,.23,.13,'gasket',corner=.02)
            self.add('safety control button',x-w/2-.27,1.33,.337,.035,.045,.049,0x6e442b,corner=.009)

    def luminaire(self,x,y,w):
        self.add('extruded light enclosure',x,y,.34,w+.19,.16,.29,'frame',corner=.021,family=METAL)
        self.add('opal light diffuser',x,y-.008,.492,w,.069,.062,0xaaa99d,corner=.011,family=LIT)
        for side in (-1,1):
            self.add('end cap and wall standoff',x+side*w*.5,y,.28,.113,.166,.28,'sil',corner=.012,detail=True)

    def workshop(self,x,depth):
        # Fixed, open uprights and movable roller chest are two distinct objects.
        sx,_,sz=self.p(x,.01,depth)
        contact(self.name+' / tool rail grounded occlusion',sx,sz,1.13 if self.c>.7 else .61,
                .61 if self.c>.7 else 1.13,.60)
        for x1 in (x-.92,x+.91):
            self.add('angle-iron angle leg',x1,1.045,depth,.065,2.09,.068,'mech',corner=.01,family=METAL)
            self.add('angle-iron back rail',x1,1.045,depth-.37,.065,2.09,.069,'mech',family=METAL)
            self.add('sealed foot and adjuster',x1,.056,depth,.135,.105,.135,'rubber',family=METAL)
        for y in (.41,1.02,1.75):
            self.add('shelf tray timber insert',x,y,depth-.17,1.91,.052,.49,'wood',corner=.012)
            self.add('shelf rolled lip',x,y+.001,depth+.09,1.95,.092,.05,'mech',corner=.012,family=METAL)
        for i,(u,y,w,h,d,color) in enumerate(((-.59,1.2,.38,.31,.36,'tool'),
                                              (.14,1.17,.65,.24,.40,'gasket'),
                                              (.59,1.94,.36,.33,.28,'mech'),
                                              (-.53,1.91,.35,.28,.26,'wood'),
                                              (-.28,.58,.43,.29,.40,'flats'))):
            self.add('lidded consumables case',x+u,y,depth-.18,w,h,d,color,corner=.027)
            self.add('case grip',x+u,y,depth-.18+d/2+.021,w*.55,.039,.04,'sil',corner=.006,detail=True)
        u=x+2.11
        self.add('mobile service drawer case',u,.58,depth+.155,1.20,.84,.53,'mech',corner=.033,family=METAL)
        self.add('rubber lined cart worktop',u,1.048,depth+.155,1.28,.085,.61,'rubber',corner=.021)
        for i in range(5):
            y=.273+i*.152
            self.add('pressed drawers',u,y,depth+.439,1.09,.133,.058,'frame',corner=.008,family=METAL)
            self.add('drawer handle',u,y+.02,depth+.478,.77,.027,.068,'steel',corner=.009,family=METAL)
        for i in (-1,1):
            self.tube('rubber caster wheel',(u+i*.43-.04,.082,depth+.31),
                      (u+i*.43+.042,.082,depth+.31),.082,'rubber')
        sx,_,sz=self.p(u,.01,depth+.23)
        contact(self.name+' / trolley wheel contact',sx,sz,.74,.49,.67)

    def fitting_bench(self,x,depth):
        for side in (-1,1):
            self.add('rectangular bench legs',x+side*.86,.451,depth,.079,.90,.064,'mech',family=METAL)
            self.add('rear bench legs',x+side*.86,.451,depth-.58,.078,.90,.06,'mech',family=METAL)
            self.add('surface frame',x+side*.86,.84,depth-.29,.074,.09,.68,'mech',family=METAL)
        self.add('solid fitted beech counter',x,.947,depth-.30,2.06,.105,.73,'wood',corner=.023)
        self.add('folded kickboard',x,.54,depth-.04,1.79,.58,.06,'frame',family=METAL)
        self.add('stamped fitting drawer',x+.43,.74,depth+.027,.70,.195,.112,'mech',corner=.014,family=METAL)
        self.add('small bench vise jaw',x-.52,1.118,depth-.11,.26,.208,.23,'mech',corner=.018,family=METAL)
        self.add('vise screw',x-.49,1.04,depth+.042,.124,.079,.29,'steel',family=METAL)
        self.add('recessed profile tool board',x,1.67,.16,1.83,.99,.147,'reveal')
        self.add('perforated steel tool board',x,1.67,.25,1.72,.86,.061,'flats',corner=.017,family=METAL)
        for i,u in enumerate((-.63,-.39,-.15,.09,.34,.58)):
            self.tube('hung hand tool',(x+u,1.83,.31),(x+u+.027,1.51+i%3*.025,.332),.028,'steel')
        self.tube('fixed power drop',(x-1.22,1.14,.20),(x-1.22,2.58,.20),.030,'sil')
        self.tube('fixed power feed',(x-1.22,2.58,.20),(x+.64,2.58,.20),.030,'sil')
        self.add('industrial twin socket',x-1.22,1.17,.22,.16,.18,.11,'rubber',corner=.018)
        sx,_,sz=self.p(x,.01,depth-.25)
        contact(self.name+' / fixed bench footprint',sx,sz,1.22 if abs(self.c)>.7 else .59,
                .59 if abs(self.c)>.7 else 1.22,.54)


def build(low):
    global LOW
    LOW=low
    walls = (Wall('Paint and access',0,-D,0,W*2),Wall('Service bay',-W,0,math.pi*.5,D*2),
             Wall('Vehicle delivery',0,D,math.pi,W*2),Wall('Photo equipment',W,0,-math.pi*.5,D*2))
    for wall in walls:
        wall.backdrop()
    paint,service,delivery,equipment=walls
    paint.glazing(6.82,2.83,10.13,1.15,5,0x7c858a)
    paint.glazing(-5.93,2.78,4.66,1.24,3,0x7a858b)
    paint.luminaire(-5.91,3.72,2.71)
    paint.lintel(4.55,11.64,3.65)
    paint.door(-1.63,1.07,2.17,True)
    service.door(6.68,4.27,3.08)
    service.workshop(11.70,1.10)
    service.glazing(-6.86,2.68,4.40,1.1,3,0x78838a)
    service.luminaire(12.56,2.65,2.78)
    service.lintel(7.84,8.41,3.56)
    service.drain(11.65,4.38,2.09)
    delivery.door(-2.77,4.52,3.18)
    delivery.door(-6.13,1.14,2.23,True)
    delivery.glazing(5.68,2.78,6.38,1.49,4,0x768184)
    delivery.luminaire(5.74,3.95,2.52)
    delivery.fitting_bench(-11.63,1.15)
    delivery.luminaire(-11.17,2.54,2.41)
    delivery.lintel(-7.89,12.75,3.53)
    equipment.door(6.86,3.92,2.76)
    equipment.workshop(11.95,.93)
    equipment.glazing(-6.86,2.48,4.38,1.26,3,0x7a8186)
    equipment.luminaire(-2.6,3.22,2.25)
    # Thin ceiling strips span between trusses and stand clear of both studio scrims.
    box('roof diaphragm',(0,8.21,0),(W*2,.22,D*2),'upper')
    for z in (-11.4,-6.13,0,5.91,11.61):
        for y in (7.28,7.85):
            box('rolled steel flange',(0,y,z),(W*2,.078,.29),'steel',corner=.010,family=METAL)
        box('structural web',(0,7.55,z),(W*2,.53,.136),'frame',corner=.013,family=METAL)
        for x in (-10.2,-4.55,4.53,10.24):
            box('service plate',(x,7.54,z),(1.65,.44,.146),'flats',corner=.041,detail=True)
    for x in (-10.37,0,10.37):
        box('longitudinal purlin',(x,7.94,0),(.17,.23,D*2),'column',corner=.012)
    for x in (-7.70,7.70):
        for z in (-8.8,0,8.8):
            box('insulated skylight curb',(x,7.93,z),(3.63,.32,4.08),'rib',corner=.022)
            box('ribbed rooflight panel',(x,7.738,z),(3.40,.097,3.84),0x9ba7ad,corner=.014,family=LIT)
            for u in (-1.44,-.48,.48,1.44):
                box('rooflight purlin',(x+u,7.657,z),(.079,.12,3.98),'frame',corner=.01,family=METAL)


def encoded():
    archive = bytearray(b'CGFH' + struct.pack('<H', 4))
    types = [bytearray() for _ in range(4)]
    vertices = [{} for _ in range(4)]
    indices = [bytearray() for _ in range(4)]
    dg=bpy.context.evaluated_depsgraph_get()
    for obj,(color,family) in BATCH.items():
        evaluated=obj.evaluated_get(dg)
        mesh=evaluated.to_mesh()
        mesh.calc_loop_triangles()
        world=obj.matrix_world
        transform=world.to_3x3()
        corner_normals=mesh.corner_normals
        opacity=mesh.attributes.get('Opacity')
        for tri in mesh.loop_triangles:
            for k,loop in enumerate(tri.loops):
                vertex=mesh.vertices[tri.vertices[k]]
                v=world@vertex.co
                n=(transform@corner_normals[loop].vector).normalized()
                # The grain and the low wall-contact occlusion stay anchored
                # to metres; the existing photographic bounce supplies light.
                shade=1
                if family==PAINT or family==METAL:
                    edge=1-.17*math.exp(-max(0,v.z)*3.4)
                    variation=.98+.026*math.sin(v.x*.57+v.y*.38)+.019*math.cos(v.z*3.1+v.y)
                    shade=edge*variation
                cc=[min(255,max(0,round(c*shade*255))) for c in color]
                a=round((opacity.data[vertex.index].value if opacity else 1)*255)
                record=struct.pack('<hhhbbbBBBB',round(v.x*1024),round(v.z*1024),round(-v.y*1024),
                                   round(n.x*127),round(n.z*127),round(-n.y*127),*cc,a)
                table=vertices[family]
                if record not in table:
                    table[record]=len(table)
                    types[family].extend(record)
                indices[family].extend(struct.pack('<H',table[record]))
        evaluated.to_mesh_clear()
    for table,data,index in zip(vertices,types,indices):
        archive.extend(struct.pack('<II',len(table),len(index)//2))
        archive.extend(data)
        archive.extend(index)
    return gzip.compress(archive,compresslevel=9,mtime=0),[len(i)//6 for i in indices]


def reset():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    COLORS.clear()
    BATCH.clear()


DEST.mkdir(parents=True,exist_ok=True)
for low in (True,False):
    reset()
    build(low)
    data,counts=encoded()
    name='fabrication-low.bin.gz' if low else 'fabrication.bin.gz'
    (DEST/name).write_bytes(data)
    print(name,len(data),counts)
# The master stays editable objects, with named bay parts and unapplied bevels.
bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE))
