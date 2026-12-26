"""Original return approach industrial and civic buildings in port metres."""
from pathlib import Path
import math
import sys

from mathutils import Quaternion

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from docks import bake_contact, tube
from inner_harbour import arch, author_model, foundation, gable
from model import C, D, G, beam, box, facade, mesh, pack
from north_ward import dock_doors
from transit_belt import rolled_section

BRICK = ("brick", 0xab7960)
FIRE = ("brick", 0xa1745e)
DARK = ("brick", 0x946e5b)
CAST = ("concrete", 0xa5a394)
LIME = ("concrete", 0xb4aa95)
ROOF = ("sheet", 0x67796f)
SHEET = ("sheet", 0x829489)
STEEL = ("steel", 0x576b63)
OXIDE = ("steel", 0x8f6d52)
ZINC = ("steel", 0x899584)


def roof_gallery(detail):
    """Barrel roof with glazed north return and a fire-separated accumulator."""
    bronze=('steel',0x50786f)
    copper=('sheet',0x5d8479)
    for x in (-21.42,4.66):
        box("Arcade curb wall",FIRE,(x,17.12,1.1),(.76,2.19,22.6),.023)
        box("Springing ledge",LIME,(x,18.26,1.1),(1.34,.38,22.95),.022)
    def edge(t,z):
        return (-8.38+13.12*math.sin(t),18.3+5.55*math.cos(t),z)
    n=16 if detail else 10
    for j in range(n):
        a=math.pi*(j/n-.5)
        b=math.pi*((j+1)/n-.5)
        for u,v in ((-10.28,-4.1),(-4.1,-2.09),(-2.09,3.96),(3.96,5.78),(5.78,12.42)):
            pts=[edge(a,u),edge(a,v),edge(b,v),edge(b,u)]
            mesh("Glazed and copper roof lights",G if v in (-2.09,5.78) else copper,pts,[(0,1,2,3)])
        for z in (-10.31,12.43):
            front=2 if z>0 else 0
            sector=[(-8.38,18.23,z),edge(a,z),edge(b,z)]
            mesh("Lunette glazing",G,sector,[(2,1,0) if front else (0,1,2)])
            beam("Arch fascia",bronze,edge(a,z),edge(b,z),.34,.37)
            beam("Radial glazing bar",ZINC,(-8.38,18.26,z),edge(a,z),.135)
        if detail:
            for z in (-7.31,-1.18,5.88,8.86):
                beam("Curved standing seam",bronze,edge(a,z),edge(b,z),.133,.094)
    for z in (-10.29,12.4):
        box("Glass return over arcade",G,(-8.38,17.15,z),(26.13,2.19,.16))
        box("Arch bearer",bronze,(-8.38,18.12,z),(26.6,.47,.71))
        for i in range(13):
            box("Sash",STEEL,(-20.35+2*i,17.14,z),(.17,2.01,.24))
    # The plant is consolidated on one end of the goods floors so the
    # headgear can be serviced from a lower terrace.
    x,z=15.83,-4.93
    box("Hydraulic stair block",FIRE,(x,20.28,z),(10.87,8.40,10.46),.071)
    for a in (-1,1):
        for h in (18.1,21.57):
            box("Ventilation recess",G,(x+a*5.44,h,z),(.199,1.89,6.32),.039)
            box("Ventilation recess",G,(x,h,z+a*5.23),(6.32,1.89,.163),.039)
            box("Window sill",LIME,(x,h-1,z+a*5.25),(6.86,.21,.46))
            for u in (-2.0,0,2.0):
                box("Upper mullion",ZINC,(x+u,h,z+a*5.30),(.16,1.95,.28))
        for c in (-1,1):
            box("Tower corner",BRICK,(x+5.24*a,20.70,z+5.13*c),(.89,9.36,.91),.05)
            box("Crenel",LIME,(x+5.25*a,25.41,z+5.12*c),(1.11,.24,1.15),.036)
    box("Crown projecting cornice",LIME,(x,24.23,z),(11.94,.46,11.55),.046)
    box("Tank base",bronze,(x,24.56,z),(11.46,.21,11.33))
    tube("Riveted water cistern",bronze,(x,24.62,z),(x,28.69,z),4.11,28 if detail else 16)
    for h in (24.79,26.63,28.65):
        tube("Band around tank",ZINC,(x,h,z),(x,h+.135,z),4.26,28 if detail else 16)
    for i in range(14):
        a=i*math.tau/14
        b=(i+1)*math.tau/14
        def top(t):
            return (x+4.33*math.cos(t),28.86,z+4.33*math.sin(t))
        mesh("Tank rain cap",copper,[(x,30.54,z),top(b),top(a)],[(0,1,2)])


