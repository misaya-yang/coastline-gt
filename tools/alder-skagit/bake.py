"""Rebuild the Skagit watershed and faulted forest cuts in Blender, in metres."""
import argparse
import gzip
import hashlib
from pathlib import Path
import struct
import sys

import bpy
import numpy as np

ROOT=Path(__file__).resolve().parents[2]
DEFAULT=ROOT/'assets/terrain/alder-skagit'
WINDOW='930c1bf19ef055b9f2afe9fe3af5a52b348fe599cf979c885fb7384e91cb0cae'


def smooth(a,b,v):
    x=np.clip((v-a)/(b-a),0,1)
    return x*x*(3-2*x)


def sample(a,x,z):
    i,j=np.floor(x).astype('i'),np.floor(z).astype('i')
    u,v=x-i,z-j
    if min(i.min(),j.min())<0 or i.max()+1>=a.shape[1] or j.max()+1>=a.shape[0]:
        raise ValueError('Requested patch outside source')
    return ((1-u)*a[j,i]+u*a[j,i+1])*(1-v)+((1-u)*a[j+1,i]+u*a[j+1,i+1])*v


def grid(name,x,y,z):
    h,w=x.shape
    m=bpy.data.meshes.new(name)
    coords=np.stack((x,-z,y),axis=-1).reshape(-1,3).astype('f')
    k=np.arange(w*h).reshape(h,w)[:-1,:-1].reshape(-1)
    faces=np.stack((k,k+w,k+w+1,k+1),axis=-1)
    m.from_pydata(coords.tolist(),[],faces.tolist())
    m.update()
    obj=bpy.data.objects.new(name,m)
    bpy.context.collection.objects.link(obj)
    return obj


def outer(dem,step):
    # Continue the existing Skagit survey's N-S shear. Open the lens
    # outside the foothills to carry the side watersheds up the divide.
    q=np.arange(-1800,1801,step,dtype='f8')
    x,z=np.meshgrid(q,q)
    widen=1.+.35*smooth(572,1452,np.hypot(x,z))
    u=1344+(.383*x-.057*z)*widen
    v=1127+(-.277*z+.038*x)*widen
    h=sample(dem,u,v)
    def residual(dx):
        return h-.25*sum(sample(dem,u+du,v+dv) for du,dv in ((dx,0),(-dx,0),(0,dx),(0,-dx)))
    rock=1.17*residual(8)+.39*residual(21)
    topo=26+(h-92)*.278+np.clip(.23*rock,-28,35)
    return grid('Upper Skagit / '+str(step)+' m drainage',x,topo,z)


