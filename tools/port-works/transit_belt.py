"""Editable Blender construction of Port Meridian's freight transfer halls."""
import math
from pathlib import Path
import sys

from mathutils import Quaternion

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from docks import bake_contact, tube
from inner_harbour import author_model, foundation, gable
from model import C, D, G, beam, box, facade, mesh, pack

BRICK = ("brick", 0xb27d62)
PALE = ("concrete", 0xb3b1a1)
OXIDE = ("steel", 0x996d54)
STEEL = ("steel", 0x697770)
METAL = ("sheet", 0x8c9586)
DARK_ROOF = ("sheet", 0x5f6f69)
GREEN = ("sheet", 0x6f8579)
ZINC = ("steel", 0xa3a294)


def rolled_section(label, a, b, width, height, finish=STEEL):
    for up in (-1, 1):
        offset = up * (height * .5 - .044)
        beam(label + " flange", finish, (a[0], a[1]+offset, a[2]),
             (b[0], b[1]+offset, b[2]), width, .088)
    beam(label + " web", finish, a, b, .10, height-.14)


def coastal_mill(detail):
    """An original riveted mill, rail receiving slots and a later service wing."""
    foundation(52.7, 37.6, .39)
    w, z, eave = 25.88, 17.81, 10.92
    bays = ((-18.3, 7.07), (-6.18, 9.89), (7.68, 9.18), (19.95, 5.56))
    openings = [(x,.45,6.76,width,"open",0) for x,width in bays]
    openings.extend((x,7.70,9.81,6.24,"window",0) for x in (-19.1,-6.78,6.13,19.12))
    facade("z",1,z,w,eave,openings,BRICK,.44)
    facade("z",-1,z,w,eave,[(x,3.1,8.62,5.6,"window",0) for x in (-19,-7,7,19)], BRICK,.44)
    for side in (-1, 1):
        facade("x",side,w,z,eave,
            [(b,3.23,8.58,5.52,"window",0) for b in (-12.6,-4.3,4.20,12.45)],BRICK,.44)
        for x in (-25.11,-12.39,0.18,12.6,25.1):
            box("Masonry engaged pier", BRICK, (x,5.54,side*(z+.05)), (.73,10.18,.78), .044)
    for x,width in bays:
        box("Dock bumper and raised refractory sill", PALE, (x,.554,z+.23),(width,.31,.85),.033)
        box("Fire-rated inner bay partition", D,(x,3.24,z-5.3),(width-.18,5.70,.31),.018)
        for px in (x-width*.5, x+width*.5):
            box("Galvanized door channel", ZINC,(px,3.48,z+.25),(.23,6.39,.28),.018)
    for i in range(4):
        x0=-26.34+i*13.21
        x1=x0+13.21
        rise=3.28
        drop = .24 if i == 1 else 0
        rot=Quaternion((0,0,1), math.atan2(rise,x1-x0))
        roof_y=eave+rise*.5+drop
        box("Northlight sloping roof deck", DARK_ROOF, ((x0+x1)*.5,roof_y,0),
            (math.hypot(x1-x0,rise)+.2,.23,36.4),.057,rot)
        box("Northlight rough brick sill", PALE,(x1, eave+drop+.21, 0),(.45,.42,36.5),.039)
        box("Northlight continuous glazing", G,(x1,eave+drop+1.69,0),(.14,2.72,36.13),.029)
        box("Northlight rolled upper coping", ZINC,(x1,eave+drop+3.15,0),(.36,.37,36.56),.036)
        if detail:
            for span in range(13):
                zz=-17.36+span*2.89
                beam("Northlight vertical mullion",STEEL,(x1+.13,eave+drop+.41,zz),
                     (x1+.13,eave+drop+3.05,zz),.094,.096)
                beam("Standing roof seam",METAL,(x0,eave+drop+.15,zz),
                     (x1,eave+drop+rise+.15,zz),.055,.066)
        for side in (-1,1):
            pts=[(x0,eave,side*z),(x1,eave+rise+drop,side*z),(x1,eave,side*z)]
            mesh("Raking northlight gable wall",BRICK,pts,[(2,1,0) if side==1 else (0,1,2)])
    for x, end in ((-12.6,11.7),(11.7,24.2)):
        for q in (x,end):
            rolled_section("Runway beam", (q,7.35,-16.7),(q,7.35,17.46),.38,.60)
        rolled_section("Travelling bridge crane", (x,7.74,11.8),(end,7.74,11.8),.47,.63,OXIDE)
    posts=(-24.4,-12.36,.12,13.1,24.06)
    for x in posts:
        box("Canopy ground bearing",PALE,(x,.36,22.87),(.99,.71,.99),.05)
        beam("Canopy steel column",STEEL,(x,.60,22.87),(x,7.2,22.87),.275,.33,.037)
        beam("Welded canopy knee",OXIDE,(x,5.91,22.87),(x,7.30,20.40),.16,.25)
    rolled_section("Continuous canopy head beam",(-25.8,7.25,22.75),(24.9,7.25,22.75),.37,.55)
    box("Later weather canopy",METAL,(-.46,7.56,20.73),(51.4,.24,6.06),.043,
        Quaternion((1,0,0),.064))


