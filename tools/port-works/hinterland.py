"""Rebuild the dry side of Port Meridian, in metres, using the existing PWR1 exporter."""
import math
import os
import sys
from pathlib import Path

import bpy
from mathutils import Quaternion

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import model
from model import box, beam, mesh, C, D, G, S
from docks import bake_contact, tube

BRICK = ('brick',0xae765a)
BUFF = ('brick',0xc29877)
BROWN = ('brick',0x98634e)
LIME = ('concrete',0xcabda4)
SLATE = ('sheet',0x657273)
CLAD = ('sheet',0x8a9997)
PIG = ('steel',0x676c65)
RED = ('steel',0x99583e)
GREY = ('steel',0x868e8c)
BLACK = ('void',0x212729)


def base(w,d):
    box('Footing cast into surveyed grade', C, (0,-1.04,0), (w+.19,2.5,d+.19))
    box('Apron nosing', PIG, (0,.245,0), (w+.34,.12,d+.34))


def elevations(w,d,y,storeys,pitch,bays,wall,style,detail):
    """Continuous masonry piers plus floor spandrels, open between jambs."""
    for axis in (0,1):
        span,depth=(w,d) if axis==0 else (d,w)
        count=bays[axis]
        width=span/count
        for side in (-1,1):
            def part(name,finish,u,v,inset,b,h,t):
                r=side*(depth/2-inset)
                if axis:
                    box(name,finish,(r,v,u),(t,h,b))
                else:
                    box(name,finish,(u,v,r),(b,h,t))
            pier=width*(.26 if style=='mill' else .13)
            for i in range(count+1):
                u=i*width-span/2
                k=i in (0,count)
                offset=(pier*.25 if i==0 else -pier*.25) if k else 0
                part('Continuous pier',wall,u+offset,y+storeys*pitch*.5,.135,pier*(.5 if k else 1),storeys*pitch,.76)
                if detail and not k and style=='mill':
                    part('Brick pilaster',BROWN,u,y+storeys*pitch*.5,-.285,.53,storeys*pitch,.17)
            for j in range(storeys):
                floor=y+j*pitch
                foot=.78 if style=='mill' else .62
                lintel=.60 if style=='mill' else .35
                part('Spandrel',wall,0,floor+foot*.5,.217,span-.17,foot,.45)
                part('Header',wall,0,floor+pitch-.5*lintel,.217,span-.17,lintel,.45)
                part('Recessed steel casements',G,0,floor+pitch*.50,.585,span-.33,pitch-.26,.073)
                if style!='mill' or detail:
                    part('Stone drip sill',LIME if style=='mill' else PIG,0,floor+foot-.068,-.094,span+.10,.14,.27)
                if detail:
                    for i in range(count):
                        u=(i+.5)*width-span*.5
                        part('Steel lintel reveal',S,u,floor+pitch-lintel-.073,.255,
                             width-pier,.15,.53)
                        for du in (-.174,.174):
                            part('Muntin',PIG,u+width*du,floor+pitch*.49,.49,.053,pitch-.89,.11)
                    part('Transom',GREY,0,floor+pitch*.63,.49,span-.34,.075,.13)
    box('Concrete roof deck',C,(0,y+storeys*pitch+.14,0),(w+.52,.28,d+.52))


