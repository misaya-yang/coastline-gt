"""Meridian's repair sheds, built over the original packing-store footings.

Blender -b --factory-startup --python-exit-code 1 -P tools/port-works/ropeworks.py
Local X follows the crane span. Loading is on +Z, the street return on -X.
"""
from pathlib import Path
import math
import sys

from mathutils import Quaternion

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from docks import bake_contact, tube
from inner_harbour import author_model, foundation
from model import box, beam, mesh, pack, facade, C, G, D

RUSSET = ('brick', 0xa06a50)
CLAY = ('brick', 0xb48b70)
CINDER = ('brick', 0x896454)
PALE = ('concrete', 0xc2b798)
TAR = ('sheet', 0x59605b)
OXIDE = ('steel', 0x985b39)
IRON = ('steel', 0x414e51)
MILLED = ('steel', 0x878c84)
ZINC = ('sheet', 0x77898b)


def north_lights(detail):
    """Three unequal saws spread over the full spinning floor, bearing on
    crosswise iron trusses. The glazed side of each tooth faces local -X.
    """
    for x, width, rise in [(-16.22, 10.38, 3.95), (-5.84, 12.16, 4.23), (6.32, 9.9, 3.4)]:
        base = 12.63
        ridge = base+rise
        cx = x+width*.5
        pitch = -math.atan2(rise, width)
        box('Folded zinc board', TAR, (cx,base+rise*.5,0),
            (math.hypot(width,rise)+.28,.23,23.56), .034, Quaternion((0,0,1),pitch))
        for s in (-1,1):
            z = s*11.53
            v = [(x,base-.02,z),(x+width,base-.02,z),(x,ridge,z)]
            pts = v + [(a,b,c-s*.42) for a,b,c in v]
            faces = [(0,1,2),(3,5,4),(0,3,4,1),(1,4,5,2),(2,5,3,0)]
            mesh('Tooth return wall', RUSSET, pts, faces if s>0 else
                 [tuple(reversed(t)) for t in faces],.019)
            beam('Ceramic coping on fire wall', PALE, (x,ridge+.17,z),(x+width,base+.17,z),.16,.68)
        # Continuous clerestory, with the supporting columns beyond the glass.
        box('Clerestory upstand',CINDER,(x,base+.34,0),(.53,.74,22.73))
        for j in range(4):
            z = (j-1.5)*5.52
            box('Wired daylight casement', G, (x+.12,base+.29+rise*.5,z),(.082,rise-.84,5.28),.011)
        for j in range(5):
            z = (j-2)*5.52
            box('Lattice bearing post', IRON, (x,base+rise*.5,z),(.38,rise,.29))
            beam('Truss bottom tie',IRON,(x,base,z),(x+width,base,z),.20)
            beam('Truss top tee',IRON,(x,ridge-.18,z),(x+width,base-.14,z),.23)
            if detail:
                beam('Truss diagonal tie',OXIDE,(x,ridge-.48,z),(x+width*.53,base,z),.108)
                beam('Truss hanger',MILLED,(x+width*.53,base,z),(x+width*.53,base+.47*rise,z),.081)
        for h in (base+.65,ridge-.11):
            box('Cast light rail', IRON, (x-.1,h,0),(.44,.19,23.42))
        if detail:
            for j in range(16):
                z=(j-7.5)*1.39
                beam('Glazing bar',MILLED,(x-.04,base+.71,z),(x-.04,ridge,z),.067)
                beam('Standing roof seam',MILLED,(x,ridge+.14,z),(x+width,base+.14,z),.068)


def crane_house(detail):
    foundation(33.5,25.2,.40)
    w,d=16.22,11.55
    # Goods doors and their 6.3 m deep pockets are cut out of the walls.
    doors=[(x,.43,5.13,5.0,'open' if i!=3 else 'shut',0x687572)
           for i,x in enumerate((-11.65,-3.9,3.9,11.65))]
    upper=[(x,7.13,11.62,5.45,'window',0) for x in (-11.65,-3.9,3.9,11.65)]
    facade('z',1,d,w,12.65,doors+upper,CLAY,.40,bay_depth=6.3,liner_offset=.21)
    facade('z',-1,d,w,12.65,upper+[(x,2.22,4.95,3.37,'window',0)
            for x in (-11.65,-3.9,3.9,11.65)],CINDER,.40,liner_offset=.21)
    # The long side used to be an uninterrupted wall at driver's eye height.
    # Deeply recessed windows, stone cills and paired pilasters return around
    # both corners. One hoist bay opens below a continuous shaft floor.
    for s in (-1,1):
        windows=[(z,6.81,11.53,4.03,'window',0) for z in (-8.1,-2.7,2.7,8.1)]
        windows += [(z,.46 if i==2 else 1.79,4.97,3.57 if i==2 else 3.22,
                     'open' if i==2 else 'window',0)
                    for i,z in enumerate((-8.1,-2.7,2.7,8.1))]
        facade('x',s,w,d,12.65,windows,RUSSET,.40,bay_depth=4.42,liner_offset=.19)
        for z in (-10.91,-5.4,0,5.4,10.91):
            box('Side buttress',CINDER,(s*w,6.44,z),(.89,12.53,.64),.032)
            box('Stone bearing pad',PALE,(s*w,12.51,z),(1.14,.44,.95),.032)
            box('Pier plinth',C,(s*w,1.02,z),(1.04,1.35,.91),.031)
            if detail:
                for h in (4.61,10.02):
                    box('Cast tie plate',IRON,(s*(w+.48),h,z),(.106,.58,.34),.025)
        for z in (-8.1,-2.7,2.7,8.1):
            box('Soldier course',CINDER,(s*w,11.78,z),(.62,.44,4.41))
            box('Glazing support steel',MILLED,(s*(w-.10),9.33,z),(.24,.106,4.03))
        for h,b,t in [(5.69,.76,.24),(6.17,.48,.19),(12.38,1.02,.16)]:
            box('Side string course',PALE,(s*w,h,0),(b,t,22.97),.015)
        for z in (-10.61,10.61):
            tube('Cast rainwater head and downpipe', IRON, (s*(w+.48),.42,z),
                 (s*(w+.48),12.53,z),.107,10 if detail else 6)
        for x in (-15.66,-7.79,0,7.79,15.66):
            box('Rail face column',CINDER,(x,6.53,s*d),(.82,12.23,.95),.032)
            for h in (.83,5.66,12.39):
                box('Pier impost',PALE,(x,h,s*d),(1.15,.45,1.08),.029)
        for h in (5.67,12.44):
            box('Raking cornice',PALE,(0,h,s*d),(32.54,.24,.70),.019)
    box('Shaft level',C,(0,5.72,0),(31.84,.42,22.69))
    for x in (-15.41,-7.79,0,7.79,15.41):
        beam('Loading canopy shoe',IRON,(x,5.62,d),(x,5.27,15.94),.27,.31)
        beam('Canopy tension stay',IRON,(x,8.37,d+.35),(x,5.42,15.81),.097)
        if detail:
            for h in (1.2,3.44):
                box('Wagon stop',D,(x,h,d+.49),(.39,.52,.18),.036)
    box('Pitched iron loading canopy',ZINC,(0,5.56,13.84),(32.86,.19,4.72),.021,
        Quaternion((1,0,0),.09))
    box('Drip moulding',OXIDE,(0,5.24,16.11),(33.09,.32,.33))
    north_lights(detail)


if __name__ == '__main__':
    for detail in (False,True):
        pack('inner-ropeworks-'+('near' if detail else 'far'),
             lambda:author_model(crane_house,detail),prepare=bake_contact)
