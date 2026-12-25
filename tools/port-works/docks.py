"""Original bonded goods shed and chilled dispatch house for the two existing lots.

Blender --background --factory-startup --python-exit-code 1 --python tools/port-works/docks.py
Set MERIDIAN_BLEND_DIR to retain the editable construction objects.
"""
import math
import os
import sys
from pathlib import Path
from functools import lru_cache

import bpy
from mathutils import Vector, Quaternion
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from model import (mesh, beam, box, pack, facade, stairs, GALVANIZED as ZINC,
                   C, K, S, G, D, DARK_FRAME as IRON)

CREAM = ("steel",0xdacfb0)
TAR = ("void",0x1f2426)
SALT = ("brick",0xd2afa1)
PIPE = ("steel",0xa4a9a2)
HAZARD = ("steel",0xe5ab45)
RED = ("steel",0x9d4933)
OXIDE = ("steel",0x764635)
TEAL = ("steel",0x45726d)
MARINE = ("sheet",0x647c7d)
PLASTER = ("concrete",0xcac7b8)
GLAZE = ("glass",0x869c9b)


def bake_contact(name):
    """Sample short-range visibility only. Sun and projection shadows stay live."""
    scene=bpy.context.scene
    scene.unit_settings.system='METRIC'
    objects=list(scene.objects)
    mats={}
    for obj in objects:
        f,c=obj['finish'],obj['paint']
        if (f,c) not in mats:
            mat=bpy.data.materials.new(f+' %06x'%c)
            mat.diffuse_color=tuple((((c>>k)&255)/255)**2.2 for k in (16,8,0))+(1.,)
            mat.roughness={'glass':.25,'steel':.55,'sheet':.68}.get(f,.88)
            mat.metallic=.32 if f in ('sheet','steel') else 0
            mats[f,c]=mat
        obj.data.materials.append(mats[f,c])
    if target:=os.getenv('MERIDIAN_BLEND_DIR'):
        out=Path(target)
        out.mkdir(parents=True,exist_ok=True)
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(out/(name+'.blend')),compress=True)
    verts,faces=[],[]
    for obj in objects:
        off=len(verts)
        verts.extend(v.co.copy() for v in obj.data.vertices)
        faces.extend([off+v for v in face.vertices]for face in obj.data.polygons)
    tree=BVHTree.FromPolygons(verts,faces)
    samples=[]
    for i in range(13):
        a=i*2.399963
        r=math.sqrt((i+.3)/13)
        samples.append(Vector((r*math.cos(a),r*math.sin(a),math.sqrt(1-r*r))))

    @lru_cache(maxsize=131072)
    def access(coords,norm):
        n=Vector(norm).normalized()
        p=Vector(coords)+n*.019
        rotation=Vector((0,0,1)).rotation_difference(n)
        blocked=0.
        for sample in samples:
            ray=rotation@sample
            length=tree.ray_cast(p,ray,2.8)[3]
            if length is None and ray.z<-.01 and p.z>0:
                length=-p.z/ray.z
            if length is not None and length<2.8:
                blocked+=1-(length/2.8)**.77
        return .99-.43*blocked/len(samples)

    def tint(p,n,rgb,kind):
        factor=access(tuple(round(x,3) for x in p),tuple(round(x,2) for x in n))
        if kind=='glass':
            factor=.5+.5*factor
        return tuple(round(x*factor)for x in rgb)
    return tint


def tube(name,finish,a,b,r,n=10):
    u,v=Vector(a),Vector(b)
    rot=Vector((0,1,0)).rotation_difference((v-u).normalized())
    ring=[rot@Vector((r*math.cos(i*math.tau/n),0,r*math.sin(i*math.tau/n))) for i in range(n)]
    pts=[center+p for center in [u,v]for p in ring]
    sides=[(i,i+n,(i+1)%n+n,(i+1)%n)for i in range(n)]
    mesh(name,finish,pts,[*sides,tuple(range(n)),tuple(reversed(range(n,n*2)))])


