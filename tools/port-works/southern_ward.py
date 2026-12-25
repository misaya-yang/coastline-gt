"""Editable Blender source for the South Outer harbour working districts."""
import math
from pathlib import Path
import sys

from mathutils import Quaternion

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from docks import bake_contact, tube
from inner_harbour import author_model, foundation, gable
from model import C, D, G, beam, box, facade, mesh, pack
from transit_belt import rolled_section

IRON = ("steel", 0x566663)
OXIDE = ("steel", 0x977653)
ZINC = ("steel", 0x9d9e8f)
SLATE = ("sheet", 0x6a7c79)
SHEET = ("sheet", 0xa2a492)
CREAM = ("concrete", 0xa8a895)
CLAY = ("brick", 0x99725f)
RED = ("brick", 0xb78367)


def truss(x0, x1, y, z, rise, detail):
    a = (x0, y, z)
    b = (x1, y, z)
    peak = ((x0+x1)/2,y+rise,z)
    rolled_section("Transverse bottom chord",a,b,.34,.40)
    beam("Outer chord",IRON,a,peak,.26,.34,.018)
    beam("Outer chord",IRON,peak,b,.26,.34,.018)
    dx=(x1-x0)/6
    for i in range(6):
        x=x0+i*dx
        h=y+.22+rise*(1-abs((i-3)/3))
        if i>0:
            beam("Riveted king post",OXIDE,(x,y+.04,z),(x,h,z),.085,.113)
        if detail and 0<i<5:
            beam("Lapped truss tension brace",ZINC,(x,y,z),(x+dx*.75,h,z),.073,.091)


def open_door_wall(label, elevation, width, depth, openings, finish, side=1):
    facade("z",side,depth,width,elevation,openings,finish,.44)
    for x,low,high,w,status,_ in openings:
        if status!="open":
            continue
        box(label+" steel channel",IRON,(x-w*.5,high*.5,side*(depth+.25)),(.23,high,.31),.018)
        box(label+" steel channel",IRON,(x+w*.5,high*.5,side*(depth+.25)),(.23,high,.31),.018)
        rolled_section(label+" plate head",(x-w*.5,high+.16,side*(depth+.30)),
                       (x+w*.5,high+.16,side*(depth+.30)),.59,.44,OXIDE)
        box(label+" dock cushion",C,(x,.29,side*(depth+.61)),(w,.44,1.30),.041)


def goods_stage(detail):
    """Quay-side transit terminal with two height levels and a freight lane."""
    foundation(54.8,36.6,.32)
    w,depth=26.3,17.54
    bays=[(-17.43,.34,7.3,11.1,"open",0),(-2.17,.34,7.3,13.2,"open",0),
          (14.82,.34,6.6,10.84,"open",0)]
    open_door_wall("Transit shed",8.84,w,depth,bays,CREAM)
    facade("z",-1,depth,w,8.83,
        [(x,5.67,7.9,8.15,"window",0) for x in (-19.37,-6.0,7.95,20.2)],SHEET,.43)
    facade("x",-1,w,depth,8.82,[(-6.6,5.98,7.67,8.42,"window",0),
                                 (5.0,.34,6.64,10.53,"open",0)],CREAM,.46)
    facade("x",1,w,depth,8.82,
           [(z,5.88,8.01,6.0,"window",0) for z in (-10.2,0,10)],SHEET,.41)
    gable(54.3,36.08,8.92,2.30,detail=detail,tint=SLATE,wall=SHEET)
    for x in (-25.0,-10.50,6.88,22.94):
        box("Cast deep pier",CREAM,(x,4.32,17.72),(.70,7.98,.67),.042)
        for z in (-14.23,3.75,18.52,23.36):
            box("Canopy shoe",C,(x,.31,z),(.97,.64,1.28),.062)
            beam("Canopy I column",IRON,(x,.57,z),(x,7.62,z),.34,.43,.026)
    for z in (-13.6,1.1,14.6):
        truss(-25.23,25.41,8.15,z,1.09,detail)
    rolled_section("Canopy side rail",(-26.28,7.59,23.2),(25.35,7.59,23.2),.46,.58)
    box("Loading canopy roof",("sheet",0x73918a),(-.42,7.87,20.91),(53.8,.24,6.46),.05,
        Quaternion((1,0,0),.065))
    for x,z,wid in ((-15.0,-5.8,11.12),(11.59,4.3,9.70)):
        box("Clear-span roof light curb",SHEET,(x,10.57,z),(wid,1.40,6.1),.048)
        box("Vertical roof monitor glazing",G,(x,10.98,z+3.1),(wid-.35,.87,.17),.035)
        box("Sloped roof monitor cap",SLATE,(x,11.61,z),(wid+.54,.18,7.0),.045)
    for x,z in ((-11.2,8.02),(6.52,-3.34),(19.7,11.52)):
        box("Inside unloading protection block",D,(x,1.35,z),(2.19,2.1,5.2),.088)


