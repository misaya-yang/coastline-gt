"""Editable port buildings for the north freight interchange and utility ward."""
from pathlib import Path
import sys

from mathutils import Quaternion

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from docks import bake_contact, tube
from inner_harbour import author_model, foundation, gable
from model import C, D, G, beam, box, facade, pack
from southern_ward import truss
from transit_belt import rolled_section

BRICK = ("brick", 0xa4755c)
FIRED = ("brick", 0x93705c)
LIME = ("concrete", 0xb8ad93)
CAST = ("concrete", 0xa7a69b)
STEEL = ("steel", 0x536760)
OXIDE = ("steel", 0x957051)
ZINC = ("steel", 0x9a9b8b)
SHEET = ("sheet", 0x87968b)
TAR = ("sheet", 0x606f66)
COOL = ("sheet", 0x72908a)


def canopy(n, a, b, depth, width, height, finish, detail):
    z = depth + width * .74
    spacing = (b-a)/(n-1)
    for i in range(n):
        x = a + i*spacing
        box("Pilecap under canopy standard",CAST,(x,.37,z),(1.02,.74,1.16),.048)
        beam("Loading canopy rolled column",STEEL,(x,.65,z),(x,height,z),.273,.357,.035)
        beam("Bolted canopy knee",OXIDE,(x,height-1.13,z),(x,height-.11,z-width*.42),.126,.189,.017)
    rolled_section("Longitudinal canopy headplate",(a-.27,height-.075,z),(b+.33,height-.075,z),.34,.55)
    box("Sloping bonded-loading canopy",finish,((a+b)*.5,height+.13,depth+width*.44),
        (b-a+1.02,.259,width),.053,Quaternion((1,0,0),.064))
    if detail:
        for i in range(1,n*2-1):
            x=a+(b-a)*i/(n*2-1)
            beam("Folded canopy weather seam",ZINC,(x,height+.35,depth),
                (x,height+.17,depth+width*.94),.061,.074)


def dock_doors(wall, half, edge, rows, top, base, depth, *, liner_offset=.037):
    facade("z",1,edge,half,top,rows,wall,base,bay_depth=depth,liner_offset=liner_offset)
    for x, low, end, width, state, _ in rows:
        if state == "window":
            continue
        for sign in (-1,1):
            at=x+sign*width*.5
            box("Rebated steel door guide",STEEL,(at,(low+end)*.5,edge+.18),(.23,end-low,.38),.024)
            box("Weathered dock bumper",D,(at-sign*.08,low+.60,edge+.39),(.29,.88,.36),.046)
        rolled_section("Industrial door header",(x-width*.5,end+.19,edge+.15),
                       (x+width*.5,end+.19,edge+.15),.39,.39,OXIDE)
        box("Raised slab at vehicle bay",CAST,(x,low-.04,edge+.47),(width+.18,.18,1.13),.055)


