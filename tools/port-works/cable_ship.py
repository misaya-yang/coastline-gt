"""Original cable-repair tender moored at Meridian East. Blender, metres/Y-up.

The hull is lofted at the waterline, bilges and deck edges, independent of
the dock floor. Its loaded draft must clear the bed throughout the berth.
"""
from pathlib import Path
import math
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from docks import bake_contact, tube
from inner_harbour import author_model
from model import box, beam, mesh, pack

NAVY=('steel',0x385668)
BOOT=('steel',0x984d37)
OCHRE=('steel',0xdb9441)
CREAM=('steel',0xddd9c2)
LID=('steel',0xb8bfad)
IRON=('steel',0x4c605d)
GLASS=('glass',0x416071)
RAIL=('steel',0xb4bab4)
FENDER=('void',0x293334)
RESCUE=('steel',0xe46423)

# Station, deck half-beam, sheer, rake between deck lip and keel.
LINES=[(-28.7,6.18,0.,.78),(-25.,6.96,0.,.27),(-16.,7.24,0.,.0),(-1.5,7.29,.0,0.),
       (10.,7.14,.25,.0),(16.,6.86,.61,.2),(21.,5.81,1.14,.51),
       (24.,4.39,1.81,.90),(27.,2.37,2.37,1.61),(29.8,.25,2.73,2.83)]


def shell(i, side, course):
    z, radius, sheer, rake = LINES[i]
    breadth, height, weight, cut=[(.55,-2.53,.05,1.0),(.89,-1.60,.24,.87),
                                 (.96,.58,.43,.68),(1.,4.19,1.,0.),(1.,5.21,1.,0.)][course]
    return (side*radius*breadth,height+sheer*weight,z-math.copysign(rake*cut,z))


def guard(a,b,detail):
    def raise_by(pt,d):
        return (pt[0],pt[1]+d,pt[2])
    length=math.dist(a,b)
    for y in ([.49,1.04] if detail else [1.04]):
        beam('Safety rail',RAIL,raise_by(a,y),raise_by(b,y),.053 if detail else .081)
    steps=max(1,math.ceil(length/(2.53 if detail else 5.03)))
    for i in range(steps):
        pt=tuple(x+(u-x)*i/steps for x,u in zip(a,b))
        beam('Stanchion',RAIL,pt,raise_by(pt,1.04),.063)


def hull(detail):
    for s in (-1,1):
        for i in range(len(LINES)-1):
            for j in range(4):
                pts=[shell(i,s,j),shell(i+1,s,j),shell(i+1,s,j+1),shell(i,s,j+1)]
                # Plated sides. The bulwark above the sheer also has an inside.
                order=(3,2,1,0) if s==1 else (0,1,2,3)
                faces=[order,tuple(reversed(order))] if j==3 else [order]
                mesh('Strakes below and above load line',BOOT if j<2 else NAVY,pts,faces)
            beam('Rubbing strake',FENDER,shell(i,s,3),shell(i+1,s,3),.24,.23)
            beam('Bulwark return flange',CREAM,shell(i,s,4),shell(i+1,s,4),.169,.146)
            if detail:
                beam('Waterline boot edge',IRON,shell(i,s,2),shell(i+1,s,2),.083,.097)
        for z in (-22.46,-12.21,-.05,7.12,11.57,16.09):
            r=7.12 if z<13 else 6.87
            bay=4.46 if z<13 else 4.9
            tube('Deck scupper',FENDER,(s*(r-.2),bay,z),(s*(r+.25),bay,z),.196,12 if detail else 6)
        for z in (-19.2,-4.8,8.96):
            tube('Suspended fender',FENDER,(s*7.33,1.14,z),(s*7.49,3.89,z),.48,12 if detail else 7)
            beam('Fender pendant',IRON,(s*7.49,3.89,z),(s*7.12,5.27,z-.45),.134)
    for i in range(len(LINES)-1):
        deck=[shell(i,-1,3),shell(i+1,-1,3),shell(i+1,1,3),shell(i,1,3)]
        mesh('Weather deck',IRON,deck,[(0,1,2,3)])
        floor=[shell(i,-1,0),shell(i,1,0),shell(i+1,1,0),shell(i+1,-1,0)]
        mesh('Double bottom',BOOT,floor,[(0,1,2,3)])
    for i in (0,len(LINES)-1):
        for j in range(4):
            panel=[shell(i,-1,j),shell(i,1,j),shell(i,1,j+1),shell(i,-1,j+1)]
            mesh('Stem and transom',BOOT if j<2 else NAVY,panel,[(0,1,2,3) if i else (3,2,1,0)])


