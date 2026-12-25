"""Reconstruct opposing cliff faces from USGS EPT in a tilted local frame.

The edited offsets are a geological interpretation. They are intentionally
separate from the unscaled 3DEP DEM used for drainage and driving contact.
"""
import argparse
import gzip
import hashlib
import struct
import subprocess
from pathlib import Path

import numpy as np
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

SHEAR=.60     # v = world height + SHEAR * depth into hillside
VOID=-32768


def smooth(lo,hi,x):
    a=np.clip((x-lo)/(hi-lo),0.,1.)
    return a*a*(3.-2.*a)


def project(points,left):
    x,z,y,classification=points.T
    y=y-1646
    u,d=(z,x) if left else (x,z)
    # Keep the scarps closest to the valley, isolating more distant plateaux.
    if left:
        inside=(d>-170)&(d<115)&(u>=25)&(u<=654)
        bounds=(32,650,-64,284)
    else:
        back=np.interp(u,[-790,-625,-460,-230,-50,20],[833,895,955,1028,1107,1135])
        inside=(d>518)&(d<back)
        bounds=(-782,14,314,812)
    keep=(classification==2)&inside
    d=d[keep]
    v=y[keep]+SHEAR*d
    tree=cKDTree(np.stack((u[keep],v),axis=-1))
    u0,u1,v0,v1=bounds
    u,v=np.meshgrid(np.arange(u0,u1+1),np.arange(v0,v1+1))
    grid=np.stack((u,v),axis=-1)
    dist,idx=tree.query(grid,k=12,workers=4)
    # Inverse squared support in the tilted frame allows overhangs. Suppress
    # vegetation returns and isolated returns hidden behind another spur.
    nearest=d[idx]
    median=np.median(nearest,axis=2,keepdims=True)
    weights=(1.-.94*smooth(1.5,7.,abs(nearest-median)))/(dist**2+.35)
    depth=(weights*nearest).sum(axis=2)/weights.sum(axis=2)
    depth=ndi.gaussian_filter(depth,.73)
    return u,v,depth,dist[...,0],int(np.count_nonzero(keep))


def engineering(u, v, d, left):
    a,b=(-184,149) if left else (513,1139)
    src=Path(__file__).with_name('section-support.mjs')
    raw=subprocess.check_output(['node',str(src),'left' if left else 'right'])
    section=np.frombuffer(raw,dtype='<f4').reshape((u.shape[1],b-a+1,2))
    # Solve v=h(u,d)+0.6d on the side of the cliff exposed to the road.
    # Only edit the joint between the two reconstructions. Do not project the
    # entire face back to a height field, which would flatten the overhangs.
    delta=section[:,:,0]+np.arange(a,b+1)[None,:]*SHEAR
    gd=np.empty(d.shape)
    edge=np.empty(d.shape)
    for j,row in enumerate(delta):
        stable=np.maximum.accumulate(row)
        gd[:,j]=np.interp(v[:,j],stable,np.arange(a,b+1))
        edge[:,j]=np.interp(gd[:,j],np.arange(a,b+1),section[j,:,1])
    return gd,edge


