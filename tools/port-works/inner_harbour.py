"""Blender source for Port Meridian's dock buildings and worker street."""
import math
from pathlib import Path
import sys

import bpy
from mathutils import Quaternion

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from docks import bake_contact, tube
from model import C, D, G, beam, box, facade, mesh, pack
from renewal import gutter

BRICK = ("brick", 0xb08168)
DARK_BRICK = ("brick", 0x956e5b)
PALE = ("concrete", 0xb9ab90)
STEEL = ("steel", 0x617370)
ZINC = ("steel", 0x939d90)
OXIDE = ("steel", 0xa77353)
TAR = ("sheet", 0x67716a)
SLATE = ("sheet", 0x586664)
SHEET = ("sheet", 0x84918a)
WOOD = ("steel", 0x77765f)


def foundation(width, depth, raised=.27):
    box("Keyed footing into the apron", C, (0, raised-.69, 0),
        (width, 1.38, depth), .06)
    box("Slab with cast loading edge", PALE, (0, raised-.04, 0),
        (width-.15, .16, depth-.14), .028)


def gable(width, length, eave, rise, z=0, detail=False, tint=TAR, wall=None):
    angle = math.atan2(rise, width*.5)
    depth = length + .56
    for side in (-1, 1):
        rot = Quaternion((0,0,1), -side*angle)
        dx = side*width*.25
        box("Sloped roof sheets", tint, (dx,eave+rise*.5,z),
            (math.hypot(width*.5,rise)+.28,.21,depth), .036, rot)
        if detail:
            for i in range(math.floor(depth/1.42)):
                p=z-depth*.5+(i+.61)*1.42
                beam("Fold seam", ZINC, (0,eave+rise+.118,p),
                     (side*width*.5,eave+.12,p), .043, .061)
        beam("Eave flashing", tint, (side*width*.5,eave,z-depth*.5),
             (side*width*.5,eave,z+depth*.5), .16,.25,.022)
    beam("Parapet ridge", tint, (0,eave+rise+.02,z-depth*.5),
         (0,eave+rise+.02,z+depth*.5), .16,.24,.022)
    for side in (-1, 1):
        end=z+side*length*.5
        triangle=[(-width*.49,eave,end),(width*.49,eave,end),(0,eave+rise,end)]
        mesh("Gable head enclosure",wall or tint,triangle,[(0,1,2) if side==1 else (2,1,0)])


def arch(label, finish, x, y, z, radius, inner, depth=.43):
    # Separate voussoirs span a real opening in the loading face.
    for i in range(11):
        a=i*math.pi/11+.003
        b=(i+1)*math.pi/11-.003
        def point(r, angle, zz):
            return (x+r*math.cos(angle),y+r*math.sin(angle),z+zz)
        pts=[point(r,angle,v) for v in (-depth*.5,depth*.5)
             for r,angle in ((inner,a),(radius,a),(radius,b),(inner,b))]
        mesh(label,finish,pts,[(0,3,2,1),(4,5,6,7),(0,1,5,4),
                               (1,2,6,5),(2,3,7,6),(3,0,4,7)],.018)


