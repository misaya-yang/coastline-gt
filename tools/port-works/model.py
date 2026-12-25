"""Author and export the two original Meridian workshops with Blender.

Blender --background --factory-startup --python tools/port-works/model.py
Source coordinates and the packed renderer output are both in metres.
"""
import gzip
import math
import struct
from pathlib import Path

import bpy
from mathutils import Quaternion, Vector

OUT = Path.cwd() / "assets" / "terrain" / "port-industrial"
KINDS = ("brick", "concrete", "sheet", "steel", "glass", "void")
K = ("brick", 0xb98b72)
C = ("concrete", 0xaca490)
G = ("glass", 0x5c777b)
S = ("steel", 0x596060)
R = ("sheet", 0x777f78)
D = ("void", 0x343933)
DARK_FRAME = ("steel", 0x4d5653)
GALVANIZED = ("steel", 0x82897c)
OCHRE = ("steel", 0x9f864e)
corners = [(-1,-1,-1),(1,-1,-1),(1,-1,1),(-1,-1,1),(-1,1,-1),(1,1,-1),(1,1,1),(-1,1,1)]
faces = [(0,1,2,3),(7,6,5,4),(3,7,4,0),(1,5,6,2),(0,4,5,1),(2,6,7,3)]


def y_up(p):
    return Vector((p[0], -p[2], p[1]))


def mesh(label, finish, points, sides, bevel=0):
    data = bpy.data.meshes.new(label)
    data.from_pydata([y_up(p) for p in points], [], sides)
    data.update()
    obj = bpy.data.objects.new(label, data)
    bpy.context.collection.objects.link(obj)
    obj["finish"] = finish[0]
    obj["paint"] = finish[1]
    if bevel:
        m = obj.modifiers.new("Rolled and broken edges", "BEVEL")
        m.width, m.segments, m.limit_method = bevel, 1 if bevel<.03 else 2, 'ANGLE'
        m.harden_normals = True
    return obj


def box(label, f, p, dims, bevel=0, rotation=None):
    def corner(sign):
        v = Vector([s * d * .5 for s, d in zip(sign,dims)])
        if rotation is not None:
            v = rotation @ v
        return Vector(p) + v
    return mesh(label, f, [corner(s) for s in corners], faces, bevel)


def beam(label, f, start, end, b, d=None, bevel=0):
    d = d or b
    v = Vector(end)-Vector(start)
    rot = Vector((0,1,0)).rotation_difference(v.normalized())
    box(label, f, (Vector(end)+Vector(start))*.5, (b,v.length,d), bevel, rot)


def window(u, y, width, height, point, inset=.34, shutters=False):
    def piece(name,f,a,b,dep,w,h,d,edge=0):
        pos, dims = point(a,b,dep,w,h,d)
        box(name,f,pos,dims,edge)
    piece("Galvanized window liner",DARK_FRAME,u,y,inset+.037,width-.028,height-.035,.11,.020)
    piece("Recessed glass",G,u,y,inset,width-.138,height-.124,.055,.006)
    for offs in (-1,1):
        piece("Industrial casement jamb",S,u+offs*(width/2-.049),y,inset-.039,.092,height-.03,.115,.009)
    for i in range(1,4):
        piece("Rolled sash divider",S,u-width/2+width*i/4,y,inset-.041,.039,height-.06,.064)
    for t in (-.48,-.146,.182,.48):
        piece("Rolled sash transom",GALVANIZED,u,y+height*t,inset-.043,width-.049,.037,.066)
    if shutters:
        piece("Inner fabric shade",(G[0],0x76766b),u-width*.246,y+.17,inset-.024,width*.470,height*.378,.015)
    piece("Dripped masonry sill",C,u,y-height*.5-.07,-.10,width+.24,.13,.34,.018)