def exchange_house(detail):
    """Converted customs building above a full-width loading podium."""
    foundation(52.1,31.53,.47)
    w,d,eave=24.95,13.82,15.91
    portals=[(x,.49,5.57,5.48,'open',0) for x in (-17.64,-9.07,.34,9.76,19.18)]
    upper=[(x,base,base+2.15,3.65,'window',0) for x in (-20.19,-15.25,-9.11,-3.00,3.0,9.31,15.4,21.3)
           for base in (6.85,10.07,13.07)]
    dock_doors(BRICK,w,d,portals+upper,eave,.49,11.08,liner_offset=.15)
    facade("z",-1,d,w,eave,upper,DARK,.47,liner_offset=.15)
    for side in (-1,1):
        offices=[(z,base,base+2.02,4.11,'window',0) for z in (-8.21,0.0,8.21) for base in (5.2,8.35,11.68)]
        facade("x",side,w,d,eave,offices,FIRE,.47,liner_offset=.15)
        box("Stone console and cornice over both side streets",LIME,(side*(w+.13),15.58,0),(.63,.42,28.28),.036)
        box("Plain stone foot engaged with the paving and ramp",CAST,(side*(w+.06),.94,0),(.38,.85,27.62),.044)
    for x in (-17.64,-9.07,.34,9.76,19.18):
        arch("Stone arch on old wagon portal",LIME,x,3.44,d+.20,2.81,2.58,.36)
        box("Deep freight wing masonry end",DARK,(x+2.75,2.93,7.08),(.42,4.92,11.78),.042)
        box("Old timber packing bench",("brick",0x85715b),(x+.26,1.41,6.05),(3.36,1.44,2.68),.057)
    for h in (6.39,9.46,12.52,15.68):
        box("Face band between recessed office levels",LIME,(0,h,d+.083),(50.11,.29,.46),.045)
    for y in (5.93,9.52,12.79):
        box("Retained floor plate ties old masonry together",CAST,(.04,y,.7),(49.21,.37,25.33),.045)
    for x in (-24.40,-13.49,-4.30,5.09,14.36,23.96):
        box("Dressed wall pier under loading apron edge",FIRE,(x,3.12,d+.15),(.49,5.59,.75),.029)
        box("Cast column shoe on lower apron",CAST,(x,.54,15.12),(1.04,.72,.90),.048)
    for x in (-24.2,-15.3,-6.03,3.55,12.85,22):
        beam("Open steel porch ties into masonry",STEEL,(x,5.19,d+.23),(x,4.67,d+3.06),.122,.194)
    box("Full length loading approach and fall to service court",CAST,(0,.40,d+1.47),(51.11,.42,3.35),.049,
        Quaternion((1,0,0),.055))
    box("Open bronze loading canopy",ROOF,(-.03,5.05,d+1.65),(50.73,.23,3.73),.048,Quaternion((1,0,0),.073))
    box("Slightly recessed membrane roof",ROOF,(0,16.03,.12),(50.56,.29,28.12),.057)
    for x in (-24.4,-18.0,-12.21,-6.0,0,6.02,12.23,18.31,24.49):
        box("Full height pilaster",FIRE,(x,11.05,d+.17),(.72,10.05,.79),.022)
        box("Rolled sandstone head",LIME,(x,15.67,d+.24),(1.02,.49,.96),.035)
    roof_gallery(detail)