def scarp(dem,j,low):
    # Each face is a different cross-section from the actual outwash
    # drainage. Foliation and joints cut the compressed glacial face.
    ox,oz=[(424,581),(1796,382),(875,1709),(1821,1975),(1209,851)][j]
    w,h=(38,17) if low else (74,32)
    u,v=np.meshgrid(np.linspace(-1,1,w+1),np.linspace(-1,1,h+1))
    def profile(q,p):
        return sample(dem,ox+126*q+23*p,oz-38*p+12*q)
    f=profile(u,v)
    slope=.5*(profile(.91,0.)-profile(-.91,0.))
    bank=f-slope*u
    g=np.clip((bank-np.median(bank))/max(1.,np.ptp(bank)),-.69,.69)
    def layer(k,freq,angle=0.):
        strike=u-angle*v
        a=sample(dem,ox+freq*(.84*strike+.17*v)+k*18,oz+.64*freq*v+k*31)
        return np.clip((a-np.mean(a))/(np.std(a)+1.),-2.5,2.5)
    drift=layer(1,49,.31)
    cut=layer(4,118,.22)
    strike=u-.16*v+.036*g+.011*drift
    # An asymmetric crest. The steep side breaks in sheets away
    # from the crest, the back runs out into the uncut woodland.
    r=np.random.default_rng(j+178)
    breakage=np.zeros_like(u)
    seams=0.
    for split in np.sort(r.uniform(-.91,.91,11)):
        face=strike-split-.035*np.sign(split)*v-.008*cut
        width=r.uniform(.014,.053)
        seams+=r.uniform(.16,.42)*np.exp(-(face/width)**2)
        breakage+=r.uniform(-.09,.19)*smooth(-width,width,face)
    breakage-=np.mean(breakage)
    # Erosion leaves hard, offset bedding planes rather than the round
    # cross-section of an unbroken talus fan. Keep noise in survey metres
    # so the coarse model retains the same major ledge ends.
    def grain(a,b,r,n):
        field=np.random.default_rng(n).uniform(-1.,1.,(112,112))
        return sample(field,56+a*r,56+b*r)
    major=grain(u+.18*v,.26*v-.02*u,8,j+115)
    minor=grain(u-.16*v,v*.54,21,j+234)
    fine=grain(u,v*.72,39,j+854)
    lip=grain(u-v*.17,v*.17,12,j+749)
    shelf=.056*layer(3,219,.27)+.053*layer(2,73,.15)
    shelf+=.20*major+.125*minor+.051*fine
    shelf+=.11*np.floor(major*1.8+.61)
    t=v-.102*drift+.093*major+.041*minor
    base=smooth(-1.,-.56,t)
    summit=smooth(-.56,-.245+.12*lip,t)
    shoulder=(.33*base+.67*summit)*(1-smooth(.14,.87,t))
    shoulder-=.17*smooth(-.198,-.097,t)*(1-smooth(-.059,.016,t))
    edge=(1-smooth(.59,.947,abs(u)+.056*cut-.11*major))*(1-smooth(.73,.98,abs(v)))
    seams*=.48
    strata=np.clip(.69+.46*g+.07*cut+.53*breakage-seams+shelf,.05,1.22)
    y=edge*shoulder*strata-.10
    # Fold the front over its toe. Multiple vertices have the same
    # plan coordinates here, so this cannot be drawn as a heightmap.
    x=(u+edge*(.063*shoulder+.017*cut+.007*minor+.009*fine))*25.
    z=9.3*(v+edge*(shoulder*(-.16+.079*drift-.043*cut)-.095*major+.038*fine-.11*seams))
    y*=9.
    y[0,:]=y[-1,:]=y[:,0]=y[:,-1]=-2.2
    return grid('Skagit schist / face '+str(j+1)+(' coarse' if low else ' close'),x,y,z)


def extract(obj):
    m=obj.data
    p=np.zeros(len(m.vertices)*3,dtype='f')
    m.vertices.foreach_get('co',p)
    return p.reshape(-1,3)


def write(obj,faces,out):
    p=extract(obj)
    n=round(np.sqrt(len(p)))
    y=np.rint(p[:,2].reshape(n,n)*16).astype('<i2')
    y[:,1:]=np.diff(y,axis=1)
    raw=bytearray(struct.pack('<4sHH',b'SKG1',n,len(faces))+y.tobytes())
    for face in faces:
        v=extract(face)
        verts=np.rint(np.column_stack((v[:,0],v[:,2],-v[:,1]))*1024).astype('<i2')
        m=face.data
        m.calc_loop_triangles()
        tri=np.zeros(len(m.loop_triangles)*3,dtype='i')
        m.loop_triangles.foreach_get('vertices',tri)
        raw.extend(struct.pack('<HH',len(v),len(tri)//3))
        raw.extend(verts.tobytes())
        raw.extend(tri.astype('<u2').tobytes())
    out.write_bytes(gzip.compress(bytes(raw),compresslevel=9,mtime=0))
    print(out.name,out.stat().st_size)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source',type=Path)
    parser.add_argument('--blend',type=Path)
    parser.add_argument('--out',type=Path,default=DEFAULT)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    dem=np.load(args.source)
    assert hashlib.sha256(dem.astype('<f4').tobytes()).hexdigest()==WINDOW
    bpy.ops.wm.read_factory_settings(use_empty=True)
    args.out.mkdir(parents=True,exist_ok=True)
    for low in [True,False]:
        volume=outer(dem,20 if low else 10)
        faces=[scarp(dem,j,low) for j in range(5)]
        write(volume,faces,args.out/('draws-low.bin.gz' if low else 'draws.bin.gz'))
        volume.hide_set(low)
        for j,o in enumerate(faces):
            o.location=(j*53,0,660)
            o.hide_set(low)
    if args.blend:bpy.ops.wm.save_as_mainfile(filepath=str(args.blend),compress=True)
