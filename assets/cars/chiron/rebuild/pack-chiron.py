"""Pack expanded Free Bugatti Chiron -> wheel-relative meter-space Indexed Meshes, 12-byte vertex.
Use expand-meshopt.mjs on the source in CREDITS.md first. Only Python and numpy at build time.
"""
from pathlib import Path
import argparse,gzip,json,struct
import numpy as np
from coachwork_subdivision import refine_coachwork

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('expanded',type=Path)
parser.add_argument('--output',type=Path,default=Path(__file__).resolve().parent.parent)
parser.add_argument('--donor-panels',action='store_true',help='Reproduce the pre-refinement pack for verification')
options=parser.parse_args()
out=options.output
out.mkdir(parents=True,exist_ok=True)
b=options.expanded.read_bytes(); J=struct.unpack_from('<I',b,12)[0];j=json.loads(b[20:20+J]);d=b[28+J:]; assert j['asset']['extras']['author'].startswith('ALIEEEN') and j['asset']['extras']['license']=='CC-BY-4.0'
def acc(i):
 a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];t=np.dtype({5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']]);n={'SCALAR':1,'VEC3':3}[a['type']]
 return np.ndarray((a['count'],n),t,buffer=d,offset=v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',t.itemsize*n),t.itemsize))
def axis(a):return np.stack([-a[...,2],a[...,1],a[...,0]],axis=-1)
def prim(m):
 p=axis(acc(m['attributes']['POSITION']));n=axis(acc(m['attributes']['NORMAL']));ix=acc(m['indices']).reshape(-1,3)
 return p,n,ix
c={n['name'][-2:].lower():axis(np.array(n['translation'])) for n in j['nodes'] if n['name'].startswith('wheel_')}
raw=bytearray(); ent=[]; mins=[];maxs=[]
def write(k,mat,p,n,ix):
 sel,inv=np.unique(ix,return_inverse=True);p=p[sel];n=n[sel];assert len(p)<65536
 norm=np.linalg.norm(n,axis=1,keepdims=True);n=n/np.maximum(norm,1e-9);arr=np.column_stack([np.rint(p*10000),np.rint(n*32767)]).astype('<i2'); assert max(abs(p.flatten()))<3.2
 v=len(raw);raw.extend(arr.tobytes());i=len(raw);raw.extend(inv.astype('<u2').tobytes());ent.append([k,mat,v,len(p),i,ix.size]);world=p+(c[k[:2]] if k[:2] in c else 0);mins.append(world.min(axis=0));maxs.append(world.max(axis=0))
for nd in j['nodes']:
 if 'mesh' not in nd:continue
 k='body' if nd['name']=='body' else nd['name'][-2:].lower()
 for pr in j['meshes'][nd['mesh']]['primitives']:
  mat=pr['material'];p,n,ix=prim(pr)
  if k=='body' and mat==9:
   # Original calipers are painted but on the sprung body. Detach: static wrt spin, rotating wrt steering.
   centres=p[ix].mean(axis=1)
   for k2,xyz in c.items():
    mask=(centres[:,0]*xyz[0]>0)&(centres[:,2]*xyz[2]>0)
    assert mask.any();write(k2+'fix',mat,p-xyz,n,ix[mask])
  else:
   if k=='body' and mat in (0,1) and not options.donor_panels:
    p,n,ix=refine_coachwork(p,n,ix,mat)
   write(k,mat,p,n,ix)
def encode():
 data=bytearray(raw)
 for _,_,v,n,k,l in ent:
  for off,N,s in [(v,n,6),(k,l,1)]:
   a=np.ndarray((N,s),dtype='<u2',buffer=raw,offset=off).astype(np.int64);di=np.diff(a,axis=0,prepend=np.zeros((1,s),dtype=np.int64)).astype('<i2').astype(np.int64);zz=((di<<1)^(di>>15)).astype('<u2');data[off:off+N*s*2]=zz.reshape(N,s,1).view('uint8').transpose(1,2,0).tobytes()
 # Pin the historical gzip OS header so a macOS rebuild matches the
 # original Linux asset byte for byte when --donor-panels is selected.
 packed=bytearray(gzip.compress(data,compresslevel=9,mtime=0))
 packed[9]=3
 return packed
corners=[dict(id=k,axle='front' if k.startswith('f') else 'rear',xyz=np.round(p,6).tolist(),r=round(p[1],6),sign=int(np.sign(p[0]))) for k,p in c.items()]
materials=[m['name'] for m in j['materials']];meta=dict(entries=ent,rawBytes=len(raw),corners=corners,materials=materials,bounds=[np.min(mins,axis=0).round(4).tolist(),np.max(maxs,axis=0).round(4).tolist()])
(out/'model.bin.gz').write_bytes(encode());(out/'meta.mjs').write_text('export default '+json.dumps(meta,separators=(',',':'))+';\n');print(len(raw),sum(e[-1] for e in ent)//3,meta['bounds'],len(ent))
