"""Reproduce the selected models from their credited source GLBs. Dependencies: numpy, scipy, fast-simplification==0.2.0. Usage: python tools/fleet/repack-v9-audi-amg.py SOURCE.GLB assets/cars/r8 (or assets/cars/amggt)."""
# Pack an attributed GLB, retaining source geometry by material and wheel group.
import sys,struct,os,json,math,gzip,hashlib
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation
class GLB:
 def __init__(self,fn):
  data=Path(fn).read_bytes();n=struct.unpack_from('<I',data,12)[0];self.j=json.loads(data[20:20+n]);self.buf=data[28+n:];self.parts=[];self.fn=fn
  self.h=hashlib.sha256(data).hexdigest()
  for i in self.j['scenes'][self.j.get('scene',0)]['nodes']:self.node(i,np.eye(4),'')
 def acc(self,i):
  a=self.j['accessors'][i];v=self.j['bufferViews'][a['bufferView']];t={5126:'<f4',5125:'<u4',5122:'<i2',5123:'<u2',5121:'u1',5120:'i1'}[a['componentType']];k={'VEC4':4,'VEC3':3,'SCALAR':1,'VEC2':2}[a['type']];d=np.dtype(t);return np.ndarray((a['count'],k),d,self.buf,v.get('byteOffset',0)+a.get('byteOffset',0),(v.get('byteStride',k*d.itemsize),d.itemsize))
 def node(self,i,parent,path):
  node=self.j['nodes'][i];n=node.get('name','');path=(path+'/'+n) if path else n
  if 'matrix'in node:m=np.array(node['matrix']).reshape(4,4).T
  else:
   m=np.eye(4);m[:3,:3]=Rotation.from_quat(node.get('rotation',[0,0,0,1])).as_matrix()@np.diag(node.get('scale',[1,1,1]));m[:3,3]=node.get('translation',[0,0,0])
  mat=parent@m
  if 'mesh' in node:
   for pr in self.j['meshes'][node['mesh']]['primitives']:
    a=pr['attributes'];P=self.acc(a['POSITION'])@mat[:3,:3].T+mat[:3,3];N=self.acc(a['NORMAL'])@np.linalg.inv(mat[:3,:3]);N/=np.maximum(np.linalg.norm(N,axis=1)[:,None],1e-8)
    F=self.acc(pr['indices']).astype('u4').reshape(-1,3) if 'indices'in pr else np.arange(len(P)).reshape(-1,3)
    if np.linalg.det(mat[:3,:3])<0:F=F[:,[0,2,1]]
    self.parts.append([n,pr.get('material',0),P,N,F])
  for child in node.get('children',[]):self.node(child,mat,path)
 def summary(self):
  print('ASSET',self.j['asset'],self.h,'bounds',np.round(np.array([np.concatenate([q[2]for q in self.parts]).min(0),np.concatenate([q[2]for q in self.parts]).max(0)]),3))
  for i,(n,m,p,nn,f) in enumerate(self.parts): print(i,m,self.j['materials'][m].get('name'),n[:30],len(f),np.round(p.min(0),2),np.round(p.max(0),2))