def quay_store(detail):
    """Masonry loading shed with open goods doors and a later rail canopy."""
    foundation(33.5,25.2,.40)
    width,depth=16.22,11.55
    openings=[(x,.39,4.93,4.55,"open",0) for x in (-10.52,-3.52,3.49)]
    openings+=[(10.65,.39,4.80,4.46,"shut",0x788078)]
    openings+=[(x,6.02,8.1,2.9,"window",0) for x in (-12.9,-7.8,-2.56,2.62,7.83,12.85)]
    facade("z",1,depth,width,9.06,openings,BRICK,.38)
    facade("z",-1,depth,width,9.06,
           [(x,3.9,6.58,3.09,"window",0) for x in (-9.4,0,9.4)],DARK_BRICK,.38)
    for side in (-1,1):
        facade("x",side,width,depth,9.06,
               [(-4.3,4.4,7.69,3.32,"window",0),(3.58,4.39,7.7,3.15,"window",0)],BRICK,.38)
    for x in (-13.98,-7.06,.02,7.04,14.63):
        box("Cast loading pier cushion",PALE,(x,.73,depth+.18),(.95,.72,.71),.047)
        box("Projecting bonded pier",BRICK,(x,4.43,depth+.115),(.67,7.24,.49),.043)
    for x in (-10.52,-3.52,3.49,10.65):
        # A fire wall and cargo sit behind the opened leaf, under the roof.
        box("Inner loading-bay masonry return",DARK_BRICK,(x+2.38,2.51,7.66),
            (.41,4.67,7.3),.025)
        box("Recessed cargo bank",D,(x,2.70,4.24),(4.27,4.66,.35),.026)
        if x<9:
            for i in range(2 if detail else 1):
                box("Timber-freight stack",WOOD,(x-.81+i*1.32,1.04+.14*i,8.36-i*1.49),
                    (1.28,1.30+.27*i,1.66),.022)
    box("Flat deck roof",TAR,(0,9.18,0),(33.18,.26,24.21),.052)
    for x,z,w in [(-7.9,-2.56,10.1),(7.8,2.25,12.36)]:
        box("Raised roof monitor walls",SHEET,(x,9.87,z),(w,1.15,6.55),.034)
        box("Glazed roof monitor",G,(x,10.02,z+3.28),(w-.48,.63,.16),.025)
        box("Roof monitor lid",SLATE,(x,10.55,z),(w+.37,.22,7.08),.036)
    for x in (-15.15,-7.47,.78,8.05,15.1):
        box("Canopy column shoe",C,(x,.44,15.1),(.76,.62,.79),.034)
        beam("Flared canopy standard",STEEL,(x,.73,15.1),(x,4.77,15.1),.20,.32,.022)
        beam("Canopy knee brace",OXIDE,(x,3.85,15.1),(x,4.83,13.19),.116,.137,.016)
    box("Later flap canopy",SHEET,(0,4.96,13.72),(32.5,.24,5.3),.043,
        Quaternion((1,0,0),.055))
    gutter(-16.88,16.88,4.86,16.12,(-15.82,15.58),detail)
    for j in range(3):
        box("Loading edge step",C,(0,.332-j*.105,12.08+j*.36),
            (19.8-j*.14,.19,.42),.030)


