"""Meridian export maltings, produce exchange and customs hall. Metres, Y up.

From the repository root, use Blender -b -t 3 --factory-startup --python-exit-code 1
-P tools/port-works/railway_quarter.py. MERIDIAN_BLEND_DIR keeps editable assemblies.
"""
import math
import sys
from pathlib import Path
from mathutils import Quaternion

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from docks import bake_contact, tube
from inner_harbour import author_model, foundation
from model import box, beam, mesh, pack, G

BOND = ('brick', 0xab795e)
FIRE = ('brick', 0x8d513e)
CREAM = ('concrete', 0xd7c9a8)
LIME = ('concrete', 0xc0b79e)
SLATE = ('sheet', 0x4b5758)
OXIDE = ('steel', 0xa05536)
IRON = ('steel', 0x404e50)
ZINC = ('steel', 0x919588)
COPPER = ('steel', 0x548378)
RAIL = ('steel', 0xcda35e)


def turning(label, finish, x, z, rings, segments, smooth=False):
    """Lathed sections. Each pair is height, radius. Preserve sharp cornices."""
    unit = [(math.cos(i*math.tau/segments), math.sin(i*math.tau/segments))
            for i in range(segments)]
    points = [(x+r*u,y,z+r*v) for y,r in rings for u,v in unit]
    faces = []
    for j in range(len(rings)-1):
        for i in range(segments):
            l=j*segments+i
            r=j*segments+(i+1)%segments
            faces.append((l,l+segments,r+segments,r))
    faces += [tuple(range(segments)), tuple(reversed(range(len(points)-segments,len(points))))]
    shape=mesh(label,finish,points,faces)
    if smooth:
        for poly in shape.data.polygons:
            poly.use_smooth=len(poly.vertices)==4
    return shape


def armature(a,b):
    for level in (.42,1.09):
        beam("Safety rail",RAIL,(a[0],a[1]+level,a[2]),(b[0],b[1]+level,b[2]),.054)
    n=math.ceil(math.dist(a,b)/1.75)
    for i in range(n+1):
        x,y,z=[p+(q-p)*i/n for p,q in zip(a,b)]
        beam("Stanchion",IRON,(x,y,z),(x,y+1.12,z),.064)



def hopper_wagon(x,z,detail):
    """Open wagon beneath a gravity chute. Wheel flange sits inside each rail."""
    box("Solebar",IRON,(x,1.17,z),(2.35,.34,9.64),.062)
    for axle in (-3.42,3.42):
        tube("Through axle",IRON,(x-1.1,.739,z+axle),(x+1.1,.739,z+axle),.114)
        for side in (-1,1):
            u=x+.727*side
            tube("Wheel",IRON,(u-.097,.739,z+axle),(u+.097,.739,z+axle),.411,16 if detail else 8)
            tube("Brake boss",ZINC,(u,.739,z+axle),(u+.166*side,.739,z+axle),.193)
            box("Leaf spring",OXIDE,(x+.966*side,.917,z+axle),(.18,.19,1.21))
    for side in (-1,1):
        rx=x+1.227*side
        box("Rolled hopper edge",IRON,(rx,3.39,z),(.163,.165,9.46))
        box("High side",OXIDE,(rx,2.43,z),(.105,1.97,9.39))
        box("Bulkhead",OXIDE,(x,2.44,z+4.64*side),(2.45,1.95,.17))
        for j in range(7):
            box("Side stake",('steel',0x703c30),(rx+.113*side,2.34,z+1.52*(j-3)),(.12,2.19,.14))
        if detail:
            box("Buffer stock",IRON,(x,1.16,z+4.91*side),(.29,.32,.46))
            box("Buffer plate",ZINC,(x,1.16,z+5.07*side),(1.36,.37,.14),.055)
            for j in range(6):
                box("Ladder tread",ZINC,(rx+.24*side,1.43+j*.323,z-3.81),(.12,.09,.58))
            box("Return label",LIME,(rx+.089*side,2.64,z+3.78),(.069,.46,.87))
    box("Hopper bed",('void',0x251e16),(x,1.36,z),(2.44,.063,9.23))


