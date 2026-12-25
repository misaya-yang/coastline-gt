"""Blender survey sections from the sandstone saddle to the mine wash."""
from math import cos, pi, sin
from random import Random

from mathutils import Vector
from mathutils.bvhtree import BVHTree


SECTIONS = ((2768, 3048), (3048, 3328), (3328, 3608), (3608, 3888), (3888, 4196))
WIDTH = 120

# Crown height and strike of the resistant beds. Colluvial wedges come out of
# their gaps and step down into the old fluvial benches below.
CROWNS = (
    ((2882,106,16), (3140,191,14), (3350,145,19), (3510,160,25),
     (3637,105,22), (3762,80,15), (3840,154,13), (4098,168,21)),
    ((2856,106,12), (3051,172,13), (3185,160,21), (3350,138,15),
     (3480,143,17), (3725,152,7), (3919,112,17), (4068,174,17)),
)
WASHES = (
    ((2866,16,9,-28), (3034,26,8,73), (3138,18,5,-30), (3288,27,7,-51),
     (3399,17,11,60), (3488,21,15,-36), (3561,49,22,53), (3697,38,16,-20),
     (3768,32,16,31), (3954,30,8,-37), (4085,32,13,34)),
    ((2838,16,6,27), (2947,20,8,-41), (3098,29,10,24), (3209,46,12,-48),
     (3296,36,11,41), (3448,26,15,75), (3510,20,8,-45), (3635,18,9,58),
     (3793,35,10,-40), (3904,23,13,32), (4106,30,18,-52)),
)
MANTLES = (
    ((2927,.25), (3077,.30), (3190,.245), (3378,.31), (3440,.17), (3550,.235),
     (3657,.23), (3741,.21), (3981,.27), (4116,.31)),
    ((2844,.29), (2951,.24), (3109,.18), (3202,.24), (3291,.22), (3408,.235),
     (3487,.18), (3659,.30), (3825,.32), (3971,.24), (4067,.235)),
)
FINE = (.444, .277, .162)
DEBRIS = (.432, .232, .131)
SANDSTONE = (.432, .222, .119)
VARNISH = (.342, .172, .091)
CAP = (.487, .274, .156)


def curve(a, b, x):
    t = min(1, max(0, (x-a)/(b-a)))
    return t*t*(3-2*t)


def blend(a, b, t):
    return a + (b-a)*t


def palette(a, b, t):
    return tuple(blend(x, y, t) for x,y in zip(a,b))


def deposit_rockfall(points, colours, strata, drains, debris, faces, begin, end, bank, low):
    terrain = BVHTree.FromPolygons([Vector(p) for p in points],faces)
    down = Vector((0,0,-1))
    middle = (begin+end)*.5
    for outlet,bankward in MANTLES[bank]:
        if not begin+15 < outlet < end-15:
            continue
        rng = Random(outlet+169*bank)
        for fragment in range(4 if low else 11):
            size = rng.uniform(.64,2.85) if fragment<3 else rng.uniform(.28,1.29)
            x = outlet-middle + rng.uniform(-12,14)
            z = WIDTH*(bankward + rng.uniform(-.06,.065) + (x+middle-outlet)*.003)
            if not .1*WIDTH < z < .64*WIDTH:
                continue
            base,normal,_,_ = terrain.ray_cast(Vector((x,z,75)),down,80)
            if base is None or base.z<.21 or normal.z<.48:
                continue
            # Detached sandstone blocks have a slanted face, a narrower
            # crown and an embedded base. Smaller pieces continue downslope.
            direction = rng.uniform(-pi,pi)
            ratio = rng.uniform(.47,.86)
            stone = palette(DEBRIS,VARNISH,rng.uniform(.22,.75))
            corners = [(cos(n*pi*.4)*rng.uniform(.64,1.02),
                        sin(n*pi*.4)*rng.uniform(.71,1.09)) for n in range(5)]
            first = len(points)
            for level,scale,slip in ((-.27,.87,-.10),(.14,1,0),(.65,.55,.16)):
                for a,b in corners:
                    u = size*(a*scale+slip)
                    v = size*b*scale*ratio
                    points.append((x+u*cos(direction)-v*sin(direction),z+u*sin(direction)+v*cos(direction),
                                   base.z+size*(level+.13*a-.10*b)))
                    colours.append(tuple(c*(.95+.14*level) for c in stone))
                    strata.append(.18)
                    drains.append(.03)
                    debris.append(.76)
            for ring in range(2):
                for n in range(5):
                    a,b = first+ring*5+n,first+ring*5+(n+1)%5
                    faces.append((a,b,b+5,a+5))
            faces.append(tuple(range(first+10,first+15)))


