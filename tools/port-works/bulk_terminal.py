"""Original bulk handling plant, terminal bridges and self-trimming lighters.
Run from the project root with Blender. MERIDIAN_BLEND_DIR retains editable
metric sources. Local +X faces the ship, +Y is up and +Z follows the quay.
"""
from pathlib import Path
import sys
from math import pi, sin, cos
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from model import mesh,box,beam,pack,C,G,D
from docks import tube,bake_contact

iron=('steel',0x485353)
paint=('steel',0xc27048)
marine=('steel',0x486a73)
zinc=('steel',0xaeb0a3)
cream=('sheet',0xb0afa2)
roof=('sheet',0x667a7d)
rust=('steel',0x804e40)
signal=('steel',0xd9a54d)
skin=('steel',0x435254)
tires=('void',0x303333)
bright=('glass',0x99abac)
cargo=('concrete',0x927e67)
sides=(-1,1)

def guard(a,b,detail,tone=signal):
    if not detail:
        return
    x,y,z=a
    dx,dy,dz=[v-u for u,v in zip(a,b)]
    n=max(1,round((dx**2+dz**2)**.5/2.5))
    for k in range(n+1):
        t=k/n
        box('Toe plate stanchion',tone,(x+t*dx,y+.52+t*dy,z+t*dz),(.062,1.04,.062))
    for off in (.49,1.04):
        beam('Continuous rail',tone,(x,y+off,z),(x+dx,y+dy+off,z+dz),.051)

def truss(a,b,y,h,width,count,tone,detail,z=0):
    for sign in sides:
        w=z+sign*width*.5
        box('Welded lower box chord',tone,((a+b)*.5,y,w),(b-a,.32,.27))
        box('Top chord',tone,((a+b)*.5,y+h,w),(b-a,.235,.25))
        for i in range(count):
            u=a+(b-a)*i/count
            v=a+(b-a)*(i+1)/count
            beam('Alternating compression web',tone,(u,y+h*(i%2),w),(v,y+h*(1-i%2),w),.157)
            if detail:
                box('Vertical stiffener',tone,(u,y+.5*h,w),(.11,h,.075))
                box('Bolted gusset',tone,(u,y+.07,w),(.42,.45,.29))
    for i in range(count+1):
        x=a+(b-a)*i/count
        box('Floor crossmember',iron,(x,y+.035,z),(.19,.22,width))
    box('Service deck',iron,((a+b)*.5,y+.21,z),(b-a,.116,width-.14))

def cab(x,y,z,w,d,h,f,detail):
    box('Insulated lower skirt',f,(x,y+.33,z),(w,.66,d),.058 if detail else 0)
    box('Recessed wraparound glazing',G,(x,y+h*.5+.21,z),(w-.12,h-.76,d-.12))
    box('Glare hood',cream,(x,y+h,z),(w+.49,.24,d+.34),.07 if detail else 0)
    for sign in sides:
        for k in range(3 if detail else 2):
            dx=(k/(2 if detail else 1)-.5)*(w-.13)
            box('Window upright',iron,(x+dx,y+h*.59,z+sign*(d-.08)*.5),(.115,h-.64,.112))

def bogies(x,z,detail):
    for sign in sides:
        q=z+sign*1.03
        tube('Rail wheel',tires,(x-.22,.65,q),(x+.22,.65,q),.48,12 if detail else 8)
        if detail:
            tube('Wheel cover',zinc,(x-.27,.65,q),(x+.27,.65,q),.27,10)
    box('Equalizer beam',paint,(x,1.14,z),(.99,.76,3.53),.075 if detail else 0)
    box('End truck bearing',iron,(x,1.67,z),(1.23,.43,1.85))

