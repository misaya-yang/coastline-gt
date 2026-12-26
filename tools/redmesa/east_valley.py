"""Blender survey sections from the sandstone saddle to the mine wash."""
from math import cos, floor, pi, sin
from functools import lru_cache
from pathlib import Path
from random import Random
import runpy

from mathutils import Quaternion, Vector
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
    ((2927,.25), (3077,.30), (3190,.245), (3341,.22), (3408,.19), (3459,.17), (3550,.235),
     (3657,.23), (3741,.21), (3981,.27), (4116,.31)),
    ((2844,.29), (2951,.24), (3109,.18), (3202,.24), (3291,.22), (3417,.185),
     (3487,.18), (3659,.30), (3825,.32), (3971,.24), (4067,.235)),
)
FINE = (.314, .167, .088)
DEBRIS = (.273, .137, .072)
SANDSTONE = (.271, .133, .079)
VARNISH = (.123, .041, .023)
CAP = (.363, .197, .098)


def curve(a, b, x):
    t = min(1, max(0, (x-a)/(b-a)))
    return t*t*(3-2*t)


def blend(a, b, t):
    return a + (b-a)*t


def palette(a, b, t):
    return tuple(blend(x, y, t) for x,y in zip(a,b))


# Strike sections of the lower member, in the coordinate system of the
# survey panels. Each sample fixes the position of the exposed toe across
# the bank, height above the older fan and down-dip retreat. The creek
# crosses the formation twice, removing the entire member in the saddles.
OUTCROP = (
    ((2768,.35,0,.14), (2880,.30,3,.07), (2937,.23,10,.04), (2966,.20,14,.02),
     (3012,.34,10,.11), (3083,.20,7,.06), (3123,.44,0,.17), (3200,.37,1,.17),
     (3252,.25,10,.05), (3312,.21,14,.032), (3348,.16,17,.02), (3369,.23,12,.09),
     (3403,.174,15,.026), (3423,.194,13,.035), (3476,.29,15,.051), (3518,.21,9,.12),
     (3565,.16,16,.037), (3598,.187,18,.014), (3657,.21,12,.06), (3696,.39,0,.18),
     (3744,.39,3,.08), (3790,.40,0,.17), (3937,.36,0,.17), (3998,.243,9,.09),
     (4052,.17,17,.027), (4075,.22,16,.054), (4144,.35,5,.13), (4196,.42,0,.17)),
    ((2768,.37,0,.17), (2851,.34,1,.16), (2900,.27,10,.07), (2942,.21,14,.034),
     (2997,.155,15,.019), (3024,.209,17,.059), (3066,.22,13,.036), (3090,.33,4,.10),
     (3162,.36,0,.12), (3243,.24,4,.10), (3292,.26,12,.065), (3331,.223,17,.026),
     (3369,.31,11,.16), (3394,.29,14,.061), (3420,.235,18,.018), (3442,.19,16,.027),
     (3454,.20,13,.069), (3492,.31,0,.18), (3603,.27,0,.22), (3689,.24,5,.15),
     (3760,.32,2,.10), (3840,.29,6,.043), (3927,.24,13,.022), (3952,.27,14,.035),
     (3991,.35,4,.12), (4047,.34,0,.22), (4121,.18,8,.071), (4196,.31,0,.15)),
)


def section_profile(s, bank):
    samples = OUTCROP[bank]
    for a,b in zip(samples,samples[1:]):
        if s<=b[0]:
            t=(s-a[0])/(b[0]-a[0])
            return tuple(blend(x,y,t) for x,y in zip(a[1:],b[1:]))
    return samples[-1][1:]


def joint(x, z):
    """Aperiodic absences and remnant planes, in survey metres."""
    i,j = floor(x),floor(z)
    u,v = curve(0,1,x-i),curve(0,1,z-j)
    def sample(a,b):
        return (sin(a*72.14+b*26.60+18.38)*14673.53)%1-.5
    return blend(blend(sample(i,j),sample(i+1,j),u),blend(sample(i,j+1),sample(i+1,j+1),u),v)


@lru_cache(maxsize=1)
def cliff_form():
    return runpy.run_path(str(Path(__file__).with_name('salt_return.py')))['source_cliff']()