def wheelhouse(detail):
    # Four enclosed decks with separate outer walks; the bridge windscreen
    # slopes out over the forecastle. Corner facets face the wing controls.
    levels=[(4.13,7.36,5.92,-6.01,12.17),(7.36,10.42,5.05,-4.42,11.47),
            (10.42,13.46,4.66,-3.07,10.57)]
    for i,(a,b,r,u,v) in enumerate(levels):
        c,z=(a+b)*.5,(u+v)*.5
        box('Accommodation deck',CREAM,(0,c,z),(r*2,b-a,v-u),.096)
        box('Deck with projecting coaming',LID,(0,b,z),(r*2+1.86,.26,v-u+1.31),.059)
        for s in (-1,1):
            for j in range(5-i):
                p=v-1.58-j*2.60
                box('Inset wheelhouse light',GLASS,(s*r,c+.33,p),(.122,1.28,1.39),.058)
            for dx in (1.05,3.43):
                box('Forward facing deadlight',GLASS,(s*dx,c+.34,v),(1.33,1.26,.133),.050)
            box('Side access door',IRON,(s*r,c-.21,u+1.32),(.13,2.27,1.11),.03)
            if i<2:
                guard((s*(r+.84),b+.07,v+.53),(s*(r+.84),b+.07,u-.58),detail)
            for dz in (u+.43,v-.76):
                beam('Deck overhang brackets',IRON,(s*r,b-.91,dz),(s*(r+.84),b-.13,dz),.16,.11)
        if i<2:
            guard((-r-.85,b+.12,v+.59),(r+.85,b+.12,v+.59),detail)
    box('Bridge wing bearing plate',LID,(0,13.49,5.86),(14.95,.39,8.74),.078)
    points=[(-6.97,1.91),(-6.97,7.20),(-4.81,10.11),(4.81,10.11),(6.97,7.20),(6.97,1.91)]
    for j,(x,z) in enumerate(points):
        X,Z=points[(j+1)%len(points)]
        def pt(t,h):
            scale=1+.049*max(0.,h-14.43)
            return ((x+(X-x)*t)*scale,h,5.86+(z+(Z-z)*t-5.86)*scale)
        for a,b,tint in [(13.57,14.56,CREAM),(14.56,16.23,GLASS),(16.23,16.66,CREAM)]:
            mesh('Swept wheelhouse outer face',tint,[pt(0,a),pt(1,a),pt(1,b),pt(0,b)],[(0,1,2,3),(3,2,1,0)])
        steps=max(1,round(math.hypot(X-x,Z-z)/(1.52 if detail else 2.14)))
        for i in range(steps):
            beam('Bridge windscreen stile',CREAM,pt(i/steps,14.47),pt(i/steps,16.34),.117)
        beam('Wheelhouse lid fascia',LID,pt(0,16.69),pt(1,16.69),.20,.34)
    mesh('Wheelhouse lid',CREAM,[(x*1.11,16.68,5.86+(z-5.86)*1.11) for x,z in points],[tuple(range(6))])
    for s in (-1,1):
        x=s*4.25
        box('Vent trunk',NAVY,(x,11.72,-4.88),(1.65,8.75,2.71),.11)
        box('Funnel top band',OCHRE,(x,15.92,-4.88),(1.71,1.04,2.78),.08)
        for dz in (-5.42,-4.39):
            tube('Diesel uptake',FENDER,(x,16.19,dz),(x,17.65,dz-.39),.47,12 if detail else 8)
        tube('Enclosed rescue float',RESCUE,(s*5.67,11.46,-1.94),(s*5.67,11.46,1.67),.82,14 if detail else 8)
        for dz in (-1.67,1.24):
            beam('Float cradle',LID,(s*5.17,10.54,dz),(s*6.21,11.33,dz),.206)
        beam('Signal mast stay',IRON,(s*1.88,16.69,5.16),(0,21.87,5.16),.19)
        tube('Radome',CREAM,(s*4.14,16.68,5.32),(s*4.14,18.09,5.32),.60,12 if detail else 8)
    tube('Radar mast',LID,(0,16.59,5.16),(0,24.68,5.16),.21,9)
    for h,w in ((19.67,8.39),(21.81,5.67),(23.07,2.92)):
        box('Radar and signal yard',LID,(0,h,5.16),(w,.24,.42))
        beam('Antenna',IRON,(-w*.44,h,5.16),(-w*.44,h+1.41,5.16),.078)


def tender(detail):
    hull(detail)
    wheelhouse(detail)
    for s in (-1,1):
        for z in (-26.14,-20.5):
            beam('Stern cable handling A-frame',OCHRE,(s*5.68,4.14,z),(s*4.9,13.13,-26.53),.64,.77)
        tube('Drum foundation',IRON,(s*3.62,4.14,-10.11),(s*3.62,7.4,-10.11),.51,8)
        tube('Drum cheek',OCHRE,(s*3.93,7.42,-10.11),(s*4.31,7.42,-10.11),3.18,20 if detail else 12)
    box('Stern roller beam',OCHRE,(0,13.1,-26.53),(10.64,.83,.99),.047)
    tube('Subsea cable drum',FENDER,(-4.13,7.42,-10.11),(4.14,7.42,-10.11),2.61,24 if detail else 12)
    guard((-5.2,13.68,-26.55),(5.2,13.68,-26.55),detail)
    tube('Foremast',LID,(0,6.27,24.11),(0,12.18,24.11),.14,9)
    beam('Fore stay',IRON,(0,11.92,24.11),(0,7.59,28.71),.082)


if __name__=='__main__':
    for detail in (False, True):
        suffix='near' if detail else 'far'
        pack('slip-tender-'+suffix,lambda:author_model(tender,detail),prepare=bake_contact)