def shiploader(detail):
    # Rail-mounted luffing machine. Material enters the counter-jib from
    # the quay conveyor and discharges through a telescoping dust sleeve.
    for side in sides:
        x=side*5.9
        box('Pile cap',C,(x,-.65,0),(1.63,1.29,14.4))
        box('Machined travel rail',iron,(x,.083,0),(.19,.177,14.25))
        for j in sides:
            z=j*4.55
            bogies(x,z,detail)
            beam('Raked portal leg',marine,(x,1.84,z),(side*3.68,10.71,j*3.19),1.04,1.16,.055 if detail else 0)
            beam('Portal lateral stiffener',marine,(x,2.51,z),(side*3.68,10.61,-j*3.19),.285)
            beam('Inboard knee',marine,(x,5.41,z),(.5*side,10.4,j*3.19),.51)
        box('Long sill',marine,(x,2.24,0),(1.18,.78,11.16))
    box('Portal deck',marine,(0,10.86,0),(10.5,1.36,9.57),.095 if detail else 0)
    tube('Slewing ring',iron,(0,11.53,0),(0,12.41,0),3.48,28 if detail else 12)
    box('Slewing machinery platform',paint,(-1.78,12.83,0),(17.4,1.16,8.79),.065 if detail else 0)
    box('Ballast cassette',C,(-8.68,14.58,0),(3.42,2.43,7.8))
    box('Winch house',cream,(-5.62,16.83,0),(8.76,3.33,6.41),.11 if detail else 0)
    box('Ventilated winchhouse roof',roof,(-5.62,18.62,0),(9.11,.33,6.75))
    for side in sides:
        z=side*2.77
        beam('A-frame compression leg',paint,(-.34,13.2,z),(1.2,26.55,z),.78,.94)
        beam('Backstay',paint,(-8.9,14.1,z),(1.2,26.55,z),.49)
        beam('Pendant cable',iron,(1.2,26.55,z),(26,19.69,side*1.77),.092)
        beam('Inboard pendant',iron,(1.2,26.55,z),(13.9,17.82,side*1.77),.072)
        tube('Sheave',signal,(1.2,26.55,z-.26),(1.2,26.55,z+.26),.77,14)
        guard((-10.4,13.45,side*4.31),(6.8,13.45,side*4.31),detail)
        if detail:
            for k in range(5):
                box('Machinery louvre',iron,(-7.33+.86*k,16.72,side*3.21),(.62,1.48,.11))
    for y in (21.4,26.55):
        box('A-frame saddle',paint,((y-21.4)*.12+.49,y,0),(.72,.59,6.61))
    for s in sides:
        beam('Portal wind brace',paint,(-.16,18.68,s*2.78),(1.2,26.55,-s*2.78),.23)
    cab(4.52,10.71,3.27,3.76,2.94,2.71,paint,detail)
    # Offset bottom truss and rising upper chord, both ends reach the head.
    height=lambda x:14.6+.151*(x-2.1)
    for s in sides:
        z=s*1.77
        for level in (0,1.62):
            beam('Luffing boom cap',paint,(1,height(1)+level,z),(29.3,height(29.3)+level,z),.34,.43)
        for j in range(12):
            a=1+j*2.36;b=a+2.36
            beam('Jib lattice web',paint,(a,height(a)+1.62*(j%2),z),(b,height(b)+1.62*(1-j%2),z),.156)
        guard((2,height(2)+1.76,z),(28.8,height(28.8)+1.76,z),detail,zinc)
    beam('Enclosed belt',roof,(1,height(1)+.9,0),(29.24,height(29.24)+.9,0),2.42,.85)
    box('Head chute',cream,(28.14,18.76,0),(2.51,3.48,4.38),.081 if detail else 0)
    for j in range(3):
        tube('Telescoping drop tube',roof if j==1 else zinc,(28.16,17.6-j*3.7,0),(28.16,13.83-j*3.7,0),1.13-.12*j,16 if detail else 8)
        tube('Hose clamp',iron,(28.16,14.12-j*3.7,0),(28.16,13.81-j*3.7,0),1.21-.12*j,12)
    if detail:
        for j in range(3):
            h=2.45+j*2.71
            box('Access landing',zinc,(-5.61,h,5.49),(2.84,.14,2.05))
            for s in sides:
                beam('Stair stringer',iron,(-5.61+s*1.17,h,5.55),(-5.61-s*1.17,h+2.71,5.55),.128)
            for i in range(10):
                box('Stair tread',zinc,(-5.61+(-1)**j*(i-4.5)*.24,h+.13+i*.271,5.53),(.31,.094,1.1))