def freight_exchange(detail):
    """Clear-span rail freight hall with cast bents and open side platforms."""
    foundation(47.3,35.8,.26)
    width, depth, roof_support = 22.8, 16.9, 8.68
    facade("z",-1,depth,width,roof_support,
        [(x,4.76,7.72,4.71,"window",0) for x in (-17,-8.55,0,8.55,17.15)],GREEN,.34)
    facade("x",-1,width,depth,roof_support,
        [(z,4.79,7.66,5.1,"window",0) for z in (-10.3,0,10.6)],GREEN,.34)
    facade("x",1,width,depth,roof_support,
        [(-9.4,5.28,7.68,5.83,"window",0),(5.87,.28,6.17,10.93,"open",0)],METAL,.32)
    for x in (-22.6,-11.30,.11,11.51,22.59):
        for z in (-15.7,10.7,19.8):
            box("Cast driven-pile cap",PALE,(x,.38,z),(1.34,.78,1.82),.057)
            beam("Reinforced taper column",PALE,(x,.74,z),(x,roof_support,z),.57,.76,.053)
            if z>0:
                beam("Bolted haunch",STEEL,(x,roof_support-2.11,z),
                     (x+(-2.0 if x>0 else 2.0),roof_support-.47,z),.20,.28)
    for z in (10.7,19.8):
        rolled_section("Longitudinal plate girder",(-23.1,8.19,z),(23.1,8.19,z),.37,.71,OXIDE)
    gable(46.2,28.2,8.78,2.36,z=-3.13,detail=detail,tint=GREEN)
    box("Low later extension roof",METAL,(0,8.67,15.73),(46.7,.29,11.49),.036,
        Quaternion((1,0,0),.054))
    for x in (-16.7,-5.26,6.03,16.93):
        box("Raised loading platform",PALE,(x,.67,11.8),(8.68,.70,14.2),.065)
        box("Cast platform retaining stem",C,(x,.53,18.9),(8.66,.95,.41),.027)
        box("Rail station cargo stop",D,(x,2.66,-2.74),(7.52,4.84,.24),.035)
    rolled_section("Bridge trolley girders",(-21.72,7.02,4.5),(21.68,7.02,4.5),.37,.68)
    if detail:
        for i in range(20):
            x=-22.05+i*2.28
            beam("Loading extension standing seam",ZINC,(x,8.53,21.10),(x,9.12,9.92),.057,.071)


def scale_pile(x, width, height, detail):
    """A skid-turning apron at the toe and slump lobes bounded by the bin.

    Use one indexed surface with an embedded foot. The old polygon rings had
    an open base suspended as much as half a metre above the slab.
    """
    rings, count = (13,52) if detail else (7,26)
    points,faces=[],[]
    for ring in range(rings):
        r = 1.-ring/rings
        for j in range(count):
            a=math.tau*j/count
            flank=math.sin(3*a+x)*.071+math.sin(5.0*a+2.34*x)*.038
            slide=math.cos(8.0*a+x*.87+r*2.04)*.027
            factor=(1.+flank+slide)*r
            u=.41*width*factor*math.cos(a)
            side=min(width*.452,max(-width*.451,u-.58*(1-r)))
            run=math.sin(a)
            z=-1.68-(1.-r)*.86+(5.32 if run>0 else 3.19)*run*factor
            rough=math.sin(j*2.46+ring*.97+x)*math.cos(j*.31+ring*5.13)
            lift=height*(1.-r**1.31)+r*.27
            y=.18 if not ring else lift+(rough*.127+slide*2)*min(1.,r*2)
            points.append((x+side,y,z))
    points.append((x-.58,height,-2.54))
    for band in range(rings):
        for j in range(count):
            a=j+band*count
            b=(j+1)%count+band*count
            faces.extend([(a,a+count,b+count),(a,b+count,b)] if band<rings-1 else [(a,len(points)-1,b)])
    obj=mesh("Mill returns on the concrete plate",("concrete",0x806959 if x<0 else 0x65574d),points,faces)
    for poly in obj.data.polygons:
        poly.use_smooth=True