def facade(axis, direction, edge, half, top, openings, f, base=.33):
    depth=.51 if f[0]=="brick" else .32
    def point(u,y,d,w,h,t):
        return ((direction*(edge-d),y,u),(t,h,w)) if axis=="x" else ((u,y,direction*(edge-d)),(w,h,t))
    def part(name,f,u,y,d,w,h,t,bevel=0):
        pos,dims=point(u,y,d,w,h,t)
        return box(name,f,pos,dims,bevel)
    bands=sorted({base,top,*[y for _,a,b,_,_,_ in openings for y in (a,b)]})
    for lo,hi in zip(bands,bands[1:]):
        start=-half
        for center,a,b,w,_,_ in sorted(openings):
            if a>=hi-.0001 or b<=lo+.0001:
                continue
            end=center-w*.5
            if end-start>.003:
                part("Full-depth bonded exterior wall",f,(start+end)/2,(lo+hi)/2,depth*.5,end-start,hi-lo,depth)
            start=center+w*.5
        if half-start>.003:
            part("Full-depth bonded exterior wall",f,(start+half)/2,(lo+hi)/2,depth*.5,half-start,hi-lo,depth)
    for i,(u,lo,hi,w,kind,tint) in enumerate(openings):
        h=hi-lo
        sy=(lo+hi)*.5
        if kind=="window":
            window(u,sy,w,h,point,shutters=i%5==0)
        elif kind=="open":
            part("Limestone loading threshold",C,u,lo-.067,-.18,w+.04,.139,.68,.018)
            part("Arched top loading surround",C,u,hi+.065,-.048,w+.25,.13,.55,.016)
            # The finished opening exposes the real internal slab and bulkhead,
            # sitting 3.1 metres behind the masonry.
            part("Inner bulkhead",D,u,sy,3.12,w+.42,h+.15,.12)
            part("Loading bay slab",C,u,lo-.074,1.60,w+.033,.16,3.31)
            for a in (-1,1):
                part("Expanded loading jamb",C,u+a*(w/2+.064),sy,-.075,.12,h+.06,.36,.028)
                part("Rubber dock buffer",D,u+a*(w/2+.15),lo+.38,-.366,.18,.73,.27,.035)
                part("Loading bay steel corner",DARK_FRAME,u+a*(w/2+.055),sy,-.19,.072,h-.08,.13)
        else:
            part("Rolled shutter inside jamb",DARK_FRAME,u,sy,.43,w-.065,h-.045,.14,.020)
            part("Worn roller front",("sheet",tint),u,sy,.33,w-.148,h-.132,.124,.028)
            for j in range(max(1,round(h/.26))):
                part("Interlocked steel laths",S,u,lo+.11+j*.254,.253,w-.16,.031,.029)
        if kind!="window":
            part("Steel lintel",DARK_FRAME,u,hi+.11,-.052,w+.19,.139,.43,.012)
    return point


def stairs(a,b,depth=.88):
    height=b[1]-a[1]
    n=max(3,math.ceil(abs(height)/.183))
    for i in range(n):
        s=(i+.5)/n
        p=[a[j]+s*(b[j]-a[j]) for j in range(3)]
        box("Anti-slip stair tread",GALVANIZED,p,
            (abs(b[0]-a[0])/n+.020,.075,depth),.008)
    for side in (-1,1):
        v=side*depth*.46
        p=(a[0],a[1]+.96,a[2]+v)
        q=(b[0],b[1]+.96,b[2]+v)
        beam("Upper stair rail",GALVANIZED,p,q,.045)
        beam("Stringer",S,(p[0],p[1]-1.04,p[2]),(q[0],q[1]-1.04,q[2]),.086,.37)
        for j in range(4):
            t=j/3
            r=tuple(p[k]+t*(q[k]-p[k]) for k in range(3))
            beam("Stair baluster",GALVANIZED,(r[0],r[1]-.91,r[2]),r,.039)


