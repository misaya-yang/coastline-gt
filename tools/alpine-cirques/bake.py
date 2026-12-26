"""Sculpt continuous Alpine landforms over the real road layout and surveyed grade."""
import gzip
import json
import math
from pathlib import Path
import struct
import sys

import bpy

SURVEY, EDITABLE = map(Path, sys.argv[sys.argv.index('--') + 1:])
HERE = Path(__file__).resolve().parent
RUNTIME = HERE.parents[1] / 'assets/terrain/alpine-cirques'
DESIGN = json.loads((HERE / 'landscape.json').read_text())


def clamp(x):
    return min(1, max(0, x))


def smooth(lo, hi, x):
    t = clamp((x - lo) / (hi - lo))
    return t * t * (3 - 2*t)


def cell(x, z, seed):
    k = (x * 0x19C9B5 + z * 0xAB42F3 + seed * 0x794C7) & 0xffffffff
    k = ((k ^ (k >> 15)) * 0x2C1B3C6D) & 0xffffffff
    k = ((k ^ (k >> 12)) * 0x297A2D39) & 0xffffffff
    return (k ^ (k >> 15)) / 0xffffffff


def noise(x, z, seed):
    i, j = math.floor(x), math.floor(z)
    a, b = smooth(0, 1, x-i), smooth(0, 1, z-j)
    return ((1-a)*cell(i,j,seed) + a*cell(i+1,j,seed))*(1-b) + (
        (1-a)*cell(i,j+1,seed) + a*cell(i+1,j+1,seed))*b


def sediment(x, z, s, d, y, exposure, grade, scale, unit, seed):
    # Chutes follow down-slope curvature, and widen as the deposit reaches
    # its foot. Vary the axis with bed warp and avoid a blanket of white.
    warp = noise(x/53, z/53, seed)
    bend = noise(x/23, z/29, seed+2)
    grid = noise(x/8.6, z/11.3, seed+3)
    fine = noise(x/4.8, z/6.1, seed+41)
    along = (s + 37*(warp-.5) + 18*d*d) / (53 + 39*(1-d)**2)
    chute = 1 - smooth(.081, .27, abs((along + .17*bend) % 1 - .52))
    apron = smooth(.14,.68, d) * (1-smooth(.73,1.0,d))
    rib_direction = (x*.055 + z*.033 + 1.58*warp + 1.1*bend)
    foliation = smooth(.19,.73, (rib_direction + .15*grid) % 1)
    crags = smooth(.40,.84, .48*grid+.32*bend+.31*foliation)
    ledge = smooth(.25,.67, .43*grid + .31*foliation + .36*bend)
    fan = smooth(.28,.77, .75*bend + .35*warp)
    shattered = 1 - smooth(.52,.87, .66*grid+.43*bend)
    aspect_snow = smooth(-.18,.45, exposure+.16*warp) * (1-smooth(.49,1.26,grade))
    is_snow = unit == 'snow'
    is_bed = unit == 'rib' or is_snow
    is_grass = unit == 'valley' or unit == 'meadow'
    if unit == 'ascent':
        # The cut follows the actual dip, with a wide lower colluvial wedge,
        # offset bedding ledges, and chutes that separate them before the road.
        stride = .18 + .64*noise(x/36 + .24*d, z/48, seed+18)
        layers = smooth(.26,.71, .53*foliation + .29*stride + .27*bend)
        layered = smooth(.25,.73,d)*layers*(1-.88*chute)
        soil_toe = smooth(.07,.26,d)*(1-smooth(.43,.72,d))
        lift = scale*(.055+.68*layered+.38*soil_toe*(.46+.64*fan)+.125*crags*apron)
        exposed = clamp(.14+.66*layered+.26*stride+.20*foliation-.32*soil_toe)
        scree = clamp(.40+.36*soil_toe+.28*chute+.20*fan-.24*exposed)
        return lift,(exposed,0,scree,.19+.46*chute+.11*fan)
    if is_grass:
        river = smooth(.46,.81, .64*warp+.36*bend)
        braid = river * (1-smooth(.071,.28, abs((s/72 + d*.88+.21*bend) % 1 - .50)))
        stony = clamp(.17+.31*fan+.37*braid-.21*bend)
        lift = scale*(.19+.63*apron)*(.38+.61*fan-.36*braid+.24*grid)
        moist = clamp(.24+.6*river+.17*grid-.43*stony)
        return lift, (.05+.23*ledge, 0, stony, moist)
    if is_bed:
        crest = apron*(.18+.67*ledge)*(1-.72*chute)
        dip = .12+.84*smooth(.27,.8, warp+.22*foliation)
        lift = scale*(.05+.57*crest+.61*crest*dip+.35*crags*apron)
        bare = clamp(.27+.56*ledge+.18*shattered-.50*chute)
    else:
        lip = .35*apron*(1-.79*chute)+.34*fan*(.24+.76*d)
        lift = scale*(.10+.76*lip+.21*shattered*apron)
        bare = clamp(.08+.28*ledge+.19*apron-.3*chute)
    covered = smooth(.29,.78, .67*chute+.38*warp+.15*grid)
    snow = ((.46+.53*aspect_snow)*covered if is_snow else .24*aspect_snow*covered)
    snow *= smooth(96,128,y)*(1-.77*smooth(.69,1.47,grade))*(.34+.66*smooth(.1,.45,d))
    if is_snow:
        snow = clamp(snow*1.32 + .39*chute*aspect_snow*smooth(116,145,y))
    scree = clamp(.31+.57*fan+.29*chute-.30*bare+.18*fine)
    return lift, (bare, snow, scree, .08+.55*chute+.22*grid)


def prepare_deposits():
    for fan in DESIGN['deposits']:
        path = fan['path']
        segments, length = [], 0
        for (x0,z0),(x1,z1) in zip(path,path[1:]):
            dx,dz=x1-x0,z1-z0
            run=math.hypot(dx,dz)
            segments.append((x0,z0,dx/run,dz/run,run,length))
            length+=run
        border=1.18*max(fan['head'],fan['foot'])
        xs,zs=zip(*path)
        yield fan,segments,length,(min(xs)-border,max(xs)+border,min(zs)-border,max(zs)+border)


DEPOSITS=list(prepare_deposits())


def deposit_fans(x,z,y,lateral,grade,exposure,background):
    rise,soil=background
    # Each named path follows the downhill direction of the bedding. Two
    # unequal shoulders carry separate gravel runouts around the incision.
    for fan,segments,length,(x0,x1,z0,z1) in DEPOSITS:
        if not x0<x<x1 or not z0<z<z1:
            continue
        nearest=float('inf')
        arc=offset=0
        for sx,sz,ux,uz,run,prefix in segments:
            dx,dz=x-sx,z-sz
            nearest_along=max(0,min(run,dx*ux+dz*uz))
            dist=math.hypot(dx-ux*nearest_along,dz-uz*nearest_along)
            if dist<nearest:
                nearest=dist
                arc=(prefix+nearest_along)/length
                offset=math.copysign(dist,dx*uz-dz*ux)
        if arc<=0 or arc>=1:
            continue
        seed=fan['seed']
        large=noise(x/21,z/27,seed)
        grit=noise(x/4.9,z/6.7,seed+1)
        seams=noise((.79*x+.52*z)/9,(.4*x-.69*z)/16,seed+9)
        width=fan['head']+(fan['foot']-fan['head'])*smooth(.21,.91,arc)
        side=offset/width+.17*(large-.45)*math.sin(math.pi*arc)
        edge=(1-smooth(.59,1.04,abs(side)))*smooth(.02,.21,arc)*(1-smooth(.69,.99,arc))
        edge*=smooth(17,29,abs(lateral))
        if edge<=.013:
            continue
        cut=1-smooth(.10,.37,abs(side-.12*math.sin(7*arc+seed)))
        flank=smooth(.10,.42,abs(side))*(1-smooth(.63,.99,abs(side)))
        side_rock=.74 if side<0 else 1
        rock_ledge=smooth(.32,.68,.51*seams+.30*grit+.24*large)*(.49+.51*side_rock)
        upper=1-smooth(.31,.84,arc)
        terrace=.20+.74*flank+.42*rock_ledge*upper
        target=.79+.40*grit+fan['lift']*(.2+.64*upper)*terrace-fan['incision']*cut*(.54+.46*upper)
        if fan.get('bench'):
            # Two low, dipping slabs continue across the lower cut rather
            # than making another point along the neighboring skyline.
            trace=.081*x+.054*z+.33*large
            step=smooth(.22,.65,(trace+.19*grit)%1)
            connecting=(.33+.55*flank+.30*rock_ledge)*(.68+.28*step)
            foot=smooth(.24,.56,arc)*(1-smooth(.70,1,arc))
            target=1.05+fan['lift']*(.34+.24*foot)*connecting-fan['incision']*.61*cut

        # Inactive edge does not raise the neighbouring survey. The rill
        # cuts into the raised deposit and the lobe dies into the grade.
        target=max(.47,target)
        difference=target-rise
        blend=edge*(.83+.17*large)
        if difference<0 and cut<.14:
            blend*=.57
        rise+=difference*blend
        gravel=clamp(.49+.29*flank+.27*cut+.16*grit-.17*upper)
        stone=clamp(.19+.53*rock_ledge+.32*upper-.28*cut)
        ice=fan['snow']*cut*smooth(75,139,y)*(1-.71*smooth(.55,1.35,grade))
        ice*=smooth(-.48,.48,exposure+.29)*( .62+.40*large)*(1-smooth(.49,.87,arc))
        if fan.get('foreface'):
            # Traces of the dipping schist emerge on the lip. At its foot
            # the fan is reworked by water and blends into russet turf.
            turf=smooth(.32,.77,arc)*smooth(.38,.76,.66*large+.34*seams)*(1-.69*cut)
            stone=clamp(.25+.44*rock_ledge+.22*flank+.37*cut*upper-.47*turf)
            gravel=clamp(.43+.27*seams+.13*flank-.19*cut-.38*turf)
            ice*=.54+.50*upper
        if fan.get('bench'):
            bed=smooth(.18,.77,.64*seams+.36*rock_ledge)*(1-.71*cut)
            stone=clamp(.24+.53*bed+.22*upper)
            gravel=clamp(.51+.34*cut+.16*grit-.24*bed)
        mantle=(stone,ice,gravel,.20+.56*cut+.19*large)
        soil=tuple(previous+(added-previous)*blend for previous,added in zip(soil,mantle))
    return rise,soil


def prepare_ribbons(designs):
    for design in designs:
        path=design['trace']
        segments,total=[],0
        for (ax,az),(bx,bz) in zip(path,path[1:]):
            dx,dz=bx-ax,bz-az
            length=math.hypot(dx,dz)
            segments.append((ax,az,dx/length,dz/length,length,total))
            total+=length
        xs,zs=zip(*path)
        reach=max(design['front'],design['back'])
        yield design,segments,total,(min(xs)-reach,max(xs)+reach,min(zs)-reach,max(zs)+reach)


ARETES=list(prepare_ribbons(DESIGN['arêtes']))
LIMESTONE=list(prepare_ribbons(DESIGN['limestone']))
WOODLINE=list(prepare_ribbons(DESIGN['woodline']))
ASCENT_PANELS=list(prepare_ribbons(DESIGN['ascent_panels']))
FIRN_TRAVERSE=list(prepare_ribbons(DESIGN['firn_traverse']))
LAST_VALLEY=list(prepare_ribbons(DESIGN['last_valley']))
VALLEY_SECTIONS=[
    ('rib',list(prepare_ribbons(DESIGN['focal_valley']['buttresses']))),
    ('gravel',list(prepare_ribbons(DESIGN['focal_valley']['drainage']))),
]