def open_workshop(detail):
    """Welded repair hall with visible doors open onto the freight court."""
    foundation(29.1,30.55,.24)
    w,z=13.8,14.39
    for row in (-11.30,-3.75,3.97,11.84):
        for side in (-1,1):
            x=side*w
            box("Steel column footing and anchor block",C,(x,.42,row),(.93,.66,1.12),.045)
            beam("Tapered welded column",STEEL,(x,.72,row),(x,6.77,row),.40,.57,.022)
            beam("Welded haunch",STEEL,(x,5.03,row),(side*11.4,6.76,row),.229,.44,.022)
        beam("Portal transverse tie",OXIDE,(-w,6.63,row),(w,6.63,row),.28,.59,.027)
    for side in (-1,1):
        x=side*13.03
        beam("Travelling hoist rail",ZINC,(x,5.88,-z),(x,5.88,z),.15,.26,.02)
    for x in (-8.09,2.42,10.59):
        box("Repair worktable concrete well",C,(x,.57,1.14),(3.61,.62,6.16),.085)
        for q in (-1.83,1.83):
            beam("Pipe cradle axle",OXIDE,(x-1.63,.89,q),(x+1.63,.89,q),.17,.36)
    beam("Open overhead travelling girder",OXIDE,(-13.48,6.03,2.30),(13.48,6.03,2.30),.30,.50)
    box("Trolley machinery",STEEL,(4.44,6.13,2.30),(1.64,.72,.98),.055)
    tube("Suspended chain",ZINC,(4.44,6.01,2.34),(4.44,3.67,2.34),.046,10)
    gable(28.61,30.28,6.89,1.82,detail=detail,tint=SHEET)
    # A raised ventilation monitor over the working pit and exhaust
    # scrubbers carried by independent frames on the outer two bents.
    box("Daylight curb",SLATE,(0,8.66,0),(10.8,1.49,27.29),.034)
    for side in (-1,1):
        box("Strip clerestory",G,(side*5.18,10.66,0),(.18,2.52,26.91),.018)
        box("End clerestory",G,(0,10.66,side*13.49),(10.41,2.52,.17),.018)
        for zpost in (-13.51,-9.53,-5.2,0,5.2,9.53,13.51):
            box("Riveted upright",STEEL,(side*5.28,10.46,zpost),(.27,3.05,.21))
        for xpost in (-3.51,-1.13,1.13,3.51):
            box("Daylight sash",STEEL,(xpost,10.65,side*13.61),(.16,2.62,.22))
        for ht in (9.46,11.71):
            box("Head and sill rail",ZINC,(0,ht,side*13.58),(10.76,.20,.35))
    gable(11.66,27.89,11.82,1.91,detail=detail,tint=SLATE)
    for row in (-11.30,-3.75,3.97,11.84):
        for side in (-1,1):
            beam("Daylight roof seat",STEEL,(side*5.07,6.63,row),(side*5.07,9.36,row),.25)
    for i,x in enumerate((-8.69,-11.66)):
        top=20.17-i*2.65
        for row in (-11.30,-3.75):
            beam("Scrubber upright",STEEL,(x,6.61,row),(x,12.48,row),.32)
            beam("Process wind brace",STEEL,(x,9.31,row),(x,12.35,-7.52),.195)
        beam("Cleaning stage support",STEEL,(x,12.38,-11.49),(x,12.38,-3.46),.61,.45)
        tube("Fume collector",OXIDE,(x,12.41,-7.52),(x,top-3.18,-7.52),1.31,16 if detail else 9)
        tube("Flue",STEEL,(x,top-3.18,-7.52),(x,top,-7.52),.64,12)
        for h in (12.72,top-3.26):
            tube("Hopper weld",ZINC,(x,h,-7.52),(x,h+.19,-7.52),1.39,12)
        tube("Duct",ZINC,(x,13.46,-7.52),(x,13.46,-3.76),.46,10)
        tube("Duct bend",ZINC,(x,13.46,-3.76),(x,7.01,-3.76),.46,10)
    facade("z",-1,z,w,6.94,[(-6.93,4.48,6.35,5.46,"window",0),
                              (6.87,4.5,6.35,5.44,"window",0)],SHEET,.34)
    facade("z",1,z,w,6.93,[(-8.62,.35,5.28,5.72,"shut",0x677874),
                           (-.96,.34,5.93,7.79,"open",0),
                           (8.21,.35,5.87,5.58,"open",0)],SHEET,.30)
    facade("x",1,w,z,6.94,[(-7.48,4.54,6.33,7.15,"window",0),
                           (6.87,4.55,6.33,7.16,"window",0)],SHEET,.34)
    box("Outdoor inspection slab",PALE,(-5.73,.18,17.18),(15.4,.41,5.23),.029)
    for x in (-11,-5.35,3.05):
        tube("Painted impact post",OXIDE,(x,.40,16.66),(x,1.54,16.66),.14,10)
    if detail:
        gutter(-14.22,14.22,6.85,15.22,(-14.18,14.18),detail)