def shape(u,v,d,dist,left):
    # Rock joints are approximately vertical but stop at resistant beds.
    # Build two unrelated fracture families in metres. Change both density
    # and prominence in response to the ridges and recesses in the scan.
    rng=np.random.default_rng(14043 if left else 55051)
    def pattern(t,lo,hi):
        # Nonuniform spacing and inclined, broken surfaces between faults.
        knots=t.min()-30+np.cumsum(rng.uniform(lo,hi,1024))
        i=np.clip(np.searchsorted(knots,t),1,len(knots)-1)
        w=knots[i]-knots[i-1]
        f=np.clip((t-knots[i-1])/w,0.,1.)
        return w*np.minimum(f,1-f),f,rng.uniform(.04,1.,1024)[i]
    def relief(a,b):
        q=ndi.gaussian_filter(rng.standard_normal(d.shape),(a,b))
        return np.tanh(q/q.std())
    surveyed=d
    support,clearance=engineering(u,v,d,left)
    # Retain registered returns near the crest and across vertical faces.
    # A cut that displaced the natural wall changes the joining depth only.
    mismatch=smooth(3.,15.,abs(support-d))
    d=d+(support-d)*mismatch
    z,x=(u,d) if left else (d,u)
    y=v-SHEAR*d
    axis=ndi.gaussian_filter(d,4.)
    dv,du=np.gradient(axis)
    # A vertical wall has dv=0; gentle surfaces approach dv=1/SHEAR.
    steep=1.-SHEAR*dv
    acceptable=(steep>.57)&(steep<1.37)&(abs(du)<2.9)&(dist<8.)&(y>11.)
    if left:
        acceptable&=(z>45)&(z<610)&(x<75)&(y>42)
    else:
        acceptable&=(z>534)&(z<1098)
    acceptable&=(clearance>31)&(abs(support-surveyed)<26)
    # Neighbour support bridges sparse returns on true verticals.
    cliff=ndi.gaussian_filter(acceptable.astype(float),3.)>.34
    cliff=ndi.binary_closing(cliff,iterations=6)
    labels,_=ndi.label(cliff)
    cliff&=np.bincount(labels.ravel())[labels]>145
    border=ndi.distance_transform_edt(~cliff)
    wet=relief(5,2)
    broad=relief(32,21)
    bottom=relief(11,19)
    crest=ndi.gaussian_filter(d,(6,14))-ndi.gaussian_filter(d,(3,2))
    stratum=y+.168*x+.114*z+1.8*bottom+.25*wet
    gap,side,grain=pattern(u+.071*y+.062*axis+2.84*broad+.31*wet,7.,47.)
    joint=1.-smooth(.15,2.73,gap)
    g2,f2,m2=pattern(u-.128*y+.93*bottom+.27*wet,2.5,13.)
    flake=1.-smooth(.22,1.28,g2)
    seam,f,hard=pattern(stratum,2.4,23.)
    cut=(1.-smooth(.12,1.38,seam))*(.41+.43*bottom+.36*grain)
    # The cap rock breaks into planar blocks. Large fins develop only on
    # projecting headlands. Elsewhere the face is jointed in narrow slots.
    family=relief(22,49)
    slab=smooth(0.,1.65,gap)*(.7+.6*side)
    edgewear=smooth(.1,4.,gap)*np.minimum(1.,np.minimum(side,1-side)*4.)
    prominence=smooth(-.8,3.1,crest+2.6*broad+family*1.6)
    buttress=slab*(.13+grain*1.5)+edgewear*prominence*(1.3+4.7*grain)
    fracture=smooth(.05,1.28,g2)*(.2+.8*m2)*(.41+smooth(-.3,.6,bottom))
    weak=smooth(-.8,.7,.66*family+.65*wet-.32*broad)
    sheets=((hard-.41)*1.17+(.47-f)*.67-1.2*cut)*(.28+.94*weak)
    chips=.39*wet+.27*relief(.83,1.2)-.51*flake*(.54+grain)
    ledges=1.13+np.clip(.44*crest,-1.8,2.9)+buttress+sheets+chips+fracture
    ledges-=joint*(.56+1.79*weak)
    ledges+=np.clip(crest,0,7)*smooth(1.,5.,gap)*.32
    ledges+=.39*relief(2.1,6.9)
    # Roll over the lip, bury the perimeter inside the same DEM. Partial
    # exposure at the top preserves the scanned silhouette between blocks.
    edge=np.minimum.reduce((u-u.min(),u.max()-u,v-v.min(),v.max()-v))
    fade=(1.-smooth(1.5,13.,border))*smooth(1.,11.,edge)
    if left:
        fade*=smooth(23.,48.,y)
    fade*=smooth(23.,44.,clearance)
    offset=ledges*fade
    # Close the rim *inside* the engineered surface at every patch boundary.
    final=(support+4.)*(1.-fade)+d*fade-offset
    valid=(border<15)&(edge>0)&(clearance>19.)
    # Concavity, independent of sun direction, for narrow sky access.
    concavity=np.clip((ndi.gaussian_filter(final,2.7)-final)*.47+
                      (ndi.gaussian_filter(final,7.2)-final)*.14,-1.,1.)
    print('left' if left else 'right',int(valid.sum()),'vertices; offset on rock, P10,50,90',
          np.percentile(offset[cliff],[10,50,90]).round(2))
    return final,valid,concavity


def encode(u,v,d,valid,curve,step):
    pick=np.s_[::step,::step]
    width,height=u[pick].shape[::-1]
    dist=np.where(valid,np.rint(16*d),VOID)[pick].astype('<i2')
    relief=np.where(valid,np.rint(128+127*curve),0)[pick].astype('uint8')
    return (struct.pack('<hhHH',int(u.min()),int(v.min()),width,height)
            +dist.tobytes()+relief.tobytes())


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    for side in ('right','left'):
        parser.add_argument('--'+side,type=Path,required=True,help='Folder with oriented.npy')
    parser.add_argument('--out', type=Path, required=True, help='Intermediate EPT surfaces for sculpt-wingate.py')
    args=parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    packs={k:bytearray(struct.pack('<4sHH',b'FSC1',k,2)) for k in [1,2]}
    for left,folder in enumerate([args.right,args.left]):
        u,v,d,support,count=project(np.load(folder/'oriented.npy'),left)
        print('ground observations',count)
        pos,valid,curve=shape(u,v,d,support,left)
        for step,data in packs.items():
            data.extend(encode(u,v,pos,valid,curve,step))
    for step,data in packs.items():
        suffix='-low' if step>1 else ''
        path=args.out/('fruita-scarps'+suffix+'.bin.gz')
        content=gzip.compress(bytes(data),compresslevel=9,mtime=0)
        path.write_bytes(content)
        print(path.name,len(content),hashlib.sha256(content).hexdigest())


if __name__=='__main__':
    main()