def ledge(s,bank,t,toe,wall,retreat):
    """Unroll the steep face, then bend the horizontal coordinates back.

    Attribute t parameterises rock height on the face and distance over the
    gravel. Ten to fifteen rows remain available for steep or undercut rock.
    """
    x=s+bank*158.2
    f=curve(.207,.476,t)
    apron=curve(.02,.207,t)*(1-f)
    crown=(1-.54*curve(.545,.838,t))*(1-curve(.80,.97,t))
    shear=joint(.031*x,2.3)
    relief=joint(.117*x-.087*f,1.3+f*.17)
    level=joint(.047*x,3.5)
    edge=.36+.49*level+.14*relief
    seam=curve(edge-.051,edge+.065,f)
    bedding=curve(edge-.24,edge-.08,f)-seam
    broken=joint(.086*x+f*(.061+.11*shear),.09*f+6.4)
    dislocation=curve(-.05,.035,broken)
    crack=1-curve(.012,.15,abs(broken+.15*relief))
    # Fissures taper below the joint. The runoff broadens, shifts down
    # strike and separates into two lobes at the mouth of the fan.
    source=joint(.027*x,2.78)
    gully=1-curve(.0,.23,abs(source+.16*shear))
    rill=1-curve(.015,.124,abs(joint(.10*x+.95*t,1.38+t)+.22*relief))
    till=apron*(1-.79*rill)*(.48+.70*gully+.72*crack)
    crumble=joint(.38*x,.87+13*t)
    latent=curve(.07,5.8,wall)
    width=toe+.064*shear+.057*relief+.018*dislocation+.044*gully
    if t<=.207:
        v=width*t/.207
    elif t<.476:
        v=width+retreat*(t-.207)/.269
    else:
        v=blend(width+retreat,1,(t-.476)/.524)
    # Frontal rays into the actual Namaqualand Cliff 02 mesh. Keep the
    # photograph and its AO out of the geometric relief calculation.
    scan=0
    if .04<f<.96 and wall>1:
        section=floor(.037*x)
        u=(x*.037-section-.5)*(.94 if section%2 else -.94)
        z=.04+.254*f+.036*shear
        hit=cliff_form().ray_cast(Vector((u,1,z)),Vector((0,-1,0)),1.7)[0]
        if hit is not None:
            scan=curve(.47,.31,abs(u))*curve(.02,.12,f)*(1-curve(.84,.98,f))*(hit.y-.06)
    split=.024*crack+.021*seam+.009*bedding+.013*crumble-.12*scan
    v+=split*curve(.0,.35,f)*(1-curve(.54,.73,t))
    v=blend(t,v,latent)
    seated=curve(.012,.231,t)
    fill=(2.6+1.46*shear)*seated+1.76*till
    fill+=(1.04*crumble+1.81*joint(.21*x+1.2*t,t*4)-1.6*rill)*apron
    relief=wall*(1-.59*gully-.15*crack)*(.87+.32*level+.084*dislocation)
    relief+=1.33*joint(x*.17,t*2.5)-1.48*crack
    lift=latent*crown*(fill+f*relief)
    texture=curve(.17,.245,t)*(1-curve(.46,.63,t))*latent
    return v,lift,texture,apron*max(gully,rill),till,.44*bedding+.58*crack+.25*gully


