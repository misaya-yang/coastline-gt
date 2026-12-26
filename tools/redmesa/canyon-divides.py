"""Build editable outer massifs from the existing USGS 3DEP Fruita bare-earth survey."""
import argparse
import gzip
import math
import struct
import sys
import runpy
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT/'assets/terrain/mesa-survey/fruita-dem.bin.gz'
TARGET = ROOT/'assets/terrain/desert-survey'

# X, Z, inward bearing, strike length, depth, valley floor, height gain,
# scan centre, scale in horizontal profile, resolution. The long outer
# transects retain the survey's valleys. More compact exposed ribs use
# independent angles of attack across its east and west scarp returns.
SECTIONS = [
    ('Washboard rim', -775,955, -34, 860,390, 12,159,   10,-264,1.06,6),
    ('Ferry amphitheatre', -214,1091, 11, 710,300, 50,133, -47,  88,1.28,5),
    ('Upper ford bluff', 367,1258, 24,1010,495,62,183, 465,3144,1.12,8),
    ('Cut north of Juniper', -146,912, 39, 283,144, 54,65, 11, -379,2.05,3),
    ('Juniper cross-beds', 150,522, 167, 214,128, 37,83, -55,  172,2.25,3),
    ('Ferry creek headwall', 403,988, 65, 326,155, 52,77,  37,-600,1.90,3.5),
    ('Mine fault', 1071,651, 62, 903,351, 51,149, -96, 2210,1.01,6),
    ('Overlook break', 957,435, 109, 422,201,44,79,  47,-586,1.43,3),
    ('Narrow window', 364,247, 174, 308,157,22,92, 255,1044,1.74,3),
    ('Palmer back wall', 1007,-163, 106, 897,361, 42,163, 452, 1434,1.35,6),
    ('Shadow above the Narrows', 1018,-575, 109, 537,230, 75,102,  0, 428,1.1,4),
    ('Shoulder of the reef', 564,-605, -126, 331,144,72,85, 282,1205,1.85,3),
    ('South rim of the reef', 763,-1122, 149, 1241,510, 49,176,  12, 213,1.12,7.5),
    ('Broken eastern table', 250,-1400, 178, 937,530, 10,182,  455,2872,1.0,7.5),
    ('Dry Creek basin', -133,-1084, -127, 820,404, -1,155, -56,-281,1.0,6),
    ('Salt Pan sandstone', -626,-908, -144, 960,383, -8,120, 205,821,1.13,6),
    ('The pillars', -586,-501, -76, 524,166, 2,78, -40,  -59,1.54,4),
    ('Fissured flats', -817,-46, -97, 716,337, 10,136, 144,2028,1.13,5),
    ('Western front', -1265,-423,-87, 1651,622, 11,198, 199,1631,1.02,9),
    ('North trail divide',-471,1428, 17, 1504,480, 11,210,  399,1436,1.18,9),
    ('High bench', 1245,842,59, 1133,425,45,172,  95,-67,1.08,8),
    ('Lower river plateau', -77,-264,-103, 310,140, 8,85, -10, 482,2.06,3),
    ('Copper Ridge pass', 508,139, -135, 337,163, 44,85, -12,-210,1.14,3),
    # Faulted outcrops set into the road cut. Heights are relative to
    # the supporting triangle; the underlying clastic grade is unchanged.
    ('Juniper sandstone', -167,824, 48, 127,38,6.9),
    ('Mine footwall', 860,407, 113, 127,47,9.4),
    ('Salt Head banks', 353,-789, 143, 152,53,6.1),
    ('Juniper east return', -128,749, 90, 93,42,6.4),
]


def clip(x):
    return np.clip(x, 0, 1)


def ease(a,b,x):
    q=clip((x-a)/(b-a))
    return q*q*(3-2*q)


def interpolate(values, u, v):
    us=np.clip(u,0,values.shape[1]-1.001)
    vs=np.clip(v,0,values.shape[0]-1.001)
    x,z=us.astype(int),vs.astype(int)
    a,b=us-x,vs-z
    return ((1-a)*values[z,x]+a*values[z,x+1])*(1-b)+((1-a)*values[z+1,x]+a*values[z+1,x+1])*b


def noise(u,v,seed):
    rng=np.random.default_rng(seed)
    x,z=u-u.min(),v-v.min()
    return interpolate(rng.standard_normal((math.ceil(z.max())+2,math.ceil(x.max())+2)),x,z)


