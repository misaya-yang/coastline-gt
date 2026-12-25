"""Build the original North Transfer inspection shed and the two return-side facilities.

~/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
    --python-exit-code 1 --python tools/port-works/roadside.py
Optionally set MERIDIAN_BLEND_DIR to save editable .blend scenes.
"""
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))

from math import atan2
from mathutils import Quaternion
from model import C, D, G, beam, box, facade, pack
from docks import bake_contact, marker, tank, tube

FRAME = ("steel", 0x435953)
ZINC = ("steel", 0x9b9c8b)
OCHRE = ("steel", 0xb38740)
SHEET = ("sheet", 0x68827c)
CAST = ("steel", 0x67615a)
PALE = ("sheet", 0xa2a395)
ENAMEL = ("steel", 0x425f64)
OXIDE = ("steel", 0x8c5e4a)
BRICK = ("brick", 0xad8470)


def roll_post(x, z, y=.04):
    box("Bollard plinth", C, (x, y+.04, z), (.36, .17, .37), .022)
    tube("Filled bollard", OCHRE, (x, y+.08, z), (x, y+.86, z), .084, 10)
    tube("Raised worn collar", FRAME, (x, y+.60, z), (x, y+.701, z), .090, 10)


def gutter(x0, x1, y, z, drops, base=.05):
    for top, offset, height in ((y, 0, .19), (y+.079, .084, .061)):
        box("Folded gutter lip", ENAMEL, ((x0+x1)/2, top, z+offset), (x1-x0, height, .158), .013)
    for x in drops:
        tube("Rain leader", ENAMEL, (x, base, z+.13), (x, y-.13, z+.13), .083, 9)
        tube("Gutter throat", ENAMEL, (x, y-.19, z+.13), (x, y, z), .083, 9)
        for h in (base+.49, y*.54, y-.36):
            tube("Downpipe clamp", CAST, (x,h,z+.13), (x,h+.063,z+.13), .096, 9)


