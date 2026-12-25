"""Author the Dry Creek and Salt Pan return strata with the shared Red Mesa rig."""
import argparse
import gzip
from math import cos, sin
from pathlib import Path
from random import Random
import struct
import runpy
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


ROOT = Path(__file__).resolve().parents[2]
SPAN = (300, 64)
SECTIONS = (
    ('Dry Creek tilted toe', 11.9, .20, ((.13,.13,7,-.09),(.44,.13,11,.15),(.70,.21,8,-.18))),
    ('Dry Creek opposite outwash', 8.1, .27, ((.22,.21,5,.14),(.54,.14,7,-.15),(.81,.13,4,.10))),
    ('Salt Head sandstone shoulder', 20.3, .21, ((.19,.12,11,-.12),(.47,.15,18,.17),(.77,.22,13,-.25))),
    ('Salt Head gravel steps', 9.15, .17, ((.20,.15,5,-.12),(.49,.21,7,-.18),(.79,.12,6,.07))),
    ('Playa western fault apron', 9.8, .19, ((.12,.12,7,.14),(.40,.20,12,-.23),(.72,.15,10,.18))),
    ('Playa lower confluences', 6.4, .16, ((.19,.14,5,-.11),(.52,.16,5,.17),(.81,.12,4,-.14))),
    ('Exit escarpment and outwash', 9.3, .17, ((.23,.16,9,-.18),(.48,.15,10,.15),(.81,.18,7,-.20))),
    ('Return split caliche bluffs', 16.7, .19, ((.19,.13,12,.08),(.48,.20,16,-.21),(.80,.16,10,.16))),
    ('Return iron sandstone and channels', 18.15, .26, ((.15,.14,10,.07),(.48,.17,16,.21),(.73,.13,12,-.19))),
    ('Outer flash-wash foot', 11.25, .19, ((.20,.12,8,.16),(.52,.22,9,-.18),(.83,.11,6,.19))),
)
# Fan heads are set upslope of their spreading mouths. Each wash has an
# independent pitch, branch setback, cross section and sediment grade.
# Coordinates run along each existing return-bank panel in survey metres.
WASHES = {
    2: ((.725,.046,.76,.052,.57),(.875,.030,.59,-.059,-.70)),
    3: ((.730,.056,1.04,-.046,-.65),(.899,.033,.97,.047,.54)),
    4: ((.267,.058,2.14,.032,-.78),(.471,.069,3.55,.033,.64),
        (.624,.049,2.96,-.087,-.64),(.786,.078,2.23,.053,.86)),
    5: ((.249,.049,1.17,-.030,.65),(.425,.082,2.94,-.023,-.86),
        (.507,.052,2.74,-.005,.61),(.642,.069,2.21,.091,-.78),
        (.758,.060,1.74,-.058,-.71)),
    6: ((.251,.059,2.21,-.082,-.56),(.563,.082,1.94,.076,.65),
        (.773,.065,1.12,-.082,-.91),(.869,.059,1.92,-.027,.42)),
    7: ((.185,.054,1.35,.038,.66),(.491,.071,1.72,-.109,-.78),
        (.556,.072,2.77,-.039,.60),(.681,.064,2.13,-.037,-.68),
        (.793,.087,1.24,-.062,-.56)),
    8: ((.201,.083,1.31,-.071,-.59),(.317,.055,1.27,-.045,.73)),
}
# Locations of the weathered recesses sampled from existing CC0 cliff relief.
# The relief is inset into the apron and tapers before the surrounding terrain.
SCAN_PATCHES={
    4: ((.468,.196,.062,.147,1.86),(.621,.176,.076,.131,.97)),
    5: ((.433,.172,.064,.115,2.08),(.518,.138,.053,.102,1.74)),
    6: ((.245,.168,.084,.149,.93),),
    7: ((.553,.164,.048,.126,1.05),),
}
FIELD = (.447,.274,.151)
SCREE = (.459,.239,.126)
FACE = (.389,.183,.091)
CAP = (.471,.258,.134)


def smooth(a,b,x):
    t=max(0,min(1,(x-a)/(b-a)))
    return t*t*(3-2*t)


def mix(a,b,t):
    return a+(b-a)*t