import sys,os,json,struct,gzip,math
from pathlib import Path
from collections import defaultdict
import numpy as np
root=Path(sys.argv[2]);model=root.name;g=GLB(sys.argv[1]);parts=g.parts
TIRES={'r8':{34},'amggt':set()};paint=0xf6aa20 if model=='r8' else 0x20614d
mats=dict(coat=[paint,.54,.27,1],blade=[0x272b2e,.58,.32,.28],black=[0x13191d,.38,.47,0],under=[0x171a1e,.07,.76,0],glass=[0x24323c,.33,.14,1],chrome=[0x9ca8aa,.83,.27,0],alloy=[0x93999c if model=='r8'else 0x736f67,.77,.32,.24],tyre=[0x25282d,.04,.81,0],rotor=[0x606770,.69,.49,0],caliper=[0xc32e22 if model=='r8'else 0xe0a122,.34,.34,.3],optic=[0xbac8cf,.36,.17,.6,0xa9d4e5,.29],stop=[0x7c1922,.22,.28,.55,0xf51f25,.52],reverse=[0x565e61,.39,.23,.5,0xd8f4ff,0],amber=[0xd47921,.38,.30,.2],trim=[0x303538,.54,.44,0])
mats['lens']=[0xb7c2ca,.06,.12,.74];assert g.h=={'r8':'fda3d6d1307d87610ceaa98b8ef327e60fb84197f3b5c58b6ddd6cea0a3883e2','amggt':'28efb2e0cd593d8b02103fd051a826b5eb35e0314baa3f4a5df8c58de561080b'}[model], 'This conversion matches the pinned original GLB only'
assert g.j['asset']['extras']['license'].startswith('CC-BY-4.0')
readpart=parts.copy()
if model=='r8':
 scale=4.43/9.122;rotate=lambda p:p
 ids={0:'black',1:'glass',2:'chrome',3:'optic',4:'chrome',5:'under',6:'lens',7:'optic',8:'black',9:'blade',10:'under',11:'blade',12:'stop',13:'black',14:'blade',15:'black',16:'coat',17:'stop',18:'tyre'}
 def kind(i,n,m):
  if i==10:return 'coat','body'
  if 34<=i<=40:return ('tyre' if i==34 else 'alloy'),'spin'
  return ids.get(m,'under'),'body'
 # Three different radial grids for wheel tread, brake rotor and distinct calipers.
 tires=[34]; rearLamp=True; coreAr=0
else:
 cfg=json.loads('{"scale": 0.33377020474329594, "basis": [[0.21901685126378428, -0.0, 0.975721076364807], [0.0, 1.0, 0.0], [-0.975721076364807, 0.0, 0.21901685126378428]], "mats": {"0": "under", "1": "coat", "2": "under", "3": "black", "4": "blade", "5": "caliper", "6": "chrome", "7": "alloy", "8": "chrome", "9": "glass", "10": "stop", "11": "stop", "12": "trim", "13": "optic", "14": "chrome", "15": "chrome", "16": "optic", "17": "under", "18": "stop", "19": "stop", "20": "tyre", "21": "amber", "22": "amber", "23": "chrome", "24": "lens", "25": "black", "26": "black", "27": "lens", "28": "glass", "29": "reverse"}, "tires": [23], "exclude": [0], "wheels": [10, 23], "calipers": [8], "reverse": [0.51, 0.73, -2.1], "exhaust": [0.61, 0.3, -2.13]}');scale=cfg['scale'];basis=np.array(cfg['basis']);rotate=lambda p:p@basis.T;ids=cfg['mats'];tires=cfg['tires']
 def kind(i,n,m):
  mat=ids.get(str(m),'black')
  if i in cfg.get('exclude',[]):return None,None
  if i in cfg.get('lampParts',{}):mat=cfg['lampParts'][str(i)]
  tag='spin' if i in cfg['wheels'] else 'fix' if i in cfg['calipers'] else 'body'
  return mat,tag
for i,p in enumerate(parts):p[2]=rotate(p[2])*scale;p[3]=rotate(p[3])
if model=='amggt':
 # The original artist posed the two front wheels with 25–30 degrees of steering.
 # Use individual tyre principal axes (not body axes) to return all four assemblies to straight ahead.
 from scipy.sparse import coo_matrix
 from scipy.sparse.csgraph import connected_components
 TP=parts[23][2];TF=parts[23][4];_,idx,inv=np.unique(np.round(TP,5),axis=0,return_index=True,return_inverse=True);inv=inv.reshape(-1);iF=inv[TF];AA=coo_matrix((np.ones(iF.size),(iF.reshape(-1),iF[:,[1,2,0]].reshape(-1))),shape=(len(idx),len(idx)));_,labels=connected_components(AA,directed=False);counts=np.bincount(labels);wheels=[]
 for el in np.argsort(counts)[::-1][:4]:
  P=TP[idx[labels==el]];ctr=(P.min(0)+P.max(0))*.5;cov=np.cov(P,rowvar=False);_,V=np.linalg.eigh(cov);ax=V[:,0];ax*=1 if ax[0]>0 else -1;ang=np.arctan2(ax[2],ax[0]);co,si=np.cos(ang),np.sin(ang);R=np.array([[co,0,si],[0,1,0],[-si,0,co]])
  wheels.append((ctr,R));print('authored wheel yaw deg:',round(ang*180/np.pi,2),flush=True)
 for i in [8,10,23]:
  P=parts[i][2];N=parts[i][3];near=np.argmin([np.sum((P-C)**2,axis=1) for C,R in wheels],axis=0)
  for j,(ctr,R)in enumerate(wheels):
   ix=near==j;P[ix]=(P[ix]-ctr)@R.T+ctr;N[ix]=N[ix]@R.T