def screen_house(detail):
    """Baghouse, shared inlet plenum and round separator over the uphill bins."""
    rust=("steel",0xa67552)
    stone=("concrete",0xc0b6a6)
    for x in (-9.6,-5.18):
        for z in (-5.51,-.61):
            box("Baghouse foundation on cross wall",C,(x,.52,z),(.96,.71,.89),.044)
            beam("Column supporting the extraction plant",STEEL,(x,.77,z),(x,11.17,z),.36,.38)
        rolled_section("Inlet plenum girder",(x,10.41,-6.16),(x,10.41,.55),.51,.81,rust)
    for z in (-5.51,-.61):
        for y in (4.4,7.47,10.38):
            beam("Duct support lattice",STEEL,(-9.6,y,z),(-5.18,y,z),.22,.21)
            beam("Duct support lattice",rust,(-9.6,y-3,z),(-5.18,y,z),.164,.159)
    for x,rise in ((-7.41,18.72),(-2.39,16.36),(2.4,16.36)):
        top=rise+.24
        if x>-6:
            for dx in (-1.79,1.79):
                for z in (-5.16,-.47):
                    beam("Filter housing stake",STEEL,(x+dx,.31,z),(x+dx,11.28,z),.27,.31)
            rolled_section("Transom above the belt",(x-2.21,10.46,-.47),(x+2.21,10.46,-.47),.33,.51,rust)
        box("Powder discharge plenum",GREEN,(x,10.97,-2.94),(4.47,1.04,5.88),.044)
        tube("Mill cyclone separator",stone,(x,11.46,-2.94),(x,rise,-2.94),2.17,24 if detail else 14)
        for h in (11.68,14.35,rise-.34):
            tube("Rolled reinforcing ring",ZINC,(x,h,-2.94),(x,h+.144,-2.94),2.24,24 if detail else 14)
        tube("Separator cap",STEEL,(x,rise,-2.94),(x,top,-2.94),2.31,24 if detail else 14)
        tube("Separator vent",rust,(x,top,-2.94),(x,20.38,-2.94),.62,14)
        box("Service walk",STEEL,(x,11.57,.11),(4.97,.39,1.91))
    tube("Dust extraction main",ZINC,(-8.1,20.27,-2.94),(9.72,20.27,-2.94),.82,16 if detail else 9)
    tube("Screen suction leg",ZINC,(9.26,9.37,-2.94),(9.26,20.28,-2.94),.79,16 if detail else 9)
    tube("Exhaust riser",rust,(-7.42,20.28,-2.94),(-7.42,25.41,-2.94),.68,16)
    for h in (22.1,24.8,25.36):
        tube("Vent terminal ring",STEEL,(-7.42,h,-2.94),(-7.42,h+.19,-2.94),.78,16)
    for x in (-6.48,-2.94,.16,5.44,9.02):
        tube("Clamped main joint",STEEL,(x,20.27,-2.94),(x+.21,20.27,-2.94),.89,16)
    for y in (11.29,12.8):
        beam("Access walk rail",STEEL,(-9.86,y,1.09),(4.89,y,1.09),.092)
    for i in range(10):
        x=-9.71+i*1.61
        beam("Safety rail stanchion",ZINC,(x,11.63,1.09),(x,12.82,1.09),.076)
    for dx in (-.43,.43):
        beam("Rung carriage",STEEL,(-5.11+dx,.34,1.27),(-5.11+dx,12.83,1.27),.118)
    for i in range(32 if detail else 17):
        h=.62+i*(.38 if detail else .73)
        beam("Service ladder rung",ZINC,(-5.54,h,1.27),(-4.68,h,1.27),.075)


