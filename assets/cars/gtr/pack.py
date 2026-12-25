import json,numpy as np,struct
from pathlib import Path
import sys,gzip,hashlib
# python pack.py /directory/containing/scene.gltf and scene.bin
root=Path(sys.argv[1]); outdir=Path(__file__).resolve().parent
assert hashlib.sha256((root/'scene.gltf').read_bytes()).hexdigest()=='9842700cd89943918dcf09e1ff750722049783338cc4cd4802b077642915c1f0'
assert hashlib.sha256((root/'scene.bin').read_bytes()).hexdigest()=='be2f404522abba1d7c9e502680a3a96f5c39204372044dcfdf9f93238a5f3dac'
j=json.loads((root/'scene.gltf').read_text());b=(root/'scene.bin').read_bytes()
def a(i):
 ac=j['accessors'][i];v=j['bufferViews'][ac['bufferView']];typ={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[ac['componentType']]
 n={'VEC3':3,'SCALAR':1,'VEC2':2,'VEC4':4}[ac['type']];dtype=np.dtype(typ)
 return np.ndarray((ac['count'],n),dtype,buffer=b,offset=v.get('byteOffset',0)+ac.get('byteOffset',0),strides=(v.get('byteStride',n*dtype.itemsize),dtype.itemsize))
out=[]
def dfs(i,world,parentName=''):
 node=j['nodes'][i];M=np.array(node.get('matrix',np.eye(4).reshape(-1).tolist())).reshape(4,4).T;world=world@M
 if 'mesh' in node:
  for part in j['meshes'][node['mesh']]['primitives']:
   verts=a(part['attributes']['POSITION'])@world[:3,:3].T+world[:3,3];normal=a(part['attributes']['NORMAL'])@np.linalg.inv(world[:3,:3]);normal/=np.maximum(np.linalg.norm(normal,axis=1,keepdims=True),1e-12);ix=a(part['indices']).reshape(-1,3)
   if np.linalg.det(world[:3,:3])<0:ix=ix[:,[0,2,1]]
   m=part.get('material');out.append((parentName,node.get('name'),m,verts,normal,ix))
 for n in node.get('children',[]):dfs(n,world,node.get('name'))
dfs(0,np.eye(4))
from collections import defaultdict
sources=defaultdict(list)
corners=[]; raw=bytearray(); groups=[]; rows=[]
for g,n,m,v,no,ix in out:
 if m!=48:continue
 c=(v.min(0)+v.max(0))/2
 corners.append({'id':('f' if c[2]>0 else 'r')+('l' if c[0]>0 else 'r'),'axle':'front' if c[2]>0 else 'rear','sign':int(np.sign(c[0])), 'r':float((v[:,1].max()-v[:,1].min())/2),'xyz':c.tolist()})
origin=np.array([np.mean([c['xyz'][0] for c in corners]),min(c['xyz'][1]-c['r'] for c in corners),np.mean([c['xyz'][2] for c in corners])]);canonical=np.array(next(c['xyz'] for c in corners if c['id']=='rl'))
for c in corners:
 c['xyz']=np.round(np.array(c['xyz'])-origin,5).tolist();c['r']=round(c['r'],5)
def writepart(key,m,p,n,ix):
 idx,inv=np.unique(ix,return_inverse=True);src=np.hstack([np.rint(p[idx]*10000),np.rint(n[idx]*32767)]).astype('<i2')
 # Exact interleaved-vertex welding after unused UV/tangent stripping.
 vv,back=np.unique(src,axis=0,return_inverse=True);ii=back[inv].reshape(-1,3)
 keep=(ii[:,0]!=ii[:,1])&(ii[:,1]!=ii[:,2])&(ii[:,0]!=ii[:,2]);ii=ii[keep]
 if len(ii):sources[key,m].append((vv,ii))
shortcuts={'glass':'glass'}
for g,n,m,v,no,ix in out:
 if m==21 or m in (48,49,50,51,52):
  # The rear-left source is already straight (front wheels are posed ~30 degrees).
  # This vehicle has one four-corner rim/tire casting; mirror its handedness at mount.
  if v[:,0].mean()<0 or v[:,2].mean()>0:continue
  key='brake' if m==52 else 'wheel'; writepart(key,m,v-canonical,no,ix);continue
 if g.startswith(('r35_turbos','r35_engbay','r35_engine','r35_transmission','r35_transfercase','r35_halfshaft','r35_swaybar','r35_lowerarm','r35_diff','r35_driveshaft','r35_tierod','r35_hub','r35_subframe','r35_signalstalk','r35_needle','r35_shock','r35_spring','r35_strut','r35_steeringbox')):continue
 if m in (8,14,17,35,36,37,38,39,40,41,42,45,46):continue # tiny badges/dials cannot be rendered without image alpha
 if g=='r35_headlight_R':continue # duplicate of 2012 lamp; keep both matching L/R 2012 optics
 if m==30 and 'headlightglass' in g:m=53
 if g=='r35_roof_cf' and m==0:m=54
 if m==23:
  # clear inner lamp vs red lens: split at medians of the two physically separate housings
  X=np.abs(v[ix].mean(1)[:,0]);inner=X<.56
  writepart('body',55,v-origin,no,ix[inner]);writepart('body',23,v-origin,no,ix[~inner]);continue
 writepart('body',m,v-origin,no,ix)
for (key,m),items in sorted(sources.items()):
 verts=[];idxs=[];nv=0
 def flush():
  global verts,idxs,nv
  if not nv:return
  v=np.vstack(verts);i=np.concatenate(idxs).astype('<u2');off=len(raw);raw.extend(v.tobytes());off2=len(raw);raw.extend(i.tobytes());groups.append([key,m,off,nv,off2,i.size]);rows.extend([(off,nv,6,2),(off2,i.size,1,2)]);verts=[];idxs=[];nv=0
 for vv,ii in items:
  assert len(vv)<65535
  if nv+len(vv)>65535:flush()
  verts.append(vv);idxs.append(ii.reshape(-1)+nv);nv+=len(vv)
 flush()
enc=bytearray(raw)
for off,n,s,w in rows:
 ar=np.ndarray((n,s),dtype='<u2',buffer=raw,offset=off).astype(np.int64)
 d=np.diff(ar,axis=0,prepend=np.zeros((1,s),dtype=np.int64)).astype('<i2').astype(np.int64);u=((d<<1)^(d>>15)).astype('<u2')
 enc[off:off+n*s*w]=u.reshape(n,s,1).view('uint8').transpose(1,2,0).tobytes()
meta={'entries':groups,'rawBytes':len(raw),'corners':corners,'sha256':hashlib.sha256(raw).hexdigest()}
(outdir/'model.bin.gz').write_bytes(gzip.compress(enc,compresslevel=8,mtime=0));(outdir/'meta.mjs').write_text('export default '+json.dumps(meta,separators=(',',':'))+';\n')
print('raw',len(raw),'compressed',(outdir/'model.bin.gz').stat().st_size,'corners',corners,'triangles instanced',sum((4 if a[0]!='body' else 1)*a[-1] for a in groups)//3)