def inspection_shed():
    """Three bays under a tapered canopy with an enclosed sample room to the right."""
    box("Transport court grade beam", C, (0,-.20,0), (23.8,.60,11.6), .028)
    box("Scissor lift repair floor", C, (-2.96,.16,2.44), (15.38,.18,6.20), .028)
    # The far wall closes only two work areas. The approach sees through the west
    # inspection bay and reads the separate room and the container at its rear.
    facade("z", -1, 5.15, 11.24, 5.47, [
        (-5.12,.25,4.23,4.08,"open",0),
        (1.21,.26,3.91,3.56,"shut",0x82907e),
        (8.62,1.58,3.89,3.42,"window",0),
    ], PALE, .20)
    facade("x", 1, 11.18, 5.18, 5.63, [
        (-2.41,1.46,3.61,2.88,"window",0),
        (1.97,.24,2.88,1.37,"shut",0x657571),
    ], BRICK, .20)
    facade("z", 1, 3.15, 11.22, 4.54, [
        (-6.97,.23,3.72,6.22,"open",0),
        (1.05,.23,3.83,5.07,"shut",0x697a74),
        (8.09,1.70,3.40,4.81,"window",0),
    ], PALE, .20)
    for x in (-10.84,-4.26,3.04,10.85):
        box("Load-spreading pedestal", C, (x,.275,5.16), (.84,.48,.89), .037)
        box("Bolted column plate", CAST, (x,.52,5.16), (.49,.08,.53), .011)
        beam("Tapered canopy king post", FRAME, (x,.55,5.16), (x,4.85,5.16), .34,.45,.021)
        beam("Knee brace", ENAMEL, (x,3.52,5.16), (x,4.77,3.47), .141,.20,.012)
        beam("Tapered primary roof span", FRAME, (x,5.49,-5.31), (x,4.92,5.67), .30,.39,.016)
        for t in (-.15,.15):
            roll_post(x+t*1.62, 5.72)
    for z in (-5.44,-2.57,1.50,3.93,5.48):
        y = 5.4-.051*z
        beam("Purlin", ZINC, (-11.84,y,z), (11.84,y,z), .121,.17,.009)
    drop = atan2(.57,11.0)
    for j in range(19):
        x=-11.78+(j+.5)*1.24
        finish = ("sheet", (0x718681,0x7a8680,0x677e76,0x778989,0x6e8385)[(j*3+j//6)%5])
        box("Overlapped cold-rolled roof tray",finish,(x,5.38,.08),(1.252,.13,11.48),.011,Quaternion((1,0,0),drop))
        beam("Raised standing deck seam", ZINC,(x-.597,5.76,-5.59),(x-.597,5.17,5.72),.035,.042)
    gutter(-12,12,5.105,5.73,(-10.85,10.85))
    for x, number in ((-7.28,17),(0,18)):
        marker(number,x,4.68,5.54)
        box("Opal task light", ("glass",0xffe9c2),(x,4.83,4.68),(2.52,.10,.19),.019)
    # A ribbed equipment cage and its pallet show through the open lane.
    x,z=-7.15,1.33
    box("Equipment pallet",CAST,(x,.25,z),(2.13,.18,1.29),.021)
    box("Test instrumentation",ENAMEL,(x,1.1,z),(1.89,1.55,.99),.032)
    for q in range(8):
        box("Equipment pressed fin",ZINC,(x-.85+.24*q,1.10,z+.519),(.05,1.42,.068),.008)
    box("Detached lane scale console", FRAME, (1.75,.76,3.76), (.64,1.38,.61), .023)
    box("Scale console display", G, (1.75,1.248,4.079), (.46,.27,.041), .008)


def reclamation():
    """Brick pumphouse, paired reclaim receivers, stairs and a header gallery."""
    box("Machine base", C, (-.9,-.17,0), (15.9,.73,17.4), .042)
    facade("z", -1, 5.75, 6.72, 6.75, [
        (-3.81,.30,4.35,3.86,"open",0),
        (2.64,2.19,5.29,3.60,"window",0),
    ], BRICK,.23)
    facade("x", 1, 6.61, 5.83, 6.77, [
        (-3.35,2.24,5.19,2.41,"window",0),
        (.52,.23,4.66,3.45,"shut",0x606c65),
        (4.0,2.24,5.18,2.30,"window",0),
    ], BRICK,.23)
    facade("x",-1,6.67,5.83,6.76,[(-2.4,.24,4.72,4.55,"shut",0x556462)],BRICK,.23)
    facade("z",1,5.81,6.72,6.76,[(-2.75,2.14,5.32,4.18,"window",0)],BRICK,.23)
    for x in (-6.2,-.52,5.23):
        box("Brick return pier", BRICK,(x,3.72,-5.84),(.58,6.05,.40),.018)
        box("Runoff stone shoe", C,(x,.55,-6.01),(.83,.56,.43),.024)
    for sign in (-1,1):
        box("Pitched black standing seam roof",("sheet",0x53615e),(0,7.35,sign*3.09),(13.84,.17,6.51),.017,
            Quaternion((1,0,0),sign*atan2(1.15,6.18)))
    box("Folded ridge cap",FRAME,(0,8.02,0),(13.9,.18,.31),.015)
    gutter(-6.91,6.91,6.73,-6.13,(-6.27,5.64))
    # Two different receivers, one bearing a ladder and header access platform.
    for j,(x,z,rad,height) in enumerate(((-6.51,5.57,1.29,8.37),(-3.36,6.68,1.03,6.42))):
        box("Receiver concrete pad",C,(x,.21,z),(rad*2.65,.36,rad*2.57),.029)
        tank(x,.39,z,rad,height)
        for y in (.82,height-.22,height+.25):
            tube("Tank welded ring",OXIDE,(x,y,z),(x,y+.095,z),rad+.022,16)
        tube("Top relief flange", OXIDE,(x,height+.67,z),(x,height+.86,z),.32,11)
        tube("Pressure relief line", ZINC,(x,height+.85,z),(x,height+1.41,z),.096,10)
        tube("Receiver supply takeoff", ENAMEL,(x,2.52,z),(x,2.52,z+rad+1.11),.24,13)
        tube("Closed valve flange", OXIDE,(x,2.52,z+rad+.56),(x,2.52,z+rad+.72),.325,13)
    pipe_z, pipe_y = 7.34,5.53
    for x in (-8.77,-2.15,5.99):
        box("Independent pipe-rack foundation", C, (x,.09,pipe_z), (.91,.48,1.05),.022)
        beam("Pipe-rack uprights", FRAME, (x,.28,pipe_z), (x,6.02,pipe_z), .23,.32,.017)
        beam("Pipe-rack crossarm", ZINC, (x,5.91,pipe_z-1.13), (x,5.91,pipe_z+.39), .26,.31,.016)
    for offset,rad in ((-.39,.215),(.07,.162)):
        z=pipe_z+offset
        tube("Span of reclaim lines",ZINC,(-8.77,pipe_y,z),(5.99,pipe_y,z),rad,13)
        tube("Return to the pumping floor",ENAMEL,(5.99,pipe_y,z),(5.99,1.54,z),rad,13)
        tube("External pipe coupling",OXIDE,(-1.76,pipe_y,z),(-1.56,pipe_y,z),rad+.059,13)
    steps=12
    for j in range(steps):
        x=2.45-j*.256
        box("Open galvanized tread",ZINC,(x,.22+j*.181,-7.19),(.266,.101,.99),.011)
    a,b=(2.66,.13,-7.19),(-.68,2.31,-7.19)
    for k in (-1,1):
        side=.505*k
        beam("Open stair stringer",FRAME,(a[0],a[1],a[2]+side),(b[0],b[1],b[2]+side),.107,.16,.012)
        beam("Stair handrail", OCHRE,(a[0],a[1]+1,a[2]+side),(b[0],b[1]+1,b[2]+side),.065)
    box("Steel landing",CAST,(-1.27,2.37,-6.95),(1.41,.166,1.68),.023)
    # The old pressure plant has one thin masonry flue beside the low roof.
    tube("Brick-lined flue",BRICK,(4.78,6.15,3.93),(4.78,12.42,3.93),.61,16)
    for y,radius in ((7.75,.68),(10.93,.645),(12.27,.73)):
        tube("Flue belt",OXIDE,(4.78,y,3.93),(4.78,y+.21,3.93),radius,16)
    for x in (-6.02,-1.63,6.63):
        roll_post(x,-6.38)


def pilot_house():
    """Independent pilot watch and floodgate equipment at the last turn."""
    box("Old raised vessel wash footing", C,(-.4,-.13,-.02),(10.20,.66,8.62),.038)
    box("Seaward pump room",BRICK,(-1.86,1.61,-.42),(6.18,2.85,6.92),.021)
    box("Pump-room projecting slab",C,(-1.86,3.12,-.42),(6.54,.24,7.30),.022)
    # Glazing above the working pump room is low enough to see the sea and road.
    facade("z",1,2.95,4.49,5.69,[
        (-2.21,3.52,5.32,3.25,"window",0),(2.13,3.52,5.32,3.18,"window",0)
    ],PALE,3.22)
    facade("x",-1,4.50,2.97,5.68,[(.33,3.58,5.25,3.90,"window",0)],PALE,3.22)
    facade("x",1,4.50,2.97,5.69,[(-.51,3.27,5.33,1.79,"shut",0x7d867e)],PALE,3.22)
    facade("z",-1,2.98,4.51,5.69,[(-2.04,3.74,5.17,3.63,"window",0)],PALE,3.22)
    box("Pilots' roof overhang",ENAMEL,(-.03,5.78,.07),(10.42,.19,7.26),.030)
    box("Road-facing sunshade",FRAME,(-.04,5.41,3.39),(9.22,.15,1.02),.018)
    box("Dark floodgate door frame",FRAME,(-1.57,1.57,3.07),(2.66,2.49,.20),.028)
    box("Blue floodgate operation doors",SHEET,(-1.57,1.55,3.20),(2.41,2.28,.12),.025)
    for x in (-2.64,-1.57,-.50):
        box("Folded door longitudinal",ZINC,(x,1.53,3.286),(.075,2.24,.048),.009)
    # Concrete piers and buttressed flight support the external access.
    for x in (1.91,4.03):
        box("Overhang pier", C, (x,1.71,2.54),(.52,3.43,.55),.043)
    for i in range(16):
        z=4.20-i*.44
        box("Exposed access tread",C,(5.10,.12+i*.192,z),(1.16,.148,.464),.021)
    for x in (4.56,5.66):
        beam("Access stair stringer", FRAME,(x,.06,4.53),(x,3.13,-2.69),.17,.16,.011)
        beam("Stair outer handrail", ENAMEL,(x,1.05,4.53),(x,4.06,-2.69),.055,.055,.012)
        for i in (0,4,8,12,15):
            z=4.20-i*.44
            beam("Stair guard stanchion",ENAMEL,(x,.17+i*.19,z),(x,1.10+i*.192,z),.045)
    box("Top stair landing",C,(4.22,3.16,-2.94),(2.92,.21,1.19),.025)
    tube("Lean radio mast",ZINC,(3.28,5.78,-.91),(3.23,10.56,-.91),.066,9)
    tube("Radio canister",FRAME,(3.23,10.14,-.91),(3.23,10.51,-.91),.129,9)
    for y in (8.86,9.88,10.48):
        beam("Mast yard",ZINC,(2.39,y,-.91),(4.12,y,-.91),.057)
    for s in (-1,1):
        beam("Mast bearer", FRAME,(3.23,8.71,-.91),(3.23+s*1.21,5.91,-.91),.040)
    gutter(-4.97,5.07,5.73,3.67,(-4.17,))
    roll_post(-3.02,3.68)
    roll_post(-.19,3.68)


if __name__ == "__main__":
    pack("inspection", inspection_shed, prepare=bake_contact)
    pack("reclamation", reclamation, prepare=bake_contact)
    pack("pilot", pilot_house, prepare=bake_contact)