def maintenance_quarters(detail):
    """Former wagon shop with retained street elevations and added steel bays."""
    foundation(47.5,30.64,.46)
    w,d,h=21.4,13.29,8.6
    docks=[(x,.44,5.77,q,state,0x6b8075) for x,q,state in
           [(-15.70,7.75,'open'),(-5.25,7.86,'open'),(5.98,7.75,'shut'),(15.79,7.51,'open')]]
    dock_doors(FIRE,w,d,docks+[(x,6.38,7.97,5.68,'window',0) for x in (-15.82,-5.20,5.60,16.01)],h,.48,9.93)
    facade("z",-1,d,w,h,[(x,3.36,6.74,5.99,'window',0) for x in (-15.3,-5.4,5.45,15.61)],DARK,.43)
    for side in (-1,1):
        facade("x",side,w,d,h,[(z,3.09,6.65,6.01,'window',0) for z in (-8.21,0,8.35)],FIRE,.43)
        box("Side floor supports in retaining wall line",CAST,(side*(w+.19),.89,-.14),(.55,.48,27.49),.042)
    for x in (-19.53,-9.64,.02,9.84,19.63):
        for z in (-11.04,3.9,11.33):
            box("Long pad beneath replacement portal bent",CAST,(x,.64,z),(.88,.77,1.06),.042)
            beam("Main rolled workshop leg",STEEL,(x,.99,z),(x,8.47,z),.343,.55,.03)
        rolled_section("Recessed crane runway",(x,6.42,-11.73),(x,6.42,12.88),.34,.56,OXIDE)
    for start,finish,peak in [(-21.45,-6.84,2.01),(-6.85,7.17,2.79),(7.18,21.52,1.84)]:
        span=finish-start
        box("Three offset northlight slopes",SHEET,((start+finish)*.5,h+peak*.5,0),
            ((span**2+peak**2)**.5,.25,28.58),.041,Quaternion((0,0,1),.133))
        box("Glazed upper monitor sunk into roof lip",G,(finish-.064,h+peak*.56,0),(.19,peak*.75,27.99),.023)
        box("Dark lead drip",ROOF,(finish+.06,h+peak+.033,0),(.23,.22,29.04),.036)
    box("Later compressor hall volume",BRICK,(20.27,5.41,-6.15),(6.53,10.05,11.23),.062)
    box("Later compressor roof cornice",LIME,(20.27,10.66,-6.15),(7.01,.30,11.66),.041)
    box("Compressor clerestory set away from yard",G,(20.27,8.57,-.49),(5.11,1.63,.158),.020)
    for x in (-15.70,-5.25,15.79):
        box("Recovered loading equipment stand",CAST,(x,1.12,9.83),(4.28,.94,3.96),.047)
        tube("Compressed gas drums",OXIDE,(x-1.28,1.86,8.34),(x+1.28,1.86,8.34),.47,14 if detail else 8)
    for x in (-18.8,-9.5,.2,9.75):
        box("Roadside edge stone seat",CAST,(x,.61,13.83),(1.15,.41,.96),.047)
    if detail:
        for x in (-19.9,-15.2,-10.7,-6.1,-1.3,3.2,7.93,12.64,17.53):
            beam("Seam over opening awning",ZINC,(x,6.21,14.2),(x,6.04,15.73),.058,.079)
    box("Former loading gallery canopy",ROOF,(-.59,6.03,14.25),(41.42,.19,3.34),.043,
        Quaternion((1,0,0),.10))


if __name__ == "__main__":
    for kind,builder in (("exchange",exchange_house),("maintenance",maintenance_quarters)):
        for detail in (False,True):
            tier="near" if detail else "far"
            pack(f"west-city-{kind}-{tier}",lambda:author_model(builder,detail),prepare=bake_contact)
