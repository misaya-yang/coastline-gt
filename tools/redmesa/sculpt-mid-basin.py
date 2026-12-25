"""Sculpt the Chalk Narrows catchments against the surveyed runtime terrain."""
import argparse
import gzip
import json
from math import cos, floor, hypot, sin
from pathlib import Path
import runpy
from struct import pack
import sys

import bpy
from mathutils import Vector


# From the open deposition mouth to the smaller cuts from which it is fed.
# Each point is a survey road station and a signed offset in metres.
WASHES = (
    ("Chalk Narrows collector", ((4806,-30),(4875,-43),(4958,-33),(5050,-38),
                                 (5131,-28),(5190,-30),(5267,-45),(5356,-54)), 25, 10.4, 2.8, 2.08),
    ("South Rim lower terraces", ((5392,28),(5489,30),(5551,39),(5636,32),
                                  (5715,47),(5828,35),(5902,56),(5984,75)), 24, 8.8, 2.5, 1.90),
    ("Barley saddle talus fan", ((4648,-21),(4657,-37),(4664,-59),(4632,-87)), 14, 4.9, 2.7, 1.43),
    ("East varnish fork", ((4759,22),(4767,39),(4784,58),(4798,85)), 14, 5.7, 3.3, 1.66),
    ("Chalk entrance lower bench", ((4912,-20),(4924,-38),(4938,-57),(4951,-83)), 17, 5.2, 4.6, 2.20),
    ("Chalk northern gravel wash", ((4955,21),(4971,40),(4987,66),(5022,99)), 19, 5.6, 4.4, 2.23),
    ("Soft sandstone tributary", ((5115,20),(5135,48),(5152,70),(5159,111)), 16, 6.1, 4.0, 1.92),
    ("Narrows talus foot", ((5198,-20),(5209,-39),(5224,-63),(5263,-80)), 20, 6.0, 5.0, 2.77),
    ("Limestone shoulder confluence", ((5346,21),(5367,46),(5379,69),(5395,106)), 16, 5.4, 5.7, 2.29),
    ("South Rim transverse chute", ((5459,-19),(5472,-38),(5485,-68),(5520,-92)), 19, 6.5, 4.9, 2.52),
    ("South Rim terrace outwash", ((5540,20),(5555,41),(5540,69),(5570,108)), 14, 4.5, 3.3, 1.93),
    ("Dry Creek toe fans", ((5654,-20),(5670,-45),(5688,-69),(5667,-105)), 22, 6.1, 5.4, 2.62),
    ("Saddle gullied ramp", ((5789,-22),(5800,-47),(5811,-69),(5797,-106)), 16, 5.9, 3.5, 1.96),
    ("Saddle gravel floodout", ((5913,22),(5919,43),(5903,70),(5892,101)), 20, 4.6, 3.3, 2.12),
)


# The resistant course is almost continuous above the slope wash. Its faces
# end at a rill, rejoin the facing strata, and flare into the apron below.
COURSES = (
    (((4712,34),(4782,34),(4853,29),(4894,28),(4954,39)), 1, 20, 3.7),
    (((4842,-28),(4890,-31),(4933,-36),(4995,-43),(5038,-47)), -1, 18, 3.1),
    (((5095,34),(5149,29),(5201,30),(5265,43),(5321,48)), 1, 22, 4.4),
    (((5358,-36),(5423,-28),(5483,-26),(5543,-34),(5615,-48)), -1, 24, 4.8),
    (((5534,44),(5593,42),(5644,37),(5689,27),(5746,39)), 1, 18, 2.8),
    (((5677,-43),(5719,-35),(5765,-29),(5809,-31),(5852,-48)), -1, 20, 3.7),
)


def smooth(a, b, v):
    t = min(1, max(0, (v-a)/(b-a)))
    return t*t*(3-2*t)


def mix(a, b, t):
    return a+(b-a)*t


def axis_point(datum, station, offset):
    nodes = datum["profiles"]
    k = floor((station-nodes[0][0])/10)
    a, b = nodes[k], nodes[k+1]
    t = (station-a[0])/(b[0]-a[0])
    return mix(a[1],b[1],t)+offset*mix(a[4],b[4],t), mix(a[3],b[3],t)+offset*mix(a[5],b[5],t)


def route_lengths(points):
    at = [0.0]
    for (x0,z0),(x1,z1) in zip(points,points[1:]):
        at.append(at[-1]+hypot(x1-x0,z1-z0))
    return at


def nearest_course(segments, length, x, z):
    nearest = float("inf")
    signed = t = 0.0
    for ox,oz,dx,dz,ll,start in segments:
        ax, az = x-ox, z-oz
        u = min(1,max(0,(ax*dx+az*dz)/ll))
        ex,ez = ax-u*dx,az-u*dz
        sq = ex*ex+ez*ez
        if sq < nearest:
            nearest = sq
            signed = (dx*az-dz*ax)/(ll**.5)
            t = (start+u*ll**.5)/length
    return nearest**.5 if signed>=0 else -(nearest**.5),t


