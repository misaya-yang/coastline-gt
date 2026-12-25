"""Convert ProDevelo's 2013 911 GT3 directly from the pinned Objaverse GLB; python/numpy/scipy."""
from pathlib import Path
import gzip,json,hashlib,sys
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
import gltf
assert hashlib.sha256(Path(sys.argv[1]).read_bytes()).hexdigest()=='94c8403faf7957b8ec143e93000b5286326951a5b88de218e57e0ebdd9b7d5d3'
assert gltf.j['asset']['extras']['author'].startswith('ProDevelo') and 'CC-BY-4.0' in gltf.j['asset']['extras']['license']
out=Path(__file__).resolve().parent.parent
kinds=['paint','tyre','trim','alloy','cockpit','smoke','accent','disc','caliper','plate','reflector','optic','underside','insignia','tail','lens','reverse','splitter']
geometry={};corners={k:np.array([s*x,.342,z]) for side,s in [('l',1),('r',-1)] for a,z,x in [('f',1.222,.778),('r',-1.228,.755)] for k in [a+side]}
def group(g,m,p,n,ix):
 sel,rev=np.unique(ix,return_inverse=True);geometry.setdefault((g,m),[]).append((p[sel],n[sel],rev.astype('u4').reshape(-1,3)))
def comps(p,ix):
 unique,inv=np.unique(p.round(5),axis=0,return_inverse=True);f=inv.reshape(-1)[ix];g=coo_matrix((np.ones(f.size),(f.flat,np.roll(f,1,axis=1).flat)),shape=(len(unique),len(unique))).tocsr();_,key=connected_components(g,directed=False);cc=key[f[:,0]]
 return [ix[cc==s] for s in np.unique(cc)]
front={k:[] for k in corners}
for i,m,p,n,ix in gltf.data:
 if i in [5,6,22,23]:
  cmp=comps(p,ix)
  if m==1:
   for ff in cmp:
    lo,hi=p[ff].min(axis=(0,1)),p[ff].max(axis=(0,1))
    if hi[0]-lo[0]>.30 and i==5:
     for k in ['rl','rr']:group(k,m,p,n,ff)
    if hi[0]-lo[0]<.30 and i==5:
     for k in ['fl','fr']:group(k,m,p,n,ff)
  elif m==7:
   for k,xyz in corners.items():
    # Geometry includes four source center discs. Separate overlapping wheel-local parts by x offset.
    targets=sorted(cmp,key=lambda f:abs(p[f].mean(axis=(0,1))[0]-.025)) 
    seen=set()
    for f in targets:
     lo,hi=p[f].min((0,1)),p[f].max((0,1));sig=(len(f),round(hi[1]-lo[1],2),round(hi[2]-lo[2],2))
     if sig in seen:continue
     seen.add(sig);P=p.copy();P[:,0]-=(lo[0]+hi[0])/2;P[:,0]=P[:,0]*np.sign(xyz[0])+.052*np.sign(xyz[0]);N=n.copy();N[:,0]*=np.sign(xyz[0]);group(k,m,P,N,f if xyz[0]>0 else f[:,::-1])
  else:
   # Four caliper assemblies are coincident at the source origin. Choose the largest facing +z.
   fs=sorted([f for f in cmp if p[f].mean((0,1))[2]>0],key=len,reverse=True);f=fs[0]
   for k,xyz in corners.items():
    P=p.copy();sgn=np.sign(xyz[0]);P[:,0]=sgn*(P[:,0]+.014);N=n.copy();N[:,0]*=sgn;group(k+'fix',m,P,N,f if sgn>0 else f[:,::-1])
 elif i in [11,12,13,14]:
  target={11:'rl',12:'fr',13:'fl',14:'rr'}[i];group(target,m,p,n,ix)
 else:
  P=p.copy();P[:,1]+=.141
  if m==15:
   for ff in comps(p,ix):
    cc=p[ff].mean((0,1));ma=5 if (abs(cc[2])<1.45 and cc[1]>.70) or (-1.70<cc[2]<-.92 and cc[1]>.79) else (14 if cc[2]<-1.40 and cc[1]>.52 else 15)
    group('body',ma,P,n,ff)
  elif m==11:
   for ff in comps(p,ix):
    cc=p[ff].mean((0,1)); group('body',14 if cc[2]<-1.45 else 11,P,n,ff)
  elif m==2 and i in [7,8,9,10]:group('body',2,P,n,ix)
  elif m==6:
   for ff in comps(p,ix):
    cc=p[ff].mean((0,1));low=p[ff].min((0,1));high=p[ff].max((0,1)); isWing=cc[2]<-1.58 and high[1]>.85 and low[1]>.76
    group('body',6 if not isWing else 17,P,n,ff)
  elif m==16:group('body',12,P,n,ix)  # original untextured alpha cards over air extracts
  elif m==13:continue # no flat branded decals over the rebuilt paint finish
  else:group('body',m,P,n,ix)
raw=bytearray();ent=[];mins=[];maxs=[]
def add(g,m,ps,ns,ix):
 ps=np.concatenate(ps);ns=np.concatenate(ns);ns/=np.maximum(np.linalg.norm(ns,axis=1,keepdims=True),1e-12);inv=np.concatenate(ix)
 assert len(ps)<65536 and np.abs(ps).max()<3.23
 vert=np.hstack([np.rint(ps*10000),np.rint(ns*32767)]).astype('<i2');off=len(raw);raw.extend(vert.tobytes());s=len(raw);raw.extend(inv.astype('<u2').tobytes());ent.append([g,m,off,len(ps),s,inv.size]);world=ps+(corners.get(g[:2],0));mins.append(world.min(0));maxs.append(world.max(0))
for (g,m),pieces in geometry.items():
 ps=[];ns=[];fs=[];cnt=0
 for p,n,f in pieces:
  if cnt+len(p)>65000 and ps:add(g,m,ps,ns,fs);ps=[];ns=[];fs=[];cnt=0
  ps.append(p);ns.append(n);fs.append(f+cnt);cnt+=len(p)
 if ps:add(g,m,ps,ns,fs)
stream=bytearray(raw)
for _,_,v,n,k,l in ent:
 for off,N,s in [(v,n,6),(k,l,1)]:
  aa=np.ndarray((N,s),dtype='<u2',buffer=raw,offset=off).astype('i8');diff=np.diff(aa,axis=0,prepend=np.zeros((1,s),dtype='i8')).astype('<i2').astype('i8');zz=((diff<<1)^(diff>>15)).astype('<u2');stream[off:off+N*s*2]=zz.reshape(N,s,1).view('uint8').transpose(1,2,0).tobytes()
(out/'model.bin.gz').write_bytes(gzip.compress(stream,compresslevel=9,mtime=0))
meta=dict(entries=ent,rawBytes=len(raw),materials=kinds,corners=[dict(id=k,axle='front' if k[0]=='f' else 'rear',sign=int(np.sign(v[0])),r=v[1],xyz=v.tolist()) for k,v in corners.items()],bounds=[np.min(mins,axis=0).round(4).tolist(),np.max(maxs,axis=0).round(4).tolist()])
(out/'meta.mjs').write_text('export default '+json.dumps(meta,separators=(',',':'))+';\n');print(len(raw),sum(e[-1] for e in ent)//3,meta['bounds'],len(ent))