def pump_exchange(detail):
    """Engine house, brick stack and a newer enclosed compressor line."""
    foundation(24.4,22.25,.31)
    for side in (-1,1):
        facade("x",side,10.79,9.68,8.14,
               [(-5.15,2.71,6.23,3.66,"window",0),(.14,2.70,6.2,3.65,"window",0),
                (5.34,2.75,6.23,3.62,"window",0)],DARK_BRICK,.31)
    facade("z",1,9.68,10.79,8.14,[(-6.55,.38,5.02,4.37,"open",0),
                                   (1.27,2.13,5.44,3.31,"window",0)],BRICK,.33)
    facade("z",-1,9.68,10.79,8.14,[(.51,2.8,5.97,5.39,"window",0)],BRICK,.33)
    arch("Segmental brick loading head", PALE,-6.55,5.02,9.75,2.26,1.87,.28)
    for side in (-1,1):
        for z in (-8.68,-3.13,2.61,8.65):
            box("Rusticated pilaster",BRICK,(10.80*side,4.24,z),(.63,7.38,.58),.045)
        box("Horizontal limestone course",PALE,(10.87*side,6.90,0),(.40,.21,19.57),.024)
    gable(22.58,19.98,8.22,2.28,detail=detail,tint=SLATE,wall=BRICK)
    box("Boiler loading passage", D,(-6.55,2.52,7.51),(4.2,4.47,.45),.02)
    for i,(size,base,top) in enumerate(((3.44,.30,2.27),(2.83,2.27,14.34),(2.31,14.34,17.94))):
        box("Stepped chimney masonry",BRICK,(-7.36,(base+top)*.5,-4.68),
            (size,top-base,size),.095 if i==1 else .054)
    box("Chimney head courses",PALE,(-7.36,17.94,-4.68),(2.65,.37,2.67),.055)
    box("Compressor room skirt",C,(13.11,1.47,-1.93),(4.61,2.61,14.2),.055)
    box("Shallow weather roof",SHEET,(13.11,3.13,-1.93),(4.93,.26,14.58),.048)
    for z in (-6.43,-2.0,2.11):
        box("Ventilation louvre opening",D,(15.46,2.0,z),(.04,1.16,2.51),.027)
        for h in (range(8) if detail else range(4)):
            step=.132 if detail else .26
            box("External louvre fin",ZINC,(15.49,1.51+h*step,z),(.116,.041,2.33),.012)
    if detail:
        gutter(-10.95,10.95,8.32,10.21,(-10.8,10.8),detail)


def workers_street(detail):
    """Five dwellings with a stepped roofline and individual entrances."""
    foundation(33.8,12.96,.28)
    for i,x in enumerate((-13.2,-6.6,0,6.6,13.2)):
        w,z=3.22,4.76
        roof=(6.25,6.68,6.68,6.56,6.20)[i]
        trim=("brick",(0xac7e67,0xb4856b,0xbd9175,0xa67f6d,0xa47966)[i])
        # Each terrace is built around the local offset so its openings retain
        # full wall thickness while the row meets at real party walls.
        earlier=set(bpy.context.scene.objects)
        facade("z",1,z,w,roof,
               [(-1.68,.32,2.83,1.38,"shut",0x677768),
                (1.04,.84,2.71,2.29,"window",0),
                (-1.43,3.56,5.35,1.49,"window",0),(1.16,3.57,5.38,1.58,"window",0)],
               trim,.31)
        facade("z",-1,z,w,roof,[(1.0,.98,2.48,1.65,"window",0),
               (-1.22,3.66,5.45,1.29,"window",0),(1.23,3.66,5.44,1.28,"window",0)],trim,.31)
        for side in (-1,1):
            facade("x",side,w,z,roof,[],DARK_BRICK,.30)
        gable(6.80,10.09,roof+.06,1.53,detail=detail,tint=SLATE if i!=2 else TAR,wall=trim)
        box("Rusticated base course",PALE,(0,.48,z+.06),(6.38,.24,.22),.027)
        box("Deep door sandstone lintel",PALE,(-1.68,2.84,z+.165),(1.61,.18,.42),.029)
        for j in range(2):
            box("Front stoop and threshold",PALE,(-1.70,.23-j*.083,z+.37+j*.284),
                (1.73,.21,.39),.022)
        box("Shared chimney stack",DARK_BRICK,(1.51,roof+1.09,-.47),(1.20,1.55,1.73),.055)
        box("Coped chimney hood",PALE,(1.51,roof+1.88,-.47),(1.42,.18,1.92),.032)
        if detail:
            for q in (-.72,-.25):
                tube("Chimney pot",OXIDE,(1.50,roof+1.94,q),(1.50,roof+2.25,q),.183,12)
        # pack() reads mesh coordinates directly, so translate the source
        # vertices instead of leaving a transform on the object.
        for obj in set(bpy.context.scene.objects)-earlier:
            for vertex in obj.data.vertices:
                vertex.co.x+=x
    for x in (-16.28,-9.92,-3.3,3.3,9.9,16.33):
        box("Front garden dividing wall",DARK_BRICK,(x,.64,5.72),(.28,.80,2.05),.035)