def tank(x,y,z,r,h):
    tube("Pressure receiver",PIPE,(x,y,z),(x,y+h,z),r,18)
    for ht in (.05,.19,h-.17,h-.04):
        tube("Welded seam",S,(x,y+ht,z),(x,y+ht+.04,z),r+.026,18)
    tube("Reduced flange",IRON,(x,y+h,z),(x,y+h+.2,z),r*.35)
    tube("Weather cowl",ZINC,(x,y+h+.19,z),(x,y+h+.27,z),r*.57)


def stair_guard(xs,top,z,finish=HAZARD):
    for x in xs:
        tube("Guard post",finish,(x,top,z),(x,top+1.1,z),.029,7)
    for offset in (.52,1.1):
        tube("Guard tube",finish,(xs[0],top+offset,z),(xs[-1],top+offset,z),.027,8)
    box("Kick plate",S,((xs[0]+xs[-1])/2,top+.064,z),(xs[-1]-xs[0],.12,.024))


def marker(num,x,y,z,side=False):
    # Painted bay stencils: raised white stencil strokes on enamelled plates.
    def part(f,u,v,d,w,h,thick):
        if side:box("Bay tablet",f,(x-d,y+v,z+u),(thick,h,w))
        else:box("Bay tablet",f,(x+u,y+v,z+d),(w,h,thick))
    part(IRON,0,0,0,1.12,.86,.08)
    part((S[0],0x325266),0,0,.044,1.04,.79,.022)
    for index,c in enumerate(str(num)):
        u=(index-.5)*.438
        segments=((0,.28,1),(.151,.14,0),(.151,-.14,0),(0,-.28,1),
                  (-.151,-.14,0),(-.151,.14,0),(0,0,1))
        for k in {'0':'012345','1':'12','2':'01643','3':'01236','4':'5612','5':'05623','6':'056234','7':'012','8':'0123456'}[c]:
            du,dv,across=segments[int(k)]
            part(CREAM,u+du,dv,.061,.349 if across else .066,.066 if across else .26,.012)