alltyre=np.concatenate([parts[i][2] for i in tires]);midx,_,midz=(alltyre.min(0)+alltyre.max(0))*.5
corn=[];wv={}
for front in [True,False]:
 for side in [-1,1]:
  ps=alltyre[((alltyre[:,2]>midz)==front)&((alltyre[:,0]>midx)==(side==1))]
  c=(ps.min(0)+ps.max(0))/2;r=(ps[:,1].max()-ps[:,1].min())*.5
  k=('f' if front else 'r')+('l'if side==1 else 'r');wv[k]=(c,r);corn.append({'id':k,'axle':'front'if front else 'rear','sign':side,'r':round(r,5)})
origin=np.array([midx,min(c[1]-r for c,r in wv.values()),np.mean([c[2]for c,r in wv.values()])])
for q in corn:q['xyz']=(wv[q['id']][0]-origin).round(5).tolist()
# Keep genuine authored normals (including hard-edge discontinuities). Spatially cluster coplanar
# bevel runs, preserving disconnected materials, grazing highlights and the source outline.
def decimate(P,N,F,cell):
 if not cell:return P,N,F
 bins=np.rint(P/cell).astype('i4')
 # Sharply discontinuous face normals cannot be averaged together, especially grille slats and rims.
 nr=np.where(N<-.76,-2,np.where(N<-.23,-1,np.where(N>.76,2,np.where(N>.23,1,0)))).astype('i4')
 k=np.ascontiguousarray(np.c_[bins,nr]);idx,inv=np.unique(k.view(np.dtype((np.void,k.dtype.itemsize*k.shape[1]))),return_inverse=True);inv=inv.reshape(-1);cnt=np.bincount(inv)
 F=inv[F];keep=(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,2]!=F[:,0]);F=F[keep]
 if not F.size:return np.empty((0,3)),np.empty((0,3)),np.empty((0,3),'i4')
 P=np.stack([np.bincount(inv,weights=c)/cnt for c in P.T],-1);N=np.stack([np.bincount(inv,weights=c)/cnt for c in N.T],-1);N=N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-7)
 # Cull doubled coincident triangles introduced from collapsing neighbouring tessellation.
 _,pick=np.unique(np.sort(F,axis=1),axis=0,return_index=True);F=F[np.sort(pick)]
 return P,N,F
def qem(P,N,F,goal):
 if len(F)<=goal or len(P)<100:return P,N,F
 import fast_simplification as fs
 from scipy.spatial import cKDTree
 pp,ff=fs.simplify(np.ascontiguousarray(P),np.ascontiguousarray(F,dtype=np.int32),target_count=int(goal),agg=6)
 _,ii=cKDTree(P).query(pp,k=min(len(P),5))
 # Weight source per-vertex split normals by distance; zeros pick the closest original.
 ds=np.linalg.norm(P[ii]-pp[:,None],axis=-1); ww=1/(.000001+ds)**2;nn=np.sum(N[ii]*ww[:,:,None],axis=1);nn=nn/np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-9)
 return pp,nn,ff
group=defaultdict(list)
def add(key,mat,P,N,F):
 if not len(F):return
 idx,inv=np.unique(F.reshape(-1),return_inverse=True);group[(key,mat)].append((P[idx],N[idx],inv.reshape(-1,3)))
