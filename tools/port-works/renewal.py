"""Source for the four Port Meridian facilities. Run in Blender background mode."""
import math
import os
from pathlib import Path
import sys

import bpy
from mathutils import Quaternion

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from docks import tube
from model import C, D, G, beam, box, facade, mesh, pack

STEEL = ("steel", 0x526361)
OXIDE = ("steel", 0x965E46)
GALV = ("steel", 0x92968A)
SIGNAL = ("steel", 0xBD914C)
BRICK = ("brick", 0xB98E77)
CREAM = ("brick", 0xC3B391)
ROOF = ("sheet", 0x747F7F)
DARK = ("sheet", 0x536564)
OFFWHITE = ("sheet", 0xA7AB9D)
CREOSOTE = ("brick", 0x877657)


def bed(width, depth, height=.16):
    box("Graded concrete raft", C, (0, height-.43, 0),
        (width, .86, depth), .055)


def gutter(x0, x1, y, z, pipes, detail):
    beam("Half-round rain trough", STEEL, (x0,y,z), (x1,y,z), .16, .21, .028)
    for x in pipes:
        tube("Drain line", GALV, (x,.27,z), (x,y,z), .084, 8)
        if detail:
            for h in (1.28, y*.555, y-.68):
                tube("Pipe band", OXIDE, (x,h,z), (x,h+.045,z), .099, 8)