def ribbon_sample(x,z,segments,total):
    nearest=math.inf
    for ax,az,ux,uz,length,start in segments:
        dx,dz=x-ax,z-az
        r=max(0,min(length,dx*ux+dz*uz))
        d=math.hypot(dx-r*ux,dz-r*uz)
        if d<nearest:
            nearest=d
            t=(start+r)/total
            side=math.copysign(d,dx*uz-dz*ux)
    return t,side


def glacial_spurs(x,z,y,lateral,grade,exposure,background):
    rise,soil=background
    facies=0
    # Leave the already graded lower north-road shelf and its measured
    # mantle intact if a high crest occupies the adjoining switchback.
    radius=((x-19)/59)**2+((z-553)/29)**2
    protected=smooth(.85,1.6,radius)
    if protected<=.001:
        return rise,(*soil,0)
    # Flattened ice-polished back, short fractured lee side, and a wider
    # crushed lower bed. No two gullies share the same cross section or dip.
    for form,segments,total,(x0,x1,z0,z1) in ARETES:
        if not x0<x<x1 or not z0<z<z1:
            continue
        t,side=ribbon_sample(x,z,segments,total)
        if t<=0 or t>=1:
            continue
        seed=form['seed']
        wide=noise(x/29.4,z/41.8,seed)
        fractured=noise(x/9.6,z/12.1,seed+4)
        rough=noise(x/5.7,z/6.0,seed+91)
        width=(form['front'] if side>0 else form['back'])*(.91+.22*wide)
        v=side/width+(.17*wide-.085)*math.sin(t*math.pi)
        perimeter=smooth(.015,.16,t)*(1-smooth(.83,.986,t))*(1-smooth(.69,.995,abs(v)))
        road=smooth(18.5,38,abs(lateral))
        w=perimeter*road*protected
        if w<.013:
            continue
        bevel=.07*sin_bend(t,seed)+.18*(wide-.49)
        rib=v+bevel
        toe=smooth(-1,-.42,rib)*(1-smooth(-.16,.22,rib))
        lower=smooth(-.63,-.22,rib)*(1-smooth(-.08,.27,rib))
        cap=smooth(-.36,.14,rib)*(1-smooth(.27,.96,rib))
        dip=(.048*x+.061*z+.39*fractured+.19*wide) % 1
        layers=smooth(.13,.68,dip)
        fissure=0
        for axis,span in form['chutes']:
            channel=axis+.087*v+(.068*(wide-.51)+.046*math.sin(2.77*v+seed))*abs(v)**.64
            opening=span*(.64+.39*smooth(-.77,.72,-v))
            fissure=max(fissure,1-smooth(.21*opening,opening,abs(t-channel)))
        foundation=toe*(.29+.1*rough)+lower*(.35+.14*layers)
        crest=cap*(.39+.29*layers+.15*fractured)
        displacement=form['lift']*(.062+foundation+crest)*(.71+.34*wide)
        displacement*=1-.72*fissure*(.35+.65*smooth(-.67,.45,rib))
        if form.get('plucked'):
            displacement*=.75+.25*smooth(.27,.83,t)
            displacement+=form['lift']*.25*toe*smooth(.19,.83,t)
        displaced=1.24+displacement*(1-.66*smooth(.64,1.62,grade))
        snow_storage=(.10+.90*fissure)**.76*(.47+.53*smooth(-.05,.60,rib))
        drift=form['snow']*snow_storage*(.38+.53*wide+.14*rough)
        drift*=smooth(108,143,y)*(1-.55*smooth(.63,1.42,grade))
        drift*=.83+.30*smooth(-.36,.52,exposure+.09*fractured)
        drift*=1+.18*fractured
        # The snow is also real volume. Its foot tapers down to the muddy
        # ground, with the bulk retained on the lee concavity.
        displaced+=1.42*drift**1.54*(1-.38*toe)
        shape=.91*w
        rise+=(max(.37,displaced)-rise)*shape
        rock=clamp(.27+.56*crest+.31*layers+.16*lower-.28*toe-.50*fissure)
        loose=clamp(.36+.35*toe+.23*fissure+.22*rough-.15*crest)
        water=clamp(.20+.53*fissure+.21*fractured)
        snow=max(soil[1],clamp(drift*1.14))
        if form.get('foreland'):
            # Turf survives on the fairly level inside of a ridge. Melt
            # channels and steep scarps keep their loose and exposed stone.
            regrowth=smooth(.24,.65,.63*wide+.37*fractured)*(1-smooth(.38,.81,grade))
            regrowth*=1-smooth(102,132,y)
            rock*=1-.77*regrowth
            loose*=1-.79*regrowth
            water=clamp(water+.33*regrowth)
        colors=(rock,snow,loose,water)
        facies=max(facies,shape)
        soil=tuple(a+(b-a)*shape for a,b in zip(soil,colors))
    return rise,(*soil,facies)


def sin_bend(t,seed):
    return math.sin(t*7.3+seed*.493)+.39*math.sin(t*21.8-seed*.204)


def limestone_cuts(x,z,y,s,lateral,grade,exposure,background):
    height,soil=background
    limestone=0
    wooded=2760<s<4427
    ascent=(-385<x<155 and 315<z<615 and 875<s<1670)
    # No shelf touches the two inhabited terraces or the revised tower apron.
    if not (wooded or ascent or 4435<s<5635) or 5118<s<5186 and abs(lateral)<56:
        return height,(*soil,limestone)
    margin=smooth(17.5,36,abs(lateral)) if wooded else smooth(20,35,abs(lateral))
    if ascent:
        margin=smooth(22,37,abs(lateral))*smooth(875,895,s)*(1-smooth(1650,1670,s))
    if wooded:
        # The near grass pans in the descent remain intact. The sculpted
        # upper shelf sinks into the grade outside the view of the sill.
        meadow=(3490<s<3654 and lateral<0) or (4055<s<4270 and lateral>0)
        if meadow:
            blend=smooth(3490,3532,s)*(1-smooth(3627,3654,s)) if lateral<0 else smooth(4055,4090,s)*(1-smooth(4230,4270,s))
            margin*=1-blend*(1-smooth(24,48,abs(lateral)))
    if 4770<s<4865 and lateral>0:
        margin*=smooth(49,84,abs(lateral))
    forms=WOODLINE if wooded else ASCENT_PANELS if ascent else LIMESTONE
    for form,segments,total,(x0,x1,z0,z1) in forms:
        if not x0<x<x1 or not z0<z<z1:
            continue
        t,side=ribbon_sample(x,z,segments,total)
        seed=form['seed']
        broad=noise(x/27,z/39,seed)
        joint=noise(x/8.7,z/7.5,seed+31)
        weather=noise((x+.44*z)/6.5,(z-.27*x)/10.4,seed+114)
        width=form['front'] if side>0 else form['back']
        n=side/width+.22*(broad-.45)
        envelope=(1-smooth(.60,1,abs(n)))*smooth(.018,.19,t)*(1-smooth(.78,.989,t))*margin
        if envelope<.012:
            continue
        rill=0
        for center,aperture in form['chutes']:
            course=center-.137*n+.04*sin_bend(t,seed)+.11*(broad-.49)
            rill=max(rill,1-smooth(aperture*.19,aperture,abs(t-course)))
        dip=n+(.17*sin_bend(t,seed)+.34*(broad-.53))
        bed=smooth(-.61,-.18,dip)*(1-smooth(.26,.93,dip))
        bedding=noise((x+.48*z)/18.1,(y+.22*x)/3.9,seed+22)
        shelf=smooth(.17,.79,.49*bedding+.33*joint+.33*broad)*bed
        apron=smooth(-.97,-.40,dip)*(1-smooth(-.09,.57,dip))
        shape=(.18+.20*apron+.82*shelf+.15*bed*weather)*(1-.72*rill)
        if form.get('foldedApron'):
            shape+=(apron*.31+.26*smooth(.26,.56,t)*(1-smooth(.65,.89,t)))*(.57+.43*broad)
        if wooded:
            # Low terraces relax at the toe. The steep upper abutment
            # breaks at wider stream incisions where the snow can collect.
            elbow=smooth(-.84,-.25,dip)*(1-smooth(.02,.47,dip))
            rubble=.17+.29*smooth(.21,.78,.54*joint+.46*weather)
            shape+=(elbow*rubble+.17*bed*joint)*(1-.78*rill)
        broad_bed=form.get('broadBed')
        if broad_bed:
            upper=smooth(79,118,y)
            shape*=1-.49*upper
            shape+=apron*(.13+.19*bedding)*(1-.68*rill)
        if ascent:
            # The near-facing stratum is broken along an oblique cleavage.
            # Preserve connected shoulders and cut through them in the draws.
            cleavage=(.059*x+.05*z+.046*y+.38*broad)%1
            facet=smooth(.27,.76,cleavage)
            shape=(.19+.24*apron+bed*(.31+.22*facet+.21*joint))*(1-.68*rill)
        target=.62+form['lift']*shape*(1-.40*smooth(.73,1.75,grade))
        snow_level=smooth(86,124,y) if wooded else smooth(98,136,y)
        snow=form['snow']*snow_level*(.24+.76*rill)*(.40+.62*broad)
        snow*=smooth(-.46,.52,exposure+.21)*(1-.83*smooth(.48,1.42,grade))
        if broad_bed:
            shelter=smooth(89,123,y)*smooth(.42,.94,rill)*(1-smooth(.74,1.46,grade))
            snow=max(snow,form['snow']*shelter*(.48+.52*broad))
        target+=1.54*snow**1.37
        old_rock,old_snow,old_gravel,old_wet,old_bed=soil
        rocks=clamp(.31+.77*shelf+.27*joint-.32*rill-.21*apron)
        gravel=clamp(.28+.32*apron+.37*rill+.33*weather-.24*shelf)
        moisture=clamp(.16+.54*rill+.30*broad)
        next_soil=(rocks,max(old_snow*.75,snow),gravel,moisture,old_bed)
        strength=envelope*(.77+.23*broad)
        if ascent:
            # Leave the original incised rock in place on its steepest flank.
            strength*=1-.65*smooth(.82,1.49,grade)
            rocks=clamp(rocks+.26*facet*bed-.13*apron)
            gravel=clamp(gravel+.17*apron-.14*bed)
            next_soil=(rocks,max(old_snow*.75,snow),gravel,moisture,old_bed)
        if wooded:
            strength*=.58+.42*smooth(.23,.77,shelf+.51*apron+.43*rill+.24*weather)
        height+=(target-height)*strength
        soil=tuple(a+(b-a)*strength for a,b in zip(soil,next_soil))
        limestone=max(limestone,strength)
    return height,(*soil,limestone)


