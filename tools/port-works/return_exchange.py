"""Original return approach industrial and civic buildings in port metres."""
from pathlib import Path
import sys

from mathutils import Quaternion

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from docks import bake_contact, tube
from inner_harbour import arch, author_model, foundation, gable
from model import C, D, G, beam, box, facade, pack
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


def exchange_house(detail):
    """Converted customs building above a full-width loading podium."""
    foundation(52.1,31.53,.47)
    w,d,eave=24.95,13.82,15.91
    portals=[(x,.49,5.57,5.48,'open',0) for x in (-17.64,-9.07,.34,9.76,19.18)]
    upper=[(x,base,base+2.15,3.65,'window',0) for x in (-20.19,-15.25,-9.11,-3.00,3.0,9.31,15.4,21.3)
           for base in (6.85,10.07,13.07)]
    dock_doors(BRICK,w,d,portals+upper,eave,.49,11.08)
    facade("z",-1,d,w,eave,upper,DARK,.47)
    for side in (-1,1):
        offices=[(z,base,base+2.02,4.11,'window',0) for z in (-8.21,0.0,8.21) for base in (5.2,8.35,11.68)]
        facade("x",side,w,d,eave,offices,FIRE,.47)
        box("Stone console and cornice over both side streets",LIME,(side*(w+.13),15.58,0),(.63,.42,28.28),.036)
        box("Plain stone foot engaged with the paving and ramp",CAST,(side*(w+.06),.94,0),(.38,.85,27.62),.044)
    for x in (-17.64,-9.07,.34,9.76,19.18):
        arch("Cut nursing arch on old wagon portal",LIME,x,4.68,d+.20,2.81,2.58,.36)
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
    box("Offset three-quarter brick services tower",DARK,(14.48,16.89,-5.3),(13.11,2.49,10.94),.057)
    box("Roof house stair windows",G,(14.49,17.08,.25),(9.36,1.28,.16),.018)
    box("Roof house drip and lip",LIME,(14.48,18.25,-5.3),(13.63,.32,11.42),.055)
    for x in (-15.78,-13.38,-10.98):
        tube("Paired workshop air outlets",ZINC,(x,16.16,-8.81),(x,18.06,-8.81),.34,14 if detail else 8)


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