def shed_roof(width, depth, height, rise, detail, coats):
    slope = math.atan2(rise, width*.5)
    slope_width = math.hypot(width*.5, rise)
    for side in (-1, 1):
        roll = Quaternion((0,0,1), -side*slope)
        if not detail:
            box("Double pitch roof", coats[0], (side*width*.25,height+rise*.5,0),
                (slope_width+.07,.15,depth), .028, roll)
            continue
        rows = math.ceil(depth/1.16)
        for j in range(rows):
            z = (j+.5)*depth/rows-depth*.5
            box("Separate standing seam tray", coats[(j+j//4)%len(coats)],
                (side*width*.25,height+rise*.5,z), (slope_width+.06,.11,depth/rows+.018), .016, roll)
            beam("Raised folded seam", GALV, (0,height+rise+.102,z-depth/rows*.5),
                 (side*width*.5,height+.099,z-depth/rows*.5), .033, .044)
    beam("Formed ridge roll", GALV, (0,height+rise+.075,-depth*.51),
         (0,height+rise+.075,depth*.51), .16, .25, .029)


def lattice_rail_shop(detail):
    bed(16.8,21.9)
    for x in (-7.5, 7.5):
        for z in (-9.2,-3.0,3.2,9.5):
            box("Cast column pedestal", C, (x,.32,z), (.74,.48,.76), .045)
            beam("Painted rolled column", STEEL, (x,.56,z),(x,5.42,z), .28,.47,.024)
            beam("Knee brace", OXIDE, (x,4.0,z),(x*.78,5.39,z), .145,.17)
        beam("Crane runway beam", OXIDE, (x,4.52,-9.75),(x,4.52,10), .25,.50,.026)
    for z in (-9.2,-3.0,3.2,9.5):
        beam("Tie beam", STEEL, (-7.55,5.30,z),(7.55,5.30,z), .23,.36,.02)
        for side in (-1,1):
            beam("Roof principal", STEEL, (side*7.71,5.4,z),(0,7.00,z), .21,.31)
            beam("Lattice web", STEEL, (side*3.65,5.27,z),(0,6.93,z), .12,.13)
    shed_roof(16.65,20.1,5.47,1.53,detail,(ROOF,DARK,("sheet",0x7B8984),ROOF))
    facade("z",-1,9.7,7.38,5.48,[(-3.49,.22,4.55,4.04,"shut",0x727870),
                                  (3.6,1.77,3.66,4.17,"window",0)],CREAM,.15)
    for x in (-4.4,-2.96,2.41,3.85):
        beam("Reclaimed rail section", GALV, (x,.235,-9.87),(x,.235,10.66), .174,.15)
        if detail:
            for j in range(16):
                box("Oak sleepers in channels", CREOSOTE, (x,.154,j*1.23-9.6),(.56,.21,.21))
    for i,z in enumerate((-4.49,2.6,7.03)):
        x=-3.68 if i<2 else 3.17
        box("Wagon bogie sideframe", OXIDE, (x,.94,z),(2.48,.45,2.33),.061)
        for s in (-1,1):
            tube("Axle", STEEL,(x-1.38,.58,z+s*.71),(x+1.38,.58,z+s*.71),.102,10)
            for a in (-1,1):
                q=x+a*1.09
                tube("Cast wagon wheel", STEEL,(q-.14,.58,z+s*.71),(q+.14,.58,z+s*.71),.39,12 if detail else 8)
                if detail: tube("Bright wheel rim", GALV,(q-.16,.58,z+s*.71),(q-.12,.58,z+s*.71),.391,12)
    box("Traverse crane motor case", SIGNAL,(2.38,4.24,2.3),(.67,.52,.81),.045)
    beam("Traverse crane girder", SIGNAL,(-7.17,4.60,2.3),(7.16,4.60,2.3),.40,.52,.024)
    tube("Hoist pendant", STEEL,(2.38,4.02,2.32),(2.38,2.34,2.32),.030,8)
    gutter(-8.41,8.41,5.47,10.05,(-7.93,7.90),detail)


def tide_station(detail):
    bed(14.2,13.4)
    # Older cast brick structure beside a later sheet-clad switching room.
    for a in (-1,1):
        facade("x",a,5.8,4.63,5.46,[(.53,1.85,3.65,2.16,"window",0)],BRICK,.36)
    facade("z",1,4.8,5.8,5.46,[(-3.12,.36,3.96,2.16,"open",0),
                                  (1.40,1.11,3.95,2.86,"window",0)],CREAM,.31)
    facade("z",-1,4.8,5.8,5.46,[(-1.85,1.81,3.37,2.34,"window",0)],BRICK,.31)
    shed_roof(12.22,10.33,5.57,1.23,detail,(DARK,ROOF,DARK))
    gutter(-6.18,6.18,5.22,5.15,(-5.56,5.51),detail)
    x,z=-4.21,-2.55
    for i,(lo,hi,size,finish) in enumerate(((.05,.49,3.43,C),(.49,6.3,3.12,BRICK),
          (6.3,10.18,2.64,BRICK),(10.18,10.52,3.03,C),(10.52,11.38,2.67,BRICK))):
        box("Stepped hydraulic accumulator tower",finish,(x,(lo+hi)*.5,z),(size,hi-lo,size-.25),.041)
    box("Square cap flashing",DARK,(x,11.47,z),(3.08,.25,2.75),.055)
    for h in (7.20,9.30):
        box("Recessed tower louvre",D,(x+.58,h,z+1.207),(.70,.97,.063),.013)
        if detail:
            for n in range(4):
                box("Inclined louvre blade",GALV,(x+.58,h-.31+n*.21,z+1.264),(.69,.072,.116),.008)
    box("Later plate-steel control annex",DARK,(6.51,1.52,-1.48),(1.95,2.88,5.35),.055)
    box("Water service landing",C,(.92,.30,5.35),(6.4,.31,1.29),.028)
    for q in (-1.14,2.91,4.03):
        tube("Drainage stop post",SIGNAL,(q,.2,5.94),(q,1.29,5.94),.10,10)
    for a in (-1,1):
        tube("Flag mast",STEEL,(x+a*.98,11.52,z),(x+a*.98,12.63,z),.043,8)
        tube("Signal lens",("glass",0xBE9B59),(x+a*.98,12.61,z),(x+a*.98,12.78,z),.117,8)


def repair_cradle(detail):
    bed(19.6,19.8)
    for x in (-7.79,7.79):
        for z in (-6.81,6.81):
            box("Ballast keyed into repair hardstand", C,(x,.32,z),(1.38,.64,1.26),.049)
            beam("Shipway strut",OXIDE,(x,.57,z),(x*.90,7.12,z),.32,.43,.039)
            beam("Gantry knee",STEEL,(x,5.22,z),(x*.67,7.11,z),.20,.26)
        beam("Gantry lower channel",STEEL,(x*.89,7.04,-7.26),(x*.89,7.04,7.24),.29,.42)
    for z in (-6.81,6.81):
        beam("Corroded crosshead",SIGNAL,(-7.37,7.22,z),(7.37,7.22,z),.36,.58,.033)
    beam("Suspended cross travel girder",SIGNAL,(-6.667,7.63,-3.43),(6.667,7.63,-3.43),.37,.56,.03)
    for x in (-2.30,2.30):
        tube("Gantry hoisting wire",STEEL,(x,7.44,-3.43),(x,4.70,-3.43),.032,8)
    # Welded service launch, with a tapered freeboard and visible open rear deck.
    stations = [(-7.1,.52,2.66),(-5.8,1.40,2.72),(-3.1,2.18,2.90),
                (.6,2.23,2.96),(3.95,1.99,3.17),(6.17,.94,3.58),(7.14,.11,3.79)]
    colors = (("steel",0x774D3D),("steel",0x5F554A),("sheet",0x446C72),("sheet",0x8BA29B))
    def ring(frame, side, layer):
        z,w,h=frame
        return (side*w*(.36,.72,.90,.994,1.0)[layer],
                1.05+(h-1.05)*(.03,.30,.54,.77,1)[layer], z)
    for i in range(len(stations)-1):
        for side in (-1,1):
            for row in range(4):
                pts = [ring(stations[i],side,row),ring(stations[i+1],side,row),
                       ring(stations[i+1],side,row+1),ring(stations[i],side,row+1)]
                mesh("Welded hull shell strake",colors[row],pts,[tuple(range(4)) if side>0 else (3,2,1,0)])
        a,b=stations[i],stations[i+1]
        mesh("Recessed slipway deck",CREOSOTE,[(-a[1]*.94,a[2]-.24,a[0]),(-b[1]*.94,b[2]-.24,b[0]),
             (b[1]*.94,b[2]-.24,b[0]),(a[1]*.94,a[2]-.24,a[0])],[(0,1,2,3)])
    for z,w in ((-3.78,1.50),(2.94,1.78)):
        box("Cradle sleeper",CREOSOTE,(0,.32,z),(4.81,.35,.59),.036)
        for x in (-w,w):
            beam("Adjustable side prop",OXIDE,(x*1.24,.46,z),(x,1.91,z),.235,.29,.018)
            box("Rubber hull head",D,(x,1.91,z),(.41,.18,.49),.026)
    box("Launch wheelhouse lower body",OFFWHITE,(0,3.22,1.42),(2.8,1.08,2.93),.064)
    for x in (-1.22,1.22):
        for z in (.46,1.52,2.59):
            box("Wheelhouse salt glass",G,(x,4.04,z),(.106,.57,.88),.014)
    for x in (-.87,0,.87):
        box("Front helm glazing",G,(x,4.04,2.93),(.735,.62,.10),.014)
    box("Tapered wheelhouse roof",OFFWHITE,(0,4.45,1.58),(3.03,.18,3.40),.055)
    tube("Signal mast",GALV,(0,4.46,.62),(0,5.67,.62),.065,10)
    if detail:
        for z in (-5.95,-5.1,-3.82,-2.62,3.57,4.88,5.73):
            w=1.64 if z<0 else 1.23
            for s in (-1,1):
                tube("Safety rail stay",GALV,(w*s,2.83,z),(w*s,3.33,z),.044,8)
        for s in (-1,1):
            tube("Open working deck rail",GALV,(s*1.59,3.33,-5.99),(s*1.61,3.33,-2.60),.047,8)
            tube("Cradle rear tie",OXIDE,(s*6.83,6.93,6.7),(s*7.43,1.89,3.43),.16,8)


def transit_facade(detail):
    bed(59.0,32.3,.20)
    half_width,half_depth=28.45,14.54
    wall=("brick",0xA68C7E)
    def run(y0,y1,xs):
        return [(x,y0,y1,3.9,"window",0) for x in xs]
    front = [(-23.2,.32,5.07,5.45,"open",0),(-13.5,.32,4.92,5.50,"shut",0x78847F),
             (-3.62,.38,5.05,6.24,"open",0),(7.5,.39,4.60,4.95,"shut",0x6F7973),
             (17.0,.40,4.78,5.53,"shut",0x82928B),(25.44,.41,4.23,2.61,"shut",0x9A8975)]
    front += run(6.10,7.62,(-23.2,-13.55,-3.69,7.58,17.04,24.94))
    facade("z",1,half_depth,half_width,8.33,front,wall,.20)
    facade("z",-1,half_depth,half_width,8.33,run(2.9,5.22,(-19,0,20)),wall,.20)
    for side in (-1,1):
        facade("x",side,half_width,half_depth,8.33,run(4.64,6.03,(-8,.22,7.94)),wall,.20)
    for x in (-27.14,-18.08,-8.30,2.21,12.22,21.82,27.81):
        box("Brick buttress with splash shoe",BRICK,(x,4.12,half_depth+.13),(.55,7.98,.48),.037)
        box("Precast impact shoe",C,(x,.53,half_depth+.28),(.74,.66,.61),.046)
    for x,w in ((-19.93,16.9),(-.41,20.9),(19.0,18.18)):
        box("Steel and tar canopy",DARK,(x,5.68,half_depth+.82),(w,.18,2.41),.035,
            Quaternion((1,0,0),.06))
        box("Shadowed canopy fascia",OXIDE,(x,5.57,half_depth+1.98),(w,.28,.154),.031)
        if detail:
            for a in (-.37,0,.37):
                beam("Cantilever roof bracket",STEEL,(x+w*a,4.92,half_depth+.24),(x+w*a,5.61,half_depth+1.93),.092,.13)
    box("Roof collection tray",DARK,(0,8.39,0),(57.43,.28,29.44),.059)
    for x,z,w in ((-16.6,-3.4,14.0),(.5,-2.38,11.92),(17.9,2.62,13.36)):
        box("Raised monitor with cool glazing",G,(x,9.00,z),(w,.94,5.96),.044)
        box("Individual raised roof monitor",ROOF,(x,9.60,z),(w+.67,.23,6.57),.049)
        if detail:
            for i in range(5):
                box("Steel monitor mullion",STEEL,(x-w*.42+i*w*.21,9.02,z+3.013),(.114,.90,.12),.012)
    gutter(-28.8,28.8,8.35,half_depth+.42,(-25.74,-18.28,2.32,21.78,27.51),detail)


def old_quay_loading_bank(detail):
    bed(11.8,14.6)
    # Chain hoist and refurbished pallet ramp on a patched loading slab.
    for x in (-4.16,4.28):
        for z in (-4.76,3.86):
            box("Stone under rolled hoist foot",C,(x,.35,z),(.76,.58,.91),.047)
            beam("Weathered hoist stanchion",STEEL,(x,.53,z),(x,5.07,z),.28,.32,.03)
            beam("Hoist diagonal strap",OXIDE,(x,3.58,z),(x*.64,5.00,z),.14,.20)
        beam("Longitudinal crane support",OXIDE,(x,5.16,-5.07),(x,5.16,4.20),.225,.44)
    for z in (-4.9,-.57,4.12):
        beam("Hoist crossmember",STEEL,(-4.33,5.43,z),(4.39,5.43,z),.25,.30)
    beam("Chain hoist travelling rail",SIGNAL,(-4.26,5.18,1.53),(4.29,5.18,1.53),.28,.46)
    tube("Chain hoist drum",OXIDE,(.48,4.92,1.30),(.48,4.92,1.79),.31,12)
    tube("Pendent chain",STEEL,(.48,4.64,1.81),(.48,2.63,1.81),.038,8)
    for x in (-1.78,1.78):
        beam("Loading track",GALV,(x,.23,-6.42),(x,.23,6.82),.16,.155)
    box("Cast loading table",STEEL,(0,.44,2.30),(3.58,.46,4.16),.03)
    roof=Quaternion((1,0,0),.082)
    for i in range(6 if detail else 2):
        count=6 if detail else 2
        x=-(8.92/2)+(i+.5)*8.92/count
        box("Half canopy over winch",ROOF if i%3 else DARK,(x,5.80,-2.57),
            (8.95/count,.13,5.05),.017,roof)
    for x,z,y,w,d in ((-3.03,4.86,1.03,1.48,1.52),(2.93,-5.32,.73,1.69,1.64),(.02,2.60,.90,2.26,1.93)):
        base=.65 if z==2.60 else .18
        box("Closed freight crate",CREOSOTE,(x,base+y*.5,z),(w,y,d),.043)
        if detail:
            for a in (-1,1):
                box("Corner timber binding",OXIDE,(x+a*w*.414,base+y*.54,z+d*.51),(.086,y+.02,.061),.012)
            beam("Diagonal shipping slat",CREAM,(x-w*.44,base+.12,z+d*.52),(x+w*.43,base+y-.12,z+d*.52),.104,.051)
    gutter(-4.5,4.5,5.66,-5.16,(-4.44,),detail)


def capture_source(name):
    editable = os.environ.get("MERIDIAN_BLEND_DIR")
    if editable:
        root = Path(editable)
        root.mkdir(parents=True, exist_ok=True)
        seen = {}
        for obj in bpy.context.scene.objects:
            finish, color = obj["finish"], obj["paint"]
            key = (finish,color)
            if key not in seen:
                mat = bpy.data.materials.new(f"{finish} · {color:06X}")
                srgb = [(color>>i & 255)/255 for i in (16,8,0)]
                linear = [v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in srgb]
                mat.diffuse_color = (*linear,1)
                mat.roughness = .40 if finish=="glass" else .78
                mat.metallic = .25 if finish in ("steel","sheet") else 0
                seen[key] = mat
            obj.data.materials.append(seen[key])
        bpy.ops.wm.save_as_mainfile(filepath=str(root/f"{name}.blend"), compress=True)
    return None


if __name__ == "__main__":
    for name, build in (("rail",lattice_rail_shop),("tide",tide_station),
                        ("hull",repair_cradle),("transit",transit_facade),("hoist",old_quay_loading_bank)):
        for detail in (False, True):
            suffix = "near" if detail else "far"
            pack(f"renewal-{name}-{suffix}",lambda:build(detail),prepare=capture_source)