def market_hall(detail):
    """Two-storey infill for the short street from shipyard to houses."""
    foundation(28.4,19.7,.29)
    w,z=13.6,8.3
    openings=[(x,.32,3.95,4.32,"open",0) for x in (-8.0,0,8.0)]
    openings+=[(x,4.76,6.67,2.82,"window",0) for x in (-9.4,-3.14,3.14,9.4)]
    facade("z",1,z,w,7.57,openings,BRICK,.31)
    facade("z",-1,z,w,7.57,
           [(x,2.50,4.98,2.85,"window",0) for x in (-8.5,0,8.47)],DARK_BRICK,.31)
    for side in (-1,1):
        facade("x",side,w,z,7.57,[(1.38,2.88,5.33,3.0,"window",0)],BRICK,.31)
    for x in (-8.0,0,8.0):
        arch("Pale stone voussoirs",PALE,x,3.95,8.39,2.20,1.96,.29)
        box("Covered shop rear",D,(x,2.14,5.1),(4.23,3.78,.32),.05)
        box("Deep market sill",PALE,(x,.39,8.94),(4.53,.27,1.73),.028)
        if x<5:
            box("Market table",WOOD,(x,.88,7.44),(3.58,.22,.58),.04)
            for a in (-1,1):
                box("Cast awning post",STEEL,(x+a*1.74,2.28,9.01),(.123,3.82,.144),.016)
    box("Upper floor masonry string",PALE,(0,4.35,8.44),(27.4,.16,.27),.033)
    box("Low slate return",SLATE,(0,7.70,0),(27.71,.32,17.2),.055)
    box("Upper office pavilion",DARK_BRICK,(4.72,8.74,-1.09),(10.95,1.79,7.02),.045)
    box("Office roof glazing",G,(4.72,8.98,2.471),(9.96,1.12,.13),.032)
    box("Office roof coping",TAR,(4.72,9.70,-1.09),(11.54,.21,7.56),.049)
    if detail:
        for x in (-8.52,-5.48,-2.45,.56,3.55,6.53,9.52):
            beam("Cantilever awning brace",STEEL,(x,3.32,8.56),(x,3.98,10.27),.103,.128)
    box("Terrace awning",SHEET,(0,4.035,9.50),(25.86,.19,2.44),.035,
        Quaternion((1,0,0),.065))


def author_model(builder, detail):
    builder(detail)
    if detail:
        return
    minor=("Rolled sash divider","Rolled sash transom",
           "Interlocked steel laths","Inner fabric shade")
    for obj in list(bpy.context.scene.objects):
        if obj.name.startswith(minor):
            bpy.data.objects.remove(obj,do_unlink=True)
        else:
            obj.modifiers.clear()


if __name__ == "__main__":
    for name,builder in (("quay-store",quay_store),("open-workshop",open_workshop),
                         ("pump-exchange",pump_exchange),("worker-street",workers_street),
                         ("market-hall",market_hall)):
        for detail in (False,True):
            suffix="near" if detail else "far"
            pack(f"inner-{name}-{suffix}",lambda:author_model(builder,detail),prepare=bake_contact)
