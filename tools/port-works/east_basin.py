"""Build the surveyed East Basin interchange houses in metre coordinates."""
import math
from pathlib import Path
import sys

from mathutils import Quaternion

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from docks import bake_contact, tube
from inner_harbour import author_model, foundation, gable
from model import C, D, G, beam, box, facade, mesh, pack
from north_ward import dock_doors
from transit_belt import rolled_section

FIRE_BRICK = ("brick", 0xa37860)
PRESSED = ("brick", 0x97705e)
CAST = ("concrete", 0xada38c)
LIGHT = ("concrete", 0xb0ac99)
ZINC = ("steel", 0x8f9584)
OXIDE = ("steel", 0x947150)
FRAME = ("steel", 0x526760)
SKIN = ("sheet", 0x7b8e84)
ROOF = ("sheet", 0x6d7971)
RIBS = ("sheet", 0x889183)


def canal_goods_house(detail):
    """Masonry goods and hydraulic station with an elevated covered gallery."""
    foundation(45.59, 28.96, .57)
    width, depth, eave = 17.25, 13.43, 12.11
    doors = [(x, .62, 6.31, 5.18, "open" if i!=2 else "shut", 0x687b72)
             for i,x in enumerate((-11.70,-5.43,1.10,7.65,13.71))]
    windows = [(x, 8.27, 10.88, 3.19, "window", 0) for x in (-12.7,-6.26,.23,6.71,13.14)]
    dock_doors(FIRE_BRICK,width,depth,doors+windows,eave,.43,10.4)
    for sign in (-1,1):
        facade("x", sign, width, depth, eave,
               [(z, 7.41, 10.51, 4.22, "window", 0) for z in (-7.53,0,7.5)],
               PRESSED,.49)
    facade("z",-1,depth,width,eave,windows,PRESSED,.49)
    gable(35.1,27.99,eave,2.92,detail=detail,tint=ROOF,wall=PRESSED)
    for x in (-15.48,-8.83,-2.29,4.24,10.74,16.29):
        box("Cast stair-head shoes",CAST,(x,.52,depth+.42),(1.08,.70,.89),.053)
        box("Retaining masonry pilaster",PRESSED,(x,4.46,depth+.12),(.46,7.89,.64),.055)
    box("Loading bank span below shutters",CAST,(.22,.47,14.01),(34.82,.81,1.72),.044)
    box("Recessed inner freight floor",C,(2.43,.44,8.1),(28.89,.32,9.74),.038)
    box("Upper fire-compartment deck",CAST,(.2,7.48,-1.03),(32.67,.38,19.78),.058)
    for x in (-13.1,-5.0,4.4,12.8):
        box("Floor carry bents",CAST,(x,4.16,4.34),(.64,7.03,.90),.046)
        beam("Older travelling crane",OXIDE,(x,6.46,-7.12),(x,6.46,9.19),.21,.34,.029)
    for x in (-15.39,-6.02,3.64,13.28):
        z=15.50
        box("Canopy bed keyed into pavement",CAST,(x,.63,z),(.81,.53,.92),.041)
        beam("Welded cantilever to loading roof",FRAME,(x,.84,z),(x,7.68,z),.24,.41,.03)
        beam("Closely fixed roof knee",OXIDE,(x,6.28,z),(x,7.70,depth+.27),.145,.18)
    box("Cantilever weather roof",SKIN,(-.56,7.73,14.94),(33.05,.21,3.66),.043,
        Quaternion((1,0,0),.084))
    box("Later hoist tower foot",CAST,(19.57,2.07,-6.87),(5.52,4.14,9.15),.066)
    box("Brick hoist and control tower",PRESSED,(19.59,9.54,-6.86),(5.43,15.05,8.77),.044)
    box("Chart room roof and cornice",LIGHT,(19.6,17.28,-6.86),(5.93,.42,9.26),.07)
    box("Chart room glazed band",G,(19.58,15.24,-2.43),(4.76,1.14,.153),.016)
    box("Control tower glazing return",G,(22.31,15.25,-6.81),(.16,1.17,5.98),.026)
    if detail:
        for u in (-.92,1.12):
            box("Vertical chart room glazing mullion",FRAME,(19.58+u,15.24,-2.32),(.105,1.19,.073))
        for x in (-11.7,-5.43,7.65,13.71):
            beam("Lintel washer plate",ZINC,(x-2.33,6.53,depth+.30),(x+2.33,6.53,depth+.30),.08,.14)