def loading_shed(edge, length, west):
    eps=-1 if west else 1
    inner, outer=eps*edge,eps*(edge+1.53)
    for z in (-length/2,length/2):
        for y in (.40,4.42):
            box("Canopy foundation" if y<1 else "Canopy post cap",C if y<1 else S,
                (outer,y,z),(.49,.58 if y<1 else .18,.48),.034)
        beam("Cast iron canopy post",GALVANIZED,(outer,.10,z),(outer,4.38,z),.215,.22,.028)
        beam("Cantilever knee bracket",S,(outer,3.33,z),(inner,4.57,z),.108,.15)
    for j,y in enumerate((4.64,4.73,4.80)):
        f=R if j!=0 else GALVANIZED
        box("Cantilever drip-edge",f,((inner+outer)*.5,y,0),(abs(inner-outer)+.45,.094,length+.62),.020,
            Quaternion((0,0,1),-eps*.104))
    for dy in (.50,1.05):
        for z in (-length*.54,length*.54):
            beam("Loading threshold safety rail",GALVANIZED,(outer,dy,z),(inner,dy,z),.046)


def roof_slope(x0,x1,y0,y1,span,tint,run,offset=0):
    n=math.ceil(span/run)
    step=span/n
    rotate=Quaternion((0,0,1),math.atan((y1-y0)/(x1-x0)))
    for j in range(n):
        x,y=(x0+x1)*.5,(y0+y1)*.5
        z=offset-span*.5+(j+.5)*step
        f=("sheet",tint[j%len(tint)])
        box("Folded ridged steel roof pan",f,(x,y,z),
            (math.hypot(x1-x0,y1-y0),.124,step+.014),.014,rotate)
        box("Standing seam",GALVANIZED,(x,y+.074,z+step*.494),
            (math.hypot(x1-x0,y1-y0),.053,.064),.009,rotate)


def foundation(full_x,full_z):
    box("Coarse cast rail apron footer",C,(0,-.255,0),(full_x,.99,full_z),.06)
    box("Concrete warehouse floor",("concrete",0x7d7970),(0,.333,0),(full_x-.22,.16,full_z-.12),.02)


