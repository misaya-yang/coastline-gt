"""Author the five-storey wool bond and the roof machinery above its loading street.

MERIDIAN_BLEND_DIR=/path/to/work Blender -b -t 3 -P tools/port-works/woolstore.py
Local Z faces the freight approach. Sills, walls, canopies and hoist beams are
separate, editable parts. The two geometry tiers share their bearing lines.
"""
from pathlib import Path
import math
import sys
from mathutils import Quaternion

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from docks import bake_contact, tube
from inner_harbour import author_model, foundation
from model import box, beam, facade, mesh, pack, C, D, G
from north_ward import canopy

CLAY = ('brick', 0xbd8666)
BOND = ('brick', 0x98644b)
ASHLAR = ('concrete', 0xd7c9a3)
LEAD = ('sheet', 0x546468)
IRON = ('steel', 0x485554)
VERDIGRIS = ('steel', 0x628384)
GOLD = ('steel', 0xb18c57)


def pitched_roof(x, span, base, rise, depth, detail):
    half = span * .5
    for side in (-1, 1):
        z = side * depth
        profile = [(x-half,base,z), (x+half,base,z), (x,base+rise,z)]
        # A thick firebreak projects above the slate. Close the return faces.
        pts = profile + [(u,v,w-.48*side) for u,v,w in profile]
        faces = [(0,1,2),(3,5,4),(0,3,4,1),(1,4,5,2),(2,5,3,0)]
        mesh('Flush gabled firebreak', CLAY, pts, faces if side == 1 else
             [tuple(reversed(f)) for f in faces], .027)
        for s in (-1,1):
            beam('Dressed gable coping', ASHLAR, (x+s*half,base+.04,z-side*.19),
                 (x,base+rise+.04,z-side*.19), .29,.81,.022)
        box('Gable louvre reveal', D, (x,base+1.08,z+side*.035), (2.61,1.39,.108))
        for i in range(6 if detail else 3):
            box('Loft ventilation grille',IRON,(x,base+.54+i*(.214 if detail else .527),z+side*.119),
                (2.47,.115,.136))
        roof_angle = math.atan2(rise, half)
        rot = Quaternion((0,0,1), -side*roof_angle)
        box('Pitched slate boarding', LEAD, (x+side*half*.5,base+rise*.5-.18,0),
            (math.hypot(half,rise)+.09,.29,depth*2-.64), .032, rot)
        for dz in (-5.82,1.52,6.3):
            box('North light over sorting floor', G, (x+side*half*.53,base+rise*.47+.02,dz),
                (half*.62,.18,2.11), .025, rot)
    beam('Ridge lead',IRON,(x,base+rise-.12,-depth),(x,base+rise-.12,depth),.26,.28)


def show_lift(detail):
    # A sheltered sack lift with open timber doors, recessed loading stages
    # and a reeved pulley. The jib ends over the wagon road outside the roof.
    x = -2.08
    for i in range(4):
        h = 5.59 + 3.26*i
        box('Open goods floor with nosing',ASHLAR,(x,h-.1,11.56),(3.49,.23,2.43),.024)
        for s in (-1,1):
            box('Planked folding leaf',VERDIGRIS,(x+s*1.54,h+1.29,11.90),(.18,2.61,1.27),.025)
            beam('Sack landing bracket',IRON,(x+s*1.17,h-.85,11.12),
                 (x+s*1.17,h-.19,12.57),.133,.172)
        if detail:
            for dz in (11.52,12.41):
                for s in (-1,1):
                    beam('Landing guard post',IRON,(x+s*1.63,h,dz),(x+s*1.63,h+1.14,dz),.063)
            for level in (.59,1.14):
                beam('Removable safety rail',IRON,(x-1.65,h+level,12.45),(x+1.65,h+level,12.45),.054)
    for s in (-1,1):
        u=x+s*1.73
        beam('Cathead hanger',IRON,(u,20.38,11.1),(u,18.93,14.75),.147,.189)
        beam('Cast sack lift bracket',IRON,(u,18.91,11.04),(u,18.91,14.88),.148,.25)
    box('Sack lift pentice',LEAD,(x,19.12,13.02),(4.32,.28,4.12),.024,Quaternion((1,0,0),.084))
    box('Timber cathead',GOLD,(x,18.70,13.6),(.48,.51,5.91),.022)
    tube('Sheave',IRON,(x-.4,18.52,16.22),(x+.4,18.52,16.22),.39,16 if detail else 8)
    for sign in (-1,1):
        beam('Fall chain',IRON,(x,18.52,16.22+sign*.3),(x,7.93,16.22+sign*.12),.046)
    box('Travelling hook',GOLD,(x,7.81,16.22),(.37,.41,.46),.032)