for i,(n,m,P,N,F) in enumerate(parts):
 mat,kindv=kind(i,n,m)
 if mat is None:continue
 if model=='amggt' and i==26:
  # Source Object_31 has wheel spokes and separate chrome badges/trim.
  # Straighten the spokes with each tyre; the remaining chrome stays on the body.
  selected=np.zeros(len(F),dtype=bool)
  for key,(center,radius) in wv.items():
   authored,R=min(wheels,key=lambda wheel:np.linalg.norm(wheel[0]-center))
   local=(P-authored)@R.T
   points=local[F]
   within=(np.linalg.norm(points[:,:,1:],axis=-1)<radius*1.09)&(np.abs(points[:,:,0])<.21)
   faces=within.all(axis=1)
   assert faces.sum()==1466 and not (faces&selected).any(), (key,faces.sum())
   add(key,'alloy',local+authored-center,N@R.T,F[faces])
   selected|=faces
  F=F[~selected]
 cell={'coat':.010,'glass':.009,'blade':.013,'alloy':.0120,'chrome':.013,'under':.016,'black':.014,'optic':.007,'stop':.007,'tyre':.010}.get(mat,.011)
 if len(F)<7500:cell*=.65
 if model=='r8' and i in (1,2,3):cell=.009
 # The R8 paint spans several source primitives. Simplifying these pieces
 # independently opened visible cracks in the tailgate and rear bumper.
 keep_coachwork=model=='r8' and mat=='coat'
 if not keep_coachwork:P,N,F=decimate(P,N,F,cell)
 orig=len(parts[i][4]); goal=(max(550,min(16000,orig*.18)) if model=='r8' else max(450,min(13000,orig*.47)))
 if mat=='glass':goal=min(goal,2600)
 if model=='r8' and i in (1,2,3):goal=520
 if model=='r8' and i in (35,36,37,38,39,40):goal=max(1500,orig*.084)
 if model=="r8" and not keep_coachwork:P,N,F=qem(P,N,F,goal)
 if kindv=='body':
  if model=='amggt' and m==28:
   z=P[F,2].mean(1)-origin[2];probe=(z>1.42)|(z<-1.86)
   add('body','lens',P-origin,N,F[probe]);add('body','glass',P-origin,N,F[~probe])
  else:add('body',mat,P-origin,N,F)
 else:
  fc=P[F].mean(1)
  for k,(c,r) in wv.items():
   mask=((fc[:,2]>midz)==(k[0]=='f'))&((fc[:,0]>midx)==(k[1]=='l'))
   add(k+('fix'if kindv=='fix'else ''),mat,P-c,N,F[mask])
def patch(key,mat,rows):
 ar=np.array(rows);a,b,_=ar.shape;F=[]
 for y in range(a-1):
  for x in range(b-1):
   t=y*b+x;F+= [[t,t+1,t+b],[t+1,t+b+1,t+b]]
 P=ar.reshape(-1,3);F=np.array(F);N=np.zeros_like(P);nf=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])
 for c in range(3):np.add.at(N,F[:,c],nf)
 N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-8);add(key,mat,P,N,F)
# Clean unbranded replacement hardware for models without individually separated brakes.
for c in corn:
 k=c['id'];r=c['r'];side=c['sign'];hub=wv[k][0];Ps=alltyre[((alltyre[:,2]>midz)==(k[0]=='f'))&((alltyre[:,0]>midx)==(side==1))]
 outer=np.max(np.abs(Ps[:,0]-hub[0]));depth=outer-.062;R=r*.622;theta=np.linspace(0,2*np.pi,37)
 if not any(a==k and b=='rotor'for a,b in group):
  patch(k,'rotor',[[[side*x,rs*np.cos(t),rs*np.sin(t)]for rs,x in [[r*.17,depth-.012],[R*.96,depth-.012],[R,depth-.007],[R,depth],[r*.17,depth],[r*.17,depth-.012]]] for t in theta])
 if not any(a==k+'fix' for a,b in group):
  # Circumferential multi-piston casting embraces the disc; it stays fixed when the tyre rolls.
  a0=(-1.11 if k[0]=='f' else 1.12); ph=np.linspace(-.34,.34,12)
  patch(k+'fix','caliper',[[[side*(depth+.011+x),rr*np.cos(a0+a),rr*np.sin(a0+a)]for rr,x in [[R*.76,-.011],[R*.70,.004],[R*.77,.017],[R*.96,.02],[1.015*R,.008],[1.015*R,-.023],[R*.79,-.025],[R*.76,-.011]]]for a in ph])