def wash_profile(segments, length, x, z, width, throat, depth, bank, phase):
    across,t=nearest_course(segments,length,x,z)
    # Each channel ends in the same terrain as the fan, and narrows toward
    # the resistant bed. One bank opens farther downslope than the other.
    end = smooth(.015,.13,t)*(1-smooth(.87,.997,t))
    if end == 0:
        return 0.,0.,0.
    scale = mix(width,throat,smooth(.04,.73,t))
    offset = (across-1.8*sin(10*t+phase)*sin(3.14159*t))/scale
    floor_width = .31+.17*smooth(.12,.82,t)
    inner = 1-smooth(floor_width*.28,floor_width,abs(offset))
    branch_offset = .75*smooth(.23,.66,t)
    feeder = (1-smooth(.12,.37,abs(offset-branch_offset)))*smooth(.26,.58,t)*(1-smooth(.79,.98,t))
    channel = end*max(inner,feeder*.69)
    bank_side = .94+.24*cos(5.2*t+phase)+(.17 if offset>0 else -.04)
    deposit = end*smooth(.19,.59,abs(offset))*(1-smooth(.79,1.56,abs(offset)))*(1-.72*smooth(.40,.87,t))
    ledge = end*(1-inner)*smooth(.30,.64,abs(offset))*(1-smooth(1.0,1.49,abs(offset)))
    stone_fold = .52+.23*sin(21*t+2.9*offset+phase)+.11*cos(43*t-3.1*offset)
    cut = depth*channel*(.69+.31*stone_fold)
    fill = bank*deposit*bank_side*(.75+.37*stone_fold)+bank*.20*ledge*stone_fold
    return cut,fill,min(1,deposit*1.45+ledge*.31)


def cliff_texture(cliff, along, across, face, section):
    dx=(along-.5)*(.88 if section%2 else -.88)
    dy=across*.15
    def height(u,v):
        point,*_=cliff.ray_cast(Vector((u,v,1)),Vector((0,0,-1)),1.1)
        return point.z if point is not None else None
    peak=height(dx,dy)
    if peak is None:
        return 0.0
    shoulders=[h for h in [height(dx-.085,dy),height(dx+.094,dy),height(dx,dy+.036)] if h is not None]
    reference=(sum(shoulders)+peak)/(len(shoulders)+1)
    return face*min(1.98,max(-1.84,12.8*(peak-reference)+6.8*(peak-.12)))


def sculpt(datum):
    min_x,min_z=datum["origin"]
    nx,nz=datum["nx"],datum["nz"]
    pitch=datum["step"]
    cut=[0.]*len(datum["heights"])
    fill=cut.copy()
    runoff=cut.copy()
    coarse=cut.copy()
    paths=[]
    deposit_rig=runpy.run_path(str(Path(__file__).with_name("salt_return.py")))
    cliff=deposit_rig["source_cliff"]()
    for i,(name,stations,width,throat,depth,bank) in enumerate(WASHES):
        points=[axis_point(datum,st,d) for st,d in stations]
        lengths=route_lengths(points)
        segments=[(a[0],a[1],b[0]-a[0],b[1]-a[1],(lengths[j+1]-lengths[j])**2,lengths[j])
                  for j,(a,b) in enumerate(zip(points,points[1:]))]
        paths.append((name,points))
        bounds=(
            (max(0,floor((min(x for x,z in points)-width*1.7-min_x)/pitch)),
             min(nx-1,floor((max(x for x,z in points)+width*1.7-min_x)/pitch))),
            (max(0,floor((min(z for x,z in points)-width*1.7-min_z)/pitch)),
             min(nz-1,floor((max(z for x,z in points)+width*1.7-min_z)/pitch))),
        )
        for j in range(bounds[1][0],bounds[1][1]+1):
            for k in range(bounds[0][0],bounds[0][1]+1):
                y=k+j*nx
                removed,placed,gravel=wash_profile(segments,lengths[-1],min_x+k*pitch,min_z+j*pitch,
                                                  width,throat,depth,bank,i*1.71)
                cut[y]=max(cut[y],removed)
                fill[y]=max(fill[y],placed)
                runoff[y]=max(runoff[y],min(1,removed/depth*1.45))
                coarse[y]=max(coarse[y],gravel)
    for j,(anchors,side,width,rise) in enumerate(COURSES):
        points=[axis_point(datum,st,d) for st,d in anchors]
        distances=route_lengths(points)
        spans=[(a[0],a[1],b[0]-a[0],b[1]-a[1],(distances[i+1]-distances[i])**2,distances[i])
               for i,(a,b) in enumerate(zip(points,points[1:]))]
        x1=max(0,floor((min(x for x,z in points)-width*1.4-min_x)/pitch))
        x2=min(nx-1,floor((max(x for x,z in points)+width*1.4-min_x)/pitch))
        z1=max(0,floor((min(z for x,z in points)-width*1.4-min_z)/pitch))
        z2=min(nz-1,floor((max(z for x,z in points)+width*1.4-min_z)/pitch))
        for b in range(z1,z2+1):
            for a in range(x1,x2+1):
                k=b*nx+a
                cross,t=nearest_course(spans,distances[-1],min_x+a*pitch,min_z+b*pitch)
                along=smooth(.025,.17,t)*(1-smooth(.82,.98,t))
                inward=-side*cross+3.6*sin(14.1*t+j*.8)+1.8*cos(31*t+j*.9)
                # The first course shears at the foot. The shoulder steps
                # onto a softer upper bed and feathers back into the massif.
                front=smooth(-8.5,-2.5,inward)
                fascia=smooth(2.0,9.2,inward)
                back=1-smooth(width*.52,width,inward)
                eroded=1-.76*runoff[k]
                motion=.77+.16*cos(t*12+j)+.09*sin(t*36-j)
                face=along*(.72*front+.28*fascia)*back*eroded*motion
                # Transfer the scan's edge and crack depths into the hillside.
                # The field remains one surface through its face, toe and fan.
                imprint=cliff_texture(cliff,t,inward/width,face,j) if face>.10 else 0.
                fill[k]=max(fill[k],rise*face+imprint)
                coarse[k]=max(coarse[k],.74*face*(1-smooth(1,width*.68,inward)))
    signed=[o-i for o,i in zip(fill,cut)]
    return signed,runoff,coarse,paths