def broken_beds(s,v,site):
    if site==2:
        start,end=.077,.487
        gap_centre,gap_width=.236,.057
        tilt=.29
        first,second,third=5.5,5.0,4.3
    else:
        start,end=.481,.623
        gap_centre,gap_width=.562,.026
        tilt=-.43
        first,second,third=1.85,2.42,.84
    fade_width=.058 if site==2 else .028
    reach=smooth(start,start+fade_width,s)*(1-smooth(end-fade_width,end,s))
    height=first if s<gap_centre else .81*first
    skew=tilt*(s-gap_centre)+.031*sin(25*s+site*.8)
    opening=s-(gap_centre+(v-.28)*(.094 if site==2 else -.118))
    chute=1-smooth(.10,1,abs(opening)/gap_width)
    root=1-smooth(.12,.86,abs(opening-.055)/(gap_width*1.21))
    cross=v+skew
    apron=smooth(.025,.19,cross)*(1-smooth(.24,.38,cross))
    lower=smooth(.116,.166,cross)
    soft=smooth(.181,.256,cross)
    upper=smooth(.264,.323,cross-.026*cos(21*s))
    top=smooth(.443,.525,cross+.039*sin(17*s+1.4))
    lee=smooth(.63,.93,cross)
    body=(height*lower+1.15*soft+second*upper+third*top)*(1-.86*lee)
    body*=1-.95*chute
    body+=(1.25+1.87*root)*apron*(1-.67*chute)
    if site==4:
        # The new bed is under the old shrub-lined crown, not a new ridge
        # in front of it. The two hard courses end at different cross slopes.
        body*=1-.94*smooth(.36,.58,cross)
    return body,reach,chute


def runoff_network(site,s,v):
    """Shape the banks of confluent gullies and low lobes at their mouths."""
    fan_depth = smooth(.024,.091,v)*(1-smooth(.24,.46,v))
    feeder_depth = smooth(.067,.21,v)*(1-smooth(.48,.72,v))
    downstream = 1-smooth(.10,.63,v)
    cut,fill,fines,rubble = 0.,0.,0.,0.
    for k,(head,width,relief,slope,branch) in enumerate(WASHES.get(site,())):
        bend = sin(8.7*v+1.86*k)*.014*sin(3.1*v)
        axis = head+slope*downstream+bend
        channel_width = width*mix(.33,.68,downstream)
        signed = (s-axis)/channel_width
        trunk=1-smooth(.09,.69,abs(signed))
        split=smooth(.17,.52,v)
        gully=1-smooth(.08,.58,abs(signed-branch*1.64*split))
        channels=max(trunk, .77*gully*split)
        asymmetric = 1-.31*smooth(.16,.81,abs(signed))*(.5+.5*sin(19*v+1.6*k))
        roughness = asymmetric*(.89+.11*sin(56*s+10*v+k))
        inner = 1-smooth(.18,1.22,abs(signed+branch*.94))
        outer = 1-smooth(.19,1.36,abs(signed-branch*1.04))
        tongue = max(inner,.63*outer)*(1-.79*channels)
        banks = (1-smooth(.48,2.30,abs(signed)))*(1-.87*channels)
        # Several graded lobes, not a continuous berm along the road.
        toe = fan_depth*tongue*roughness
        strike = smooth(.078,.164,v+.037*sin(30*s+k))
        cap = strike*(1-smooth(.179,.277,v-.026*cos(23*s)))
        cap *= 1-smooth(.59,1.24,abs(signed+branch*.43))
        fill=max(fill,relief*(1.01*toe+.39*banks*feeder_depth+.35*inner*cap))
        cut=max(cut,relief*max(.68*trunk,.42*gully*split)*feeder_depth)
        fines=max(fines, channels*feeder_depth)
        rubble=max(rubble, toe*(.71+.29*inner)+.23*outer*feeder_depth)
    return fill,cut,fines,rubble


def source_cliff():
    source=ROOT/'assets/terrain/mesa-outcrops/cliff-02-far.geo.gz'
    blob=gzip.decompress(source.read_bytes())
    signature,count,length,width,extent=struct.unpack_from('<4sIIIf',blob)
    if signature!=b'MSO1' or width not in (2,4) or length%3:
        raise ValueError(f'Invalid cliff scan {source}')
    ratio=extent/32767
    points=[]
    for i in range(count):
        x,y,z=struct.unpack_from('<hhh',blob,20+13*i)
        points.append((x*ratio,z*ratio,y*ratio))
    indices=struct.unpack_from(f'<{length}'+('H' if width==2 else 'I'),blob,20+13*count)
    triangles=[indices[i:i+3] for i in range(0,length,3)]
    return BVHTree.FromPolygons(points,triangles,all_triangles=True)