def sculpt_firn_traverse(x,z,y,s,lateral,grade,exposure,background):
    """Benches connect the measured bare rock to isolated high firn runs."""
    height,soil=background
    if not 5650<s<6790:
        return background
    # Keep the late-firn apron, chalet terraces and guardrail strip clear.
    margin=smooth(20,35,abs(lateral))*smooth(5650,5687,s)*(1-smooth(6710,6790,s))
    if 6350<s<6447 and lateral<0:
        for station,setback,run in ((6375,32,13.5),(6389,44,17.8),(6405,50,8.9),(6411,47,11.2)):
            snow_pocket=((s-station)/17)**2+((abs(lateral)-setback-.5*run)/(.56*run+6))**2
            margin*=smooth(.67,1.45,snow_pocket)
    if 6461<s<6528 and lateral>0:
        margin*=smooth(35,60,abs(lateral))
    if margin<.015:
        return background
    for form,segments,total,(x0,x1,z0,z1) in FIRN_TRAVERSE:
        if not x0<x<x1 or not z0<z<z1:
            continue
        t,offset=ribbon_sample(x,z,segments,total)
        seed=form['seed']
        broad=noise(x/26,z/37,seed)
        hinge=noise((x-.42*z)/11,(z+.29*x)/17,seed+57)
        fracture=noise(x/5.9,z/9.1,seed+246)
        reach=(form['front'] if offset>0 else form['back'])*(.82+.31*broad)
        side=offset/reach+.16*(hinge-.5)
        outline=(1-smooth(.43,.96,abs(side)))*smooth(.015,.18,t)*(1-smooth(.85,.993,t))*margin
        if outline<.015:
            continue
        gully=0
        for mid,width in form['chutes']:
            center=mid+.067*side+.07*(hinge-.5)+.052*math.sin(side*4.4+seed)
            gully=max(gully,1-smooth(.26*width,width,abs(t-center)))
        dip=side+.16*(hinge-.48)+.10*math.sin(t*6.9+seed)
        lip=smooth(-.73,-.23,dip)*(1-smooth(.06,.65,dip))
        apron=smooth(-1,-.49,side)*(1-smooth(-.20,.45,side))
        # The inclined back of the shoulder merges into the surveyed face.
        # Two interrupted benches protrude, while the chute stays recessed.
        exposed_ledge=smooth(.22,.75,.53*hinge+.29*fracture+.33*broad)
        relief=lip*(.43+.53*exposed_ledge)+.16*apron*(.45+.55*broad)
        bend=(.09+relief)*(1-.82*gully)
        terrain_rise=form['lift']*bend*(1-.48*smooth(144,171,y))*(1-.61*smooth(.69,1.58,grade))
        shade=smooth(-.52,.53,exposure+.19*hinge)
        shade=max(shade,gully*.77)
        lee=smooth(116,154,y)*(1-.74*smooth(.53,1.27,grade))
        snow=form['snow']*lee*shade*(.18+.82*gully)*(.43+.6*hinge)
        snow*=smooth(.19,.67,fracture*.44+broad*.56)
        skin=.44+terrain_rise+1.74*snow**1.36
        strength=outline*(.74+.26*fracture)
        h_exposed=clamp(.35+.61*lip+.25*hinge-.57*gully-.22*apron)
        h_scree=clamp(.29+.34*apron+.42*gully+.21*fracture-.24*lip)
        h_wet=clamp(.15+.36*hinge+.56*gully)
        mineral=clamp(.22+.56*lip+.25*hinge-.24*gully)
        fall=(h_exposed,max(snow,soil[1]*(.24+.53*gully)),h_scree,h_wet,max(soil[4],strength*.62),max(soil[5],mineral))
        height+=(skin-height)*strength
        soil=tuple(old+(local-old)*strength for old,local in zip(soil,fall))
    return height,soil


def sculpt_focal_valley(x,z,y,lateral,grade,exposure,background):
    # Preserve the DEM's spur and basin. Additional relief describes the
    # glacial bench, its lower colluvium and the braided meltwater deposit.
    rise,soil=background
    soil=soil+(0,)
    clear=smooth(32,58,abs(lateral))
    if not clear:
        return rise,soil
    for kind,ribbons in VALLEY_SECTIONS:
        for form,segments,total,(x0,x1,z0,z1) in ribbons:
            if not x0<=x<=x1 or not z0<=z<=z1:
                continue
            t,offset=ribbon_sample(x,z,segments,total)
            seed=form['seed']
            broad=noise(x/62,z/82,seed)
            fault=noise(x/23,z/35,seed+7)
            small=noise(x/9,z/12,seed+19)
            distance=(offset+17*(broad-.5)+9*(fault-.5))/(form['front'] if offset>0 else form['back'])
            section=abs(distance)
            taper=smooth(.024,.107,t)*(1-smooth(.86,.99,t))*clear
            taper*=1-smooth(.70,.98,section)
            if taper<.01:
                continue
            is_rib=kind=='rib'
            if is_rib:
                # Limit the new cover to lower rock shelves and flank deposits.
                # The exposed faces on the glacial cut keep their measured rock.
                taper*=1-.96*smooth(.59,1.17,grade)*smooth(28,64,y)
                taper*=1-.89*smooth(68,124,y)
                # Layered spurs remain within one ground surface. Some ridges
                # break toward the valley, with coarse deposits below the cut.
                notch=smooth(.41,.69,.59*fault+.41*small)
                ledge=1-smooth(.24,.72,abs(distance+.09-.24*(broad-.48)))
                breakline=smooth(.24,.64, .57*broad+.28*small+.15*max(0,exposure+.4))
                exposed=clamp(.40+.62*ledge+.32*breakline-.35*notch-.27*smooth(.18,.73,section))
                toe=smooth(.12,.74,section)*(1-smooth(.73,1.,section))
                frost=smooth(60,165,y)*smooth(-.22,.45,exposure+.31*fault)*(1-smooth(.49,1.28,grade))
                snow=form['snow']*frost*notch*(.21+.79*toe)
                delta=.47+form['height']*(.28+.71*ledge)*(.32+.68*breakline)*(1-.61*notch)
                mantle=(exposed,max(snow,soil[1]*(.35+.53*notch)),.33+.43*toe+.21*notch,.22+.37*notch,.53,.32,taper*.47)
            else:
                # Unequal convex gravel bars surround two shallow channels.
                # Lower banks keep an actual slope into the basin at bends.
                channel=abs(distance-.32*(broad-.52)-.13*math.sin(t*24))
                side_channel=abs(distance-.47+.27*fault+.09*math.sin(t*29))
                braid=max(1-smooth(.024,.128,channel),(.37+.58*broad)*(1-smooth(.035,.126,side_channel)))
                bar=smooth(.19,.70,.63*fault+.37*small)
                toe=smooth(.38,.86,section)
                incision=(1-.83*braid)*(.36+.64*bar)
                delta=.31+form['height']*(incision*(1-.52*toe)+.12*toe)
                frost=smooth(89,124,y)*smooth(-.65,.22,exposure+.22*broad)*(1-smooth(.72,1.43,grade))
                snow=form['snow']*frost*max(braid,.39*bar)*(.71+.29*broad)
                exposed=clamp(.10+.36*smooth(.45,.89,grade)+.19*bar)
                gravel=clamp(.62+.36*bar-.36*toe)
                mantle=(exposed,max(snow,soil[1]*.88),gravel,clamp(.18+.73*braid-.19*toe),.35,.13,taper)
            # Every sample stays joined to the local terrain, including section
            # ends and a substantial setback from any drivable track segment.
            rise+=taper*(delta-rise)
            soil=tuple(old+(local-old)*taper for old,local in zip(soil,mantle))
    return rise,soil


def sculpt_return_face(x,z,y,lateral,dx,dz,background):
    if not (-127<x<243 and -769<z<-638 and 30<abs(lateral)<214 and -5<y<91):
        return background
    rise,soil=background
    grade=math.hypot(dx,dz)
    broad=noise(x/44,z/27,1927)
    plate=noise((x+.35*z)/14.1,(y+.28*z)/4.7,1931)
    rubble=noise(x/6.1,z/10.7,1971)
    outline=smooth(-127,-84,x)*(1-smooth(214,243,x))
    outline*=smooth(-769,-735,z)*(1-smooth(-659,-638,z))
    outline*=smooth(30,51,abs(lateral))*(1-smooth(186,214,abs(lateral)))
    lower=1-smooth(5,29,y)
    ledge=smooth(.22,.70,.51*plate+.31*broad+.18*rubble)
    # The surveyed terrain already includes the incised gulches and their
    # sills. Only add weathered faces and rough deposits on this bed.
    exposure=clamp(.27+.47*ledge+.26*smooth(.32,1.07,grade)-.48*lower)
    rubble_cover=clamp(.27+.40*lower+.31*rubble+.11*broad-.28*ledge)
    wetness=clamp(.15+.36*lower+.29*smooth(.42,.80,1-plate))
    surface=.50+1.62*ledge*smooth(.24,.72,grade)+.84*lower*rubble
    mantle=(exposure,soil[1]*.31,rubble_cover,wetness,.40*ledge,soil[5],
            outline*(.71+.28*broad))
    rise+=(surface-rise)*outline
    soil=tuple(old+(value-old)*outline for old,value in zip(soil,mantle))
    return rise,soil


def sculpt_last_valley(x,z,y,lateral,grade,background):
    if not (-613<x<-64 and -680<z<-59 and 25<abs(lateral)<470):
        return background
    rise,soil=background
    road_clearance=smooth(25,47,abs(lateral))
    for form,segments,total,(x0,x1,z0,z1) in LAST_VALLEY:
        if not (x0<x<x1 and z0<z<z1):
            continue
        t,distance=ribbon_sample(x,z,segments,total)
        seed=form['seed']
        wave=noise(x/48,z/43,seed)
        joints=noise((x+.29*z)/18,(z-.37*x)/15,seed+9)
        rough=noise(x/7.7,z/9.2,seed+14)
        width=(form['front'] if distance>0 else form['back'])
        v=distance/width+.20*(wave-.51)
        outer=smooth(.021,.156,t)*(1-smooth(.82,.996,t))*(1-smooth(.63,1,abs(v)))
        envelope=outer*road_clearance
        if envelope<.013:
            continue
        incision=0.
        for centre,span in form['rills']:
            chute=centre+.13*v+.06*(wave-.45)
            incision=max(incision,1-smooth(.13*span,span,abs(t-chute)))
        fold=.089*x+.067*z+.065*y+.67*wave
        step=smooth(.29,.79,noise(fold,(y-.19*z)/7.5,seed+34))
        crown=smooth(-.63,-.17,v)*(1-smooth(.26,.88,v))
        apron=smooth(-.93,-.49,v)*(1-smooth(-.23,.31,v))
        slump=smooth(.32,.74,.42*wave+.42*joints+.16*rough)
        if form['stone']:
            # Work upward from the measured outcrop. Cut the new relief
            # between the broken beds and leave the DEM in the deepest slot.
            face=(.16+.24*apron+crown*(.29+.34*step+.23*joints))*(1-.82*incision)
            blend=envelope*(1-.75*smooth(.67,1.44,grade))
            lift=form['lift']*face
            gravel=clamp(.26+.35*apron+.32*incision+.24*rough-.32*crown)
            bed=clamp(.35+.51*crown+.21*step-.37*incision-.27*apron)
            damp=clamp(.15+.51*incision+.26*apron)
        else:
            # Glacial outwash alternates between raised convex gravel
            # islands, open channels, and silt along the vegetated banks.
            crest=(.34+.64*slump)*(.30+.45*crown+.28*apron)
            lift=form['lift']*crest*(1-.70*incision)
            if form.get('terrace'):
                strand=smooth(-.74,-.43,v)*(1-smooth(.23,.84,v))
                rim=smooth(.12,.36,t)*(1-smooth(.76,.96,t))
                lift+=form['lift']*.44*strand*rim*(.55+.45*wave)*(1-.83*incision)
                if form.get('slumped'):
                    # An old slump terraced this bank. Keep the long low
                    # scarp across the bend in one continuous strip.
                    undercut=smooth(.38,.54,t)*(1-smooth(.67,.83,t))
                    margin=smooth(-.37,-.05,v)*(1-smooth(.38,.86,v))
                    shelf=8.9*rim*margin*(.65+.35*wave)*(1-.47*incision)
                    lift=lift*(1-.35*undercut)+shelf
            blend=envelope*(1-.89*smooth(.47,.96,grade))
            gravel=clamp(.23+.37*crown+.16*rough+.28*incision)
            bed=clamp(.13+.29*step+.36*incision-.23*apron)
            damp=clamp(.24+.48*incision+.34*slump)
        target=max(.29,lift+.31)
        rise+=(target-rise)*blend
        mantle=(bed,soil[1]*(1-.76*blend),gravel,damp,.43*crown,soil[5],envelope*(.65+.35*wave))
        soil=tuple(previous+(value-previous)*blend for previous,value in zip(soil,mantle))
    return rise,soil