def wool_bond(detail):
    w,d,h=16.34,11.24,18.96
    foundation(33.32,23.48,.45)
    bays=(-12.75,-7.25,-2.08,3.14,8.21,13.39)
    doors=[(x,.46,4.69,3.68,'open' if j in (0,2,4) else 'shut',0x476463) for j,x in enumerate(bays)]
    high=[(x,5.6+3.26*j if x==-2.08 else 6.19+3.26*j,8.22+3.26*j,
           2.99 if x==-2.08 else 2.32,'open' if x==-2.08 else 'window',0)
          for x in bays for j in range(4)]
    # Keep a cavity in the 510 mm bonded masonry between pane and backing.
    # A near-flush liner shimmers through the glazing from the viaduct.
    facade('z',1,d,w,h,doors+high,CLAY,.44,bay_depth=5.3,liner_offset=.15)
    facade('z',-1,d,w,h,[(x,6.23+3.26*j,8.2+3.26*j,2.92,'window',0)
           for x in (-10.88,0,10.88) for j in range(4)],BOND,.44,liner_offset=.15)
    for s in (-1,1):
        windows=[(z,5.89+3.26*j,8.11+3.26*j,2.59,'window',0)
                 for z in (-6.84,-2.25,2.27,6.84) for j in range(4)]
        facade('x',s,w,d,h,windows,CLAY,.44,liner_offset=.15)
        for z in (-10.62,-4.58,4.58,10.62):
            box('Engaged fire piers',BOND,(s*w,9.91,z),(.92,19.14,.72),.047)
            box('Dressed pier capital',ASHLAR,(s*w,19.44,z),(1.09,.29,.92),.028)
        for y in (1.15,5.32,18.76):
            box('Side return stonework',ASHLAR,(s*w,y,0),(.98,.34,22.57),.024)
    for x in (-15.89,-9.98,-4.7,.49,5.73,10.82,15.89):
        box('Bonded pier between wagon doors',BOND,(x,9.68,d),(.78,18.87,.94),.034)
        for y in (.89,5.27,18.6):
            box('Projecting sandstone capital',ASHLAR,(x,y,d),(1.08,.46,1.33),.035)
        if detail:
            for y in (7.76,11.02,14.28,17.54):
                box('Iron floor tie plate',IRON,(x,y,d+.485),(.32,.49,.103),.035)
    for y in (5.37,8.92,12.18,15.44,18.72):
        box('Sorting floor carried by the masonry walls',C,(0,y,-.27),(31.97,.29,21.17))
        for a,b in ((-16.55,-4.44),(.34,16.55)):
            box('Recessed stringcourse on each bay',ASHLAR,((a+b)*.5,y,d), (b-a,.21,.63),.022)
    for x in bays:
        if x==-2.08: continue
        for j in range(4):
            y=8.29+3.26*j
            box('Soldier arch head',BOND,(x,y,d+.09),(2.95,.31,.32),.019)
            if detail:
                box('Keystone',ASHLAR,(x,y+.04,d+.19),(.32,.44,.32),.022)
        if x in (-12.75,8.21):
            for k in range(2):
                box('Pressed bale stack',('steel',0xb6a589),(x-.52+k*1.27,1.02,10.13),(1.21,1.16,1.57),.049)
    # The middle gable is carried on the lift piers. Its enclosed
    # winding floor and lookout rise above the adjoining sorting lofts.
    for x in (-10.76,10.76):
        pitched_roof(x,10.75,h,3.56,d,detail)
    for side in (-1,1):
        box('Winding loft side return',BOND,(side*5.13,21.37,0),(.47,4.84,22.45))
        front=side*(d-.24)
        for x in (-4.85,-1.6,1.6,4.85):
            box('Tall lift head pier',CLAY,(x,21.34,front),(.91,4.96,.54),.025)
            box('Pier head',ASHLAR,(x,23.52,front),(1.05,.37,.87),.021)
        for x in (-3.215,0,3.215):
            box('Set-back lantern sash',G,(x,21.58,front-side*.37),(2.62,3.09,.16),.016)
            for y in (20.46,21.67,22.95):
                box('Loft transom',IRON,(x,y,front-side*.19),(2.53,.109,.17))
            if detail:
                for j in (-1,1):
                    box('Loft casement mullion',IRON,(x+j*.46,21.67,front-side*.19),(.075,2.65,.17))
        for y in (19.53,23.46):
            box('Headwall string course',CLAY,(0,y,front),(10.7,1.14,.51))
    pitched_roof(0,10.75,23.98,3.82,d,detail)
    # The inspection galleries bear on the cast ties between the sashes.
    for a,b,y in ((-16.19,-3.71,8.92),(-.42,16.31,15.44)):
        box('Inspection catwalk floor',VERDIGRIS,((a+b)/2,y,d+.91),(b-a,.23,1.91),.024)
        for offset in (.57,1.18):
            beam('Guard rail',IRON,(a,y+offset,d+1.77),(b,y+offset,d+1.77),.071)
        n=math.ceil((b-a)/2.37)
        for j in range(n+1):
            x=a+(b-a)*j/n
            beam('Gallery stanchion',IRON,(x,y,d+1.77),(x,y+1.21,d+1.77),.095)
            beam('Tie back to masonry',IRON,(x,y-1.03,d-.04),(x,y-.12,d+1.64),.142,.18)
        for x in (a,b):
            beam('Return guard',IRON,(x,y+1.17,d),(x,y+1.17,d+1.77),.074)
    for a,b in ((-15.78,-4.56),(.52,15.71)):
        canopy(3,a,b,d,4.31,4.89,VERDIGRIS,detail)
    show_lift(detail)
    # Offset brick stair and tank enclosure. The open side slots are
    # outside the sawtooth envelope, with a cast edge retaining the parapet.
    x,z=-12.92,-7.86
    box('Accumulator tower',BOND,(x,21.68,z),(5.73,6.02,5.72),.06)
    box('Maintenance gallery corbel',ASHLAR,(x,24.31,z),(6.41,.43,6.31),.047)
    box('Inlet tank enclosure',IRON,(x,25.44,z),(5.21,1.87,5.28),.067)
    tube('Riveted roof reservoir',VERDIGRIS,(x,26.58,z),(x,30.26,z),2.77,22 if detail else 14)
    for y in (26.92,28.47,30.25):
        tube('Reservoir hoop',IRON,(x,y,z),(x,y+.13,z),2.88,22 if detail else 14)
    tube('Tank vent',GOLD,(x,30.26,z),(x,31.45,z),.187,10)
    for u in (-1,1):
        for v in (-1,1):
            box('Stone gallery upright',ASHLAR,(x+u*2.56,25.48,z+v*2.55),(.49,1.92,.47),.025)
        for j in range(4):
            box('Gallery air intake',VERDIGRIS,(x+u*2.66,24.87+.36*j,z),(.36,.13,4.7))
    box('Parapet drip cap',LEAD,(x,26.58,z),(6.31,.41,6.3),.041)


if __name__ == '__main__':
    for detail in (False,True):
        suffix='near' if detail else 'far'
        pack('inner-wool-bond-'+suffix,lambda:author_model(wool_bond,detail),prepare=bake_contact)
