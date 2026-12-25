"""Repack the open CC-BY-4.0 Ferrari F40. Usage: python pack.py ferrari_f40.glb (numpy)."""
from pathlib import Path
import sys,struct,hashlib,json,gzip
import numpy as np
root=Path(__file__).resolve().parent
d=Path(sys.argv[1]).read_bytes(); assert hashlib.sha256(d).hexdigest()=='a1ec281f1c219c049ecd07e4ef20c69d26c233b6270614743ca015a7f5713674'
jlen=struct.unpack_from('<I',d,12)[0];j=json.loads(d[20:20+jlen]);buf=d[28+jlen:]
assert j['asset']['extras']['author'].startswith('Black Snow') and 'CC-BY-4.0' in j['asset']['extras']['license']
def a(i):
 ac=j['accessors'][i];v=j['bufferViews'][ac['bufferView']];typ={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[ac['componentType']]
 n={'VEC3':3,'SCALAR':1,'VEC2':2}[ac['type']];dtype=np.dtype(typ)
 return np.ndarray((ac['count'],n),dtype,buffer=buf,offset=v.get('byteOffset',0)+ac.get('byteOffset',0),strides=(v.get('byteStride',n*dtype.itemsize),dtype.itemsize))
def axes(v):return np.column_stack((v[:,0],v[:,2],-v[:,1]))
def mesh(i):
 p=j['meshes'][i]['primitives'][0];return p['material'],axes(a(p['attributes']['POSITION'])),axes(a(p['attributes']['NORMAL'])),a(p['indices']).astype('u4').reshape(-1,3)
corners={}; parts=[]; raw=bytearray()
tyres=[mesh(i)[1] for i in (35,36,37,38)];floor=min(p[:,1].min() for p in tyres)
for p in tyres:
 ctr=(p.max(axis=0)+p.min(axis=0))/2;id=('f' if ctr[2]>0 else 'r')+('l' if ctr[0]>0 else 'r');corners[id]=ctr
ctrZ=np.mean([x[2] for x in corners.values()]);origin=np.array([0,floor,ctrZ])
def write(g,mat,pos,n,ix):
 idx,inv=np.unique(ix,return_inverse=True);p=pos[idx];nor=n[idx];norm=np.linalg.norm(nor,axis=1,keepdims=True);nor=nor/np.maximum(norm,1.e-8)
 packed=np.hstack((np.rint(p*10000),np.rint(nor*32767))).astype('<i2'); assert max(abs(p.flatten())) < 3.1 and len(idx)<65536
 v=len(raw);raw.extend(packed.tobytes());k=len(raw);raw.extend(inv.astype('<u2').tobytes());parts.append([g,mat,v,len(p),k,ix.size])
for i in range(len(j['meshes'])):
 mat,pos,n,ix=mesh(i)
 if mat in (1,19,27):
  centres=pos[ix].mean(axis=1)
  for key,c in corners.items():
   mask=(centres[:,2]*c[2]>0)&(centres[:,0]*c[0]>0)
   if mask.any():write(key+('fix' if mat==1 else ''),mat,pos-c,n,ix[mask])
 else:write('body',mat,pos-origin,n,ix)
meta={'entries':parts,'rawBytes':len(raw),'corners':[],'materials':j['materials']}
for key,c in corners.items():
 p=c-origin;meta['corners'].append(dict(id=key,axle='front' if key[0]=='f' else 'rear',sign=int(np.sign(c[0])),r=round(p[1],5),xyz=p.round(5).tolist()))
out=bytearray(raw)
for off,n,s,w in [(v,n,6,2) for _,_,v,n,_,_ in parts]+[(i,l,1,2) for _,_,_,_,i,l in parts]:
 a=np.ndarray((n,s),dtype='<u2',buffer=raw,offset=off).astype(np.int64)
 diff=np.diff(a,axis=0,prepend=np.zeros((1,s),dtype=np.int64)).astype('<i2').astype(np.int64)
 z=((diff<<1)^(diff>>15)).astype('<u2')
 out[off:off+n*s*w]=z.reshape(n,s,1).view('uint8').transpose(1,2,0).tobytes()
(root/'model.bin.gz').write_bytes(gzip.compress(out,compresslevel=6,mtime=0));(root/'meta.mjs').write_text('export default '+json.dumps(meta,separators=(',',':'))+';\n');print(len(raw),sum(p[-1] for p in parts)//3,meta['corners'])