def scanned_relief(site,s,v,cliff):
    z_axis=Vector((0,0,-1))
    relief=0.
    for u,w,span,depth,scale in SCAN_PATCHES.get(site,()):
        x=(s-u+.115*(v-w))/span
        z=(v-w)/depth
        grip=(1-smooth(.55,1.,abs(x)))*(1-smooth(.29,1.,abs(z)))
        if not grip:
            continue
        def height(u):
            point,*_=cliff.ray_cast(Vector((u*.46,z*.125,1)),z_axis,1.1)
            return point.z if point is not None else 0.
        center=height(x)
        if not center:
            continue
        # Retain scars and rounded holes from the source. The underlying fan
        # already carries its own grade, so remove the broad mean rock height.
        mid=(height(x-.20)+center+height(x+.22))/3
        relief+=scale*grip*(center-.56*mid-.054)
    return relief


def eroded_section(site,low,deposit,cliff):
    _, rock_rise, terrace, mouths = SECTIONS[site]
    incised = site in WASHES
    columns, rows = ((71,29) if low else (126,50)) if incised else ((57,26) if low else (108,45))
    points, colours, seats, drains, sediment, faces = [], [], [], [], [], []
    for i in range(columns+1):
        s=i/columns
        end=smooth(0,.14,s)*(1-smooth(.86,1,s))
        dip=.041*sin(7.6*s+site)+.027*cos(16.8*s-site*.71)
        crown=.86+.18*sin(5.6*s+site*.69)+.13*cos(10.5*s-site*.79)
        for j in range(rows+1):
            v=j/rows
            edge=smooth(0,.14,v)*(1-smooth(.82,1,v))
            front=v+dip+.032*cos(10.9*s+3*v+site)
            incision,runout,clasts=0,0,0
            for k,(origin,wide,depth,bend) in enumerate(mouths):
                lower=1-smooth(.13,.82,v)
                trace=origin+bend*lower+.027*sin(6.1*v+k)
                cross=(s-trace)/(wide*mix(1.,.73,smooth(.30,.86,v)))
                trunk=1-smooth(.085,.85,abs(cross))
                divide=smooth(.20,.79,v)
                branch=(1-smooth(.09,.51,abs(cross+(.58+.11*k)*divide)))*divide
                washed=max(trunk,.68*branch)
                incision=max(incision,depth*washed)
                flanks=(1-smooth(.19,1.31,abs(cross-.42)))*(1-.63*washed)
                runout=max(runout,flanks*lower)
                clasts=max(clasts,flanks*mix(.73,1.,smooth(.09,.44,v)))

            first=terrace + .034*sin(32*s-site*.94)
            deck=smooth(first-.030,first+.046,front)
            short=deck*(1-smooth(first+.154,first+.26,front))
            fault=.45+.046*sin(9.1*s+site*1.9)+.038*cos(15.7*s-site)
            scarp=smooth(fault,fault+.115,front)
            high= .66+.055*sin(12.7*s+.61*site)
            overhang=smooth(high-.018,high+.063,front)
            eroded=max(0.,1-incision/(rock_rise+8.))
            spice=.75+.25*sin(18.7*s+4.2*v-site*.79)
            stone=rock_rise*crown*(.29*deck+.35*scarp+.23*overhang+.22*short)*eroded
            stone-=incision*.39*smooth(.21,.82,v)*(1-.72*smooth(.81,1,v))
            dune=(1.50+.12*rock_rise)*runout*(1-smooth(.40,.70,v))
            slump=1.55*clasts*short*spice
            if site in (0,4,6):
                # Existing exposed rock and rooted creosote stay visible at
                # the back of the bank. The new apron stays downslope of them.
                crest_floor=.84-.36*smooth(.37,.75,v)
                stone*=crest_floor
            if site==4:
                opening=smooth(.34,.47,s)*(1-smooth(.63,.75,s))
                stone*=1-.75*opening*smooth(.28,.57,v)
            if site==2:
                # The low overflow saddle opens onto the original red butte.
                opening=smooth(.55,.70,s)*(1-smooth(.92,.99,s))
                stone*=1-.95*opening
                dune*=1-.89*opening
            if site in (2,4):
                beds,occupancy,chute=broken_beds(s,v,site)
                stone=mix(stone,beds,occupancy)
                dune*=1-.76*occupancy
                clasts=max(clasts,.74*occupancy*(1-chute)*short)
                incision=max(incision,chute*occupancy*rock_rise)
            if site==6:
                mouth=1-smooth(.16,1,abs(s-(.21+.12*v))/.13)
                stone*=1-.82*mouth*smooth(.06,.36,v)
                dune*=1-.79*mouth
            if site==7:
                # The turn is an overlook, so the low drainage bench keeps
                # an uninterrupted sightline to the older detached table.
                view=smooth(.37,.47,s)*(1-smooth(.66,.81,s))
                stone*=1-.91*view
                dune*=1-.76*view
            fan,scour,fines,pebbles=runoff_network(site,s,v) if incised else (0.,0.,0.,0.)
            pebbles=min(1.,pebbles)
            micro=.21*sin(42*s+12*v)+.09*cos(98*s-20*v)
            ground=stone+dune+slump+micro*clasts
            fan_edge=smooth(.016,.077,v)*(1-smooth(.61,.74,v))
            scan_height=scanned_relief(site,s,v,cliff)
            elevation=mix(-.46,ground,end*edge)+end*fan_edge*(fan-scour+scan_height)
            cross=(v-.5)*SPAN[1]+edge*(1.35*sin(18*s+5*v+site)+.64*cos(41*s-7*v))
            points.append(((s-.5)*SPAN[0],cross,elevation))
            rubble=clasts*(.72+.23*short)
            oxidized=smooth(.30,.80,scarp)*smooth(.19,.68,eroded)
            limestone=(.20+.64*overhang)*(1-.19*oxidized)
            tone=mix(.87,1.08,.53+.45*cos(16*s+v*6))
            fill=[mix(a,b,max(rubble,.91*pebbles)) for a,b in zip(FIELD,SCREE)]
            ledge=[mix(a,b,limestone) for a,b in zip(FACE,CAP)]
            bed_strength=(.72*oxidized+.18*overhang)*(1-.58*pebbles)
            dark_silt=1-.17*fines
            colours.append(tuple(tone*dark_silt*mix(a,b,bed_strength) for a,b in zip(fill,ledge)))
            seats.append(0)
            drains.append(end*edge*min(1,max(.79*fines,incision/max(7,rock_rise))))
            sediment.append(end*edge*max(.20,min(1,max(.89*pebbles,rubble+.25*short))))
            if i and j:
                a=(i-1)*(rows+1)+j-1
                b=a+rows+1
                faces.append((a,b,b+1,a+1))
    banks=[(2*(origin+bend*.53)-1,wide*.50,1.1*depth,depth) for origin,wide,depth,bend in mouths]
    deposit(points,colours,seats,drains,sediment,faces,SPAN,banks,(SCREE,FACE),low,Random(51907+site*487))
    return points,colours,seats,drains,sediment,faces