def source():
    raw=gzip.decompress(SOURCE.read_bytes())
    assert raw[:4]==b'MSG1'
    x,z,step,w,h=struct.unpack_from('<fffII',raw,12)
    assert (x,z,step,w,h)==(-2300,-1200,4,1026,1176)
    return np.frombuffer(raw,'<i2',w*h,32).reshape(h,w).cumsum(1)/8


def shape(spec, seed, dem):
    name,x0,z0,bearing,length,depth,floor,rise,ex,ez,scale,pitch=spec
    w=2*math.ceil(length/(2*pitch))+1
    h=2*math.ceil(depth/(2*pitch))+1
    u,v=np.meshgrid(np.linspace(-length/2,length/2,w),np.linspace(-depth/2,depth/2,h))
    theta=math.radians(bearing)
    cs,sn=math.cos(theta),math.sin(theta)
    x=x0+u*cs+v*sn
    z=z0-u*sn+v*cs
    # Longitudinal offset faults shift whole beds. Transverse joints erode
    # vertical ribs and occasionally cut a notch through the resistant lip.
    strike=u-.17*v
    joint=noise(strike/23,v/105,seed+3)
    fault=noise((u+.39*v)/72,(v-.29*u)/97,seed+4)
    fissure=1-ease(.005,.35,abs(noise(strike/(pitch*2.9),v/47,seed+7)))
    fracture=noise((u-.42*v)/11,(v+.24*u)/14,seed+2)
    along=u*scale+ez+fault*5
    cross=v*scale+ex+joint*4.3+fault*7.3
    # The source is the bare-earth surface, not a photograph. Keep its
    # measured channels and oblique cliff line through the crown.
    elev=interpolate(dem,(cross+2300)*.25,(along+1200)*.25)
    low,high=np.percentile(elev,(6,96))
    height=(elev-low)/(high-low)
    exposure=ease(.08,.38,height)
    convex=height-.25*sum(np.roll(height,(j,i),(0,1)) for j,i in [(2,0),(-2,0),(0,2),(0,-2)])
    relief=height+.31*np.clip(convex,-.26,.27)+.013*fracture
    recess=fissure*(.031+.065*ease(-.82,1.45,joint))
    relief+=exposure*(.041*fault+.017*joint-recess-.054*ease(.36,.89,-fault))
    # Block failure below a tilted cap. Let the upper face carry its
    # own inclination rather than imposing a horizontal painted line.
    contact=.53+.09*fault-.079*joint+.24*u/length
    relief-=.086*ease(contact-.22,contact-.099,height)*(1-ease(contact-.06,contact+.023,height))
    # Tributary heads cut back through the brow into the plateau. The
    # longitudinal split and the surviving interfluve are spatially
    # shared by the face, the talus and the lip of each exposure.
    inlet=noise((u-.54*v)/61+.56*fault,(v+.22*u)/133,seed+12)
    plume=ease(.36,.91,inlet+.16*joint)
    relief-=exposure*(.25*plume+.084*ease(.75,1.34,inlet+.36*fracture))
    zdepth=(v/depth+.5)
    apron=ease(.034,.29,zdepth+.028*fault+.011*joint)
    back=ease(.987,.684,zdepth-.032*fracture-.039*joint)
    end=ease(.989,.704,abs(u*2/length)+.071*fault+.039*joint)
    blend=apron*back*end
    blend[:,-1]=blend[:,0]=blend[0,:]=blend[-1,:]=0
    summit=floor+rise*np.clip(relief,-.14,1.22)
    # Preserve the fully measured height field and an independently
    # editable ground contact on the source. Runtime seats the edge on
    # each layout's actual terrain and uses the common slope material.
    cavity=clip(.26-.84*convex+.22*fissure+.08*joint+.18*ease(.30,.10,height))
    return x,z,summit,blend,cavity


