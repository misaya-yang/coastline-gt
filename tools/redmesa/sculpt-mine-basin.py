"""Fit the Copper Cut mesas and mine-spoil fans to the Red Mesa survey."""
import argparse
import gzip
import json
from math import cos, hypot, sin
from pathlib import Path
import runpy
import sys

import bpy


BASIN = runpy.run_path(str(Path(__file__).with_name("sculpt-mid-basin.py")))
TERRACE = runpy.run_path(str(Path(__file__).with_name("salt_return.py")))
axis_point = BASIN["axis_point"]
route_lengths = BASIN["route_lengths"]
nearest_course = BASIN["nearest_course"]
smooth = BASIN["smooth"]
mix = BASIN["mix"]
ROOT = Path(__file__).resolve().parents[2]

# Centres define the foot of each dip slope. The height, short hard course,
# upper slope, bed thickness and asymmetric ends vary around the horseshoe.
FACES = (
    ("Mine basin / lower gravel collar", -1,
     ((3655,-33),(3694,-30),(3726,-31),(3755,-32),(3783,-42)), 20, 5.3, .48),
    ("Mine basin / stepped entrance wall", 1,
     ((3664,35),(3698,37),(3735,44),(3776,53),(3804,57)), 30, 8.4, .21),
    ("Copper Cut / main rusted ore seam", 1,
     ((3778,37),(3817,36),(3850,40),(3894,49),(3930,53),(3957,66)), 36, 14.6, .47),
    ("Copper Cut / faulted southern shoulder", 1,
     ((3898,58),(3931,65),(3978,64),(4026,53),(4064,49)), 29, 9.6, .36),
    ("Headframe / rear eroded shelf", -1,
     ((3794,-93),(3828,-81),(3871,-83),(3912,-86),(3966,-92)), 45, 7.8, .21),
    ("Mine exit / split footwall", -1,
     ((4015,-28),(4049,-35),(4089,-39),(4143,-46),(4186,-49)), 27, 7.9, .44),
    ("Mine exit / reworked dry-bank shelf", 1,
     ((4040,28),(4072,37),(4134,36),(4180,35),(4223,41),(4267,43)), 29, 5.3, .36),
    ("Lower dry fork / fractured skirt", -1,
     ((4181,-36),(4218,-42),(4271,-39),(4318,-43),(4366,-64),(4406,-82)), 31, 6.3, .30),
    ("Ore bin / lower bank of the old workings", -1,
     ((3883,-62),(3916,-65),(3946,-58),(3970,-57),(3998,-62)), 19, 4.2, .31),
)