def cold_store():
    W,Z,H=8.898,12.630,7.66
    foundation(2*W,2*Z)
    wall=("brick",0xb09680)
    facade("x",1,W,Z,H,[(z,4.88,6.51,3.05,"window",0) for z in (-8.7,-2.85,3.16,8.55)],wall)
    face_neg=[(-7.6,.52,4.13,3.62,"shutter",0x687b73),(-1.85,.50,3.99,3.72,"open",0),
              (4.31,.50,4.11,3.31,"shutter",0x848069)]
    face_neg += [(z,5.11,6.35,2.36,"window",0) for z in (-8.9,-4.29,.39,6.18,10.44)]
    facade("x",-1,W,Z,H,face_neg,wall)
    facade("z",1,Z,W,H,[(-3.2,.48,3.99,3.57,"open",0),(3.4,.53,4.29,3.75,"shutter",0x6d7774),
                       (-5.8,5.0,6.31,2.29,"window",0),(0,4.82,6.40,3.60,"window",0),
                       (5.88,4.91,6.11,2.53,"window",0)],wall)
    facade("z",-1,Z,W,H,[(-2.6,1.01,3.52,2.36,"shutter",0x7e7a6c)],wall)
    for x in (-W,W):
        for z in (-11.82,-5.61,1.12,7.12,11.83):
            box("Bonded projected brick pier",K,(x,3.98,z),(.49,7.24,.40),.027)
        box("Drained precast coping",C,(x,H-.16,0),(.50,.40,2*Z+.18),.03)
        for z in (-10.5,10.48):
            beam("Downpipe from gutter",GALVANIZED,(x+math.copysign(.22,x),.18,z),
                 (x+math.copysign(.22,x),H-.12,z),.14)
        box("Aged precast splash course",C,(x,.74,0),(.17,.44,2*Z-.25),.037)
    box("Flat felt roof and cap flashing",("sheet",0x6e7165),(0,H+.09,0),(2*W+.25,.27,2*Z+.34),.035)
    for x in (-6.82,7.88):
        box("Tall external base buttress",K,(x,3.55,Z),(.45,6.48,.77),.07)
    for x,w in [(-7.55,2.19),(.104,3.02),(7.36,2.71)]:
        box("Front concrete base bands",C,(x,.69,Z+.082),(w,.38,.22),.035)
    for x,w in [(-4.38,6.88),(3.38,7.88)]:
        box("Framed lintel and stepped brick bedding",K,(x,4.545,Z+.066),(w,.24,.33),.03)
    box("Low parapet flashing along north elevation",GALVANIZED,(0,H-.13,Z+.035),(2*W-.21,.144,.34),.026)
    # Secondary refrigeration headhouse with its own roof and ventilation.
    box("Refrigeration headhouse",("brick",0xb99177),(4.40,H+2.42,-2.51),(7.45,4.86,9.23),.08)
    box("Refrigeration deck",("concrete",0xa5a195),(4.4,H+4.89,-2.47),(7.87,.28,9.54),.08)
    box("Coal and cooling duct collar",C,(6.65,H+5.58,-4.63),(2.38,1.25,2.31),.063)
    for z in (-5.18,-2.48,.22):
        box("Deep shadow in plant louvre",D,(.62,H+2.40,z),(.104,1.87,1.86),.02)
        for t in range(8):
            box("Rain-shedding louvre blade",GALVANIZED,(.49,H+1.57+.244*t,z),(.224,.072,1.77),.014,
                Quaternion((0,0,1),-.45))
    for z in (3.7,6.6):
        box("Heat exchange bank",R,(4.1,H+.97,z),(4.56,1.33,2.45),.07)
        for x in (2.6,3.85,5.1):
            box("Punched radiator grille",D,(x,H+1.02,z+1.28),(.93,.93,.07),.015)
            for j in range(5):
                box("Radiator bars",GALVANIZED,(x,H+ .70+.153*j,z+1.325),(.89,.047,.075))
        beam("Condenser flange",S,(1.67,H+1.79,z-.87),(6.70,H+1.79,z-.87),.124)
    loading_shed(W,12.8,True)
    stairs((-W-1.44,.21,8.82),(-W+.04,.74,8.82))
    box("Dock bed and steel edge",C,(-W-.69,.27,1.43),(1.45,1.04,11.83),.04)
    for z in (-6.92,2.22,8.65):
        beam("Channel-stop",OCHRE,(-W-.65,.07,z),(-W-.65,1.02,z),.152)
    for x in (-4.78,5.56):
        box("Delivery door threshold",C,(x,.075,Z+.25),(2.58,.27,.88),.035)


