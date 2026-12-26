"""Join both ridges, caldera lake, through gullies and the three road grades.
Run from the project root with Python, NumPy, SciPy, tifffile and imagecodecs.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import tifffile
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
from scipy.spatial import cKDTree

ROOT=Path(__file__).resolve().parents[2]
SOURCE=ROOT/'assets/terrain/haruna-geology/sources.json'


def load_dem(file):
    record=json.loads(SOURCE.read_text())
    parts=[]
    with tifffile.TiffFile(file) as tif:
        page=tif.pages[0]
        for k in (6,7,10,11):
            entry=record['sourceTiles'][str(k)]
            tif.filehandle.seek(page.dataoffsets[k])
            raw=tif.filehandle.read(page.databytecounts[k])
            if sha256(raw).hexdigest()!=entry['sha256']:
                raise ValueError(f'Mismatch in Haruna block {k}')
            parts.append(page.decode(raw,k)[0].squeeze())
    return np.block([parts[:2],parts[2:]]).astype(float)


def ease(a,b,v):
    t=np.clip((v-a)/(b-a),0,1)
    return t*t*(3-2*t)


def noise(x,z,spacing,seed):
    source=np.random.default_rng(seed).standard_normal((192,192))
    return map_coordinates(source,[x/spacing,z/spacing],order=3,mode='grid-wrap')


def axis(inner,step):
    ticks=np.r_[np.arange(0,inner,step),np.arange(inner,1450,step*2),
                np.arange(1450,1900,step*3),np.arange(1900,2680,step*6),2690]
    return np.r_[-ticks[:0:-1],ticks].astype(float)


def natural(h,x,z):
    # Map the surveyed volcanic rim and neighbouring spurs, with the crest
    # behind the start and the lake south of centre in the game datum.
    east=(.98384*x+.17903*z)*1.77
    north=(.98384*z-.17903*x+550.)*1.81
    column=(.8654+east/89415)*3600-2048
    row=(.525-north/111195)*3600-1024
    if min(row.min(),column.min())<0 or max(row.max(),column.max())>=2047:
        raise ValueError('Outside the verified survey window')
    raw=map_coordinates(h,[row,column],order=1)
    broad=map_coordinates(gaussian_filter(h,4.6),[row,column],order=1)
    hollow=map_coordinates(gaussian_filter(h,1.7),[row,column],order=1)-raw
    relief=raw-broad
    # The new route opens from a northern saddle into a lower valley.
    # Retain measured angles, hollows and saddles between the earthworks.
    rise=np.interp(z,[-2150,-1460,-967,-800,-305,0,380,716,1000,1650,2570],
                   [363,232,36,61,134,180,262,335,378,437,575])
    rise-=np.tanh(x/197.)*(7+26*ease(-858,100,z)*(1-ease(380,850,z)))
    outer=ease(672,1580,abs(x))
    rise+=outer*(115+116*ease(-630,590,z))+105*ease(1120,1760,-z)
    head=ease(-650,57,z)*(1-ease(262,1097,z))
    ravine=np.exp(-((x-36-24*np.sin(.0097*z))/192.)**2)
    summit=ease(940,1850,z)
    flanks=ease(660,1310,np.maximum(abs(x),abs(z)))
    # Cut into a ravine on the central line to leave a sight line back
    # across the switchbacks. Preserve the high flank of Haruna Fuji.
    y=rise+(broad-1070)*(.29+.46*flanks)+.66*relief-.22*hollow
    y-=ravine*head*(70+29*ease(-380,550,z))
    y+=35*outer+summit*123
    y+=noise(x+z*.25,z,46,62)*2.7+noise(x,z,16,34)*1.35
    return y,hollow


def lake(x,z):
    # The buried outlet and north arm share a basin. A cut channel continues
    # below the road, leaving sediment bars where it widens into the lake.
    r=(z+576)/351
    mid=30+30*np.sin(z*.011)+19*np.cos(z*.019)+14*np.sin(z*.032)
    span=(156+24*np.sin(z*.020+.67)+21*np.cos(z*.037))*np.sqrt(np.clip(1-r*r,0,1))
    lateral=abs(x-mid)-span
    barrier=np.maximum(lateral,abs(z+576)-351)
    drain=abs(x+33+12*np.sin((z+966)*.018))-(5.6+1.55*np.sin(.042*z))
    drain=np.maximum(drain,np.maximum(z+755,-1197-z))
    return np.minimum(barrier,drain)


def fixture(x,z,routes,q,low):
    gap=np.full(x.size,np.inf)
    nearby=np.full(x.size,np.inf)
    grade=np.zeros(x.size)
    for route in routes:
        d,i=cKDTree(route[:,:2]).query(q,distance_upper_bound=185.)
        keep=np.flatnonzero(d<185.)
        k=i[keep]
        margin=d[keep]-route[k,3]
        h=route[k,2]
        # Width and level are taken from each real carriageway, including
        # the overlapping sleeves at both ends of the fork.
        nearby[keep]=np.minimum(nearby[keep],h-.79+.63*np.maximum(0,margin-5.3))
        select=margin<gap[keep]
        grade[keep[select]]=h[select]
        gap[keep[select]]=margin[select]
    return np.minimum(gap,181.).reshape(x.shape),nearby.reshape(x.shape),grade.reshape(x.shape)


def build(dest,source,roads,step):
    low=step==6
    ax=axis(828,step)
    az=axis(1128,step)
    x,z=np.meshgrid(ax,az)
    q=np.column_stack([x.ravel(),z.ravel()])
    base,hollow=natural(source,x,z)
    prox,ceiling,grade=fixture(x,z,roads,q,low)
    # Predict a smooth relief correction from multiple road arms. A
    # singular closest-lane choice would form vertical seams halfway
    # between parallel legs at different levels.
    anchors=np.concatenate([r[::16] for r in roads])
    at=np.array([np.interp(anchors[:,1],az,np.arange(len(az))),
                 np.interp(anchors[:,0],ax,np.arange(len(ax)))])
    residual=anchors[:,2]-map_coordinates(base,at,order=1)
    tree=cKDTree(anchors[:,:2])
    adjustment=np.zeros(x.size)
    for i in range(0,len(q),42000):
        d,ids=tree.query(q[i:i+42000],k=16)
        w=np.exp(-(d/121)**2)/(625+d*d)
        adjustment[i:i+len(d)]=np.sum(w*residual[ids],axis=1)/(w.sum(axis=1)+.000044)
    y=base+adjustment.reshape(x.shape)
    r=lake(x,z)
    # Keep an exposed natural spur under Cedar Road. Its uphill side
    # feeds the main ridge. Only its downhill half reaches the water.
    sheltered=ease(-280,-188,x)*(1-ease(-183,-126,x))*ease(-710,-626,z)*(1-ease(-321,-195,z))
    shore=(1-ease(1,120+29*np.sin(z*.011),r))*(1-sheltered)
    bed=26.8+np.clip(.103*r,-7.4,18.6)+.014*r*ease(-25,6,r)
    y=np.maximum(32+(np.maximum(0,-z-1000)*.025),y)
    y+=shore*(bed-y)
    # Irregular foot of the cuts. The protected strip is wider than the
    # pavement and the triangle containing an outer shoulder sample.
    rock=ease(8,27,prox)*(1-ease(58,112,prox))
    y+=rock*(1-shore)*(.89*noise(x*.85+z*.23,z,8.4,23)+.67*noise(x,z,5.4,37))
    # Build a varied apron instead of extruding the contour of the road.
    # A long, shallow retaining slope leads into the gravel fan of the
    # western lava flow. Preserve open water in the southern channel.
    shelf=noise(x,z,34,9)
    foothill=(.73-.25*sheltered+.101*np.tanh(shelf))*(1-.26*ease(16,36,prox))
    foothill+=.31*ease(46,103,prox)+.29*(1-ease(-935,-870,z))
    y=np.maximum(y,grade-.86-foothill*np.maximum(0,prox-5.15))
    y+=.93*rock*(.77*noise(x,z,8.1,116)+.72*noise(x,z,14.6,411))*(1-ease(.65,.99,shore))
    y=np.minimum(y,grade-.86+1.09*np.maximum(0,prox-4.25))
    # Remove any distant constraint once the nearest surveyed road arm ends.
    unconstrained=base+adjustment.reshape(x.shape)
    y=np.where(prox>=180,np.maximum(34,unconstrained),y)
    free=1-ease(81,156,prox)
    outside=np.maximum(34,unconstrained)
    outside+=shore*(bed-outside)
    y=outside*(1-free)+y*free
    y=np.minimum(y,ceiling+np.maximum(0,prox-26)**2*.13)
    y+= (grade-.89-y)*(1-ease(4.4,17.5,prox))
    # Soften the join where a side road diverges or changes grade,
    # keeping its full asphalt and gutter exclusion at both mesh pitches.
    y+=(gaussian_filter(y,5.5/step)-y)*ease(4,16,prox)*(1-ease(50,83,prox))*.72
    # On the water side of the Cedar spur, use natural alluvial channels
    # between the road and the arm of the lake instead of a ruler-straight ramp.
    y+=rock*(1-ease(25,61,prox))*(.83*noise(x,z,10.8,354)+.34*noise(x,z,6.5,84))*ease(29,62,y)
    y=np.maximum(4,y)
    # Fit independent lanes even within the four junction mouth fans.
    y=np.minimum(y,ceiling+np.maximum(0,prox-7)**2*.065)
    wet=np.clip(.52+.38*np.tanh(hollow/6)+.13*noise(x,z,42,8),.03,.98)
    seed=erosion_seed(x,z)
    name='ridge-low' if low else 'ridge'
    np.savez(dest/(name+'.npz'),x=ax,z=az,y=y.astype('f4'),hollow=wet.astype('f4'),
             rock=rock.astype('f4'),grain=seed.astype('f4'),margin=prox.astype('f4'))
    print(name,y.shape,float(y.min()),float(y.max()),flush=True)


def erosion_seed(x,z):
    # Consecutive lower channels terminate in uncut shelves. Blend the
    # rock planes around a varying regional strike, not a global stripe.
    axis=.37*z+.93*x
    a=noise(x+z*.47,z*.61,36,77)
    grain=noise(axis-.5*z+4.2*a,z*.63,16,83)
    split=np.maximum(.28-abs(grain),0)*3.57
    return .52*grain+.49*a-1.21*split+.33*noise(x,z,7,51)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source',type=Path)
    parser.add_argument('work',type=Path)
    a=parser.parse_args()
    a.work.mkdir(exist_ok=True,parents=True)
    road_data=subprocess.check_output(['node','tools/haruna-traverse/roads.mjs'],cwd=ROOT)
    roads=list(map(np.array,json.loads(road_data)))
    (a.work/'roads.json').write_bytes(road_data)
    print('route digest',sha256(road_data).hexdigest())
    dem=load_dem(a.source)
    for pitch in (6,4):build(a.work,dem,roads,pitch)