WASHES = (
    ("Mine approach / trough in the wide eastern fan",
     ((3670,-26),(3698,-40),(3727,-53),(3770,-78),(3780,-103)), 25, 7.9, 3.3, 1.85),
    ("Mine approach / second lobe beneath old bed",
     ((3729,-19),(3743,-35),(3730,-53),(3736,-84),(3760,-108)), 17, 6.4, 5.0, 2.1),
    ("Mine west bench / runoff from reddish cap",
     ((3804,20),(3810,40),(3824,58),(3820,81),(3801,113)), 19, 6.8, 5.6, 2.3),
    ("Main seam / open fracture and debris race",
     ((3856,21),(3859,39),(3867,54),(3877,75),(3914,104)), 22, 8.1, 8.1, 2.4),
    ("Mine / quarry drainage behind the buildings",
     ((3928,-73),(3952,-81),(3976,-105),(4010,-134)), 24, 7.7, 4.9, 2.3),
    ("Mine exit / aprons below the clay toe",
     ((3998,21),(4005,46),(4021,60),(4020,81),(4003,101)), 16, 5.8, 4.4, 1.6),
    ("Mine exit / incision into the left scree",
     ((4031,21),(4043,31),(4046,48),(4043,72),(4052,97)), 17, 6.3, 4.3, 2.0),
    ("Mine exit / first transverse gully",
     ((4050,-20),(4056,-28),(4083,-43),(4095,-76),(4071,-110)), 21, 7.8, 6.6, 2.9),
    ("Mine exit / secondary spillway",
     ((4168,-20),(4176,-33),(4185,-51),(4190,-78),(4228,-99)), 23, 6.5, 5.3, 2.1),
    ("Lower dry fork / incised foreground fan",
     ((4225,21),(4253,33),(4267,54),(4234,93)), 18, 6.6, 4.1, 1.8),
    ("Lower dry fork / outwash leading into Chalk Narrows",
     ((4338,-21),(4351,-38),(4364,-62),(4384,-96),(4414,-112)), 15, 6.1, 4.0, 1.8),
    ("Ore bin / low spoil split below the working grade",
     ((3954,-43),(3941,-55),(3928,-62),(3905,-83)), 16, 6.4, 3.5, 2.32),
    ("Mine exit / short apron beneath the pale shoulder",
     ((4035,-20),(4045,-26),(4058,-38),(4075,-51),(4090,-68)), 17, 6.8, 5.0, 3.75),
    ("Mine exit / near mouth of the lower dry fork",
     ((4134,-21),(4150,-27),(4157,-39),(4174,-53),(4200,-69)), 21, 7.1, 5.9, 4.02),
)


def path(datum, stations):
    points = [axis_point(datum,s,d) for s,d in stations]
    lengths = route_lengths(points)
    segments = [(a[0],a[1],b[0]-a[0],b[1]-a[1],(lengths[i+1]-lengths[i])**2,lengths[i])
                for i,(a,b) in enumerate(zip(points,points[1:]))]
    return points, segments, lengths[-1]