def deposit_rockfall(points, colours, strata, drains, debris, faces, begin, end, bank, low, forms):
    terrain = BVHTree.FromPolygons([Vector(p) for p in points],faces)
    down = Vector((0,0,-1))
    middle = (begin+end)*.5
    occupied = []
    up=Vector((0,0,1))
    budget=21844-2*len(faces)
    for outlet,bankward in MANTLES[bank]:
        if not begin+8 < outlet < end-8:
            continue
        rng = Random(outlet+169*bank)
        for fragment in range(13 if low else 26):
            size = rng.uniform(2.1,5.85) if fragment<5 else rng.uniform(.56,2.24)
            x = outlet-middle + rng.uniform(-20,21)
            z = WIDTH*(bankward*.66 + rng.uniform(-.07,.069) + (x+middle-outlet)*.002)
            if not .1*WIDTH < z < .64*WIDTH:
                continue
            base,normal,_,_ = terrain.ray_cast(Vector((x,z,75)),down,80)
            if base is None or base.z<.21 or normal.z<.55:
                continue
            # Use the same reduced Poly Haven clasts as the Chalk cut.
            # Place each one on a triangle and embed its uphill underside.
            if abs(x)>=(end-begin)*.5-size or base.z>9.5:
                continue
            if any((x-i)**2+(z-j)**2 < (.35*(r+size))**2 for i,j,r in occupied):
                continue
            verts,tri,top=forms[rng.randrange(4,6) if size>2.6 else rng.randrange(4)]
            if budget<len(tri):
                continue
            spin=up.rotation_difference(normal) @ Quaternion(up,rng.uniform(-pi,pi))
            centre=base-normal*(top*size*.56)
            block=[centre+spin@(v*size) for v in verts]
            gaps=[]
            for pt in block:
                floor_pt=terrain.ray_cast(Vector((pt.x,pt.y,75)),down,80)[0]
                if floor_pt is not None:
                    gaps.append(pt.z-floor_pt.z)
            if not gaps:
                continue
            # The long bank bends over a coarser 8 m low-tier terrain.
            # Only retain fragments with enough underground mass for
            # that projection. Reject, rather than shrink, a marginal fit.
            sink=max(0,min(gaps)+(.84 if low else .32))
            if sink>size*.51:
                continue
            first=len(points)
            stone=palette(DEBRIS,VARNISH,rng.uniform(.24,.87))
            for v,pt in zip(verts,block):
                points.append((pt.x,pt.y,pt.z-sink))
                colours.append(tuple(c*(.59+.34*curve(.2,.7,v.z/top)) for c in stone))
                strata.append(.91)
                drains.append(.07)
                debris.append(.18)
            faces.extend(tuple(first+i for i in face) for face in tri)
            occupied.append((x,z,size))
            budget-=len(tri)



# Map fossil joints across the upper sandstone in survey space. The lower
# bank is already unrolled to retain cliff overhangs. These intersecting
# boundaries cut straight through its broad, formerly smooth upper surface.
FAULTS = (
    ((2846, 6, 28), (2919, 10, -13), (2953, 5, 17), (3029, 9, -26),
     (3070, 13, -39), (3121, 7, 43), (3198, 22, 19), (3272, 10, -61),
     (3321, 13, 51), (3373, 5, 24), (3437, 16, -23), (3489, 7, 31),
     (3508, 12, -49), (3536, 7, -27), (3553, 5, -16), (3588, 13, 26),
     (3627, 6, 41), (3671, 17, 58), (3750, 18, -12), (4009, 25, 54),
     (4062, 10, 23), (4134, 16, -42)),
    ((2844, 13, -21), (2906, 7, 14), (2935, 4, -16), (2996, 19, 33),
     (3063, 5, -17), (3112, 22, 36), (3159, 7, -59), (3201, 13, -29),
     (3263, 24, 21), (3326, 8, -43), (3445, 15, -24), (3554, 21, 37),
     (3602, 13, 21), (3691, 17, -42), (3726, 6, -27), (3804, 17, 46),
     (3909, 26, 56), (3977, 12, 13), (4045, 9, -43), (4101, 8, -36)),
)


def upper_member(s, bank, v, sources):
    strike = s + v * 27 + bank * 291
    fault = joint(.051*strike, v*1.75)
    bed = joint(.029*s, v*4.5)
    oblique = s + 2.8*fault + 2.1*bed
    depth = width = 0.
    for origin, half, drift in sources:
        offset = abs(oblique-origin-drift*(v-.5))
        width = max(width, curve(half*2.3, half*.37, offset))
        depth = max(depth, curve(half*.93, half*.08, offset))
    # Irregular basal ramps and ledges. Several gullies continue below the
    # lower rim. Deposition creates two slender flanks at the foot.
    edge = .37 + .086*fault + .117*bed + .063*width
    exposure = curve(.163, .32, v) * curve(.89, .65, v)
    facies = curve(edge-.028, edge+.023, v)
    pillar = curve(-.18,.037,fault+.31*bed)
    main = facies*(8.9 + 8.71*pillar + 3.26*bed)
    scree = curve(.06,.22,v)*curve(edge+.02,edge-.041,v)
    loose = joint(.32*s+.22*v, 23*v)
    ledge = 3.12*curve(.51, .54, v+.09*fault) + 2.13*curve(.585,.62,v-.11*bed)
    lip = curve(.83,.24,depth)*curve(.30,.84,width)
    height = (main+ledge)*curve(.93,.72,v) + scree*(3.52+4.62*lip + 2.93*loose)
    height *= 1 - .71*depth - .22*width
    height -= (6.3*width+7.23*depth)*curve(.24,.59,v)
    return height*exposure, exposure*facies, exposure*depth, scree*lip