def headwall():
    """Long side faces local -X. Drivers approach from -Z, along the old rail line."""
    holes=[]
    for i,center in enumerate((-10.7,0,10.7)):
        holes.append((center,.28,3.87,4.28,['shut','open','shut'][i],[0x768680,0x595751,0x526865][i]))
        for shift in (-3.61,3.61):
            holes.append((center+shift,4.82,6.96,2.11,'window',0))
    facade('x',-1,5.1,16.05,7.57,holes,K,.22)
    for s in (-1,1):
        facade('z',s,16.05,4.59,7.57,[(-2.53,4.33,6.38,2.00,'window',0),
            (.10,4.33,6.38,2.00,'window',0),(2.75,4.33,6.38,2.00,'window',0),
            (2.2,.24,3.12,1.59,'shut',0x506668)],K,.22)
        box("Barge coping",C,(0,7.64,s*16.04),(10.48,.20,.44),.016)
    box("Party wall",K,(4.88,3.88,0),(.42,7.4,32.10))
    box("Dock footing",C,(0,-.13,0),(10.66,.77,32.52),.028)
    box("Battered granite quoin",C,(-5.29,.123,0),(.50,.216,32.60),.027)
    box("Platform ledge",C,(-6.87,.087,0),(3.41,.26,32.87),.038)
    for z in (-15.94,-5.35,5.35,15.94):
        box("Buttressed column",SALT,(-5.17,3.97,z),(.39,7.43,.48),.013)
        box("Pier shoe",C,(-5.24,.68,z),(.45,.97,.59),.026)
        box("Projecting cap",PLASTER,(-5.24,7.66,z),(.57,.26,.67),.024)
        box("Galvanized rainwater head",TEAL,(-5.56,7.37,z),(.43,.46,.39),.022)
        tube("Downpipe",PIPE,(-5.57,.31,z),(-5.57,7.24,z),.092)
        for y in (.4,1.8,3.6,5.57,7.1):
            tube("Joint clip",OXIDE,(-5.57,y,z),(-5.57,y+.074,z),.114)
    for i,z in enumerate((-10.7,0,10.7)):
        for u in (-3.61,3.61):
            for j in range(13):
                a=(j-6)*.028
                box("Soldier course",('brick',[0xc38c69,0xd5a280,0xb58161][(i+j)%3]),
                    (-5.129,7.225-.0028*(j-6)**2,z+u+(j-6)*.181),(.18,.293,.175),0,Quaternion((1,0,0),a))
        marker(11+i,-5.21,5.77,z,True)
        for side in (-1,1):
            x=-6.09
            w=z+side*2.61
            tube("Cast iron buffer",IRON,(x,.22,w),(x,.57,w),.161)
            tube("Bollard",HAZARD,(x,.52,w),(x,1.27,w),.112)
            tube("Black stripe",TAR,(x,1.05,w),(x,1.18,w),.116)
        for row in range(3):
            box("Louvre blades",ZINC,(-5.25,6.65+row*.105,z),(.22,.07,1.40))
    # Top light, ridge walk, turbines and three north light bays.
    for i in (-1,0,1):
        c=i*10.7
        box("High sawtooth",MARINE,(-.51,8.32,c),(9.48,.19,10.74),.011,Quaternion((0,0,1),-.167))
        box("Wired lantern backing",IRON,(-5.038,8.26,c),(.128,1.47,10.63))
        for j in range(9):
            z=c+(j-4)*1.17
            glass=('glass',[0x658583,0x728889,0x97a098,0x698385][(i+2*j+j//4)%4])
            box("Leaded roof light",glass,(-5.125,8.31,z),(.054,1.21,1.074))
            box("External glazing cap",ZINC,(-5.197,8.27,z+.573),(.135,1.48,.064))
        for y in (7.61,8.31,9.06):
            box("Clerestory rails",TEAL,(-5.24,y,c),(.26,.11,10.71))
        box("Weathered lead roof edge",IRON,(-5.16,9.17,c),(.57,.164,10.83),.023)
        for s in (-1,1):
            mesh("Side of north light",MARINE,[(-5.01,7.5,c+5.30*s),(4.24,7.5,c+5.30*s),(-5.01,9.11,c+5.30*s)],
                 [(0,1,2) if s==1 else (2,1,0)])
        if i!=0:
            tank(-2.58,8.51,c+1.40,.69,1.54)
    # Riveted tapered cantilever trusses with a continuous catch gutter.
    box("Corrugated canopy",MARINE,(-7.13,4.27,0),(4.49,.102,33.05),0,Quaternion((0,0,1),.076))
    box("Eaves angle",TEAL,(-9.35,4.02,0),(.135,.31,33.23),.012)
    tube("Half round gutter",ZINC,(-9.455,4.11,-16.59),(-9.455,4.11,16.59),.108)
    for z in (-16.43,16.43):
        beam("Channel end stop",TEAL,(-9.48,4.011,z),(-5.014,4.348,z),.199,.144)
        beam("Raking end brace",IRON,(-5.252,2.86,z),(-8.73,3.995,z),.117,.156)
        box("End pier",SALT,(-5.086,2.083,z),(.585,4.07,.319),.025)
        box("End pier footing",C,(-5.10,.131,z),(.713,.631,.541),.042)
    for i in range(75):
        z=(i-37)*.443
        beam("Folded seam",PIPE,(-9.34,4.175,z),(-5.12,4.495,z),.044,.038)
    # Anchor the ties to masonry between openings. Keep the large track
    # numbers, casements and downpipes free of projecting ironwork.
    for z in (-15.59,-12.84,-8.53,-5.84,-2.18,2.18,5.84,8.53,12.84,15.59):
        beam("Upper flange",IRON,(-9.27,3.99,z),(-5.21,4.298,z),.114,.118)
        beam("Tapered bottom chord",TEAL,(-9.27,3.93,z),(-5.21,3.58,z),.104,.119)
        tube("Suspension tie",IRON,(-5.235,6.18,z),(-9.22,4.16,z),.034,8)
        for j in range(6):
            def end(t,above):
                f=t/6
                return (-9.21+f*3.96,3.96+.323*f if above else 3.94-.343*f,z)
            beam("Lattice web",OXIDE,end(j,j%2),end(j+1,(j+1)%2),.049)
        box("Flitched bracket",IRON,(-5.29,6.23,z),(.38,.343,.188),.012)
    for z in (-10.7,0,10.7):
        for y in (3.785,3.937):
            box("Suspended light rail",IRON,(-8.49,y,z),(.051,.046,4.56))
        for d in (-1.05,1.05):
            box("Industrial luminaire",TEAL,(-8.497,3.764,z+d),(.532,.245,1.6),.024)
            box("Prismatic lens",('glass',0xffe4ad),(-8.53,3.632,z+d),(.36,.071,1.34))
            for u in (-.723,.723):
                box("End ballast",S,(-8.504,3.703,z+d+u),(.482,.219,.148),.014)
                tube("Batten hanger",IRON,(-8.497,3.78,z+d+u),(-8.497,4.212,z+d+u),.045)
        for d in (-2,0,2):
            tube("Suspension pendant",S,(-8.49,3.78,z+d),(-8.49,4.19,z+d),.034)
        for d in (-1.72,1.72):
            box("Platform guide",('concrete',0xd2ac69),(-7.26,.226,z+d),(2.62,.018,.102))
    for z in (-13.36,-8.08,-2.67,2.67,8.08,13.36):
        box("Expansion joint",D,(-6.865,.223,z),(3.40,.013,.031))
    # Sheet-metal loading control cabinet and its supply. Cable runs turn
    # along the main pier before disappearing behind the top course.
    for z in (-13.38,-2.66,8.08):
        box("Junction cabinet",S,(-5.226,1.49,z),(.224,.625,.47),.023)
        box("Enamel switch plate",PIPE,(-5.353,1.49,z),(.034,.535,.387))
        for i,f in enumerate((RED,TEAL,IRON)):
            tube("Loading switch",f,(-5.37,1.35+.141*i,z),(-5.412,1.35+.141*i,z),.051)
        tube("Conduit",ZINC,(-5.163,1.702,z),(-5.163,4.23,z),.033)
    # The middle door is open. A runner and stacks are actually inside it.
    for i in range(3):
        for j in range(2 if i!=1 else 1):
            box("Wooden crate",('steel',0x937048),(-3.27,.676+.88*j,(i-1)*1.21),(1.08,.84,1.09),.019)
            for a in (-.36,.36):
                box("Crate band",IRON,(-3.825,.676+.88*j,(i-1)*1.21+a),(.038,.87,.035))
    # A sign blade stands out past the brick wall above the awning.
    for y in (5.30,7.25):
        box("Double angle sign hanger",IRON,(-6.25,y,-14.98),(2.36,.09,.09))
    box("Projecting enamel blade",TEAL,(-6.58,6.23,-14.98),(1.29,2.46,.21),.042)
    for z in (-15.108,-14.852):
        for i in range(3):
            beam("Painted harbour pennant",CREAM,(-7.08,5.68+i*.46,z),(-6.08,6.14+i*.46,z),.166,.022)


def curtain(x,index):
    # Three dock types share wheel lines. The middle one is being loaded.
    center=2.97
    box("Recessed leveller",IRON,(x,1.207,-.98),(2.36,.086,2.39),.022)
    box("Hinged dock lip",ZINC,(x,1.174,.184),(2.27,.149,.19),.022)
    box("Roller shutter housing",S,(x,4.96,-2.405),(3.65,.58,.50),.052)
    if index!=1:
        for j in range(8):
            y=1.44+j*.413
            paint=('sheet',0xbab4a2 if index==0 else 0x91aba9)
            box("Insulated door panel",paint,(x,y,-2.46),(3.01,.407,.14),.015)
            if j==4:
                for dx in (-.96,0,.96):
                    box("EPDM vision panel seal",TAR,(x+dx,y,-2.355),(.74,.302,.085),.029)
                    box("Inspection pane",G,(x+dx,y,-2.296),(.629,.223,.057),.023)
    else:
        box("Open dock back",TAR,(x,2.95,-6.99),(3.24,3.66,.23))
        for j in (-1,1):
            box("Duct wall",D,(x+j*1.55,2.96,-4.7),(.12,3.47,4.53))
        for i in range(2):
            for j in range(i+1):
                wx=x-.8+i*1.43
                box("Insulated pallet",('steel',0x96876a),(wx,1.71+j*.95,-3.07),(1.21,.899,1.22),.046)
                for side in (-.36,.36):
                    box("Webbing",IRON,(wx+side,1.71+j*.95,-2.445),(.042,.92,.03))
    for side in (-1,1):
        post=x+side*1.68
        box("Steel shelter frame",IRON,(post,center,-2.23),(.39,3.45,.74),.038)
        # A folding shelter, with the two front edges tapering and overlapping the door.
        for j in range(5):
            box("Folding bellows",TAR,(post,center,-2.42+.155*j),(.48,3.42,.126),.031)
        box("Lead-in curtain",D,(x+side*1.506,center,-1.708),(.781,3.48,.094),.039)
        for j in range(3):
            box("Reflective yellow guide",HAZARD,(x+side*1.575,1.79+.369*j,-1.65),(.129,.279,.027))
        x0=x+side*1.433
        box("Impact plate",IRON,(x0,.952,.138),(.535,.585,.20),.023)
        for r in range(4):
            box("Laminated truck stop",TAR,(x0+(r-1.5)*.108,.952,.299),(.105,.505,.262),.014)
        x1=x+side*2.04
        tube("Yellow crash bollard",HAZARD,(x1,0,.42),(x1,1.56,.42),.126)
        tube("Reflective band",TAR,(x1,1.16,.42),(x1,1.37,.42),.13)
        tube("Pipe foot",S,(x1,-.04,.42),(x1,.18,.42),.229)
    box("Head curtain",TAR,(x,4.53,-1.65),(3.912,.63,.15),.049)
    for j in range(3):
        box("Overlapping pelmet",D,(x,4.43+.136*j,-1.536),(3.848,.097,.081))
    box("Stop-go backplate",IRON,(x+2.14,3.22,-1.998),(.319,.83,.219),.026)
    for j,colour in enumerate((TEAL,RED)):
        y=3.02+j*.41
        tube("Signal shade",D,(x+2.14,y,-1.94),(x+2.14,y,-1.758),.137)
        tube("Interlock lamp",colour,(x+2.14,y,-1.76),(x+2.14,y,-1.70),.097)
    marker(23+index,x,5.12,2.553)


def cooler():
    """Chilled receiving dock. Truck apron faces local +Z."""
    box("Continuous pile cap",C,(0,.37,-4.35),(18.03,1.67,9.03),.054)
    box("Concrete apron nose",('concrete',0x888378),(0,.92,.062),(18.22,.51,.117),.023)
    box("Rear plant room",('sheet',0x929ea1),(0,3.776,-7.72),(17.99,5.31,2.08),.033)
    for side in (-1,1):
        x=side*8.86
        box("Insulation side panel",PLASTER,(x,3.69,-4.28),(.31,5.16,6.0))
        for z in (-2.,-3.2,-4.4,-5.6,-6.8):
            box("Panel cleat",TEAL,(x+.157*side,3.76,z),(.067,5.07,.048))
        box("Vent louvre",IRON,(x+.25*side,4.03,-5.682),(.238,1.28,1.99),.021)
        for j in range(7):
            box("Rain deflector",PIPE,(x+.392*side,3.553+j*.155,-5.682),(.17,.074,1.92))
    for x in (-8.286,-2.852,2.852,8.286):
        box("Precast rib",PLASTER,(x,3.72,-2.62),(1.41 if abs(x)>8 else 2.659,5.125,.328),.017)
        box("Flashed post",('sheet',0x6d9293),(x,3.72,-2.429),(.461,5.128,.081))
    box("Header",('concrete',0xe5d7b8),(0,5.51,-2.55),(18.04,1.77,.46))
    box("Lined roof",MARINE,(0,6.42,-5.46),(18.32,.201,6.766),.034)
    box("Coped wall head",PIPE,(0,6.67,-2.328),(18.47,.361,.36),.029)
    for i,x in enumerate((-5.73,0.,5.73)):
        curtain(x,i)
    for i,x in enumerate((-8.603,-2.865,2.865,8.603)):
        box("Bolted footing",C,(x,.18,1.88),(.694,.572,.746),.063)
        box("Base plate",IRON,(x,.503,1.88),(.582,.08,.621),.012)
        box("Portal column web",TEAL,(x,2.764,1.88),(.066,4.533,.381))
        for side in (-1,1):
            box("Column flange",('steel',0x75958e),(x,2.764,1.88+.192*side),(.281,4.533,.066))
        for j in range(4):
            box("Post guard",HAZARD if j%2==0 else TAR,(x,.644+j*.187,1.88),(.326,.188,.468))
        beam("Gusseted knee",S,(x,3.771,1.87),(x,4.761,.742),.161)
        beam("Cantilever flange",TEAL,(x,4.774,2.471),(x,4.774,-2.398),.148,.146)
        beam("Tension rod",PIPE,(x,6.293,-2.381),(x,5.301,2.32),.055)
        for k in range(4):
            j=k*1.157-2.271
            beam("Open web strut",S,(x,4.774,j),(x,5.33,j+.564),.081)
            beam("Open web strut",S,(x,5.33,j+.564),(x,4.774,j+1.145),.081)
    box("Standing seam canopy",('sheet',0x61817d),(0,5.47,.034),(18.82,.182,4.98),.034,Quaternion((1,0,0),.042))
    box("Formed channel",TEAL,(0,5.222,2.369),(18.87,.53,.195),.021)
    for x in (-8.7,-2.85,2.85,8.7):
        tube("Gutter outlet",PIPE,(x+.247,.378,2.298),(x+.247,5.41,2.298),.066)
    for x in (-5.73,0,5.73):
        for s in (-1,1):
            box("Sealed strip housing",IRON,(x+s*1.30,5.064,2.469),(1.03,.178,.21))
            box("Safety strip",('glass',0xffe3af),(x+s*1.30,5.074,2.589),(.932,.082,.068))
        for s in (-1,1):
            # Break the long apron into concrete panels under each portal.
            box("Recessed drain",IRON,(x+s*1.61,.042,1.929),(.238,.127,2.804))
            for j in range(16):
                box("Drain slots",TAR,(x+s*1.61,.109,.666+j*.167),(.196,.016,.072))
        box("Bay downlight",IRON,(x,4.98,1.768),(1.62,.193,.334),.011)
        box("Downlight diffuser",('glass',0xffe4ad),(x,4.868,1.788),(1.476,.087,.267))
    # Separate exchanger coils, inspection walk and twin return mains.
    box("Condensers support frame",S,(3.49,6.74,-3.23),(8.82,.406,2.566))
    for j in range(4):
        x=.47+j*2.0
        box("Condenser panels",('sheet',[0xa2b2af,0x9fada9,0xaab0a1,0x878b84][j]),(x,7.96,-3.26),(1.979,2.15,2.35),.05)
        for dx in (-.848,.848):
            box("Anti-vibration pad",IRON,(x+dx,6.966,-3.21),(.255,.285,2.566))
        if j==3:
            # End unit has a separate louvred service panel, not another fan.
            box("Filter bed",IRON,(x,7.976,-2.04),(1.662,1.81,.281))
            for k in range(11):
                box("Angled filter grille",ZINC,(x,7.213+k*.152,-1.85),(1.522,.104,.24),
                    .011,Quaternion((1,0,0),-.374))
            continue
        tube("Fan casing",IRON,(x,7.96,-2.176),(x,7.96,-1.886),.861,18)
        tube("Cooling core",TAR,(x,7.96,-1.911),(x,7.96,-1.864),.77,18)
        tube("Drive spindle",ZINC,(x,7.96,-1.878),(x,7.96,-1.69),.148)
        for k in range(7):
            a=k*math.tau/7+.17*j
            beam("Cooling vane",S,(x+.14*math.sin(a),7.96+.14*math.cos(a),-1.801),
                (x+.73*math.sin(a+.27),7.96+.73*math.cos(a+.27),-1.801),.155,.049)
        for k in range(-5,6):
            h=math.sqrt(.80**2-(.146*k)**2)
            tube("Fan screen",ZINC,(x-h,7.96+.146*k,-1.65),(x+h,7.96+.146*k,-1.65),.012,5)
    box("Galvanized catwalk",S,(3.42,6.659,-1.289),(9.636,.136,1.201))
    # A pair of unequal condensate returns penetrates the panel, through
    # weather collars. Connect the opposite tower to the main header.
    for x,r in ((7.84,.132),(8.31,.092)):
        tube("Condensate riser",PIPE,(x,5.88,-1.327),(x,8.67,-1.327),r)
        for y in (5.88,8.67):
            tube("Return branch",PIPE,(x,y,-2.45),(x,y,-1.327),r)
            tube("Bolted collar",OXIDE,(x,y,-1.979),(x,y,-1.833),r*1.67)
        for y in (6.27,7.66,8.5):
            tube("Union ring",IRON,(x,y,-1.327),(x,y+.091,-1.327),r*1.26)
    stair_guard([-1.33,.58,2.4,4.4,6.4,8.18],6.725,-.719)
    for x in (-.62,2.32,5.42,7.81):
        beam("Catwalk stay",IRON,(x,5.87,-2.386),(x,6.63,-.86),.116)
    for x in (-6.93,-4.44):
        tank(x,6.372,-5.12,.82,3.696 if x<-5 else 2.854)
    for y,r in ((7.281,.123),(7.702,.181)):
        tube("Insulated suction main",PIPE,(-7.57,y,-2.34),(-.40,y,-2.34),r)
        tube("Suction riser",PIPE,(-7.56,y,-4.82),(-7.56,y,-2.34),r)
        for j in range(6):
            x=-7.38+j*1.262
            tube("Insulation band",IRON,(x,y,-2.34),(x+.081,y,-2.34),r+.026)
            if y<7.4:
                box("Pipe shoe",S,(x,6.805,-2.34),(.131,.85,.20))
    # Steel access stair along the right end of the loading platform.
    stairs((11.38,.021,-.674),(9.08,1.202,-.674))
    box("Landing",ZINC,(9.527,1.182,-1.885),(1.14,.082,1.429))
    for z in (-1.36,-2.23):
        box("Landing support",IRON,(9.923,.529,z),(.132,1.191,.127))



def machine_hall():
    """Thirty metres across from the crane rail. Retain the adjoining boiler house."""
    w,d=10.85,9.30
    base=0.29
    box("Reinforced concrete mat",C,(0,-.134,0),(22.06,.819,19.01),.057)
    box("Yard dock",C,(-11.638,.014,-1.70),(1.75,.35,10.024),.041)
    walls=(-8.41,-4.23,0,4.23,8.41)
    # Stepped brick piers, projecting coping, factory windows tall enough
    # to illuminate the six-metre-deep machining cells behind the glass.
    for s in (-1,1):
        openings=[]
        for j,x in enumerate(walls):
            if j==3 and s==-1:
                openings.append((x,base,4.43,3.07,'shut',0x667b74))
            else:
                openings.append((x,1.87,4.96,3.10,'window',0))
        facade('z',s,d,w-.51,5.89,openings,K,base)
        for i,x in enumerate((-10.62,-6.32,-2.11,2.11,6.32,10.62)):
            box("Chased buttress",('brick',0xab826e),(x,3.066,s*(d+.071)),(.571,5.70,.37),.022)
            box("Concrete shoe",C,(x,.468,s*(d+.136)),(.647,.619,.457),.022)
            box("Limestone pier cap",PLASTER,(x,5.83,s*(d+.133)),(.718,.238,.488),.019)
            if i in (1,4):
                tube("Rain leader",TEAL,(x,.056,s*(d+.39)),(x,5.864,s*(d+.39)),.104)
                for y in (.38,1.072,3.314,5.382):
                    tube("Cast socket",OXIDE,(x,y,s*(d+.39)),(x,y+.094,s*(d+.39)),.131)
        for i,x in enumerate(walls):
            box("Window architrave",C,(x,5.054,s*(d+.089)),(3.366,.182,.404),.022)
            if i==3 and s==-1:continue
            box("Projecting sunshade",MARINE,(x,4.743,s*(d+.494)),(3.442,.109,1.18),
                .023,Quaternion((1,0,0),s*.218))
            for r in (-1.34,1.34):
                tube("Shade tie",S,(x+r,5.444,s*d),(x+r,4.635,s*(d+1.02)),.028)
        box("Catch channel",TEAL,(0,5.884,s*(d+.35)),(22.37,.228,.219),.018)
    for s in (-1,1):
        facade('x',s,w,d,5.921,[(-6.704,1.81,4.593,2.97,'window',0),
            (-1.7,base,4.461,5.46,'open' if s<0 else 'shut',0x667579),
            (3.049,1.605,4.532,2.44,'window',0),(6.721,1.605,4.532,2.44,'window',0)],SALT,base)
    # Sawtooth sections above the truss bottom chord.
    for z in (-6.2,0.,6.2):
        for s in (-1,1):
            x=s*(w-.052)
            tri=[(x,5.841,z-3.177),(x,5.841,z+3.10),(x,8.98,z+3.10)]
            mesh("Welded gable infill",MARINE,tri,[(0,2,1)if s>0 else(0,1,2)])
            for j in range(1,13):
                t=j/13
                a=z-3.18+6.29*t
                beam("Standing seam",S,(x+.08*s,5.862,a),(x+.08*s,5.84+3.13*t,a),.052)
        pitch=-math.atan2(3.132,6.25)
        box("Sloped roof",('sheet',0x77908c),(0,7.471,z),(22.493,.173,7.114),.019,Quaternion((1,0,0),pitch))
        for j in range(24):
            x=-10.89+j*.944
            beam("Standing joint",PIPE,(x,5.994,z-3.148),(x,9.138,z+3.131),.045)
        box("Weathered roof cap",IRON,(0,9.091,z+3.133),(22.672,.189,.35),.021)
        for j in range(12):
            x=(j-5.5)*1.80
            box("Diffuse skylight",G,(x,7.42,z+3.056),(1.786,3.03,.115))
            box("Galvanized post",S,(x-.892,7.433,z+3.167),(.092,3.18,.205))
        box("Bottom chord",IRON,(0,5.95,z+3.15),(22.01,.216,.22))
    # Two unequal hot exhausts with steel cowls and stays on the first shed.
    for x,z,h,r in ((-8.16,-3.99,2.63,.36),(3.42,1.92,1.47,.58)):
        top=8.51+h
        tube("Brick lined exhaust",OXIDE,(x,7.56,z),(x,top,z),r,14)
        tube("Galvanized cowl",PIPE,(x,top,z),(x,top+.27,z),r+.143,14)
        tube("Stack band",IRON,(x,top-.41,z),(x,top-.268,z),r+.035,14)
        for u in (-1.27,1.27):
            beam("Stack brace",S,(x+u,8.376,z),(x,top-.295,z),.048)
    # Compressed-air header and filter installation on the south wall.
    for i,x in enumerate((-9.09,-7.54)):
        box("Filter pad",C,(x,.10,-10.925),(1.503,.38,1.619),.053)
        tank(x,.302,-10.925,.562,2.58-i*.603)
    for y in (1.109,1.506):
        tube("Compressed air line",PIPE,(-9.025,y,-10.023),(.908,y,-10.023),.087)
        tube("Return elbow",S,(.908,y,-10.023),(.908,y,-9.139),.092)
        for j in range(4):
            x=-8.387+j*2.754
            tube("Coupling",RED,(x,y,-10.023),(x+.139,y,-10.023),.122)
            beam("Pipe support",IRON,(x,y,-10.10),(x,y,-9.191),.081)
    for z in (-5.433,2.10):
        beam("Door post",TEAL,(-12.31,.073,z),(-12.31,4.916,z),.151,.159)
        box("Crash post",HAZARD,(-12.31,.60,z),(.208,1.028,.218),.024)
        beam("Canopy angle",S,(-12.31,4.89,z),(-10.879,4.89,z),.139)
    box("Loading canopy",('sheet',0x76897e),(-11.768,5.,-1.687),(2.65,.13,8.48),.023)
    box("Loading entry lamp",('glass',0xffe5ad),(-12.72,4.845,-1.696),(.415,.159,2.593))
    for y in (.774,1.857,2.941):
        box("Lumber stock",('steel',0x9e795a),(-9.6,y,-3.117),(1.201,1.049,1.823),.04)
        box("Wood end seal",('steel',0xb69d73),(-10.225,y,-3.117),(.069,.758,1.667))


if __name__=='__main__':
    pack('forge',machine_hall,prepare=bake_contact)
    pack('bond',headwall,prepare=bake_contact)
    pack('cooler',cooler,prepare=bake_contact)