def gallery(detail,pipes=False):
    # A full-width span is free of columns within 13.9 m of road centre.
    # Transfer tower legs and abutments bear on the actual apron.
    f=marine if pipes else iron
    for s in sides:
        x=s*17.24
        for t in sides:
            for edge in sides:
                toe=x+t*2.05
                z=edge*2.37
                box('Foundation caisson',C,(toe,-1.95,z),(1.42,5.5,1.39))
                box('Grouted sole plate',iron,(toe,.91,z),(.97,.23,.99))
                box('Rolled stanchion',f,(toe,6.55,z),(.57,11.14,.62),.035 if detail else 0)
            for n in range(3):
                beam('Side cross bracing',f,(x+t*2.04,1.06+3.42*n,-2.36),(x+t*2.04,4.48+3.42*n,2.36),.184)
                beam('Side cross bracing',f,(x+t*2.04,4.48+3.42*n,-2.36),(x+t*2.04,1.06+3.42*n,2.36),.184)
        for t in sides:
            beam('Portal haunch',f,(x-s*2.04,6.70,t*2.36),(s*10.1,10.26,t*2.36),.44)
            box('Transfer crosshead',f,(x,10.12,t*2.36),(5.23,.75,.71))
        box('Landing slab',f,(x,10.48,0),(6.48,.43,6.42))
        for z in sides:
            guard((x-3.2,10.69,z*3.15),(x+3.2,10.69,z*3.15),detail)
        if detail:
            for u in sides:
                box('Maintenance ladder',zinc,(x+u*.36,5.43,-2.85),(.08,10.59,.11))
            for j in range(28):
                box('Ladder rung',zinc,(x,.54+.363*j,-2.87),(.74,.057,.061))
        if pipes:
            for i in range(3):
                z=(i-1)*1.35
                tube('Expansion downcomer',zinc if i!=1 else rust,(x,11.64,z),(x,.32,z),.48 if i!=1 else .51,12)
                for y in (1.15,5.67,10.92):
                    tube('Bolted flange',iron,(x,y,z),(x,y+.18,z),.58,12)
            box('Manifold foundation',C,(x,-2.04,0),(3.31,5.0,4.37))
            box('Valve canopy',roof,(x,13.06,0),(5.41,.34,5.57))
        else:
            box('Bucket elevator headhouse',cream,(x,13.33,0),(5.32,5.37,5.58),.084 if detail else 0)
            box('Deep roof fascia',marine,(x,16.16,0),(5.74,.31,6.16))
            for edge in sides:
                box('Sash band',G,(x,14.27,edge*2.81),(4.42,1.08,.09))
                for j in range(6):
                    box('Upper glazing rail',f,(x-2.23+j*.9,14.28,edge*2.88),(.073,1.23,.077))
            # Hopper, dust collection and the inclined return chute.
            box('Belt takeup casing',roof,(x,5.42,0),(2.31,10.48,2.1))
            tube('Dust return',zinc,(x+s*1.32,1.3,0),(x+s*1.32,12,0),.4,12)
            beam('Covered screw feeder',marine,(x+s*1.11,9.21,0),(x+s*6.05,2.03,0),1.71,1.34)
            box('Feeder hopper',rust,(x+s*5.87,1.56,0),(3.21,1.51,2.61))
            box('Receiver plinth',C,(x+s*5.87,-1.77,0),(3.56,5.3,2.92))
            if s==1:
                cab(x,16.31,.21,3.68,3.73,2.69,marine,detail)
    truss(-15.24,15.24,10.13,2.84 if not pipes else 2.09,4.65,12,f,detail)
    if pipes:
        for i in range(3):
            z=(i-1)*1.35
            tube('Insulated pipe run',zinc if i!=1 else rust,(-17.4,11.64,z),(17.4,11.64,z),.48 if i!=1 else .51,14 if detail else 8)
            for j in range(-5,6):
                x=j*3.12
                tube('Weld collar',iron,(x-.081,11.64,z),(x+.081,11.64,z),.535 if i!=1 else .56,10)
                box('Fixed pipe saddle',zinc,(x,10.78,z),(.24,.62,.35))
        for t in sides:guard((-15,12.33,t*2.31),(15,12.33,t*2.31),detail)
    else:
        box('Weather-tight covered grain conveyor',cream,(0,11.87,0),(30,2.18,2.49))
        box('Inspection strip',G,(0,12.09,-1.26),(29.4,.71,.09))
        for j in range(-12,13):
            box('Panel folded lap',marine,(1.19*j,11.87,-1.29),(.095,2.24,.12))
        box('Overhanging maintenance canopy',roof,(0,13.09,0),(30.51,.19,5.19))
        for t in sides:guard((-15,10.43,t*2.09),(15,10.43,t*2.09),detail)