def sculpt(x,z,y,s,lateral,dx,dz,layout):
    grade = math.hypot(dx,dz)
    exposure = (.52*dx-.85*dz) / max(1, grade)
    best = (-1.7,(0,0,0,0))
    for zone in layout['corridors']:
        toe, width, seed = zone['toe'], zone['width'], zone['seed']
        if not zone['from'] < s < zone['to'] or lateral*zone['side'] < toe-6:
            continue
        drift = 9*(noise(x/45,z/55,seed+7)-.5) + 12*(noise(x/115,z/96,seed)-.5)
        distance = lateral*zone['side']-toe+drift
        end=max(40,min(138,.29*(zone['to']-zone['from'])))
        weight = smooth(zone['from'],zone['from']+end,s)*(1-smooth(zone['to']-end,zone['to'],s))
        weight *= smooth(-1, max(14,width*.19), distance)*(1-smooth(.62*width,width,distance))
        if weight<=.012:
            continue
        rise, deposit=sediment(x,z,s,clamp(distance/width),y,exposure,grade,zone['lift'],zone['type'],seed)
        # Leave very steep photographed bedding visible at the rim of a
        # deposit. Turf and loose gravel cannot coat an entire cliff.
        if zone['type'] == 'meadow':
            weight *= 1-.86*smooth(.59,1.23,grade)
        elif zone['type'] == 'ascent':
            weight *= 1-.68*smooth(.54,1.27,grade)
        elif zone['type'] == 'scree':
            weight *= 1-.52*smooth(.69,1.48,grade)
        value = -1.7 + weight*(2.4+rise)
        if value > best[0]:
            best=(value,deposit)
    if layout is not DESIGN:
        # Both sides of the viaduct, the timber sheds, cableway pads and
        # the meteorological station keep their original soil and clearance.
        if abs(lateral)<18 or y< -25:
            return -1.7,(0,)*7
        return best[0],(*best[1],0,0,0)
    if y>119 and abs(lateral)>20:
        for face in DESIGN['headwalls']:
            u,v=x-face['x'],z-face['z']
            if abs(u)>face['length'] or abs(v)>face['length']:
                continue
            ca,sa=math.cos(face['azimuth']),math.sin(face['azimuth'])
            u,v=u*ca+v*sa, -u*sa+v*ca
            outline=(u/face['length'])**2+(v/face['width'])**2
            weight = (1-smooth(.40,1,outline))*smooth(20,39,abs(lateral))*smooth(119,147,y)
            if weight<=.012:
                continue
            rise, deposit = sediment(x,z,u+350,clamp(.5+v/(2*face['width'])),y,exposure,grade,face['lift'],'snow',face['seed'])
            value=-1.7+weight*(2.0+rise*.79)
            if value>best[0]:
                best=(value,deposit)
    # Between the upper and lower north-road cut, the old dark bed could
    # poke through parts of the thin cirque surface. Continue the same
    # deposit over the gap, with a buried outer edge and a rooted inner face.
    for mantle in DESIGN['mantles']:
        x0,z0=x-mantle['x'],z-mantle['z']
        if abs(x0)>mantle['span'] or abs(z0)>mantle['width']+12:
            continue
        shoulder=z0+mantle['obliquity']*x0
        radius=(x0/mantle['span'])**2+(shoulder/mantle['width'])**2
        cover=1-smooth(.47,1,radius)
        value=(mantle['thickness']+.45)*cover*smooth(16,23,abs(lateral))-.45
        if value>best[0]:
            phase=noise(x/22,z/19,mantle['seed'])
            best=(value,(.39+.23*phase,0,.58+.12*phase,.24+.13*phase))
    # Keep all placement below the rendered surface at the limits of a tile,
    # beside switchbacks and by the road's shaded valley service strip.
    if abs(lateral)<15.6 or y < -25:
        return -1.7,(0,0,0,0,0,0,0)
    fans=deposit_fans(x,z,y,lateral,grade,exposure,best)
    spurs=glacial_spurs(x,z,y,lateral,grade,exposure,fans)
    rock_beds=limestone_cuts(x,z,y,s,lateral,grade,exposure,spurs)
    firn=sculpt_firn_traverse(x,z,y,s,lateral,grade,exposure,rock_beds)
    if 342<x<1500 and 52<z<1460:
        return sculpt_focal_valley(x,z,y,lateral,grade,exposure,firn)
    original=(firn[0],firn[1]+(0,))
    if z < -638:return sculpt_return_face(x,z,y,lateral,dx,dz,original)
    return sculpt_last_valley(x,z,y,lateral,grade,original)


def moraine_benches(field, survey, origin, count, step, layout):
    # A nearest-road blend used to dig a deep U-shaped trench along the
    # return, even on the mountain side of the road. Rebuild deposits from
    # the actual drivable grade. Keep the downhill side open to the valley.
    bins={}
    for ground,station,lateral in survey:
        if abs(lateral)<3.2:
            bins.setdefault(round(station/8),[]).append(ground)
    grade={s:sum(rows)/len(rows) for s,rows in bins.items()}

    def base_height(station):
        a=math.floor(station/8)
        lo=next(q for q in range(a,a-8,-1) if q in grade)
        hi=next(q for q in range(a+1,a+8) if q in grade)
        return grade[lo]+(grade[hi]-grade[lo])*(station/8-lo)/(hi-lo)

    for idx,(ground,station,lateral) in enumerate(survey):
        dist=abs(lateral)
        if not 18<dist<132:
            continue
        _,lift,soil=field[idx]
        x=origin+idx%count*step
        z=origin+idx//count*step
        for unit in layout['benches']:
            start,end=unit['range']
            if not start<station<end or lateral*unit['side']<0:
                continue
            width,seed=unit['width'],unit['seed']
            broad=noise(x/53,z/37,seed)
            stripe=noise((x+.32*z)/27,(z-.4*x)/19,seed+3)
            offset=8*(stripe-.5)+15*(broad-.5)
            d=dist+offset
            ridge=1-smooth(.65*width,width,d)
            cover=ridge*smooth(18,30,dist)*smooth(start,start+53,station)*(1-smooth(end-69,end,station))
            if cover<.01:
                break
            coarse=noise((x+.54*z)/17,(z-.61*x)/13,seed+51)
            grain=noise(x/6.2,z/7.1,seed+67)
            channel=0.
            for s,width_run,drift in unit['runoff']:
                axis=s+drift*(dist-33)+13*(stripe-.49)
                channel=max(channel,1-smooth(.10,1,abs(axis-station)/width_run))
            turf=1-smooth(.36,.85,.41*grain+.35*stripe+.37*coarse+.22*channel)
            # Two interlocked levels: the raised inner hummock and an
            # outer oblique rock back, separated by an irregular swale.
            terrace=smooth(21,39,d)*(1-smooth(45,61,d))
            ridge=smooth(42,71,d)*(1-smooth(86,119,d))
            target=base_height(station)+unit['floor']+.19*(dist-26)
            target+=unit['lift']*(terrace*(.18+.78*coarse)+ridge*(.12+.72*stripe))
            target+=4.7*(broad-.52)+3.0*(grain-.49)+1.74*(coarse-.45)-unit['cut']*channel
            # Preserve existing cliff noses that outcrop above the fill.
            if target<=ground+lift:
                break
            amount=cover*smooth(0,2.8,target-ground-lift)
            lift+=min(43,target-ground-lift)*cover
            exposed=clamp(.12+.59*ridge+.34*coarse-.31*turf)
            wash=clamp(.18+.67*channel+.31*stripe-.26*turf)
            water=clamp(.22+.30*turf+.4*channel+.16*grain)
            patch=(exposed,soil[1],wash,water,*soil[4:])
            field[idx]=(ground,lift,tuple(a+amount*(b-a) for a,b in zip(soil,patch)))
            break


# Cross sections at the contacts between intact calcschist, recently
# plucked faces and lower-angle talus. Traces run with the strike of the
# rock (positive offset is the downhill side), not with the road tangent.
PLUCKED=list(prepare_ribbons(DESIGN['escarpments']))


def scarp_footings(field,survey,origin,count,step):
    # Rebuild whole scarps in the existing terrain. Heights are absolute
    # relative to the survey, never stacked on each individual moraine peak.
    for spec,segments,total,(xmin,xmax,zmin,zmax) in PLUCKED:
        seed=spec['seed']
        for j in range(max(0,math.floor((zmin-origin)/step)),min(count,math.ceil((zmax-origin)/step))):
            z=origin+j*step
            for i in range(max(0,math.floor((xmin-origin)/step)),min(count,math.ceil((xmax-origin)/step))):
                k=j*count+i
                ground,_,lateral=survey[k]
                if abs(lateral)<16 or ground< -24:
                    continue
                x=origin+i*step
                at,d=ribbon_sample(x,z,segments,total)
                end=min(at,1-at)*total
                if end<.25 or d < -spec['back'] or d>spec['front']:
                    continue
                w=smooth(0,31,end)*smooth(16,23 if spec.get('meadow') else 36,abs(lateral))
                w*=1-smooth(.64,1,abs(d)/(spec['front'] if d>0 else spec['back']))
                if w<.004:
                    continue
                along=at*total
                cleavage=noise((x-.25*z)/24,(z+.22*x)/31,seed)
                roll=noise((along-.28*d)/13,(d+.19*along)/22,seed+29)
                flake=noise(x/5.8,z/7.1,seed+7)
                axis=d+12*(cleavage-.5)+5*(roll-.5)+2*(flake-.5)
                # Merge side channels into the scree below the cleft. Each
                # gully widens and loses depth as it approaches the fan toe.
                cut=wash=0
                for run,width,angle in spec['chutes']:
                    cross=abs(along-run*total-angle*d-6*(roll-.5)-3*(flake-.5))
                    spread=width*(.78+.66*smooth(-8,24,axis))
                    cut=max(cut,1-smooth(.06,1,cross/spread))
                    wash=max(wash,1-smooth(.34,1.8,cross/spread))
                rim=smooth(-spec['back'],-5,axis)
                face=(1-smooth(-4,5,axis))
                ledge=(1-smooth(-1,8,axis-8+6*(roll-.51)))
                apron=1-smooth(2,spec['front'],axis)
                cliff=rim*(.53*face+.27*ledge+.20*apron)
                top=(.56+.51*cleavage+.27*roll)*(1-.89*cut)
                crest=cliff*top
                slip=smooth(-4,13,axis)*apron
                transport=(.25+.28*roll+.17*wash+.11*flake)*slip
                higher=spec['lift']*(crest+transport)
                _,rise,soil=field[k]
                # Never remove the soil bridge over the low return trench:
                # this bank rests on its glacial fill, not on the old void.
                underlying=max(0,rise) if spec.get('fill') else max(0,rise)*.27
                target=underlying+.4+higher+(.79*flake+.73*roll)*apron
                exposed=clamp(.085+1.02*cliff+.28*roll-.59*wash)
                scree=clamp(.36+.48*slip+.28*wash+.25*flake-.31*exposed)
                snow=spec['snow']*clamp(.75*cut+.27*wash+.24*slip-.11*exposed)
                wet=clamp(.16+.31*wash+.36*cut+.27*cleavage-.15*cliff)
                if spec.get('ridge'):
                    # One high, broken drainage divide over the suspended
                    # eastern road. Follow the observed spur, resolving a
                    # steep lee face above the shallower gravel runout.
                    cross=axis+4.2*(flake-.46)+7.1*(cleavage-.50)
                    fold=noise(x/47,z/51,seed+5)
                    shoulder=clamp((cross+54)/54)
                    lip=1-smooth(-4.8,6.7,cross+4*roll)
                    talus=1-smooth(2,46,cross)
                    face=shoulder*(.49*lip+.51*talus)
                    relief=spec['lift']*face*(.54+.6*fold+.29*roll)*(1-.89*cut)
                    target=max(0,rise)*.72+.67+relief
                    snow=max(snow,smooth(.26,.79,wash)*spec['snow']*talus)
                    scree=clamp(.63-.51*face+.33*wash+.24*flake)
                    exposed=clamp(.17+.92*face-.56*wash)
                if spec.get('fill'):
                    # A thin, soil-bearing mantle on the outer moraine.
                    wash=smooth(.20,.78,.56*wash+.22*roll+.25*flake)
                    exposed=.045+.22*roll+.17*wash
                    scree=.06+.52*wash+.10*flake
                    wet=.38+.41*cleavage+.11*roll
                if spec.get('meadow'):
                    # On the low side keep the original valley in view.
                    # Build the eroded lip, then let it sink immediately
                    # into the downhill face instead of filling the trough.
                    target=min(4.1,target*(.53+.51*roll)+1.34*(1-cut))
                    wet=.63+.25*roll
                    scree=.04+.5*wash
                layers=(exposed,max(snow,soil[1]*(.98-.41*exposed)),scree,wet,*soil[4:])
                lift=rise+(target-rise)*w
                field[k]=(ground,lift,tuple(a+(b-a)*w for a,b in zip(soil,layers)))