def hydraulic_station(detail):
    """Masonry mains and fire station with a later generator annex."""
    foundation(38.5,26.68,.33)
    w,d,h=12.53,11.73,9.87
    dock_doors(BRICK,w,d,[(-6.65,.33,5.04,5.06,"open",0),(3.89,2.11,6.03,5.60,"window",0),
                        (-5.67,6.28,8.84,3.69,"window",0),(4.21,6.17,8.84,5.06,"window",0)],h,.34,6.2)
    facade("z",-1,d,w,h,[(v,2.78,7.63,4.35,"window",0) for v in (-7.9,.21,7.5)],FIRED,.34)
    for side in (-1,1):
        facade("x",side,w,d,h,[(v,3.56,7.64,4.31,"window",0) for v in (-6.65,0,6.59)],BRICK,.34)
        for z in (-10.1,-3.39,3.49,10.22):
            box("Tapered masonry pilaster",FIRED,(side*(w+.11),4.96,z),(.59,9.08,.50),.037)
        box("Gauged stone cornice",LIME,(side*(w+.12),9.49,0),(.55,.29,23.57),.036)
    for x in (-10.7,-2.11,9.82):
        box("Cream plinth return",LIME,(x,.47,11.92),(3.83,.41,.58),.033)
    gable(25.61,24.11,h+.06,2.72,z=-.11,detail=detail,tint=TAR,wall=BRICK)
    box("Real mezzanine return inside tall pump bay",CAST,(2.67,5.43,2.37),(12.03,.31,11.64),.036)
    box("Recessed pump well",FIRED,(-6.67,2.65,5.39),(5.32,4.68,.38),.029)
    for x in (-7.81,-4.88):
        box("Separate pump foundation",CAST,(x,.49,9.17),(1.63,.38,2.34),.042)
        tube("Flanged intake machine",OXIDE,(x,1.12,8.05),(x,1.12,10.21),.49,16 if detail else 9)
    # An older stair tower stands at the rear, beside the lower replacement plant.
    box("Brick tower pier",FIRED,(-9.21,10.41,-8.18),(4.10,18.93,4.13),.073)
    box("Tower louvred crown",TAR,(-9.21,19.91,-8.18),(4.30,1.08,4.41),.046)
    box("Coped tower roof",LIME,(-9.21,20.64,-8.18),(4.78,.377,4.90),.051)
    box("Later concrete generator plinth",CAST,(16.17,.63,-.85),(7.02,1.01,23.24),.043)
    box("Fire-sealed generation annex",COOL,(16.10,2.79,-.82),(6.60,4.78,22.80),.059)
    box("Low trapezoid annex coping",TAR,(16.23,5.26,-.89),(7.39,.33,23.28),.044)
    for z in (-8.97,-2.41,4.4):
        box("Generator enclosure slot",D,(19.47,3.24,z),(.148,1.84,5.05),.033)
        for i in range(8 if detail else 4):
            y=2.48+i*(.214 if detail else .421)
            box("Set-back generator louvre fin",ZINC,(19.55,y,z),(.187,.078,4.85),.016)


def receiving_bank(detail):
    """Concrete frame with deep cross-dock bays and two separate packing decks."""
    foundation(57.40,34.45,.78)
    width,depth,head=27.95,16.29,10.36
    doors=[(x,.77,y,w,"open" if i!=2 else "shut",0x70877b)
           for i,(x,y,w) in enumerate(((-20.39,6.01,8.61),(-9.27,6.01,8.84),(2.49,5.79,9.41),
                                       (13.87,6.01,8.31),(23.63,5.39,6.20)))]
    strip=[(x,7.06,9.47,w,"window",0) for x,w in ((-20.2,7.72),(-9.3,8.50),(2.5,8.89),
                                                     (14.0,8.62),(23.5,7.03))]
    dock_doors(CAST,width,depth,doors+strip,head,.78,12.4)
    facade("z",-1,depth,width,head,[(x,.80,5.92,8.60,"open",0) for x in (-18.4,-6.2,6.18,18.41)],
           SHEET,.78)
    for side in (-1,1):
        facade("x",side,width,depth,head,[(v,6.19,8.84,4.29,"window",0) for v in (-10.52,-3.43,3.6,10.61)],
               CAST,.77)
    for x in (-25.63,-14.84,-3.4,8.38,19.21,27.17):
        for z in (-15.84,-1.76,16.1):
            box("Driven pile and dressed loading pier",LIME,(x,5.46,z),(.61,9.19,.82),.055)
        rolled_section("Cross-door runway",(x,6.59,-15.35),(x,6.59,15.08),.36,.47)
    for z in (-4.88,5.81):
        box("Recessed freight floor and overhead wing",CAST,(0,6.94,z),(54.18,.33,9.56),.040)
        rolled_section("Deck transfer span",(-27.18,6.82,z),(27.27,6.82,z),.42,.65,OXIDE)
    for i,(x,w,h) in enumerate(((-18.75,19.2,11.37),(.5,19.33,12.42),(19.37,19.07,10.94))):
        box("Segmented loading floor roof",TAR,(x,10.54,0),(w,.26,33.1),.055)
        box("Glazing plinth",CAST,(x,h-.52,-3.1),(w-.75,1.52,14.32),.054)
        box("Daylight monitor vertical glazing",G,(x,h-.02,4.1),(w-1.03,.96,.125),.028)
        box("Raised segment roof monitor",SHEET,(x,h+.60,-3.12),(w-.37,.27,15.28),
            .046,Quaternion((1,0,0),.055))
        if detail:
            for n in (-.33,-.165,0,.165,.33):
                box("Monitor iron sash",ZINC,(x+n*w,h,4.17),(.092,1.10,.135),.017)
    canopy(6,-26.7,27.38,depth,6.66,5.86,SHEET,detail)
    for x in (-16.79,-5.72,7.50,19.87):
        box("Dock leveller pit",D,(x,.66,16.62),(2.01,.18,2.83),.041)
        box("Ribbed leveller deck",ZINC,(x,.755,16.97),(1.88,.081,2.39),.025,
            Quaternion((1,0,0),.055))