def valley_section(begin, end, bank, low, forms):
    # All panels sample the same metre-station profile. Adjacent panel ends
    # lie on the same section and retain the same cross-section in each tier.
    columns, rows = (85, 26) if low else (171, 50)
    length = end-begin
    crowns, washes = CROWNS[bank], WASHES[bank]
    points, colours, strata, drains, debris, faces = [], [], [], [], [], []
    for i in range(columns+1):
        distance = i/columns*length
        s = begin+distance
        shoulder = max(h*(1-curve(.18, 1, abs(s-mid)/radius)) for mid,radius,h in crowns)
        reach = curve(2768,2875,s)*(1-curve(4110,4196,s))
        toe,wall,dip=section_profile(s,bank)
        fold = .035*sin(s*.012+bank*1.66) + .021*cos(s*.025-bank) + .011*sin(s*.061+bank)
        floodplain = .76 + .23*cos(s*.018+bank) + .16*sin(s*.051+.7*bank)
        front = .552 + fold
        sources = [p for p in FAULTS[bank] if abs(s-p[0]) < 100]
        previous=0
        for j in range(rows+1):
            v,lift,cement,scour,talus_load,oxide = ledge(s,bank,j/rows,toe,wall,dip)
            # Constrain the undercut where the road bends away and the
            # surveyed width doubles. The weak contact may recess but its
            # overhang must not fold back through the bed below.
            v=max(previous-.00175,v)
            previous=v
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
            mine=0.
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
            # Let the ledge emerge through the existing terrace. Rework
            # the old berm into fragments between channels, then taper
            # both ends into the untouched mine, saddle and floodplain.
            contact=curve(.12,.74,cement)
            height=height*(1-.27*contact)+lift*(1-mine)
            height-=scour*1.47*curve(0,4,wall)
            # A stepped upper surface with incipient channels, measured in
            # metres across the existing 120 m bench, meets the rear cap.
            tread=curve(.245,.56,v)*(1-curve(.85,.996,v))
            block=joint(.046*s-.18*v,.021*v*WIDTH)
            gouge=1-curve(.022,.17,abs(joint(s*.115+.19*v,v*2.17)+.21*block))
            pocket=joint(.037*s+v*2,v*4.24)
            breccia=1.5*joint(.263*s,v*21.2)+1.36*joint(.126*s,v*10)
            caprock=(4.8*block-2.74*gouge+3.2*pocket+breccia)
            height+=tread*caprock*curve(.09,.71,cap+.56*second_bed)*(1-mine)
            stratigraphy, boulder, crevasse, fines = upper_member(s, bank, v, sources)
            unfaulted = (1-mine)*curve(12.,24.,shoulder)
            height += stratigraphy*unfaulted
            gravel = max(gravel,fines*unfaulted)
            wash_depth = max(wash_depth, .68*crevasse*unfaulted)
            cement = max(cement,.85*boulder*unfaulted)
            oxide += .31*crevasse + .19*boulder
            y = blend(-.44, height, transfer*reach)
            points.append((distance-length*.5, v*WIDTH, y))

            solid = cap*(1-.55*retreat)
            bed_line = curve(bent_front-.04,bent_front+.04,v)*(1-curve(bent_front+.04,bent_front+.102,v))
            pigment = palette(FINE,DEBRIS,min(.83,.19+.48*gravel+.25*old_riser))
            rock = palette(SANDSTONE,CAP,.27+.46*second_bed)
            rock = palette(rock,VARNISH,bed_line*(.20+.18*min(1,wash_depth)))
            pigment = palette(pigment,rock,min(1,solid+.22*bed_line))
            rock=palette((.35,.16,.074),(.117,.046,.025),min(1,oxide))
            colours.append(palette(pigment,rock,cement))
            strata.append(transfer*max(cement,solid*(1-.58*min(1,wash_depth))))
            drains.append(transfer*min(1,max(scour,wash_depth)))
            debris.append(transfer*min(1,max(talus_load,.66*gravel+.44*old_riser+.20*lower_riser)))
            if i and j:
                lo = (i-1)*(rows+1)+j-1
                hi = lo+rows+1
                faces.append((lo,hi,hi+1,lo+1))
    deposit_rockfall(points,colours,strata,drains,debris,faces,begin,end,bank,low,forms)
    return points,colours,strata,drains,debris,faces