def refinery_dispatch(detail):
    """Clear-span instrumentation, wagon repairs and tank-drain dispatch."""
    foundation(52.4,32.6,.45)
    a,b,front,back,height = -24.8,24.8,14.8,-15.24,9.33
    for offset in (-17.02,0,16.99):
        left,right=offset-8.5,offset+8.5
        for x in (left+.45,right-.45):
            for z in (-13.75,-5.22,3.83,13.62):
                box("Cast twin strike-resistant bases",CAST,(x,.61,z),(1.02,1.06,1.25),.044)
                beam("Trussed repair hall upright",FRAME,(x,1.08,z),(x,height,z),.42,.49,.03)
            rolled_section("Lift runway within goods bay",(x,6.43,-14.66),(x,6.43,14.15),.29,.55)
        roof_high=height+2.33
        box("North-light rough standing seam sheet",ROOF,((left+right)*.5,height+1.14,-.55),
            (math.hypot(right-left,2.33),.22,31.47),.047,Quaternion((0,0,1),.138))
        box("Glazed roof monitor face",G,(right-.045,height+1.31,-.55),(.15,1.76,30.4),.032)
        box("Cast monitor trim",ZINC,(right+.02,roof_high-.038,-.51),(.36,.32,31.57),.038)
        if detail:
            for z in (-12.88,-7.62,-2.28,3.21,8.63,13.89):
                beam("Saw-tooth roof glazing upright",FRAME,(right+.013,height+.64,z),
                     (right+.013,roof_high-.16,z),.094,.115)
    cargo=[(-16.12,.51,6.28,9.65,"open",0),(0.12,.51,6.28,10.91,"open",0),
           (16.1,.52,6.22,9.11,"shut",0x677b71)]
    dock_doors(SKIN,b,front,cargo+[(x,7.31,8.93,6.66,"window",0) for x in (-18.3,-6.1,6.2,18.1)],height,.39,8.2)
    facade("z",-1,-back,b,height,
           [(x,5.93,8.39,7.05,"window",0) for x in (-17.7,-5.74,5.87,17.65)],RIBS,.36)
    for sign in (-1,1):
        facade("x",sign,b,front,height,[(z,4.1,7.26,6.40,"window",0) for z in (-8.2,-.02,8.23)],
               SKIN,.46)
    box("Mechanical floor and raised kerb",CAST,(0,.52,2.01),(47.22,.41,20.25),.058)
    box("Separate covered inspection slab",C,(-8.12,.50,15.83),(29.9,.63,3.68),.049)
    for x in (-16.12,.12):
        box("Riveted floor cradle",FRAME,(x,.98,8.90),(5.78,.54,7.19),.044)
        for side in (-1,1):
            tube("Flanged process rotor",ZINC,(x+side*1.54,1.78,6.42),(x+side*1.54,1.78,11.24),.51,14 if detail else 8)
    head,head_z=20.11,-9.38
    box("Later brick control wing",FIRE_BRICK,(head,9.05,head_z),(8.37,7.76,10.13),.05)
    box("Later control wing parapet cap",LIGHT,(head,13.12,head_z),(8.86,.36,10.80),.047)
    box("Telegraph hall continuous glazing",G,(head,11.12,-4.24),(7.21,1.56,.18),.046)
    box("Stage extraction stack",PRESSED,(22.76,12.04,-12.3),(2.17,4.18,2.36),.052)
    box("Stack crown",LIGHT,(22.76,14.21,-12.3),(2.62,.28,2.76),.043)
    if detail:
        for x in (17.61,19.84,22.14):
            box("Overhead control glazing mullions",FRAME,(x,11.13,-4.14),(.095,1.57,.085))


if __name__ == "__main__":
    for kind, builder in (("canal-house",canal_goods_house),("dispatch",refinery_dispatch)):
        for detail in (False,True):
            tier="near" if detail else "far"
            pack(f"east-basin-{kind}-{tier}",lambda:author_model(builder,detail),prepare=bake_contact)