def hull_hall(detail):
    """Partly open heavy repair shop with stepped roof and overhead crane runs."""
    foundation(55.2,44.4,.32)
    w,depth=26.7,21.61
    gable(39.6,43.55,11.59,2.83,z=.0,detail=detail,tint=SLATE,wall=SHEET)
    for j,z in enumerate((-20.75,-12.3,-1.33,9.56,20.98)):
        for x in (-19.2,19.28):
            box("Boundary pile cap",C,(x,.44,z),(1.55,.84,1.29),.081)
            beam("Riveted tapered stanchion",IRON,(x,.79,z),(x,11.58,z),.54,.66,.042)
            beam("Haunch under crane runway",OXIDE,(x,7.2,z),(x-math.copysign(2.21,x),9.35,z),
                 .20,.25,.025)
        truss(-19.3,19.32,11.30,z,2.70,detail)
        if j%3==1:
            rolled_section("Cross-travel hook beam",(-18.65,9.23,z),(18.78,9.23,z),.51,.87,OXIDE)
            tube("Trolley wire",IRON,(-5.75,8.89,z),(-5.75,4.31,z),.041,8)
    for x in (-18.66,18.69):
        rolled_section("Heavy crane runway",(x,9.14,-21.48),(x,9.14,21.49),.52,.82)
    open_door_wall("Hull-fabrication",11.58,19.69,depth,[
        (-10,.32,8.08,11.8,"open",0),(8.34,.32,8.97,13.47,"open",0),
        (0.10,9.48,11.03,13.1,"window",0)],SHEET)
    facade("z",-1,depth,19.69,11.57,[(-.34,6.61,9.93,13.32,"window",0)],SLATE,.57)
    facade("x",-1,19.65,depth,11.58,
           [(z,7.90,10.15,6.04,"window",0) for z in (-16.3,-4.98,6.58,17.07)],SLATE,.41)
    for z in (-15.4,-6.11,5.62,16.39):
        box("Machine-shop external end pier",CLAY,(26.27,3.76,z),(.81,7.21,1.86),.068)
        box("Machine-shop roller door",SHEET,(26.23,2.76,z+3.3),(.22,4.94,4.42),.045)
        box("Opening lintel",CREAM,(26.34,5.45,z+3.19),(.52,.34,5.8),.026)
    box("Lower brick tool shop",CLAY,(22.86,3.80,-.25),(7.47,6.87,43.27),.059)
    box("Tool shop lean-to roof",SLATE,(23.04,7.25,-.22),(8.08,.28,43.86),.055,
        Quaternion((0,0,1),-.091))
    for x,z in ((-8.8,-3.4),(7.61,11.33),(7.69,-13.0)):
        box("Slab set down for welding jig",CREAM,(x,.54,z),(6.19,.54,7.3),.054)
        box("Roller-bed frame",IRON,(x,1.04,z),(4.32,.53,6.19),.032)
        for k in range(6 if detail else 3):
            q=z-2.66+k*(.91 if detail else 1.81)
            tube("Plate handling roller",OXIDE,(x-1.85,1.40,q),(x+1.80,1.40,q),.195,10 if detail else 7)


def cold_dispatch(detail):
    """Later dispatch warehouse, loading street and a retained masonry office."""
    foundation(55.4,33.77,.39)
    w,z=26.68,15.7
    bays=[(-19.9,.41,5.45,8.7,"open",0),(-8.65,.41,5.68,8.17,"open",0),
       (2.83,.41,5.67,8.95,"shut",0x68756b),(15.14,.39,5.70,10.15,"open",0)]
    open_door_wall("Outbound dock",9.62,w,z,bays,SHEET)
    for side in (-1,1):
        facade("x",side,w,z,9.58,
               [(v,6.78,8.65,6.16,"window",0) for v in (-8.8,2.3,10.6)],SHEET,.46)
    facade("z",-1,z,w,9.58,[(-1.44,.38,5.66,12.32,"open",0)],SHEET,.42)
    for x,q,d in ((-13,-5.3,18.4),(8.1,-3.03,19.7),(7.3,9.82,12.34)):
        box("Stepped roof monitor curb",SLATE,(x,10.71,q),(d,1.98,7.94),.053)
        box("Continuous monitor window",G,(x,11.07,q+3.98),(d-.40,1.06,.14),.034)
        box("Sloping monitor roof",SHEET,(x,11.78,q),(d+.53,.22,8.64),.052,
            Quaternion((1,0,0),.03))
    box("Warehouse main deck",SLATE,(0,9.71,0),(54.66,.31,32.34),.057)
    for x in (-24.83,-13.3,-.52,10.97,23.91):
        box("Truck canopy foot",C,(x,.380,20.41),(.93,.70,1.07),.059)
        beam("Truck canopy steel stanchion",IRON,(x,.64,20.41),(x,6.16,20.41),.28,.34,.030)
        beam("Truck canopy angle brace",OXIDE,(x,4.96,20.41),(x,6.26,18.76),.14,.17,.028)
    rolled_section("Canopy transfer girder",(-26.34,6.20,20.48),(25.83,6.20,20.48),.36,.54)
    box("Later loading weather roof",("sheet",0x82968b),(-.34,6.34,18.89),(54,.18,5.71),.044,
        Quaternion((1,0,0),.068))
    box("Original red brick stair tower",RED,(-26.2,4.36,-12.63),(8.61,8.47,10.70),.064)
    for y in (1.9,4.38,6.9):
        box("Old office glazed opening",G,(-26.63,y,-6.94),(3.93,1.45,.21),.029)
        box("Projecting stone window lintel",CREAM,(-26.63,y+.82,-6.80),(4.84,.25,.46),.034)
    box("Masonry tower cope",CREAM,(-26.21,8.57,-12.63),(8.81,.27,11.04),.044)
    for x in (-14.9,-1.35,10.32,25.26):
        box("Cast dock impact beam",D,(x,.98,z+.32),(.24,.97,.39),.039)
    if detail:
        for x in range(-24,25,4):
            beam("Roof canopy standing seam",ZINC,(x,6.27,21.72),(x,6.72,16.04),.084,.047)


if __name__ == "__main__":
    for label,builder in (("receiving",goods_stage),("hull-hall",hull_hall),("dispatch",cold_dispatch)):
        for detail in (False,True):
            tier="near" if detail else "far"
            pack(f"south-{label}-{tier}",lambda:author_model(builder,detail),prepare=bake_contact)