def coolstore(detail):
    """Maintenance office and contemporary insulated loading bays sharing a wall."""
    foundation(50.23,34.71,.46)
    left,right=-24.65,24.50
    depth,top=16.67,11.42
    doors=[(-17.40,.48,5.58,9.29,"open",0),(-4.23,.48,5.59,10.80,"open",0),
           (10.12,.48,5.67,11.22,"open",0),(21.26,.48,4.83,4.83,"shut",0x79938a)]
    dock_doors(COOL,24.48,depth,doors+[(x,7.37,9.21,5.02,"window",0)
         for x in (-19.34,-11.72,-4.05,3.59,11.19,18.86)],top,.49,8.7)
    facade("z",-1,depth,24.48,top,[(-12.84,2.59,5.79,8.25,"window",0),(7.46,.50,5.2,10.03,"open",0)],COOL,.49)
    facade("x",-1,-left,depth,top,[(z,3.81,7.1,5.6,"window",0) for z in (-10.8,-1.2,9.52)],CAST,.48)
    facade("x",1,right,depth,top,[(z,.47,6.2,8.57,"open",0) for z in (-8.01,6.32)],SHEET,.48)
    box("Insulated deck roof",TAR,(0,11.59,-.10),(49.67,.38,33.89),.067)
    # Roof load corresponds to the refrigerant machinery below and yard pipes above.
    for x,z,u in ((-13.81,-2.81,11.38),(9.75,3.79,9.75)):
        box("Skid beams and compressor cage",STEEL,(x,12.0,z),(u,.31,6.27),.048)
        box("Condensing rack body",CAST,(x,12.74,z),(u-.60,1.56,5.61),.061)
        for n in range(4 if detail else 2):
            q=x-3.75+n*(2.4 if detail else 4.8)
            tube("Axial blower frame",OXIDE,(q,13.48,z),(q,13.86,z),.89,16 if detail else 8)
            if detail:
                beam("Cross grille protection",STEEL,(q-.68,13.89,z),(q+.67,13.89,z),.058,.105)
    box("Roof mechanical penthouse",TAR,(-14.8,13.35,-7.7),(13.4,2.42,7.46),.062)
    box("Inspection windows in penthouse",G,(-14.8,13.42,-3.9),(11.54,1.21,.17),.021)
    box("Staggered penthouse top",SHEET,(-14.81,14.70,-7.74),(14.23,.24,8.07),.044)
    canopy(5,-24.21,23.79,depth,5.3,5.73,COOL,detail)
    for x in (-17.03,-3.87,9.92,20.98):
        box("Interior slab at inner side of air curtain",CAST,(x,.68,12.87),(6.39,.49,6.53),.028)
        box("Recessed cold-room air curtain head",COOL,(x,4.91,10.75),(6.93,.32,.92),.041)