def threshold(w,d,h,bays,finish,detail):
    """Unobstructed centre loading slot with room-depth back wall."""
    for side in (-1,1):
        zp=side*(d*.5-.18)
        for i in range(bays+1):
            px=(w-1)*(i/bays-.5)
            box('Steel base guard',PIG,(px,.69,zp),(1.04,.98,1.12))
            box('Portal column',finish,(px,h*.5,zp),(.75,h,.84))
        bay=(w-1)/bays
        box('Transfer beam',finish,(0,h-.45,zp),(w,.92,.87))
        box('Bulkhead',BLACK,(0,h*.5,zp-side*4.23),(w-.45,h-.33,.29))
        for i in range(bays):
            px=(w-1)*((i+.5)/bays-.5)
            if (i==bays//2 and side>0) or (i%4==1 and side<0):
                for end in (-1,1):
                    box('Inside return',D,(px+end*(bay/2-.35),h*.5,zp-2.1*side),(.17,h-.1,4.26))
                    if detail:
                        box('Compressible dock seal',BLACK,(px+end*(bay/2-.51),h*.46,zp+.28*side),(.25,h-.97,.43))
            else:
                box('Rolling door',SLATE if i%2 else CLAD,(px,h*.44,zp-.50*side),(bay-.65,h*.84,.12))
            if detail:
                box('Number panel',RED,(px,h-.48,zp+.49*side),(1.40,.48,.066))
                for end in (-1,1):
                    x=px+end*(bay*.5-.78)
                    box('Dock bumper',BLACK,(x,.62,zp+.3*side),(.26,.81,.52))
        if side>0:
            box('Cargo canopy',SLATE,(0,h-.18,zp+1.31),(w,.23,2.8))
            box('Canopy fascia',RED,(0,h-.27,zp+2.68),(w,.4,.15))
            if detail:
                for i in range(bays+1):
                    px=(w-1)*(i/bays-.5)
                    beam('Canopy tie',S,(px,h+1.31,zp),(px,h-.015,zp+2.45),.108)
        face=side*(w*.5-.27)
        box('Ground floor return',finish,(face,h*.29,0),(.53,h*.58,d-.14))
        box('Return lintel',finish,(face,h*.925,0),(.53,h*.15,d-.14))
        box('Backlit shop glass',G,(face-side*.29,h*.71,0),(.12,h*.30,d-.38))
        for j in range(7):
            box('Return mullion',finish,(face,h*.71,(d-.47)*(j/6-.5)),(.58,h*.29,.45))


def gables(w,d,y,n,detail):
    span=w/n
    for k in range(n):
        x=(k+.5)*span-w/2
        rise=span*.198+.83*(k==1)
        for sign in (-1,1):
            rotation=Quaternion((0,0,1),-sign*math.atan2(rise,span*.5))
            roof=math.hypot(rise,span*.5)
            box('Sloped zinc roof',SLATE,(x+sign*span*.25,y+rise*.5,0),(roof+.04,.19,d+.74),rotation=rotation)
            z=sign*(d*.5+.092)
            mesh('Stepped gable',BUFF,
                 [(x-span/2,y,z),(x+span/2,y,z),(x,y+rise,z)],[(0,1,2) if sign==1 else (0,2,1)])
            for end in (-1,1):
                beam('Limestone water table',LIME,(x,y+rise+.065,z),(x+end*span*.5,y+.065,z),.19,.3)
            box('Gable ventilator',D,(x,y+.56,z+.055*sign),(span*.26,.84,.12))
            if detail:
                for j in range(-5,6):
                    z=j*(d*.088)
                    beam('Raised sheet seam',GREY,(x,y+rise+.11,z),(x+sign*span/2,y+.1,z),.068)
    for end in (-1,1):
        box('Barge gutter',S,(end*w/2,y,0),(.34,.3,d+.88))


def wool(detail):
    w,d,h=36,21,5.4
    base(w,d)
    threshold(w,d,h,6,BRICK,detail)
    elevations(w,d,h,3,3.93,(10,6),BRICK,'mill',detail)
    gables(w,d,h+12.08,3,detail)
    box('Hoist doors',D,(0,11.53,10.91),(2.66,11.96,.32))
    for x in (-1.52,1.52):
        box('Rising brick channel',BROWN,(x,12.01,11.18),(.42,13.04,.92))
        beam('Cathead bracket',PIG,(x,16.31,11),(x,18.39,13.1),.18)
    box('Hoist head',SLATE,(0,18.54,11.84),(3.8,.54,3.31))
    beam('Lifting beam',RED,(0,18.09,11.84),(0,18.09,14.04),.24)
    for h in (9.12,13.17,17.12):
        box('Steel loading ledge',PIG,(0,h,11.37),(2.9,.18,.84))


def shop(detail):
    w,d=52,28
    base(w,d)
    threshold(w,d,8.66,5,RED,detail)
    elevations(w,d,8.66,1,4.47,(10,7),CLAD,'shop',detail)
    for i in range(4):
        x=i*13-w/2
        angle=math.atan2(4.35,13)
        box('North-light roof',SLATE,(x+6.5,15.55,0),(13/math.cos(angle),.26,d+.4),rotation=Quaternion((0,0,1),angle))
        box('High light glazing',G,(x+12.85,15.55,0),(.21,4.37,d))
        box('Standing ridge',GREY,(x+12.85,17.73,0),(.46,.26,d+.42))
        for side in (-1,1):
            z=side*d*.5
            mesh('Sawtooth end wall',CLAD,[(x,13.38,z),(x+13,13.38,z),(x+13,17.73,z)],
                 [(0,1,2) if side==1 else (0,2,1)])
            beam('Portal rafter',RED,(x,13.39,z),(x+13,17.77,z),.35,.43)
            beam('Retained chord',PIG,(x+13,13.45,z),(x+13,17.67,z),.26,.31)
        if detail:
            for z in range(-12,13,3):
                beam('Truss mullion',S,(x+12.93,13.48,z),(x+12.93,17.66,z),.14)
    for x in (-24,-20):
        tube('Exhaust stack',GREY,(x,13,-8),(x,25.3,-8),1.04,16)
        tube('Stack top',PIG,(x,24.7,-8),(x,25.4,-8),1.22,16)


def mill(detail):
    w,d=45.6,25
    base(w,d)
    threshold(w,d,5.8,6,LIME,detail)
    elevations(w,d,5.8,4,4.37,(8,5),C,'frame',detail)
    for x in (-17.6,17.6):
        box('Lift core',BRICK,(x,14.81,-12.39),(5.36,29.40,4.21))
        box('Lift crown',C,(x,29.36,-12.4),(5.68,.51,4.61))
        for j in range(6):
            box('Stairwell landing',G,(x,j*4.29+4.43,-14.56),(3.9,1.32,.19))
    for j in range(5):
        z=12.89
        for x in (-22.65,-16.97,17.07,22.65):
            beam('External wind brace',PIG,(x,6+j*3.39,z),(x+(5.55 if x<0 else -5.55),9.34+j*3.39,z),.23)
    box('Rooftop motor room',CLAD,(-5,25.02,-4),(17,3.44,8.5))
    for x in (8.0,13.9):
        tube('Rooftop dust separator',GREY,(x,23,6),(x,27.5,6),2.26,14)
        tube('Ventilator',S,(x,27.2,6),(x,28.11,6),1.75,14)


def tower(detail):
    w,d=32,26
    base(w,d)
    threshold(w,d,5.2,5,C,detail)
    elevations(w,d,5.2,5,3.67,(6,5),BUFF,'mill',False)
    elevations(24,20,23.83,8,3.81,(6,5),LIME,'frame',False)
    elevations(20,16,54.59,2,3.56,(5,4),PIG,'frame',False)
    for side in (-1,1):
        x=side*10.23
        box('Climb shaft',BRICK,(x,34.50,9.86),(3.4,58,3.01))
        box('Pier cap',C,(x,63.67,9.86),(3.78,.41,3.27))
    box('Water storage',SLATE,(.5,63.61,-2.5),(12.14,4.52,6.87))
    tube('Radio mast',GREY,(0,65.8,-2.52),(0,73.5,-2.52),.165,8)


def energy(detail):
    # Process hall and fan stage on a common raft. The elevated boiler
    # flues reach the stack through the exposed service gallery.
    w,d=85,37
    base(w,d)
    threshold(w,d,9.0,8,BRICK,False)
    elevations(w,d,9.0,2,6.01,(14,7),BRICK,'mill',False)
    for x in (-25.8,0,25.8):
        box('Ventilator kerb',CLAD,(x,23,0),(19.6,3.51,35.8))
        box('High glazing',G,(x,25.08,0),(18.39,2.9,34.1))
        box('Overhead vent plate',SLATE,(x,26.8,0),(20,.526,35.8))
    for x,h in [(-31.4,62),(-13.7,65),(4.0,53)]:
        tube('Chimney footing',C,(x,22,4),(x,31,4),4.81,20)
        tube('Welded riser',GREY,(x,30,4),(x,h,4),3.31,20)
        tube('Refractory cap',RED,(x,h-7,4),(x,h+.28,4),3.42,20)
        for y in [33,h-10,h-.26]:
            tube('Maintenance landing',PIG,(x,y,4),(x,y+.66,4),3.95,20)
        tube('Boiler branch',PIG,(x,34,4),(x,34,-11),1.46,12)
        tube('Collector riser',GREY,(x,26,-11),(x,34,-11),1.52,12)
    box('Fuel lift casing',CLAD,(26,33,1),(14,20,16))
    box('Cleaner jacket',PIG,(26,43,1),(15.3,1.26,17.62))
    for x in (22,27,32):
        tube('Cyclone casing',C,(x,32,12),(x,46,12),2.14,12)
        tube('Cyclone feed',S,(x,41,11),(x,41,6),1.22,10)
        for a in (-1,1):
            beam('Cyclone support',PIG,(x+a*1.74,24,12),(x+a*1.74,34,12),.34)
    for y in (37.4,39.5):
        box('Covered transfer',PIG,(1.7,y,10),(66.4,.71,2.26))
    for x in range(-31,33,4):
        beam('Walkway lattice',RED,(x,37.86,11.14),(x+3.86,39.11,11.14),.27)
        if x%8==1:
            beam('Lattice bearing',GREY,(x,25.2,10.8),(x,38,10.8),.42)


def build():
    model.OUT = Path(os.environ.get('MERIDIAN_BAKE_TARGET',Path.cwd()/'assets/terrain/port-campus'))
    model.OUT.mkdir(exist_ok=True,parents=True)
    for name,builder in [('wool',wool),('shop',shop),('mill',mill),('tower',tower),('energy',energy)]:
        for detail in ((False,) if name in ('tower','energy') else (False,True)):
            def prepare(key):
                colour=bake_contact(key)
                if name not in ('tower','energy'):return colour
                # PWR1 has signed 1/1024 m channels. Fit the skyline module
                # into its local range and leave the editable source in metres.
                for obj in bpy.context.scene.objects:
                    for v in obj.data.vertices:v.co/=3
                return lambda p,n,rgb,kind:colour(p*3,n,rgb,kind)
            model.pack(name+('-near' if detail else '-far'),lambda:builder(detail),prepare=prepare)


if __name__=='__main__':
    build()