def maltings(detail):
    # One side of a railway loading road. The old elevator faces the long
    # west side. These are bottom-discharge steel cells on a column grid.
    foundation(13.6,35.6,.28)
    for z in (-11.68,-1.35):
        hopper_wagon(-2.82,z,detail)
    for u in (-2.82,2.82):
        for dx in (-.7175,.7175):
            box("Inlaid rail",IRON,(u+dx,.313,-3.84),(.114,.071,27.46))
    y0=6.46
    for z in (-16.96,-10.39,-3.82,2.75,9.32):
        for x in (-5.27,0,5.27):
            box("Column base",LIME,(x,.82,z),(1.29,1.12,1.24),.07)
            box("Hopper bearing pier",CREAM,(x,3.72,z),(.77,5.85,.72),.055)
            box("Bearing capital",LIME,(x,6.18,z),(1.12,.86,1.13),.07)
            for side in (-1,1):
                if abs(x+side*1.45)<5.56:
                    beam("Knee brace",IRON,(x,4.52,z),(x+side*1.45,6.42,z),.27,.44)
        box("Crosshead",IRON,(0,y0,z),(12.32,.43,.45))
    for x in (-5.27,0,5.27):
        box("Runway girder",OXIDE,(x,y0,-3.89),(.49,.77,26.67))
    for i,(z,height) in enumerate(((-13.67,17.31),(-7.10,19.75),(-.53,19.75),(6.04,19.75))):
        for sign in (-1,1):
            x=sign*2.82
            top=height-(1.09 if sign==1 and i<2 else 0)
            n=36 if detail else 18
            turning("Tapered weigh hopper",IRON,x,z,[(4.48,.52),(6.85,2.59)],n)
            turning("Galvanized malt bin",('steel',[0xb5b39e,0x9fa6a1,0xbec1ad][(i+sign)%3]),
                    x,z,[(6.76,2.61),(top,2.61)],n,True)
            turning("Rain shed cone",SLATE,x,z,[(top,2.73),(top+1.63,.39)],n)
            for h in ([6.87,9.1,13.3,top-1.35,top] if detail else [6.87,top]):
                tube("Stiffening ring",ZINC,(x,h-.091,z),(x,h+.042,z),2.681,n)
            tube("Feed pipe",IRON,(x,top+1.53,z),(x,21.95,z),.34,n//2)
            beam("Distributing chute",ZINC,(0,22.86,z),(x,21.74,z),.54)
            box("Hopper valve",OXIDE,(x,4.45,z),(1.32,.29,1.19))
            if detail:
                for j in range(10):
                    a=j*math.tau/10
                    px,pz=x+2.62*math.cos(a),z+2.62*math.sin(a)
                    beam("Bin seam",(ZINC if j%3 else IRON),(px,6.98,pz),(px,top,pz),.062)
        for s in (-1,1):
            beam("Raised gallery knee",IRON,(s*1.35,top-.41,z+2.08),(s*.96,22.02,z+2.08),.23)
    # Glazed inspection gallery extends over the visible roof cones. Bearing
    # bents and a separate return belt link the cells to the hoist house.
    for h in (21.91,24.48):
        box("Gallery flange",IRON,(0,h,-3.81),(3.78,.23,27.32),.035)
    for side in (-1,1):
        for j in range(8):
            z=-15.62+3.37*j
            box("Enclosed return belt",SLATE,(1.58*side,22.57,z),(.18,1.26,3.4))
            box("Gallery lights",G,(1.53*side,23.74,z),(.1,1.09,3.31))
            box("Gallery mullion",OXIDE,(1.66*side,23.19,z-1.645),(.21,2.44,.14))
            if detail:
                for off in (-.61,.61):
                    box("Rolled sash divider",ZINC,(1.62*side,23.73,z+off),(.11,1.12,.057))
    box("Gallery return",SLATE,(0,23.13,-17.27),(3.18,2.41,.11))
    # The headhouse has its own stepped silhouette and deep stair lights.
    for i,(x,w,h) in enumerate([(-3.68,4.86,28.32),(1.81,6.12,25.62)]):
        box("Head house",BOND,(x,h*.5,13.38),(w,h,8.32),.033)
        for z in (9.22,17.54):
            box("Head cornice",CREAM,(x,h-.44,z),(w+.21,.36,.61),.038)
            for j in range(5):
                y=4.9+j*4.32
                box("Hoist-house window recess",IRON,(x,y,z),(w*.5,2.75,.19))
                box("Weather glass",G,(x,y,z+(.113 if z>12 else -.113)),(w*.42,2.46,.07))
        box("Maintenance cap",SLATE,(x,h+.16,13.38),(w+.49,.36,8.91),.055)
    for z in (9.54,13.12,17.20):
        box("Wall return pier",LIME,(-6.11,14.21,z),(.51,27.96,.53),.04)
    for j in range(6):
        y=3.05+4.25*j
        for z in (11.28,15.11):
            box("Recessed stair tower liner",IRON,(-6.16,y,z),(.22,2.94,2.08))
            box("Stair tower light",G,(-6.31,y,z),(.12,2.68,1.85))
            box("Sash sill",CREAM,(-6.31,y-1.42,z),(.43,.16,2.32))
            if detail:
                for dy in (-.56,.41):
                    box("Sash bar",IRON,(-6.40,y+dy,z),(.074,.073,1.87))
        if detail and j%2==0:
            box("Inspection balcony",IRON,(-6.85,y-1.46,11.74),(1.54,.17,4.42))
            armature((-7.58,y-1.38,9.54),(-7.58,y-1.38,13.94))
    for z in (10.46,16.3):
        tube("Aspiration stack",ZINC,(3.07,25.21,z),(3.07,29.16,z),.51,18 if detail else 9)
        tube("Stack louvre",IRON,(3.07,28.86,z),(3.07,29.41,z),.64)
    box("Dust return penthouse",SLATE,(-3.21,29.31,12.82),(5.29,1.78,6.39),.04)
    if detail:
        armature((-5.97,28.62,17.74),(-5.97,28.62,9.16))
        armature((-5.97,28.62,9.16),(-1.21,28.62,9.16))


def arcade(detail):
    # Brick produce exchange. The street is along +Z. A recessed shop wall
    # and vaulted colonnade are separate, leaving a real walkable arcade.
    w,d=17.05,10.2
    foundation(35.02,21.82,.32)
    pier=5.52
    spring=3.35
    top=17.97
    for i in range(7):
        x=(i-3)*pier
        turning("Cast iron arcade column",OXIDE,x,9.51,
                [(.27,.55),(.61,.55),(.77,.414),(1.05,.37),(3.06,.307),
                 (3.21,.415),(3.32,.497)],18 if detail else 10)
        box("Cast pad",IRON,(x,3.34,9.51),(1.08,.27,1.23),.042)
    for i in range(6):
        x=(i-2.5)*pier
        n=20 if detail else 9
        # Solid arched spandrels. Trace the soffit of the elliptical opening,
        # close each segment to the floor above and connect both faces.
        for j in range(n):
            lo,hi=(j/n)*math.pi,((j+1)/n)*math.pi
            def curve(a,r):return (x-2.28*math.cos(a),spring+r*math.sin(a))
            a,b=curve(lo,1.82),curve(hi,1.82)
            path=[a,b,(b[0],5.99),(a[0],5.99)]
            pts=[(u,v,q) for q in (10.19,8.97) for u,v in path]
            faces=[(0,1,2,3),(7,6,5,4),(0,4,5,1),(2,6,7,3)]
            mesh("Through masonry arch",BOND,pts,faces)
            # A second outer course has a radial joint and a projecting key.
            ab=lo+.003
            cd=hi-.003
            def ring(u,r):return (x-(2.28+r)*math.cos(u),spring+(1.82+r)*math.sin(u))
            path=[ring(ab,0),ring(cd,0),ring(cd,.35),ring(ab,.35)]
            q=10.305 if abs((ab+cd)*.5-math.pi*.5)<.10 else 10.247
            pts=[(u,v,z) for z in (q,10.109) for u,v in path]
            mesh("Dressed voussoir",CREAM if q>10.30 else FIRE,pts,
                 faces+[(1,5,6,2),(3,7,4,0)])
        for dx in (-2.52,2.52):
            box("Arch haunch",BOND,(x+dx,(spring+5.99)/2,9.58),(.48,5.99-spring,1.22))
        box("Recessed shopfront",IRON,(x,2.8,6.11),(5.58,5.36,.39),.038)
        for dx in (-1.52,0,1.52):
            box("Shop front glazing",G,(x+dx,2.18,6.32),(1.37,3.12,.09))
            box("Shop transom",G,(x+dx,4.29,6.32),(1.37,.68,.09))
        if detail:
            for dx in (-2.32,-.76,.76,2.32):
                box("Shop front stile",COPPER,(x+dx,2.55,6.47),(.073,4.34,.18))
        box("Recessed sign fascia",COPPER,(x,4.97,6.39),(5.37,.51,.25))
        box("Vaulted floor rib",IRON,(x-2.61,5.68,7.64),(.34,.4,4.56))
    box("Arcade ceiling",LIME,(0,5.78,0),(34.1,.42,20.36))
    for s in (-1,1):
        box("Side return undercroft",FIRE,(s*16.71,2.96,-1.97),(.67,5.86,16.37))
        box("Weathered return dado",LIME,(s*16.71,.76,-1.97),(.97,.82,16.37))
        for j in range(4):
            z=-8.19+j*4.04
            box("Side doorway",IRON,(s*17.04,2.28,z),(.146,3.73,3.18))
            box("Bullion door",G,(s*17.14,2.51,z),(.098,2.61,2.9))
            box("Projecting lintel",CREAM,(s*17.14,4.31,z),(.35,.33,3.36))
    box("Rear store wall",FIRE,(0,3.02,-9.87),(33.65,5.61,.62))
    # Each reveal is a real break in the brick leaf. The two secondary
    # elevations have a different mullion rhythm, aligned with floor slabs.
    for axis,s,edge,width,centres in [
        ('x',-1,w,d,[-7.2,-3.6,0,3.6,7.2]),('x',1,w,d,[-7.2,-3.6,0,3.6,7.2]),
        ('z',1,d,w,[(j-2.5)*pier+dx for j in range(6) for dx in (-1.1,1.1)]),
        ('z',-1,d,w,[(j-3)*4.69 for j in range(7)])]:
        def part(name,mat,u,v,depth,b,h,t,bevel=0):
            pt,sz=(((u,v,s*(edge-depth)),(b,h,t)) if axis=='z'
                   else ((s*(edge-depth),v,u),(t,h,b)))
            box(name,mat,pt,sz,bevel)
        windows=1.51 if len(centres)>8 else 2.29
        for level in range(3):
            base=5.99+level*3.99
            head=base+3.26
            bottom=base+.78
            part("Masonry sill band",BOND,0,base+.39,.33,width*2,.78,.66)
            part("Masonry header",BOND,0,head+.365,.33,width*2,.73,.66)
            start=-width
            for j,u in enumerate(centres):
                left=u-windows/2
                part("Solid brick return",BOND,(start+left)/2,(bottom+head)/2,.33,left-start,head-bottom,.66)
                start=u+windows/2
                part("Sash",IRON,u,base+2.02,.395,windows,2.51,.14)
                part("Recessed glass",G,u,base+2.02,.306,windows-.147,2.34,.061)
                part("Pale limestone cill",LIME,u,bottom-.05,-.055,windows+.26,.17,.339,.014)
                if detail:
                    part("Masonry jack arch",FIRE,u,head+.12,-.058,windows+.25,.34,.241)
                    part("Sliding meeting rail",ZINC,u,base+2.14,.236,windows-.16,.056,.093)
                    part("Sash stile",IRON,u,base+2.03,.233,.06,2.33,.096)
            part("Corner return",BOND,(start+width)/2,(bottom+head)/2,.33,width-start,head-bottom,.66)
        for y,b,t in [(6.06,.31,.97),(17.62,.37,.89),(18.07,.29,1.31)]:
            part("Weathered projecting cornice",LIME,0,y,.22,width*2+.63,b,t,.035)
    for s in (-1,1):
        box("Hipped slate boarding",SLATE,(0,19.26,s*5.14),(33.49,.285,10.72),.031,
            Quaternion((1,0,0),s*.244))
    box("Ridge copper roll",COPPER,(0,20.62,0),(33.63,.21,.26),.028)
    for s in (-1,1):
        x=s*16.73
        pts=[(x,18.1,-10.25),(x,18.1,10.25),(x,20.61,0)]
        mesh("Masonry roof return",FIRE,pts,[(0,2,1) if s>0 else (0,1,2)])
        for z in (-5.4,3.1):
            box("Flue",FIRE,(s*11.93,20.51,z),(1.12,3.59,1.51),.04)
            box("Chimney lip",LIME,(s*11.93,22.21,z),(1.37,.29,1.75),.028)
    # Harbour signal turret. A copper ogee cupola and open iron lantern
    # above the corner maintain an asymmetric profile at both distances.
    x,z=-13.18,6.52
    box("Clock turret",FIRE,(x,20.72,z),(6.63,6.27,6.44),.055)
    for h in (21.03,23.87):
        box("Tower cap",CREAM,(x,h,z),(7.07,.39,6.99),.051)
    for side in (-1,1):
        for axis in ('x','z'):
            def pt(dx,dy,out):
                return (x+dx,dy,z+out*side) if axis=='z' else (x+out*side,dy,z+dx)
            tube("Bronze clock rim",IRON,pt(0,22.45,3.2),pt(0,22.45,3.42),1.16,24 if detail else 12)
            tube("Opal clock dial",CREAM,pt(0,22.45,3.4),pt(0,22.45,3.46),1.03,24 if detail else 12)
            for dx,dy in [(-.47,.36),(.28,.8)]:
                beam("Clock hand",IRON,pt(0,22.45,3.48),pt(dx,22.45+dy,3.48),.10)
            if detail:
                for j in range(12):
                    a=j*math.tau/12
                    beam("Hour marker",IRON,pt(.84*math.cos(a),22.45+.84*math.sin(a),3.48),
                         pt(math.cos(a),22.45+math.sin(a),3.48),.086)
    n=32 if detail else 16
    turning("Octagonal lantern base",COPPER,x,z,[(24.02,3.42),(24.42,2.87),(24.85,2.24)],8)
    for i in range(8):
        a=math.tau*i/8
        u,v=x+2*math.cos(a),z+2*math.sin(a)
        tube("Lantern colonette",IRON,(u,24.58,v),(u,26.75,v),.17,8)
    turning("Patinated cupola",COPPER,x,z,[(26.49,2.52),(26.83,2.21),(27.09,1.58),
        (27.62,1.55),(28.15,1.38),(28.63,1.05),(29.31,.47),(29.80,.16)],n)
    tube("Lightning rod",IRON,(x,29.67,z),(x,31.41,z),.073,9)



def customs(detail):
    # Passenger customs hall with a curved passenger-facing end, queue porch,
    # narrow observation fin, setback offices and a stepped telephone tower.
    foundation(33.06,21.22,.45)
    # Stone piers and long, broken banks of steel windows. A tall public hall
    # occupies the first two levels. The back office tier steps in at the roof.
    for level,(base,peak,x0,x1,z0,z1,bays) in enumerate([
            (.44,6.87,-16.11,16.11,-10.21,9.83,6),
            (6.87,11.39,-16.11,16.11,-10.21,9.83,6),
            (11.39,15.69,-16.11,16.11,-10.21,9.83,6),
            (15.69,19.92,-13.74,12.34,-9.41,7.07,5)]):
        h=peak-base
        center=((x1+x0)*.5,(z0+z1)*.5)
        box("Continuous cantilever floor",LIME,(center[0],base+.24,center[1]),(x1-x0+.31,.48,z1-z0+.33),.055)
        box("Suspended concrete beam",CREAM,(center[0],peak-.47,center[1]),(x1-x0+.16,.93,z1-z0+.15),.041)
        for axis,edge,u0,u1,n,s in [
                ('x',x0,z0,z1,4,-1),('x',x1,z0,z1,4,1),
                ('z',z0,x0,x1,bays,-1),('z',z1,x0,x1,bays,1)]:
            def piece(name,mat,u,y,off,width,height,dep,bevel=0):
                p,q=(((u,y,edge+s*off),(width,height,dep)) if axis=='z'
                     else ((edge+s*off,y,u),(dep,height,width)))
                box(name,mat,p,q,bevel)
            step=(u1-u0)/n
            for i in range(n+1):
                u=u0+step*i
                piece("Chamfered mullion pier",CREAM,u,base+h/2,.0,.61,h,.92,.067)
                if i==n:
                    break
                u+=step*.5
                tall=not level
                onboard=axis=='z' and s==1
                sill=base+(.52 if tall else .99)
                head=peak-.77
                face=(head+sill)*.5
                piece("Portland stone dado",LIME,u,base+.62,-.09,step-.51,.79,.50)
                piece("Deep glass gasket",IRON,u,face,-.29,step-.52,head-sill+.24,.22)
                piece("Green glass",G,u,face,-.143,step-.73,head-sill-.074,.09)
                piece("Limestone stool",CREAM,u,sill,-.077,step-.44,.19,.71)
                for k in (-1,0,1):
                    piece("Bronze window bar",COPPER,u+k*step*.205,face,-.04,.088,head-sill,.18)
                piece("Glazing rail",IRON,u,head-.72,-.038,step-.67,.087,.179)
                if detail:
                    piece("Sun breaker",COPPER,u,head-.11,.45,step-.41,.096,.97)
                    for k in (-.31,.31):
                        piece("Underfin",IRON,u+k*step,head-.24,.25,.09,.19,.48)
                if tall and onboard:
                    piece("Queue porch jamb",COPPER,u,2.02,2.58,.28,3.34,.28,.046)
                    piece("Entrance transom",ZINC,u,3.04,.004,step-.73,.13,.28)
                    for k in (-1,1):
                        piece("Entry division",ZINC,u+.84*k,1.98,.011,.097,2.77,.22)
                        if detail:
                            piece("Pull bar",RAIL,u+.145*k,1.83,.151,.057,.65,.095)
        for h0,dep,tint in [(peak-.77,.38,CREAM),(peak-.33,.63,COPPER)]:
            box("Stepped rain course",tint,(center[0],h0,center[1]),(x1-x0+dep*2,.152,z1-z0+dep*2),.033)
    box("Departure porch",COPPER,(0,3.74,11.52),(32.83,.391,3.99),.099)
    box("Porch liner",CREAM,(0,3.50,11.51),(32.22,.19,3.98),.057)
    for i in range(3):
        box("Boarding step",LIME,(0,.13+i*.148,11.66-i*.183),(32.44,.249,4.51-i*.366),.028)
    # Projected semicircular observation saloon. Its flat rear is concealed
    # by the main wall. Radial segmentation follows real straight glass panes.
    r=4.41
    for level in range(3):
        y=6.94+level*4.32
        for t,thick,radius,finish in [(y,.72,r+.26,LIME),(y+.72,.21,r+.36,COPPER),
                                      (y+3.41,.92,r+.15,CREAM),(y+3.91,.21,r+.32,COPPER)]:
            turning("Curved fascia",finish,8.08,9.64,[(t,radius),(t+thick,radius)],24 if detail else 16)
        for j in range(10):
            def arc(a):return (8.08+math.cos(a)*r,9.64+math.sin(a)*r)
            a=j*math.pi/10
            b=(j+1)*math.pi/10
            x,z=arc(a)
            u,v=arc(b)
            rot=Quaternion((0,1,0),-(math.pi/2+(a+b)*.5))
            box("Curved saloon light",G,((x+u)*.5,y+2.14,(z+v)*.5),(math.hypot(u-x,v-z),2.58,.18),0,rot)
            box("Cast bronze stanchion",IRON,(x,y+2.18,z),(.17,2.64,.158),0,rot)
            if detail:
                beam("Saloon sash",ZINC,(x,y+2.98,z),(u,y+2.98,v),.094)
    for s in (-1,1):
        box("Saloon support",CREAM,(8.08+s*2.83,5.24,12.07),(.63,3.09,1.07),.06)
    # The three pouring lifts of the communications tower have different
    # widths. A real cut through the top, on both sides of the signal fins.
    for x,z,b,h,span,dep in [(-9.6,6.81,15.54,8.08,8.75,7.53),
                             (-9.6,7.05,23.62,3.69,7.44,6.91),
                             (-9.6,7.19,27.31,2.32,5.87,5.68)]:
        box("Terminal tower core",LIME,(x,b+h/2,z),(span,h,dep),.14)
        box("Tower coping",COPPER,(x,b+h-.09,z),(span+.49,.28,dep+.42),.059)
    for i in range(5):
        u=-9.6+(i-2)*1.14
        box("Staircase slot",G,(u,17.05,10.70),(.89,19.27,.15))
        box("Vertical sun blade",CREAM,(u-.55,17.61,10.87),(.216,20.76,1.05),.052)
        if detail:
            for j in range(6):
                box("Bronze tie bar",COPPER,(u,8.35+j*3.4,10.84),(.88,.104,.135))
    box("End fin",CREAM,(-6.78,17.61,10.87),(.216,20.76,1.05),.052)
    for x in (-10.41,-9.58,-8.75):
        box("Parapet crown fin",CREAM,(x,29.43,8.88),(.36,3.71,.68),.06)
    for dx in (1.07,5.56):
        box("Air intake",SLATE,(dx,20.76,-2.08),(3.13,1.73,6.4),.073)
        for j in range(5):
            box("Intake slat",ZINC,(dx,20.17+j*.275,1.18),(2.98,.063,.24))


if __name__=="__main__":
    for key,build in [('maltings',maltings),('arcade',arcade),('customs',customs)]:
        if '--' in sys.argv and key not in sys.argv[sys.argv.index('--')+1:]:
            continue
        for detail in (False,True):
            suffix='near' if detail else 'far'
            pack(f"quarter-{key}-{suffix}",lambda:author_model(build,detail),prepare=bake_contact)