def machine_shop():
    W,Z=11.32,10.76
    foundation(2*W,2*Z)
    wall=("brick",0xa59182)
    north=[
        (-6.83,.45,4.69,3.94,"open",0),(0.15,.44,4.19,3.64,"shutter",0x7e7f72),
        (6.95,.58,4.39,4.50,"shutter",0x5e716e),(-6.91,5.02,6.28,3.36,"window",0),
        (.38,4.75,6.27,3.58,"window",0),(6.78,4.92,6.35,3.68,"window",0)]
    facade("z",-1,Z,W,6.63,north,wall)
    facade("z",1,Z,W,6.63,[(-6.1,.43,3.85,4.20,"shutter",0x78816b),(2.41,1.97,3.58,3.14,"window",0),
                          (7.85,2.22,3.68,2.49,"window",0),(-5.9,4.38,5.80,3.9,"window",0)],wall)
    facade("x",1,W,Z,6.63,[(-6.89,.73,3.52,2.76,"shutter",0x707d76),
                           (-1.87,4.42,5.92,4.01,"window",0),(4.79,4.61,5.97,3.68,"window",0)],wall)
    facade("x",-1,W,Z,6.63,[(-4.74,.65,3.76,4.65,"shutter",0x796c5c),(4.57,4.35,5.83,3.61,"window",0)],wall)
    for edge,xpeak,y in [(-W,-5.66,8.98),(0,5.60,8.12)]:
        ridge=(edge+xpeak)*.36+xpeak*.64
        other=0 if edge<0 else W
        for side in (-1,1):
            z=side*Z
            mesh("Double-gabled brick parapet",wall,
                 [(edge,6.63,z),(other,6.63,z),(ridge,y,z)],[(0,1,2) if side>0 else (2,1,0)])
        for a,b,ay,by in [(edge-.19,ridge,6.58,y+.05),(ridge,other+.16,y+.05,6.58)]:
            roof_slope(a,b,ay,by,2*Z+.45,(0x737c77,0x737c75,0x778077,0x757970,0x78796e),.64)
    for x in (-10.93,-4.06,3.36,10.90):
        box("Workshop raised brick pilaster",K,(x,3.35,-Z),(.42,6.20,.68),.038)
    box("Loading canopy over the main shop",R,(-3.30,4.94,-Z-.68),(10.84,.18,1.59),.039,
        Quaternion((1,0,0),-.065))
    for x in (-8.45,-4.53,1.83):
        beam("Steel canopy hanger",GALVANIZED,(x,5.74,-Z-.05),(x,4.91,-Z-1.33),.082)
        box("Worn dock shelter upright",GALVANIZED,(x,1.35,-Z-.305),(.15,2.03,.177),.024)
    for x in (-6.34,-5.17,5.18):
        beam("Vehicle protection bollard",OCHRE,(x,.045,-Z-1.36),(x,1.13,-Z-1.36),.151,bevel=.016)
    box("Western extraction plinth",C,(-W+.78,6.79,6.67),(2.13,1.62,3.14),.078)
    box("Brick extraction stack",K,(-W+1.43,9.28,6.98),(.86,5.5,.94),.081)
    box("Tapered terminal cap",C,(-W+1.43,12.02,6.98),(1.18,.227,1.21),.046)
    for y in (10.77,11.66):
        box("Stack corrosion strap",GALVANIZED,(-W+1.43,y,6.98),(.935,.109,1.0),.015)
    for j in range(5):
        x=1.56+j*1.16
        box("Continuous clerestory glazing",G,(x,7.32,2.34),(1.13,.719,7.71),.012)
    box("Raised clerestory folded cap",R,(3.87,7.79,2.34),(7.21,.149,8.11),.026)


def pack(name, builder, *, prepare=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    builder()
    tint = prepare(name) if prepare else None
    output = bytearray(struct.pack("<4sI",b"PWR1",len(KINDS)))
    deps = bpy.context.evaluated_depsgraph_get()
    batches=[({},[],[]) for _ in KINDS]
    for source in bpy.context.scene.objects:
        obj=source.evaluated_get(deps)
        g=obj.to_mesh()
        g.calc_loop_triangles()
        lookup, vertices, indices = batches[KINDS.index(source["finish"])]
        color=source["paint"]
        rgb=tuple((color>>i)&255 for i in (16,8,0))
        for triangle in g.loop_triangles:
            for index in triangle.loops:
                p=g.vertices[g.loops[index].vertex_index].co
                n=g.corner_normals[index].vector
                shade=tint(p,n,rgb,source["finish"]) if tint else rgb
                packed=(round(p.x*1024),round(p.z*1024),round(-p.y*1024),
                        round(127*n.x),round(127*n.z),round(-127*n.y),*shade)
                if packed not in lookup:
                    lookup[packed]=len(vertices)
                    vertices.append(packed)
                indices.append(lookup[packed])
        obj.to_mesh_clear()
    for index,(_, vertices, indices) in enumerate(batches):
        assert len(vertices)<65536
        output.extend(struct.pack("<III",index,len(vertices),len(indices)))
        for v in vertices:
            output.extend(struct.pack("<hhhbbbBBB",*v))
        output.extend(struct.pack(f"<{len(indices)}H",*indices))
    file=OUT/f"works-{name}.bin.gz"
    file.write_bytes(gzip.compress(output,compresslevel=9,mtime=0))
    print(file.name,len(file.read_bytes()),sum(len(b[2])//3 for b in batches),"triangles")


if __name__=="__main__":
    pack("storage",cold_store)
    pack("shop",machine_shop)