def make_surface(datum, signed, runoff, coarse, paths):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.unit_settings.system='METRIC'
    scene["Work"]="Coastline GT Chalk Narrows catchments"
    x0,z0=datum["origin"]
    nx,nz,step=datum["nx"],datum["nz"],datum["step"]
    base=datum["heights"]
    verts=[(x0+i*step,-z0-j*step,base[i+j*nx]+signed[i+j*nx]) for j in range(nz) for i in range(nx)]
    faces=[(k,k+nx,k+nx+1,k+1) for k in range(nx*(nz-1)) if k%nx<nx-1]
    mesh=bpy.data.meshes.new("Chalk Narrows surveyed ground and cuts")
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    for face in mesh.polygons:
        face.use_smooth=True
    for attr,data in (("baselineElevation",base),("runoff",runoff),("gravel",coarse)):
        field=mesh.attributes.new(name=attr,type='FLOAT',domain='POINT')
        field.data.foreach_set("value",data)
    palette=mesh.color_attributes.new(name='Alluvial facies',type='FLOAT_COLOR',domain='POINT')
    for i,rgba in enumerate(palette.data):
        grit=coarse[i]
        damp=runoff[i]
        rgba.color=(.47-.14*damp+.06*grit,.248-.08*damp+.016*grit,.12-.036*damp,.95)
    ground=bpy.data.objects.new("Chalk Narrows catchments",mesh)
    scene.collection.objects.link(ground)
    for k,v in zip(('x0','z0','step','nx','nz'),(x0,z0,step,nx,nz)):
        ground[k]=v
    guides=bpy.data.collections.new("Incision paths")
    scene.collection.children.link(guides)
    for name,points in paths:
        curve=bpy.data.curves.new(name,'CURVE')
        curve.dimensions='3D'
        line=curve.splines.new('POLY')
        line.points.add(len(points)-1)
        for ctrl,(x,z) in zip(line.points,points):
            i=min(nx-1,max(0,round((x-x0)/step)))
            j=min(nz-1,max(0,round((z-z0)/step)))
            ctrl.co=(x,-z,base[i+j*nx]+signed[i+j*nx]+.25,1.)
        guides.objects.link(bpy.data.objects.new(name,curve))
    bpy.context.view_layer.objects.active=ground
    ground.select_set(True)
    return ground


def export_field(obj, output):
    x0,z0,step,nx,nz=(obj[k] for k in ('x0','z0','step','nx','nz'))
    mesh=obj.data
    baseline=mesh.attributes["baselineElevation"].data
    water=mesh.attributes["runoff"].data
    gravel=mesh.attributes["gravel"].data
    data=bytearray(pack('<4siiiII',b'CFAN',x0,z0,step,nx,nz))
    for i,v in enumerate(mesh.vertices):
        data.extend(pack('<hBB',round((v.co.z-baseline[i].value)*100),round(255*water[i].value),round(255*gravel[i].value)))
    output.parent.mkdir(parents=True,exist_ok=True)
    output.write_bytes(gzip.compress(data,compresslevel=9,mtime=0))


def main():
    p=argparse.ArgumentParser()
    p.add_argument('--datum',type=Path)
    p.add_argument('--blend',type=Path)
    p.add_argument('--output',type=Path,required=True)
    args=p.parse_args(sys.argv[sys.argv.index('--')+1:])
    if args.datum:
        if not args.blend:
            p.error('--blend is required with --datum')
        datum=json.loads(args.datum.read_text())
        ground=make_surface(datum,*sculpt(datum))
        args.blend.parent.mkdir(parents=True,exist_ok=True)
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend),compress=True)
    else:
        ground=bpy.data.objects["Chalk Narrows catchments"]
    export_field(ground,args.output)


if __name__=='__main__':
    main()