def grid_cells(datum, points, width):
    x0,z0=datum["origin"]
    nx,nz,step=datum["nx"],datum["nz"],datum["step"]
    i0=max(0,int((min(x for x,z in points)-width-x0)//step))
    i1=min(nx-1,int((max(x for x,z in points)+width-x0)//step)+1)
    j0=max(0,int((min(z for x,z in points)-width-z0)//step))
    j1=min(nz-1,int((max(z for x,z in points)+width-z0)//step)+1)
    for j in range(j0,j1+1):
        for i in range(i0,i1+1):
            yield i+j*nx,x0+i*step,z0+j*step


def wear(level,station,width,odd):
    inner=station+2.7*sin(11.3*level+odd)+1.35*cos(26.7*level+odd*1.38)
    apron=smooth(-14.,-3.,inner)*(1-smooth(11.,24.,inner))
    first=smooth(-3.5,3.1,inner)
    hard=smooth(8.,12.4,inner-1.9*sin(21*level))
    cap=smooth(17.,26.,inner+2.4*cos(15.4*level))
    upper=1-smooth(width*.60,width*1.4,inner)
    return max(.20,.90+.16*cos(level*9.9+odd*.83)+.083*sin(level*42.7))*(.44*first+.36*hard+.25*cap)*upper,.21*apron


def estate_mask(datum,x,z):
    # Keep the hoist, elevated bins, their timber bases and the workshop pad
    # on the same grade. The scarps begin across the creek or behind them.
    cx,cz=axis_point(datum,3872,-38)
    _,_,_,_,nx,nz=datum["profiles"][36]
    co=nx*cos(.19)+nz*sin(.19)
    si=nx*sin(.19)-nz*cos(.19)
    u=(x-cx)*co-(z-cz)*si
    v=(x-cx)*si+(z-cz)*co
    during=smooth(-36,-32,v)*(1-smooth(48,53,v))
    inner=1-smooth(9.,16.,abs(u-1.4))
    return 1-inner*during


def sculpt(datum):
    total=len(datum["heights"])
    fill=[0.]*total
    cut=fill.copy()
    runoff=fill.copy()
    gravel=fill.copy()
    guides=[]
    cliff=TERRACE["source_cliff"]()
    for n,(name,stations,width,throat,depth,bank) in enumerate(WASHES):
        points,segments,length=path(datum,stations)
        guides.append((name,points))
        for i,x,z in grid_cells(datum,points,width*1.6):
            removed,raised,tail=BASIN["wash_profile"](segments,length,x,z,width,throat,depth,bank,.96+n*1.49)
            cut[i]=max(cut[i],removed)
            fill[i]=max(fill[i],raised)
            runoff[i]=max(runoff[i],min(1.,1.16*removed/depth))
            gravel[i]=max(gravel[i],tail)

    for n,(name,side,stations,width,rise,thickness) in enumerate(FACES):
        points,segments,length=path(datum,stations)
        guides.append((name,points))
        for i,x,z in grid_cells(datum,points,width*1.57):
            cross,t=nearest_course(segments,length,x,z)
            edge=smooth(.006,.15,t)*(1-smooth(.79,.995,t))
            if not edge or side*cross>16:
                continue
            inward=-side*cross
            rock,apron=wear(t,inward,width,n)
            strength=edge*(1-.84*runoff[i])
            body=(rock+apron)*strength
            if body<.001:
                continue
            # The scan seam is cut into the continuous weathered knuckle, so
            # the new irregularity never projects as a separate perched block.
            facet=edge*smooth(.13,.53,rock)*smooth(-1.,9.,inward)*(1-smooth(18.,32.,inward))
            sample=BASIN["cliff_texture"](cliff,t,inward/width,facet,n)
            split=(1-smooth(.020,.086,abs(t-(.41+.07*sin(n)))))*smooth(7.,19.,inward)
            height=rise*(body-thickness*strength*split)
            if name=="Copper Cut / main rusted ore seam":
                # Bring the shoulders level with the dipped seam instead of
                # inheriting every round peak from the older survey.
                west_notch=1-smooth(.08,.24,abs(t-.345))
                south_notch=1-smooth(.05,.15,abs(t-.740))
                lost_cap=max(.87*west_notch,.73*south_notch)*smooth(10.,25.,inward)
                height*=1-.81*lost_cap
                cut[i]=max(cut[i],2.5*lost_cap*edge)
            fill[i]=max(fill[i],height+.88*sample)
            gravel[i]=max(gravel[i],min(1.,edge*(.51*rock+.99*apron)*1.65))

    x0,z0=datum["origin"]
    nx,step=datum["nx"],datum["step"]
    signed=[]
    for i,(a,b) in enumerate(zip(fill,cut)):
        mask=estate_mask(datum,x0+(i%nx)*step,z0+(i//nx)*step) if a or b else 1
        signed.append(mask*(a-b))
        runoff[i]*=mask
        gravel[i]*=mask
    return signed,runoff,gravel,guides


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--datum",type=Path)
    parser.add_argument("--blend",type=Path,required=True)
    parser.add_argument("--output",type=Path,default=ROOT/"assets/terrain/desert-survey/mine-basin/copper-cut.bin.gz")
    args=parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    if args.datum:
        if args.datum.suffix==".gz":
            with gzip.open(args.datum,"rt",encoding="utf-8") as source:
                datum=json.load(source)
        else:
            datum=json.loads(args.datum.read_text())
        ground=BASIN["make_surface"](datum,*sculpt(datum))
        bpy.context.scene["Work"]="Coastline GT Copper Cut and mine spoil | CC0 1.0"
        ground.name="Copper Cut and mine spoil / survey metres"
        ground.data.name=ground.name
        args.blend.parent.mkdir(parents=True,exist_ok=True)
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend),compress=True)
    else:
        bpy.ops.wm.open_mainfile(filepath=str(args.blend))
        ground=bpy.data.objects["Copper Cut and mine spoil / survey metres"]
    BASIN["export_field"](ground,args.output)


if __name__=="__main__":
    main()