def main():
    p=argparse.ArgumentParser()
    p.add_argument('--blend',type=Path,required=True)
    p.add_argument('--output',type=Path,default=ROOT/'assets/terrain/desert-survey/return-beds')
    args=p.parse_args(sys.argv[sys.argv.index('--')+1:])
    shared=runpy.run_path(str(Path(__file__).with_name('river-terraces.py')))
    facies=runpy.run_path(str(Path(__file__).with_name('northern_beds.py')))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system='METRIC'
    bpy.context.scene['Assets']='Coastline GT Dry Creek and Salt Pan | CC0 1.0 | metres'
    material=facies['preview_material']()
    cliff=source_cliff()
    args.output.mkdir(parents=True,exist_ok=True)
    args.blend.parent.mkdir(parents=True,exist_ok=True)
    for low in (False,True):
        tier='Low' if low else 'High'
        coll=bpy.data.collections.new(tier)
        bpy.context.scene.collection.children.link(coll)
        bank=[]
        for i,(name,*_) in enumerate(SECTIONS):
            field=eroded_section(i,low,shared['add_bed_fragments'],cliff)
            mesh=shared['make'](f'{name} | {tier}',field,SPAN,int(low),coll,material,i)
            bpy.data.objects[mesh.name].location=(i*320,125*int(low),0)
            bank.append(shared['pack'](mesh))
        suffix='-low' if low else ''
        args.output.joinpath('fans'+suffix+'.bin.gz').write_bytes(gzip.compress(
            b'RTM1'+bytes([len(bank)])+b''.join(bank),compresslevel=9,mtime=0))
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(args.blend),compress=True)


if __name__=='__main__':
    main()