def scale_recovery(detail):
    """Open steel scale recovery with a grade-separated return conveyor."""
    foundation(27.4, 13.8, .31)
    screen_house(detail)
    for x in (-12.62, -5.28, 2.84, 11.95):
        box("Cast retaining rib", PALE, (x,1.08,-.82),(.61,1.91,9.71),.063)
    box("Reinforced bin rear wall", C,(-.35,1.26,-5.65),(25.03,2.13,.58),.058)
    for x, width, h in ((-9.05,6.48,2.39),(-1.33,7.42,3.07),(7.67,8.09,2.02)):
        scale_pile(x,width,h,detail)
        for edge in (-1,1):
            beam("Fork pocket wearing edge", OXIDE,(x+edge*width*.40,.37,1.6),
                 (x+edge*width*.40,.38,5.23),.11,.065)
    for x, y in ((-12.62,4.06),(-5.28,5.88),(2.84,7.84),(11.96,10.1)):
        for z in (-5.0,-1.3):
            box("Cast column base", PALE, (x,.32,z),(.82,.66,.98),.047)
            beam("Incline trestle column", STEEL,(x,.58,z),(x,y,z),.30,.38,.023)
        beam("Open crosshead",OXIDE,(x,y,-5.15),(x,y,-1.18),.26,.47)
        beam("Transverse cross-brace",STEEL,(x,y*.54,-5.0),(x,y-.55,-1.30),.086,.128)
    angle=math.atan2(6.24,25.62)
    box("Covered inclined belt",METAL,(-.20,7.64,-3.16),(26.76,1.63,2.73),.053,
        Quaternion((0,0,1),angle))
    for z in (-4.77,-1.57):
        rolled_section("Belt gallery side girder",(-13.33,4.07,z),(12.7,10.30,z),.24,.43,OXIDE)
    # Gravity chute below the screen. Transition from a wide inlet to a
    # short rectangular throat over the transfer lane.
    for material, lower, upper in ((GREEN,(.77,6.20,.85),(1.92,8.82,2.33)),
                                   (OXIDE,(.66,4.54,.73),(.77,6.22,.85))):
        a,y,b=lower
        c,z,d=upper
        points=[(11.93+x,h,-2.34+w) for x,h,w in
            ((-a,y,-b),(-a,y,b),(a,y,b),(a,y,-b),(-c,z,-d),(-c,z,d),(c,z,d),(c,z,-d))]
        mesh("Tapered gravity hopper outlet",material,points,
            [(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],.033)
    box("Screen house top frame",GREEN,(11.93,9.76,-2.34),(3.84,2.0,4.63),.070)
    box("Hopper high roof and exhaust lip", DARK_ROOF,(11.93,11.16,-2.34),(4.18,.31,5.73),.059)
    box("Screening station louvre throat",G,(11.93,9.87,.004),(2.23,.79,.10),.013)
    for x in (10.22,13.41):
        for z in (-4.82,-.22):
            box("Hopper frame cast foot",PALE,(x,.28,z),(.81,.56,.91),.043)
            beam("Hopper outlet main column",STEEL,(x,.51,z),(x,9.05,z),.27,.33,.030)
            beam("Hopper head knee",STEEL,(x,5.20,z),(11.9,7.05,z),.119,.161,.028)
    if detail:
        for x in (-11,-9,-7,-5,-3,-1,1,3,5,7,9,11):
            y=7.84+x*.243
            beam("Pressed gallery wind rib", ZINC,(x,y-.6,-1.78),(x,y+.68,-1.78),.084,.071)
        for step in range(20):
            p=step*.224
            box("Inspection ladder rung",STEEL,(12.8,4.62+p,-.83),(.51,.096,.106),.011)


if __name__ == "__main__":
    for name,builder in (("coastal-mill",coastal_mill),("freight-exchange",freight_exchange),
                         ("scale-recovery",scale_recovery)):
        for detail in (False,True):
            tier = "near" if detail else "far"
            pack(f"belt-{name}-{tier}",lambda:author_model(builder,detail),prepare=bake_contact)