def stepped_lips(field,survey,count):
    # Remove isolated spikes caused by the max of intersecting lobes, but
    # retain genuine extended arêtes and the measured grade underneath.
    source=[g+max(0,lift) for g,lift,_ in field]
    for k,(ground,delta,soil) in enumerate(field):
        if delta<1.7 or abs(survey[k][2])<23 or abs(survey[k][2])>143:
            continue
        if k%count<2 or k%count>count-3 or k//count<2 or k//count>count-3:
            continue
        across=[]
        for axis in (1,count,count-1,count+1):
            left,right=source[k-axis],source[k+axis]
            across.append(source[k]-.5*(left+right))
        # A ridge is supported along its strike. A one-point cone has
        # positive curvature in all four directions.
        peak=min(across)
        steep=max(abs(source[k+a]-source[k-a]) for a in (1,count))
        grade=abs(survey[k][2])
        # High exposed protrusions shed material to the ramp below them.
        # In a transverse cut this prevents a step at the lift threshold.
        erosion=.31*smooth(7.5,18,steep)*(1-smooth(32,52,grade))
        amount=max(0,.79*(peak-.55))+erosion*delta
        field[k]=(ground,delta-min(amount,delta-.25),soil)


# Apply the signed relief of CC0 Mountainside to exposed rock, in measured
# slope coordinates. The independently rendered scan lenses remain intact.
def relief_windows():
    import numpy as np
    from mathutils.bvhtree import BVHTree
    raw = gzip.decompress((RUNTIME.parent/'alpine-strata/limestone-high.bin.gz').read_bytes())
    signature, count = struct.unpack_from('<4sH', raw)
    if (signature,count) != (b'ASC1',6):
        raise ValueError('Expected the six Mountainside scan windows')
    offset = 6
    windows = []
    for _ in range(count):
        vertices,indices = struct.unpack_from('<HH',raw,offset)
        offset += 4
        points = [(a/8192, b/8192, h/8192)
                  for a,h,b,*_ in struct.iter_unpack('<hhhHHB',raw[offset:offset+11*vertices])]
        offset += 11*vertices
        faces = list(struct.iter_unpack('<HHH',raw[offset:offset+2*indices]))
        offset += 2*indices
        window=BVHTree.FromPolygons(points,faces,all_triangles=True)
        cloud=np.asarray(points)
        basis=np.column_stack((cloud[:,:2],np.ones(vertices)))
        plane=np.linalg.lstsq(basis,cloud[:,2],rcond=None)[0]
        windows.append((window,tuple(map(float,plane))))
    return windows


def pluck_rock(field, survey, count, step, windows):
    # Each scan enters the slope across the local strike. Only the exposed
    # centre can move the surface. Adjacent windows blend across a feathered
    # radius and no material seam or road edge gets displaced.
    height=[ground+max(0,lift) for ground,lift,_ in field]
    support=[0.]*len(height)
    relief=[0.]*len(height)
    span=5
    for j in range(10,count-10,span):
        for i in range(10,count-10,span):
            col=i+int(4*cell(i,j,177))
            row=j+int(4*cell(i,j,153))
            k=row*count+col
            if abs(survey[k][2])>207 or field[k][1]<.33:
                continue
            dx=(height[k+1]-height[k-1])/(2*step)
            dz=(height[k+count]-height[k-count])/(2*step)
            slope=math.hypot(dx,dz)
            rock,snow,loose=field[k][2][:3]
            if slope<.32 or rock<.20 or snow>.46 or loose>.82:
                continue
            dip=math.atan2(dz,dx)+.92*(cell(i,j,91)-.5)
            c,s=math.cos(dip),math.sin(dip)
            length=12+17*cell(i,j,301)
            width=9+10*cell(i,j,502)
            depth=(3.8+4.6*cell(i,j,340))*smooth(.25,.97,slope)
            sample,_=windows[min(5,int(6*cell(i,j,844)))]
            for bj in range(-8,9):
                for bi in range(-8,9):
                    target=k+bj*count+bi
                    lift=field[target][1]
                    if lift<.28 or abs(survey[target][2])<23:
                        continue
                    u=step*(bj*c-bi*s)/length
                    v=(step*(bi*c+bj*s)+.32*(height[target]-height[k]))/width
                    mask=1-smooth(.18,.88,u*u+v*v)
                    if mask<.01:
                        continue
                    hit=sample.ray_cast((u,v,2),(0,0,-1),4)[0]
                    if hit is None:
                        continue
                    # ASC1 embeds these as inclined sheets. Remove only its
                    # backing incline so the measured breaks cross this slope.
                    signed=hit.z+.27*v
                    relief[target]+=mask*(signed+.084)*depth
                    support[target]+=mask
    for i,total in enumerate(support):
        if total<=0:
            continue
        h,lift,soil=field[i]
        stone,snow,gravel,wet=soil[:4]
        amount=smooth(.25,.71,stone)*(1-smooth(.53,.88,gravel))*(1-smooth(.08,.37,snow))
        offset=relief[i]/max(1,total)*amount*smooth(.28,1.2,lift)
        lift+=max(-lift*.58,min(4.7,offset))
        field[i]=(h,lift,soil)