def footwall(spec,seed,scan):
    _,x0,z0,bearing,length,depth,rise=spec
    theta=math.radians(bearing)
    w,h=2*math.ceil(length/1.34)+1,2*math.ceil(depth/1.01)+1
    u,v=np.meshgrid(np.linspace(-length/2,length/2,w),np.linspace(-depth/2,depth/2,h))
    x=x0+math.cos(theta)*u+math.sin(theta)*v
    z=z0-math.sin(theta)*u+math.cos(theta)*v
    shoulder=noise(u/18,v/12,seed)
    fault=noise((u-.29*v)/4.5,v/17,seed+1)
    joint=1-ease(.006,.20,abs(fault+.24*shoulder))
    t=v/depth+.5+.083*shoulder+.028*fault
    upper=ease(.47,.52,t)*ease(.94,.61,t)
    lower=ease(.21,.30,t)*ease(.54,.33,t)
    # Each scan has a separate strike, amount of cover and fall direction.
    # Lay the retained scan geometry into the exposed bench, not on top
    # of vegetation and not in the soil recessed between the outcrops.
    exposure=clip(.78+.24*shoulder+.11*fault-.38*joint)
    face=rise*(upper+.56*lower+.13*ease(.07,.42,t))*exposure
    down=Vector((0,0,-1))
    for i,(centre,width,slope,bias) in enumerate([(-.34,19,.35,-.53),(-.075,24,-.17,2.2),
                                                (.19,15,.42,-5),(.40,18,-.28,-.8)]):
        along=(u-length*centre+v*slope)/width
        across=(v-bias)/depth
        amount=ease(1,.55,abs(along))*ease(.47,.13,abs(across))
        for row,col in zip(*np.where(amount>0)):
            point=scan.ray_cast(Vector((along[row,col]*(.45 if i%2 else -.45),
                                        .39*across[row,col],1)),down,1.3)[0]
            if point:
                face[row,col]+=amount[row,col]*(point.z-.11)*width*.68
    face+=.33*noise((u+.16*v)/1.38,v/1.9,seed+3)
    # Remove isolated one-sample projection spikes without smoothing the
    # adjoining fault surfaces. Only unsupported high points are cut.
    neighbours=[np.roll(face,(i,j),(0,1)) for i,j in ((0,1),(0,-1),(1,0),(-1,0))]
    face=np.minimum(face,np.maximum.reduce(neighbours)+.24)
    contact=ease(.5,.37,abs(u)/length)*ease(.5,.31,abs(v)/depth)
    return x,z,face,contact,clip(.31+.37*joint-.09*shoulder)


def write(output, sections):
    data=bytearray(struct.pack('<4sI',b'CGD2',len(sections)))
    for spec,(x,z,y,blend,shade) in zip(SECTIONS,sections):
        h,w=x.shape
        data.extend(struct.pack('<HHIffffff',w,h,int(len(spec)==7),x[0,0],z[0,0],x[0,1]-x[0,0],z[0,1]-z[0,0],
                                x[1,0]-x[0,0],z[1,0]-z[0,0]))
        heights=np.rint(y*8).astype('<i2')
        heights[:,1:]=np.diff(heights,axis=1)
        data.extend(heights.tobytes())
        data.extend(np.rint(blend*255).astype('u1').tobytes())
        data.extend(np.rint(shade*255).astype('u1').tobytes())
    output.write_bytes(gzip.compress(data,8,mtime=0))
    print(output, len(data), output.stat().st_size)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--blend',type=Path,required=True)
    parser.add_argument('--output',type=Path,default=TARGET)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system='METRIC'
    dem=source()
    scan=runpy.run_path(str(Path(__file__).with_name('salt_return.py')))['source_cliff']()
    sections=[]
    for index,spec in enumerate(SECTIONS):
        seed=7027+11*index
        x,z,y,blend,cavity=footwall(spec,seed,scan) if len(spec)==7 else shape(spec,seed,dem)
        h,w=y.shape
        mesh=bpy.data.meshes.new(spec[0])
        p=np.column_stack((x.ravel(),-z.ravel(),y.ravel()))
        base=np.arange(h*w-1-w).reshape(-1)
        base=base[base%w<w-1]
        faces=np.column_stack((base,base+w,base+w+1,base+1))
        mesh.from_pydata(p.tolist(),[],faces.tolist())
        mesh.update()
        for field,val in (('toe',blend),('weathering',cavity)):
            attr=mesh.attributes.new(name=field,type='FLOAT',domain='POINT')
            attr.data.foreach_set('value',val.astype('f').ravel())
        obj=bpy.data.objects.new(spec[0],mesh)
        obj['survey']='Poly Haven / Namaqualand Cliff 02' if len(spec)==7 else 'USGS 3DEP & UGRC / UT_StatewideSouth_2020_A20'
        obj['sample_placement']=spec[1:]
        bpy.context.collection.objects.link(obj)
        coords=np.empty(h*w*3,'f')
        mesh.vertices.foreach_get('co',coords)
        sections.append((x,z,coords.reshape(h,w,3)[:,:,2],blend,cavity))
    args.output.mkdir(exist_ok=True,parents=True)
    write(args.output/'divides.bin.gz',sections)
    write(args.output/'divides-low.bin.gz',[[p[::2,::2] for p in tile]for tile in sections])
    bpy.ops.wm.save_as_mainfile(filepath=str(args.blend),compress=True)


if __name__=='__main__':
    main()