def handling_works(detail):
    """A heavy vehicle workshop with a later transfer bridge under the trusses."""
    foundation(45.5,32.43,.31)
    w,d,h=21.99,15.30,10.41
    doors=[(-13.0,.34,6.54,9.51,"open",0),(-.16,.34,7.65,10.9,"open",0),
           (13.18,.34,5.66,10.44,"open",0)]
    dock_doors(BRICK,w,d,doors+[(x,8.20,9.68,6.19,"window",0) for x in (-13.11,.06,13.16)],h,.33,14.3)
    facade("z",-1,d,w,h,[(x,5.63,8.92,6.15,"window",0) for x in (-15.3,-5.21,5.36,15.64)],FIRED,.37)
    for side in (-1,1):
        facade("x",side,w,d,h,[(z,3.61,8.32,5.38,"window",0) for z in (-10.11,-2.7,4.92,12.01)],BRICK,.39)
        for z in (-12.81,-6.25,.10,6.75,13.28):
            box("Dressed brick load-bearing pier",FIRED,(side*(w+.07),4.91,z),(.63,8.89,.58),.039)
    gable(44.9,31.1,h+.09,3.61,z=.08,detail=detail,tint=TAR,wall=BRICK)
    for z in (-12.81,-3.19,6.88,14.82):
        truss(-21.28,21.30,h,z,3.25,detail)
        for x in (-20.90,20.92):
            box("Steel standard foundation shoe",CAST,(x,.59,z),(.89,.81,1.32),.044)
            beam("Haunched rolled steel standard",STEEL,(x,1.03,z),(x,h,z),.37,.45,.025)
    for x in (-20.36,20.39):
        rolled_section("Riveted inner longitudinal runway",(x,8.24,-14.70),(x,8.24,15.15),.38,.62,OXIDE)
    rolled_section("Visible cross-travel crane",(-20.59,8.68,7.09),(20.63,8.68,7.09),.55,.82,OXIDE)
    for x,z in ((-12.4,5.5),(.24,10.32),(13.39,-1.72)):
        box("Pit well deck and channel shields",CAST,(x,.47,z),(8.23,.29,10.73),.049)
        for a in (-1,1):
            box("Visible elevated hydraulic cradle",STEEL,(x+a*2.49,1.16,z),(.62,1.25,8.63),.027)
    for x in (-11.26,11.71):
        box("Raised roof skylight curb",SHEET,(x,12.28,-1.59),(4.72,1.46,15.49),.051)
        box("Narrow monitor skylight face",G,(x,12.68,6.21),(4.45,.86,.13),.027)
        box("Monitor cap",COOL,(x,13.18,-1.59),(5.18,.27,16.10),.046)
    canopy(5,-20.58,20.85,d,5.27,6.37,SHEET,detail)
    box("Lower later steel-finished tool annex",SHEET,(25.22,3.47,-5.1),(7.54,6.47,16.41),.059)
    box("Lower annex asymmetric roof",TAR,(25.25,6.85,-5.15),(8.02,.29,17.28),.044,
        Quaternion((0,0,1),-.084))
    for z in (-9.42,-3.52):
        box("Recessed annex louvres",D,(29.05,4.58,z),(.106,1.71,4.01),.029)
        for k in range(7 if detail else 4):
            h=3.85+k*(.25 if detail else .43)
            box("Perforated annex louvre",ZINC,(29.17,h,z),(.162,.093,3.70),.018)


if __name__ == "__main__":
    for label,builder in (("hydraulic",hydraulic_station),("bonded",receiving_bank),
                          ("coldstore",coolstore),("handling",handling_works)):
        for detail in (False,True):
            tier="near" if detail else "far"
            pack(f"north-{label}-{tier}",lambda:author_model(builder,detail),prepare=bake_contact)