def split_beds(field,survey,origin,count,step):
    # The scan windows are only a few metres across. First break up the
    # supporting slope into larger, oblique slabs, then let the scan remove
    # smaller pieces at the free edges. The joints have a common strike
    # across tiles and continue behind the scree and into the hanging valley.
    top=[y+max(0,r) for y,r,_ in field]
    for k,(y,r,soil) in enumerate(field):
        d=abs(survey[k][2])
        # Thin till joins the grade at protected transitions. It carries
        # small clasts, not another exposed bed or a second snowbank.
        if r<=1.26 or d<17 or not (2<k%count<count-3 and 2<k//count<count-3):
            continue
        x,z=origin+k%count*step,origin+k//count*step
        h=top[k]
        dx,dz=((top[k+i]-top[k-i])/(2*step) for i in (1,count))
        grade=math.hypot(dx,dz)
        flex=sum(top[k+a]+top[k-a]-2*h for a in (2,2*count))/(4*step)
        rock,snow,gravel,wet=soil[:4]
        stripe=noise((x-.29*z)/77,(z+.25*x)/88,1712)
        across=.78*x+.63*z+12*stripe
        along=.78*z-.63*x
        middle=noise((across+.43*h)/15,(along-.15*h)/42,635)
        seam=noise((along-.5*across)/21,(h+.28*x-.16*z)/8.7,73)
        fault=abs(.68*middle+.32*seam-.47)
        cut=1-smooth(.008,.124,fault)
        split=smooth(.32,.52,seam+.18*(middle-.47))
        vulnerable=smooth(17,34,d)*smooth(1.26,3.4,r)
        hard=smooth(.19,.83,grade+.24*rock)*(1-.48*gravel)*(1-.78*snow)
        lift=(1.15+2.2*stripe+2.8*smooth(54,145,d))
        crown=lift*(.82*split+.75*middle+.17-.96*cut-.32*gravel)
        mantle=hard*vulnerable*max(-.42*r,min(7.2,crown))
        # Snow persists where a concave grade traps sluff. Flat lips have
        # real thickness and the edges descend as separate advances.
        wind=(.6*dx-.8*dz)/max(1,grade)
        cold=smooth(116,148,h+10*wind+14*(stripe-.5))
        lee=smooth(-.29,.52,flex+.23*wind+.37*cut)
        snowDepth=cold*(1-smooth(.43,.98,grade))
        pocket=clamp(snowDepth*(.14+.95*lee+.38*middle-.48*split))
        advance=smooth(.19,.62,pocket+.54*snow)
        front=smooth(17,25,d)*smooth(1.26,2.1,r)
        drift=advance*front*snowDepth*(.67+1.61*lee+.79*middle)
        firn=max(snow,pocket*front)
        fractured=clamp(rock+.45*hard*split-.37*cut*hard)
        loose=clamp(gravel+.29*cut*hard-.28*split*hard)
        field[k]=(y,r+mantle+drift,(fractured,firn,loose,wet,*soil[4:]))


def drift_lips(field,survey,origin,count,step):
    # The windward lip breaks above the melt channel, while lee tongues
    # descend towards the foreland. Keep the base of the pass registered
    # with the same counter-slope and protect both sides of each hairpin.
    top=[y+max(0,r) for y,r,_ in field]
    for k,(y,r,soil) in enumerate(field):
        d=abs(survey[k][2])
        if not (130<y<184 and 16<d<55):
            continue
        x,z=origin+k%count*step,origin+k//count*step
        if not (2<k%count<count-3 and 2<k//count<count-3):continue
        drift=noise((x-.37*z)/19,(z+.19*x)/33,246)
        edge=noise(x/11,z/8,117)
        reach=d+7.7*(drift-.51)+3.1*(edge-.5)
        shelf=smooth(14,22,reach)*(1-smooth(26,48,reach))
        grade=math.hypot(top[k+1]-top[k-1],top[k+count]-top[k-count])/(2*step)
        basal=smooth(130,144,y)*(1-smooth(169,184,y))
        valid=smooth(16,21,d)*(1-smooth(.42,1.16,grade))*basal
        cover=smooth(.02,.48,drift+.37*edge)*valid*shelf
        if cover<=0:continue
        ice=(.76+1.61*drift+.38*edge+max(0,-r))*cover
        rock,firn,gravel,water=soil[:4]
        bed=(rock,max(firn,cover*.91),gravel,max(water,cover*.77),*soil[4:])
        field[k]=(y,r+ice,bed)


def hanging_valleys(field, survey, origin, count, step):
    # A valley rim is a connected section, not the maximum of many
    # intersecting boulder heights. Each station records strike position,
    # headwall coordinate, rim elevation and relief to the valley floor.
    # Use one profile all the way from the hanging bed to the debris toe.
    for unit in DESIGN['troughs']:
        knots=unit['rim']
        width,back,seed=unit['width'],unit['back'],unit['seed']
        lateral_axis=unit['aspect'] in ('west','east')
        direction=1 if unit['aspect'] in ('south','east') else -1
        for i in range(math.ceil((knots[0][0]-origin)/step),math.ceil((knots[-1][0]-origin)/step)):
            u=origin+i*step
            a,b=next((a,b) for a,b in zip(knots,knots[1:]) if a[0]<=u<b[0])
            t=(u-a[0])/(b[0]-a[0])
            axis,elevation,drop=[p+t*(q-p) for p,q in zip(a[1:],b[1:])]
            fade=smooth(0,min(62,width),min(u-knots[0][0],knots[-1][0]-u))
            lo,hi=sorted((axis-direction*back,axis+direction*width))
            for j in range(math.ceil((lo-origin)/step),math.ceil((hi-origin)/step)):
                k=i*count+j if lateral_axis else j*count+i
                d=direction*(origin+j*step-axis)
                y,rise,soil=field[k]
                distance=abs(survey[k][2])
                inner=smooth(17,31,distance)
                support=fade*inner*smooth(-back,-.32*back,d)*(1-smooth(.65*width,width,d))
                if support<.002 or y<0:
                    continue
                # Deform the strike with the fold. Keep separate cross joints
                # on the rock face and flared mouths at the foot of each chute.
                fold=noise(u/39,(axis+.32*d)/54,seed)-.5
                joint=noise((u+.28*d)/10,(axis-.61*d)/19,seed+81)-.5
                chip=noise((u-.49*d)/5.4,(axis+.85*d)/8.1,seed+33)-.5
                flank=d+width*.158*fold+3.9*joint+1.4*chip
                v=flank/width
                upper=smooth(-.18,.21,v)
                knee=smooth(.18,.52,v)
                apron=smooth(.36,.81,v)
                gully=slot=debris=0
                for centre,radius,angle,depth in unit['chutes']:
                    run=u-centre-angle*d+(6.1*fold+4*joint+1.4*chip)
                    q=abs(run)/(radius*(.68+.54*knee+.66*apron))
                    slot=max(slot,1-smooth(.03,1.03,q))
                    gully=max(gully,depth*(1-smooth(.04,1.29,q)))
                    debris=max(debris,depth*(1-smooth(.08,1.85,q)))
                # The ice-scoured rim has a steep headwall, a fault bench
                # and a 30–35 degree talus apron. Change the bedding dip
                # across the two fault lines rather than repeating steps.
                bed=smooth(.14,.23,v+.15*joint-.11*fold)
                offset=smooth(.34,.45,v-.16*joint+.12*fold)
                face=.75*min(.41,max(0,v))+.16*upper+.11*bed+.09*offset
                fall=face+.66*max(0,v-.37)+.41*max(0,-v)
                rock=(1-apron)*(1-.79*slot)
                relief=(fold*.129+joint*.067+chip*.029)*drop*(.46+.54*rock)
                head=.42+.58*smooth(-.08,.34,v)
                target=elevation-drop*fall+relief-gully*head*(1-.95*apron)
                target+=debris*(.37*apron+.15*knee)
                # At the confluence, the transverse spur still supports
                # the hanging bed. Preserve the lee shoulder of that spur.
                residual=.22+.78*smooth(.17,.48,-d/back)
                floor=.24+max(0,rise)*residual
                target=max(floor,target-y)
                # A hanging spur cannot place 50 m of vertical sediment
                # over a neighbouring drainage. Roll into the graded bed.
                if target>35:
                    target=35+16*math.tanh((target-35)/16)
                lift=rise+support*(target-rise)
                exposed=clamp(.09+.81*rock+.18*joint-.27*slot)
                scree=clamp(.12+.64*knee+.37*slot-.16*rock)
                wet=clamp(.16+.57*slot+.21*apron-.08*fold)
                melt=smooth(.45,1.,v+.24*joint-.21*fold)
                ice=unit['snow']*clamp(.92*slot+.15*knee-.52*rock)*(1-.88*melt)
                snow=max(ice,soil[1]*(.72-.31*rock))
                cover=(exposed,snow,scree,wet)
                field[k]=(y,lift,tuple(p+support*(q-p) for p,q in zip(soil,cover))+soil[4:])


def feather_rockfall(field,survey,origin,count,step):
    # The outer profiles describe a cirque hundreds of metres wide. The
    # road can sit halfway up that profile. Cut the face back here, leaving
    # interlocking toes and short wet runnels instead of a tall planar ramp.
    pavement={}
    for h,s,d in survey:
        if abs(d)<4:
            pavement.setdefault(round(s/8),[]).append(h)
    grade={bin:sum(values)/len(values) for bin,values in pavement.items()}
    for k,(ground,s,lateral) in enumerate(survey):
        d=abs(lateral)
        if not 16<d<75:
            continue
        for unit in DESIGN['rockfall']:
            start,end=unit['from'],unit['to']
            if unit['side']*lateral>0 and start<=s<=end:
                break
        else:
            continue
        m=math.floor(s/8)
        left=next(i for i in range(m,m-6,-1) if i in grade)
        right=next(i for i in range(m+1,m+7) if i in grade)
        road=grade[left]+(grade[right]-grade[left])*(s/8-left)/(right-left)
        _,r,soil=field[k]
        bank=ground+max(0,r)-road
        if bank< -4:
            continue
        x,z=origin+k%count*step,origin+k//count*step
        seed=unit['seed']
        cover=smooth(0,38,min(s-start,end-s))*smooth(16,22,d)*(1-smooth(45,75,d))
        cover*=smooth(-4,-.6,bank)
        bend=noise((x-.24*z)/38,(z+.28*x)/43,seed)-.5
        fault=noise((x+.7*z)/17,(z-.54*x)/22,seed+11)-.5
        chip=noise((x-.66*z)/6,(z+.32*x)/5,seed+31)-.5
        mouth=abs(noise((s+6*bend+.47*d)/19,d/47,seed+71)-.42)
        run=1-smooth(.029,.192,mouth)
        side=d+11.7*bend+6.7*fault+2.0*chip
        ledge=smooth(21.4,28,side)*(1-smooth(27,41,side))
        cliff=smooth(31,37,side+8*fault)
        amount=(1-run)*(.97+1.24*fault+.48*chip)
        clast=unit['height']*(.67*ledge*amount+.14*chip+.32*run*smooth(22,33,d))
        # A plucked bed carries a very different slope from the loose
        # material below it. Respect outcrops already in the measured bed.
        limit=.33*(d-16)+cliff*(.65*(d-26)+unit['height']*amount)
        lower=max(0,min(bank,limit))
        incision=unit['height']*run*1.1*smooth(27,39,d)
        tongue=road+lower+clast+.16-incision
        lift=max(.15+.32*max(0,r),tongue-ground)
        rock,snow,gravel,water=soil[:4]
        stone=clamp(.16+.51*ledge*amount+.64*cliff-.39*run)
        path=clamp(.27+.47*run+.34*ledge+.26*chip+.24*(1-cliff))
        melt=clamp(.18+.44*run+.37*(1-cliff)+.19*bend)
        blend=(stone,snow,path,melt)
        result=tuple(a+cover*(b-a) for a,b in zip(soil,blend))
        field[k]=(ground,r+cover*(lift-r),result+soil[4:])


def erode_till(field,survey,count,step):
    # Transport loose material towards the steepest downslope neighbours.
    # On the old surface the intersection of unrelated lobes formed short,
    # radially symmetric points. Let those crowns shed material preferentially
    # into the hollow below, while long, supported rock ledges stay angular.
    import numpy as np
    def grid(values):
        return np.fromiter(values,dtype=float).reshape(count,count)
    def ramp(a,b,x):
        q=np.clip((x-a)/(b-a),0,1)
        return q*q*(3-2*q)
    ground=grid(g for g,r,soil in field)
    rise=grid(r for g,r,soil in field)
    active=ramp(1.4,4.2,rise)*ramp(18,27,grid(abs(d) for g,s,d in survey))
    active[[0,-1],:]=0
    active[:,[0,-1]]=0
    rock=grid(soil[0] for g,r,soil in field)
    firn=grid(soil[1] for g,r,soil in field)
    loose=grid(soil[2] for g,r,soil in field)
    repose=.54+.49*rock*(1-.71*loose)+.23*(1-loose)-.17*firn
    axes=((1,0),(0,1),(1,-1),(1,1))
    surface=ground+np.maximum(rise,0)
    old=surface.copy()
    for _ in range(5):
        delta=np.zeros_like(surface)
        for axis in axes:
            opposite=tuple(-v for v in axis)
            other=np.roll(surface,axis,(0,1))
            separation=step*math.hypot(*axis)
            grade=(surface-other)/separation
            limit=np.where(grade>0,repose,np.roll(repose,axis,(0,1)))
            slip=np.maximum(0,np.abs(grade)-limit)*separation
            mass=np.sign(grade)*slip*active*np.roll(active,axis,(0,1))
            delta+=np.roll(mass,opposite,(0,1))-mass
        surface=np.maximum(ground+.23,np.minimum(ground+59,surface+.124*delta))
    for k in np.flatnonzero(active):
        diff=float(surface.flat[k]-old.flat[k])
        if abs(diff)<.0001:
            continue
        y,lift,soil=field[k]
        stone,snow,scree,wet=soil[:4]
        fan=smooth(.12,2.38,diff)
        bed=smooth(.71,3.88,-diff)
        cover=(clamp(stone+.21*bed-.24*fan),snow,clamp(scree+.31*fan-.11*bed),wet,*soil[4:])
        field[k]=(y,lift+diff,cover)


def avalanche_tracks(field, survey, origin, count, step):
    """Wind strips convex ribs. Lee snow creeps into concave channels,
    moving a fraction of the winter pack downhill on the final surface."""
    import numpy as np
    def ramp(a,b,v):
        f=np.clip((v-a)/(b-a),0,1)
        return f*f*(3-2*f)
    def grid(values):
        return np.fromiter(values,dtype=np.float64).reshape(count,count)
    # Use the same 4 m cells for both tiers. Carry snow, grain size and
    # exposure through the shared edge instead of painting screen masks.
    h=grid(y+max(0,r) for y,r,_ in field)
    d=grid(abs(v) for y,s,v in survey)
    lift=grid(r for y,r,_ in field)
    active=ramp(.36,2.1,lift)*ramp(20,37,d)*ramp(89,132,h)
    u=origin+np.arange(count)*step
    x,z=np.meshgrid(u,u)
    # Do not disturb the footed crossing and the timberline measurements.
    active*=1-ramp(480,640,z)*(1-ramp(706,734,z))*(1-ramp(-147,-123,x))
    active*=1-ramp(32,95,z)*(1-ramp(187,243,z))*ramp(236,306,x)*(1-ramp(502,572,x))
    active[:6,:]=active[-6:,:]=active[:,:6]=active[:,-6:]=0
    dz,dx=np.gradient(h,step)
    grade=np.hypot(dx,dz)
    lee=ramp(-.52,.65,.74*dx+.68*dz)
    shade=np.zeros_like(h)
    for i,j in ((1,0),(0,1),(-1,0),(0,-1),(1,1),(1,-1),(-1,1),(-1,-1)):
        shade+=(np.roll(h,(4*i,4*j),(0,1))-h)/(8*math.hypot(i,j)*step*4)
    hollow=ramp(-.093,.215,shade)
    cold=ramp(108,169,h+23*lee+28*hollow-16*grade)
    old=grid(soil[1] for _,_,soil in field)
    stock=(.52*old+.85*cold)*(.48+.52*hollow)*(1-ramp(.58,1.50,grade))
    for _ in range(3):
        transfer=np.zeros_like(h)
        for i,j in ((1,0),(0,1),(-1,0),(0,-1),(1,1),(1,-1),(-1,1),(-1,-1)):
            direction=(i,j)
            drop=(h-np.roll(h,direction,(0,1)))/(math.hypot(i,j)*step)
            drift=stock*active*ramp(.14,.95,drop)*np.roll(active,direction,(0,1))
            transfer+=np.roll(drift,(-i,-j),(0,1))-drift
        stock+=.115*transfer
    stored=np.clip(stock*(.74+.43*hollow),0,1)
    for k in np.flatnonzero(active):
        y,r,soil=field[k]
        a=float(active.flat[k])
        snow=float(stored.flat[k])
        shift=a*(snow-soil[1])
        # Hard rock ridges emerge as the local melt recesses; damp, loose
        # sediment remains immediately below the surviving snow lips.
        rain=max(0,-shift)
        stone=clamp(soil[0]+rain*.51)
        water=clamp(soil[3]+.43*rain)
        cover=(stone,soil[1]+shift,clamp(soil[2]+rain*.26),water,*soil[4:])
        field[k]=(y,r+min(1.5,max(-r*.25,shift*1.53)),cover)


def exposed_divides(field, origin, count, step):
    # Loose till flows towards the valley. The summit itself is intact
    # rock: steep fracture planes break an eroded cap, leaving an asymmetric
    # crest rather than repeating the rounded section of the debris below.
    for unit in DESIGN['troughs']:
        edge=unit.get('cleavage')
        if not edge:
            continue
        for i in range(math.ceil((edge[0][0]-origin)/step),math.ceil((edge[-1][0]-origin)/step)):
            x=origin+i*step
            a,b=next((a,b) for a,b in zip(edge,edge[1:]) if a[0]<=x<b[0])
            t=(x-a[0])/(b[0]-a[0])
            z=a[1]+(b[1]-a[1])*t
            fault=a[2]+(b[2]-a[2])*t
            for j in range(math.ceil((z-27-origin)/step),math.ceil((z+28-origin)/step)):
                k=j*count+i
                y,r,soil=field[k]
                if r<7:
                    continue
                cross=origin+j*step-z
                shear=noise((x-.58*cross)/5.7,(z+.34*cross)/8.9,unit['seed']+6)
                flank=cross+4.2*(shear-.5)
                weight=max(0,1-abs(flank)/(19 if flank<0 else 27))*smooth(7,21,r)
                # Taper out to the original drainage, preserving the foot,
                # saddles and snow gullies on either side of the fault.
                lift=r+weight*(fault+4.1*(shear-.5))
                rock,ice,scree,wet=soil[:4]
                stone=rock+(1-rock)*weight
                field[k]=(y,lift,(stone,ice*(1-.82*weight),scree,wet,*soil[4:]))


def glacial_erosion(field, origin, count, step, windows):
    # Trace the upper surface of each scan in a frame tangent to the bank.
    # Remove the best-fit plane of each window before using its relief.
    # This keeps its signed steps and rubble but doesn't add the slope twice.
    transfers={}
    cuts=[*PLUCKED, *[bed for bed in WOODLINE if bed[0].get('broadBed')],
          *prepare_ribbons(DESIGN['scan_traces'])]
    for spec,segments,total,_ in cuts:
        if spec.get('meadow'): continue
        seed=spec['seed']
        for interval in (19,10):
            along=interval*.48
            while along<total:
                start=along
                along+=interval*(.62+.47*cell(int(start),interval,seed))
                px,pz,u,v,span,base=next(s for s in segments if s[5]+s[4]>=start)
                spread=(cell(int(start),interval,seed+4)-.44)*interval*1.24
                x=px+u*(start-base)+spread*v
                z=pz+v*(start-base)-spread*u
                ix,iz=round((x-origin)/step),round((z-origin)/step)
                k=iz*count+ix
                def at(n):
                    y,h,_=field[n]
                    return y+max(0,h)
                dx=(at(k+1)-at(k-1))/(2*step)
                dz=(at(k+count)-at(k-count))/(2*step)
                grade=math.hypot(dx,dz)
                yaw=math.atan2(dz,dx)+.7*(cell(ix,iz,seed+13)-.5)
                c,s=math.cos(yaw),math.sin(yaw)
                reach=interval*(.92+.35*cell(ix,iz,seed+9))
                width=reach*(.63+.17*cell(ix,iz,seed+7))
                depth=1.17*width*min(1.68,math.hypot(1,grade))*(.37+.63*smooth(.14,.89,grade))
                if spec.get('fill'): depth*=.54
                shape,plane=windows[min(5,int(6*cell(ix,iz,seed+2)))]
                # Sample the entire strike from both bed and fan in metres.
                for zz in range(math.floor(z-reach),math.ceil(z+reach)+1):
                    for xx in range(math.floor(x-reach),math.ceil(x+reach)+1):
                        a=((zz-z)*c-(xx-x)*s)/reach
                        b=((xx-x)*c+(zz-z)*s)*math.hypot(1,.83*grade)/width
                        r2=a*a+b*b
                        if r2>.88: continue
                        probe=shape.ray_cast((a,b,2),(0,0,-1),4)[0]
                        if probe is None: continue
                        w=1-smooth(.23,.88,r2)
                        q=transfers.setdefault((xx,zz),[0.,0.])
                        q[0]+=w*depth*(probe.z-(plane[0]*a+plane[1]*b+plane[2]))
                        q[1]+=w
    raw={key:val/max(1,weight) for key,(val,weight) in transfers.items()}
    # A ray through an overhang can jump from the upper sheet to a
    # recessed surface in one metre. Retain continuous ledges but reject
    # isolated four-metre spikes before computing summit and snow normals.
    relief={}
    for (x,z),h in raw.items():
        neighbours=sorted((h,raw.get((x-1,z),h),raw.get((x+1,z),h),
                           raw.get((x,z-1),h),raw.get((x,z+1),h)))
        median=neighbours[2]
        relief[x,z]=median+max(-.42,min(.42,h-median))
    return relief


def detailed_beds(field, sky, survey, origin, count, step, relief, quality):
    # Split only cells within a surveyed exposure. A side adjacent to the
    # original bed retains its two end vertices and its original edge.
    skip=2 if quality=='low' else 1
    pitch=int(step*skip)
    active=set()
    for x,z in relief:
        i=(x-origin)//pitch*skip
        j=(z-origin)//pitch*skip
        if (i,j) in active: continue
        k=j*count+i
        corners=(k,k+skip,k+skip*count,k+skip*(count+1))
        # The old all-rock gate left a four-metre diagonal across the
        # toe of each melt fan. Resolve those lips down to the buried
        # rim while retaining a full road clearance for every corner.
        loose=any(field[n][2][1]>.22 or field[n][2][2]>.44 for n in corners)
        if all(field[n][1]>.27 and abs(survey[n][2])>20 for n in corners) or (
                loose and all(abs(survey[n][2])>17.8 for n in corners)
                and any(field[n][1]>.16 for n in corners)):
            active.add((i,j))
    from functools import lru_cache

    @lru_cache(None)
    def bed(x,z):
        i=(x-origin)//pitch*skip
        j=(z-origin)//pitch*skip
        k=j*count+i
        u,v=(x-origin)%pitch/pitch,(z-origin)%pitch/pitch
        if u+v>1:
            k+=skip*(count+1)
            path=(k,k-skip,k-skip*count)
            u,v=1-u,1-v
        else:
            path=(k,k+skip,k+skip*count)
        weights=(1-u-v,u,v)
        y,rise,soil=zip(*(field[n] for n in path))
        a=sum(h*w for h,w in zip(y,weights))
        r=sum(h*w for h,w in zip(rise,weights))
        cover=tuple(sum(f*w for f,w in zip(layer,weights)) for layer in zip(*soil))
        # Sediment is continuous. Geological province, on the other
        # hand, changes at the watershed between two road arms. A new
        # fine vertex cannot carry a face from across that divide.
        if max(survey[n][1] for n in path)-min(survey[n][1] for n in path)>65 and max(weights)<1:
            cover=(*cover[:4],*(min(layer) for layer in list(zip(*soil))[4:]))
        openness=sum(sky[n]*w for n,w in zip(path,weights))
        # Rims are shared with the neighbouring course. Displace material
        # only where the entire vertex star lies inside a refined area.
        cells=[(i,j)]
        if u==0 or u==1: cells.append((i-skip,j))
        if v==0 or v==1: cells.append((i,j-skip))
        if len(cells)==3: cells.append((i-skip,j-skip))
        dr=0
        if all(q in active for q in cells):
            rock,snow,gravel,wet=cover[:4]
            weight=(.43+.57*rock)*(1-.90*smooth(.08,.65,snow))*(1-.27*gravel)
            # Joint steps cut across the tangent of the projected
            # Mountainside scan. On fresh breaks a discontinuous toe
            # remains instead of smoothing all relief into one cushion.
            blade=noise((x+.7*z+.3*(a+r))/6.8,(z-.5*x)/14.3,119)
            fissure=noise((z-.46*x)/5.7,(a+r+.22*x-.31*z)/2.94,93)
            plate=smooth(.46,.62,.63*blade+.37*fissure)
            slot=1-smooth(.015,.128,abs(fissure-.46))
            slab=(1.19*plate+.61*blade-.56*slot-.47)*smooth(1.26,2.1,r)
            dr=max(-max(0,r)*.66,min(2.9,(1.36*relief.get((x,z),0)+slab)*weight))
            # Snow and loose rubble bridge narrow fractures. Soft-limit
            # displacement without flattening the supporting cliff itself.
            mantle=max(smooth(128,144,a+r),smooth(.30,.78,gravel))
            dr+=mantle*(.63*math.tanh(dr/.63)-dr)
            dr*=smooth(.04,.62,r)
            if snow>.15 and r>.15:
                # Wind rounds a snow margin that formerly followed a
                # straight triangle. Use the surveyed depth on its rim.
                wind=noise((x+.61*z)/5.2,(z-.26*x)/2.7,832)
                dr+=smooth(.15,.58,snow)*(.18+.44*wind)*smooth(.15,.75,r)
        return a,r+dr,cover,openness

    def fine(x,z):
        y,r,soil,openness=bed(x,z)
        def at(x,z):
            a,b,*_=bed(x,z)
            return a+max(0,b)
        d=pitch//4
        l,e,n,s=at(x-d,z),at(x+d,z),at(x,z-d),at(x,z+d)
        dx,dz=(e-l)/(2*d),(s-n)/(2*d)
        scale=math.hypot(dx,1,dz)
        cavity=(.25*(l+e+n+s)-y-r)/(scale*d)
        light=openness*(1-.31*smooth(.06,.64,cavity))
        return (x,y,z,r,soil,(-dx/scale,1/scale,-dz/scale),round(light))

    def tile(i,j,points,faces,indices):
        if (i,j) not in active: return False
        def vertex(u,v):
            # Adjacent coarser cells share a single straight edge.
            if (u==0 and (i-skip,j) not in active) or (u==4 and (i+skip,j) not in active):
                v=0 if v<2 else 4
            if (v==0 and (i,j-skip) not in active) or (v==4 and (i,j+skip) not in active):
                u=0 if u<2 else 4
            key=(i+u*skip*.25,j+v*skip*.25)
            if key not in indices:
                indices[key]=len(points)
                points.append(fine(origin+int(key[0]*step),origin+int(key[1]*step)))
            return indices[key]
        for v in range(4):
            for u in range(4):
                a,b,c,d=vertex(u,v),vertex(u,v+1),vertex(u+1,v),vertex(u+1,v+1)
                if len({a,b,c})==3: faces.append((a,b,c))
                if len({b,c,d})==3: faces.append((c,b,d))
        return True

    return tile,active,fine


def sky_access(field,count,step):
    # Horizon solid angle with respect to the local tangent. A flat tilted
    # wall stays open, while chutes, rock toes and tight notches lose sky.
    # The result attenuates indirect lighting only, independent of weather.
    height=[h+max(0,r) for h,r,_ in field]
    output=bytearray([255])*len(height)
    rays=[(d,distance*step) for d,distance in (
        (-1,1),(1,1),(-count,1),(count,1),
        (-count-1,1.4142),(-count+1,1.4142),(count-1,1.4142),(count+1,1.4142))]
    for k,h in enumerate(height):
        if field[k][1]<0 or not (9<k%count<count-9 and 9<k//count<count-9):
            continue
        occlusion=0.
        for axis,distance in rays:
            tangent=(height[k+axis]-height[k-axis])/(2*distance)
            horizon=max((height[k+d*axis]-h)/(distance*d) for d in (1,2,4,8))
            sine=max(0,(horizon-tangent)/math.sqrt((1+tangent*tangent)*(1+horizon*horizon)))
            occlusion+=sine
        output[k]=round(255*(1-min(.68,1.58*occlusion/len(rays))))
    return output


def packed_tile(points, faces):
    result=bytearray(struct.pack('<HI',len(points),len(faces)*3))
    for x, _, z, dy, soil, normal, sky in points:
        result.extend(struct.pack('<hhhBBBBBBBBbbb',round(x*16),round(z*16),round(dy*512),
                                  *[round(clamp(a)*255) for a in soil], sky,
                                  *[round(a*127) for a in normal]))
    for face in faces:
        result.extend(struct.pack('<HHH',*face))
    return result


def make_tile(field, sky, source_low, source_step, source_count, col, row, size, quality, detail):
    skip=2 if quality=='low' else 1
    points, indices, faces = [], {}, []
    origin=source_low

    def point(i,j):
        key=i,j
        if key in indices:
            return indices[key]
        if detail:
            _,active,fine=detail
            if any((i-dx,j-dz) in active for dx in (0,skip) for dz in (0,skip)):
                indices[key]=len(points)
                points.append(fine(int(origin+i*source_step),int(origin+j*source_step)))
                return indices[key]
        y, delta, soil=field[source_count*j+i]
        indices[key]=len(points)
        def surface(px,pz):
            floor,rise,_=field[source_count*max(0,min(source_count-1,pz))+max(0,min(source_count-1,px))]
            return floor+max(0,rise)
        dx=(surface(i+skip,j)-surface(i-skip,j))/(2*source_step*skip)
        dz=(surface(i,j+skip)-surface(i,j-skip))/(2*source_step*skip)
        length=math.sqrt(1+dx*dx+dz*dz)
        points.append((origin+i*source_step,y,origin+j*source_step,delta,soil,(-dx/length,1/length,-dz/length),sky[source_count*j+i]))
        return indices[key]

    def lift(i,j):
        return field[source_count*j+i][1]

    for j in range(row,min(source_count-1,row+size),skip):
        for i in range(col,min(source_count-1,col+size),skip):
            if detail and detail[0](i,j,points,faces,indices):
                continue
            coords=[(i,j),(i,j+skip),(i+skip,j),(i+skip,j+skip)]
            for abc in ((0,1,2),(2,1,3)):
                verts=[coords[k] for k in abc]
                if any(lift(*q)>.018 for q in verts):
                    faces.append(tuple(point(*a) for a in verts))
    return points, faces


def make_material():
    material=bpy.data.materials.new('Firn, cleaved schist, gravel and alpine meadow')
    material.use_nodes=True
    nodes=material.node_tree.nodes
    links=material.node_tree.links
    surface=nodes.get('Principled BSDF')
    surface.inputs['Roughness'].default_value=.86
    vertex=nodes.new('ShaderNodeVertexColor');vertex.layer_name='Lithology'
    links.new(vertex.outputs['Color'],surface.inputs['Base Color'])
    image=nodes.new('ShaderNodeTexImage')
    image.label='CC0 Rock Face 03; runtime uses its separately baked PBR channels'
    image.image=bpy.data.images.load(str(RUNTIME.parent/'alpine-schist/schist-color.webp'))
    image.image.pack()
    image.image.filepath='//../../../assets/terrain/alpine-schist/schist-color.webp'
    return material


def editable(points, faces, label, collection, material):
    mesh=bpy.data.meshes.new(label)
    mesh.from_pydata([(x,-z,y+lift) for x,y,z,lift,_,_,_ in points],[],faces)
    mesh.update()
    obj=bpy.data.objects.new(label,mesh)
    collection.objects.link(obj)
    mesh.materials.append(material)
    channel=mesh.color_attributes.new(name='Lithology',type='FLOAT_COLOR',domain='POINT')
    deposit=mesh.color_attributes.new(name='Bed, Firn, Scree, Moisture',type='FLOAT_COLOR',domain='POINT')
    facies_layer=mesh.attributes.new(name='Northern schist facies',type='FLOAT',domain='POINT')
    limestone_layer=mesh.attributes.new(name='Refuge calcschist lenses',type='FLOAT',domain='POINT')
    outwash_layer=mesh.attributes.new(name='Braided glacial deposits',type='FLOAT',domain='POINT')
    skylight=mesh.attributes.new(name='Diffuse sky access',type='FLOAT',domain='POINT')
    for i,(_,_,_,_,soil,_,sky) in enumerate(points):
        skylight.data[i].value=sky/255
        bed,firn,scree,wet,facies,limestone,outwash=soil
        stone=(.23+.30*bed,.20+.23*bed,.14+.23*bed)
        tint=tuple((1-firn)*stone[j]*(.76+.19*scree)+firn*(.72+.066*j) for j in range(3))
        tint=tuple(base+outwash*(clast-base) for base,clast in zip(tint,(.37,.35,.32)))
        channel.data[i].color=(*tint,1)
        deposit.data[i].color=(bed,firn,scree,wet)
        facies_layer.data[i].value=facies
        limestone_layer.data[i].value=limestone
        outwash_layer.data[i].value=outwash
    for polygon in mesh.polygons:
        polygon.use_smooth=True


def main():
    raw=SURVEY.read_bytes()
    signature,origin,count,step=struct.unpack_from('<4shHf',raw)
    if signature not in (b'ACS1',b'ACC1') or (count-1)%32:
        raise ValueError('Expected aligned Alpine terrain survey export')
    classic=signature==b'ACC1'
    layout=DESIGN['classic'] if classic else DESIGN
    survey=list(struct.iter_unpack('<fff',raw[12:]))
    field=[]
    for j in range(count):
        for i in range(count):
            at=j*count+i
            y,s,lateral=survey[at]
            dx=(survey[min(count-1,i+1)+j*count][0]-survey[max(0,i-1)+j*count][0])/(2*step)
            dz=(survey[min(count-1,j+1)*count+i][0]-survey[max(0,j-1)*count+i][0])/(2*step)
            delta,soil=sculpt(origin+i*step,origin+j*step,y,s,lateral,dx,dz,layout)
            field.append((y,delta,soil))
    # A sharp bend can switch which road segment owns a small polygon of
    # nearby terrain. Blend only those projective seams before writing the
    # watertight tiles. Ordinary rock ribs retain their full measured profile.
    seams=field.copy()
    for j in range(1,count-1):
        for i in range(1,count-1):
            k=j*count+i
            h,delta,soil=field[k]
            s=survey[k][1]
            if abs(survey[k][2])<22:
                continue
            adjacent=[n for n in (k-1,k+1,k-count,k+count) if abs(s-survey[n][1])>210]
            if not adjacent:
                continue
            free=[field[n][1] for n in adjacent if abs(survey[n][2])>22]
            if free and max(abs(delta-alt) for alt in free)>2.7:
                shoulders=any(820<survey[n][1]<1570 for n in (k,*adjacent))
                mix=.62 if shoulders else .44
                seams[k]=(h, (1-mix)*delta+mix*sum(free)/len(free), soil)
    field=seams
    moraine_benches(field,survey,origin,count,step,layout)
    if classic:
        # Keep the original survey beneath all foundations and the
        # neighbouring road above the avalanche gallery.
        for k,(ground,delta,soil) in enumerate(field):
            _,station,lateral=survey[k]
            clearance=18
            blend=smooth(clearance,clearance+9,abs(lateral))
            if 364<station<679:
                blend*=1-smooth(364,401,station)*(1-smooth(637,679,station))*(1-smooth(29,48,abs(lateral)))
            x=origin+(k%count)*step
            z=origin+(k//count)*step
            for cx,cz,radius in layout['reserved']:
                if abs(x-cx)<radius+17 and abs(z-cz)<radius+17:
                    blend*=smooth(radius,radius+17,math.hypot(x-cx,z-cz))
            field[k]=(ground,-1.7+blend*(delta+1.7),soil)
    if not classic:
        scarp_footings(field,survey,origin,count,step)
    stepped_lips(field,survey,count)
    windows=relief_windows()
    pluck_rock(field,survey,count,step,windows)
    split_beds(field,survey,origin,count,step)
    if not classic:
        hanging_valleys(field,survey,origin,count,step)
        feather_rockfall(field,survey,origin,count,step)
        drift_lips(field,survey,origin,count,step)
    erode_till(field,survey,count,step)
    stepped_lips(field,survey,count)
    if not classic:
        exposed_divides(field,origin,count,step)
    avalanche_tracks(field,survey,origin,count,step)
    sky=sky_access(field,count,step)
    relief={} if classic else glacial_erosion(field,origin,count,step,windows)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    EDITABLE.parent.mkdir(exist_ok=True,parents=True)
    material=make_material()
    for quality in ('high','low'):
        collection=bpy.data.collections.new(f'Alpine / {quality} resolution')
        bpy.context.scene.collection.children.link(collection)
        collection.hide_viewport=collection.hide_render=(quality=='low')
        detail=detailed_beds(field,sky,survey,origin,count,int(step),relief,quality) if relief else None
        pieces=[]
        vertex_count=0
        for row in range(0,count-1,32):
            for col in range(0,count-1,32):
                points,faces=make_tile(field,sky,origin,step,count,col,row,32,quality,detail)
                if not faces:
                    continue
                editable(points,faces,f'Moraine {col:03d} / {row:03d} ({quality})',collection,material)
                vertex_count+=len(points)
                pieces.append(packed_tile(points,faces))
        data=struct.pack('<4sI',b'ACR6',len(pieces))+b''.join(pieces)
        prefix='classic' if classic else 'cirques'
        (RUNTIME/f'{prefix}-{quality}.geo.gz').write_bytes(gzip.compress(data,compresslevel=9,mtime=0))
        print(f'{quality}: {len(pieces)} tiles, {vertex_count} vertices, {len(data):,} bytes raw')
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(EDITABLE),compress=True)


if __name__=='__main__':
    main()