def valley_section(begin, end, bank, low):
    # All panels sample the same metre-station profile. Adjacent panel ends
    # lie on the same section and retain the same cross-section in each tier.
    columns, rows = (44, 23) if low else (83, 41)
    length = end-begin
    crowns, washes = CROWNS[bank], WASHES[bank]
    points, colours, strata, drains, debris, faces = [], [], [], [], [], []
    for i in range(columns+1):
        distance = i/columns*length
        s = begin+distance
        shoulder = max(h*(1-curve(.18, 1, abs(s-mid)/radius)) for mid,radius,h in crowns)
        reach = curve(2768,2875,s)*(1-curve(4110,4196,s))
        fold = .035*sin(s*.012+bank*1.66) + .021*cos(s*.025-bank) + .011*sin(s*.061+bank)
        floodplain = .76 + .23*cos(s*.018+bank) + .16*sin(s*.051+.7*bank)
        front = .552 + fold
        for j in range(rows+1):
            v = j/rows
            transfer = curve(.04,.19,v)*(1-curve(.88,1,v))
            gravel, incision = 0,0
            for origin,width,drop,meander in washes:
                # The main cut opens down slope. A steeper branch forks off
                # the trunk below each cap and reaches the alluvial benches.
                runout = 1-curve(.19,.81,v)
                trace = origin + meander*runout + .12*meander*sin(v*5.8)
                half = width*blend(.71,1.29,runout)
                position = (s-trace)/half
                main = 1-curve(.17,1,abs(position))
                sidecut = 1-curve(.19,.95,abs((position-.90*curve(.25,.64,v))/.48))
                cut = max(main,.61*sidecut*curve(.17,.47,v))
                incision = max(incision,drop*cut)
                fan = (1-curve(.34,1.63,abs(position-.32)))*runout
                gravel = max(gravel,fan*(1-.62*main))

            wash_depth = incision/max(shoulder,15)
            bent_front = front + min(.116,wash_depth*.12)
            talus = curve(.16,bent_front,v)*(.27+.11*floodplain)
            # Two resistant beds separated by a recessed muddy contact.
            # The crest migrates across the toe rather than extruding the road.
            cap = curve(bent_front-.040,bent_front+.057,v)
            second_bed = curve(bent_front+.106,bent_front+.173,v)
            retreat = curve(.79,.985,v)
            height = shoulder*(talus+.44*cap+.25*second_bed-.37*retreat)
            terrace_v = v-.035*floodplain+.021*sin(s*.031+bank)
            old_riser = curve(.13,.190,terrace_v)*(1-curve(.35,.54,terrace_v))
            lower_riser = curve(.037,.11,terrace_v)*(1-curve(.16,.34,terrace_v))
            old_bed = 4.65*old_riser*floodplain + 1.37*lower_riser
            fill = gravel*(1.88+.047*shoulder)*(1-curve(.53,.76,v))
            rill = (.30*sin(s*.137+6*v) + .15*cos(s*.273-19*v))*gravel
            height += (old_bed + fill + rill)*(1-.79*min(1,wash_depth))
            height -= incision*curve(.14,.67,v)*(1-.46*retreat)
            if bank==0:
                # Two unequal saddles leave the far wrinkle of the quarry
                # valley visible. The mine floor recedes to the actual grade.
                first = 1-curve(.18,1,abs(s-3701)/69)
                second = 1-curve(.13,1,abs(s-3763)/43)
                height *= 1-max(.53*first,.79*second)*curve(.31,.66,v)
                chute = 3723+45*(v-.20)
                ravine = 1-curve(.13,1,abs(s-chute)/36)
                height = blend(height,.62,.84*ravine*curve(.045,.16,v)*(1-curve(.37,.65,v)))
                mine = curve(3808,3848,s)*(1-curve(3922,3970,s))
                height = blend(height,-.46,mine*curve(.05,.15,v))
            else:
                # Keep the window in the older ridge visible on entry.
                window = 1-curve(.45,1,abs(s-2844)/81)
                height *= 1-.89*window*curve(.34,.62,v)
            y = blend(-.44, height, transfer*reach)
            points.append((distance-length*.5, v*WIDTH, y))

            solid = cap*(1-.55*retreat)
            bed_line = curve(bent_front-.04,bent_front+.04,v)*(1-curve(bent_front+.04,bent_front+.102,v))
            pigment = palette(FINE,DEBRIS,min(.83,.19+.48*gravel+.25*old_riser))
            rock = palette(SANDSTONE,CAP,.27+.46*second_bed)
            rock = palette(rock,VARNISH,bed_line*(.20+.18*min(1,wash_depth)))
            pigment = palette(pigment,rock,min(1,solid+.22*bed_line))
            colours.append(pigment)
            strata.append(transfer*solid*(1-.58*min(1,wash_depth)))
            drains.append(transfer*min(1,wash_depth))
            debris.append(transfer*min(1,.66*gravel+.44*old_riser+.20*lower_riser))
            if i and j:
                lo = (i-1)*(rows+1)+j-1
                hi = lo+rows+1
                faces.append((lo,hi,hi+1,lo+1))
    deposit_rockfall(points,colours,strata,drains,debris,faces,begin,end,bank,low)
    return points,colours,strata,drains,debris,faces