# Tiny luminous reverse strips live at the actual tail light flanks, with a separate live circuit.
if model=='r8':
 for s in (-1,1):
  ox,oy,oz=s*.69,.705,-1.967;patch('body','reverse',[[[ox+s*.055*t,oy+.009*j,oz+.04*t]for t in [-1,0,1]] for j in [-1,1]])
else:
 for s in (-1,1):
  ox,oy,oz=cfg['reverse'];ox*=s;patch('body','reverse',[[[ox+s*.034*t,oy+.008*j,oz+.014*t]for t in [-1,0,1]] for j in [-1,1]])
entries=[];raw=bytearray()
def output(key,mat,P,N,F):
 unique,inv=np.unique(F.reshape(-1),return_inverse=True)
 if len(unique)>=65000:
  mid=len(F)//2;output(key,mat,P,N,F[:mid]);output(key,mat,P,N,F[mid:]);return
 P=P[unique];N=N[unique];N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1.e-8)
 assert np.isfinite(P).all()and np.max(np.abs(P))<3.2 and np.isfinite(N).all(),(key,mat,P.min(0),P.max(0))
 a=len(raw);raw.extend(np.rint(np.concatenate([P*10000,N*32767],1)).astype('<i2').tobytes());b=len(raw);raw.extend(inv.astype('<u2').tobytes());entries.append([key,mat,a,len(P),b,len(inv)])
for (key,mat),arr in group.items():
 ps=[];ns=[];fs=[];off=0
 for P,N,F in arr:ps.append(P);ns.append(N);fs.append(F+off);off+=len(P)
 positions,normals,faces=np.concatenate(ps),np.concatenate(ns),np.concatenate(fs)
 if model=='r8' and key=='body' and mat=='coat':
  # The authored paint pieces overlap in the converted mesh. Cull coincident
  # faces even when split normals leave the coincident corners at different indices.
  _,vertex_keys=np.unique(np.rint(positions*10000).astype('<i2'),axis=0,return_inverse=True)
  _,keep=np.unique(np.sort(vertex_keys.reshape(-1)[faces],axis=1),axis=0,return_index=True)
  faces=faces[np.sort(keep)]
 output(key,mat,positions,normals,faces)
out=bytearray(raw)
for off,n,s in [(a,n,6)for k,m,a,n,b,l in entries]+[(b,l,1)for k,m,a,n,b,l in entries]:
 x=np.ndarray((n,s),dtype='<u2',buffer=raw,offset=off).astype('i8');d=np.diff(x,axis=0,prepend=np.zeros((1,s),dtype='i8')).astype('<i2').astype('i8');z=((d<<1)^(d>>15)).astype('<u2');out[off:off+n*s*2]=z.reshape(n,s,1).view('uint8').transpose(1,2,0).tobytes()
axes=[]
for axle in ['front','rear']:
 pair=[q for q in corn if q['axle']==axle];axes.append(dict(z=round(np.mean([q['xyz'][2]for q in pair]),5),halfTrack=round(np.mean([abs(q['xyz'][0])for q in pair]),5),r=round(np.mean([q['r']for q in pair]),5)))
P=np.concatenate([a[2] for i,a in enumerate(parts) if model=="r8" or i not in cfg["exclude"]]);foot=dict(length=round(float(P[:,2].max()-P[:,2].min()),5),width=round(float(P[:,0].max()-P[:,0].min()),5),model=model,axles=axes)
exh=([.66,.352,-2.028]if model=='r8'else cfg['exhaust'])
meta=dict(model=model,rawBytes=len(raw),corners=corn,footprint=foot,source=g.j['asset']['extras'],digest=g.h,materials={k:v for k,v in mats.items() if any(m==k for _,m in group)},entries=entries,cast=['coat','tyre','alloy','blade'],exhaust=exh)
Z=gzip.compress(out,compresslevel=6,mtime=0);(root/'model.bin.gz').write_bytes(Z);(root/'meta.mjs').write_text('export default '+json.dumps(meta,separators=(',',':'),ensure_ascii=False)+';\n')
print('DONE',model,'triangles',sum(q[-1]//3 for q in entries),'draws',len(entries),'bytes',len(Z), 'axes',axes,'footprint',foot,flush=True)