def lighter(detail):
    # A loaded hold, tapered bow, mooring bollards and wheelhouse above
    # the aft ballast tank. The origin is the working waterline.
    plans=[(-25.84,2.2),(-23.1,4.42),(-19.71,5.14),(16.5,5.14),(21.5,4.58),(25.1,2.94),(26.77,1.1)]
    for i,((z,w),(u,b)) in enumerate(zip(plans,plans[1:])):
        sheer=.46*max(0,i-3)
        for s in sides:
            mesh('Raked side plating',skin,[(s*w,-1.28,z),(s*w,1.74+sheer,z),(s*b,1.74+.46*max(0,i-2),u),(s*b,-1.28,u)],[(0,1,2,3)] if s==1 else [(3,2,1,0)])
            beam('Rubbing strake',iron,(s*w,1.31,z),(s*b,1.31,u),.23)
            beam('Antifouling waterline',rust,(s*w,.12,z),(s*b,.12,u),.34)
        mesh('Deck',oxide,[(-w,1.74+sheer,z),(-b,1.74+.46*max(0,i-2),u),(b,1.74+.46*max(0,i-2),u),(w,1.74+sheer,z)],[(0,1,2,3)])
    for z,w in (plans[0],plans[-1]):
        box('Transom shell',skin,(0,.4,z),(w*2,3.52,.15))
    for s in sides:
        box('Hatch coaming',rust,(s*4.16,2.22,-.2),(.3,1.15,32.4))
        for j in range(12):
            z=j*2.8-15.76
            box('Stiffening knee',paint,(s*4.33,2.16,z),(.19,1.18,.2))
        guard((s*4.88,1.84,-18),(s*4.88,1.84,16),detail,zinc)
    for i in range(4):
        z=-12.19+i*8.05
        box('Hatch end',rust,(0,2.31,z-4.02),(8.57,1.23,.29))
        pts=[(-4,2.54,z-3.92),(-4,2.54,z+3.92),(4,2.54,z+3.92),(4,2.54,z-3.92),(-.6,4.3+.51*sin(1.7*i),z-.51)]
        mesh('Aggregate heap',cargo,pts,[(j,(j+1)%4,4) for j in range(4)])
    box('Fore coaming',rust,(0,2.31,15.97),(8.57,1.23,.29))
    box('Engine space',cream,(0,2.91,-19.04),(6.74,2.55,4.81))
    cab(0,4.19,-18.1,5.8,3.91,2.51,cream,detail)
    for s in sides:
        tube('Funnel',iron,(s*2.61,3.19,-21.15),(s*2.61,6.37,-21.15),.37,12)
        tube('Funnel top',paint,(s*2.61,5.34,-21.15),(s*2.61,5.91,-21.15),.39)
    tube('Foremast',zinc,(0,2.18,21.4),(0,8.1,21.4),.099,8)

oxide=('steel',0x975b41)
if __name__=='__main__':
    for tag,builder in [('loader',shiploader),('gallery',gallery),('pipes',lambda detail:gallery(detail,True)),('lighter',lighter)]:
        for detail in (False,True):
            pack(f'freight-{tag}-{"near" if detail else "far"}',lambda:builder(detail),prepare=bake_contact)
