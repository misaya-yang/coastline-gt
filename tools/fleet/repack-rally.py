"""Usage: python tools/fleet/repack-rally.py source-dir [output-dir]. NumPy+Pillow; no network.
Sources: kayquer/rally-cars-low-poly-3d-models@70d382085dd75faba353426650068d952a760d0a, CC0.
Transform the static glTF pose and retain the authored paint livery and rolling wheels.
"""
import sys,json,struct,gzip,hashlib,io,math
from pathlib import Path
import numpy as np
from PIL import Image
src=Path(sys.argv[1]);out=Path(sys.argv[2]) if len(sys.argv)>2 else Path(__file__).resolve().parents[2]/'assets/rally'
out.mkdir(exist_ok=True,parents=True)
expected={'coupe_basalto':'962a1c87489615423743ef05f59ef803d1d46359ba1ac2cc85a3f47ba489761f','hatchback_agata':'68078d9b028fc29b5014990623a77baeef5139654225d9225c7f8119cd1bf8d8','wagon_chapada':'155d29b56807c1f4276cef9763819d090a1d8354d376d061a268870a6f76ead4'}
binary=bytearray();models=[]
for name,sha in expected.items():
 fn='rally_'+name+'.glb';f=src/fn
 if not f.is_file():f=src/('rally-'+name.replace('_','-'))/fn
 raw=f.read_bytes();assert hashlib.sha256(raw).hexdigest()==sha
 jlen=struct.unpack_from('<I',raw,12)[0];j=json.loads(raw[20:20+jlen]);data=memoryview(raw)[28+jlen:]
 def blob(view):
  v=j['bufferViews'][view];return data[v.get('byteOffset',0):][:v['byteLength']]
 def acc(i):
  a=j['accessors'][i];v=j['bufferViews'][a['bufferView']]
  tp={5126:'<f4',5123:'<u2',5125:'<u4',5121:'<u1'}[a['componentType']];dims={'VEC3':3,'VEC2':2,'SCALAR':1}[a['type']]
  return np.ndarray((a['count'],dims),dtype=tp,buffer=blob(a['bufferView']),offset=a.get('byteOffset',0),strides=(v.get('byteStride',dims*np.dtype(tp).itemsize),np.dtype(tp).itemsize)).copy()
 # Compact mixed atlas: one original 256² body image, one 128×64 hub image, and a white swatch for physically coloured panels.
 atlas=Image.new('RGB',(512,384),'white')
 for i,xy in [(0,(1,1)),(1,(1,259))]:
  im=Image.open(io.BytesIO(blob(j['images'][i]['bufferView']))).convert('RGB');assert im.size==[(256,256),(128,64)][i]
  atlas.paste(im,xy)
  x,y=xy;w,h=im.size
  atlas.paste(im.crop((0,0,1,h)),(x-1,y));atlas.paste(im.crop((w-1,0,w,h)),(x+w,y));atlas.paste(im.crop((0,0,w,1)),(x,y-1));atlas.paste(im.crop((0,h-1,w,h)),(x,y+h))
 atlas.save(out/(name+'.webp'),quality=95,method=5,exact=True)
 parents={c:i for i,n in enumerate(j['nodes']) for c in n.get('children',[])}
 def offset(i):
  n=j['nodes'][i];assert 'rotation' not in n and 'scale' not in n and 'matrix' not in n
  return np.array(n.get('translation',[0,0,0]))+(offset(parents[i]) if i in parents else 0)
 groups={};wheels=[];bmin=np.array([100.,100.,100.]);bmax=-bmin
 # Preserve visually important exterior wins; leave hidden seats plus initial baked shadow out.
 for i,n in enumerate(j['nodes']):
  if 'mesh' not in n or n['name'] in ('Shadow','Interior'):continue
  key=n['name'];origin=offset(i);wheel=key.startswith('Wheel_')
  part=('wheelL' if key.endswith('L') else 'wheelR') if wheel else 'shell'
  if wheel:wheels.append([part,*origin.tolist()])
  for p in j['meshes'][n['mesh']]['primitives']:
   m=j['materials'][p['material']];mr=m.get('pbrMetallicRoughness',{});idx=acc(p['indices']).reshape(-1)
   if not len(idx):continue
   position=acc(p['attributes']['POSITION'])[idx];norm=acc(p['attributes']['NORMAL'])[idx];aw=position+origin
   bmin=np.minimum(bmin,aw.min(axis=0));bmax=np.maximum(bmax,aw.max(axis=0))
   if wheel and key.startswith('Wheel_R'):continue # each side reuses the identical front/rear mesh
   group=('stop' if key=='Taillights' and m['name']=='Taillights' else part);position=position if wheel else aw
   rgb=np.array(mr.get('baseColorFactor',[1,1,1,1])[:3])
   if m['name']=='Glass':rgb=np.array([.04,.07,.10]) # opaque low-cost rally glazing, not an extra pass
   if 'baseColorTexture' in mr:
    uv=acc(p['attributes']['TEXCOORD_0'])[idx]
    tex=j['textures'][mr['baseColorTexture']['index']]['source']; assert tex in (0,1)
    uv=np.clip(uv,0,1)*([255,255] if tex==0 else [127,63])+([1.5,1.5] if tex==0 else [1.5,259.5]);uv=uv/np.array([512,384])
   else:uv=np.tile([.77,.88],(len(position),1))
   groups.setdefault(group,[]).append([position,norm,uv,np.tile(rgb,(len(position),1))])
 # Match simulator's default capsule independently on x/z. Use the same scaling on y and z so wheel side silhouettes remain circular.
 scale=np.array([1.70/(bmax[0]-bmin[0]),4.06/(bmax[2]-bmin[2]),4.06/(bmax[2]-bmin[2])]);mid=np.array([(bmax[0]+bmin[0])/2,bmin[1],(bmax[2]+bmin[2])/2])
 record={'id':name,'wheels':[],'parts':[],'bounds':[1.7,float((bmax[1]-bmin[1])*scale[1]),4.06]}
 for part,*origin in wheels:record['wheels'].append([part,*np.round((np.array(origin)-mid)*scale,5).tolist()])
 for part,arr in groups.items():
  positions,normals,uv,colors=[np.concatenate(d,axis=0) for d in zip(*arr)]
  positions=(positions-(0 if part.startswith('wheel') else mid))*scale
  normals=normals/scale;normals/=np.maximum(1e-8,np.linalg.norm(normals,axis=1,keepdims=True))
  code=np.column_stack([np.round(4096*positions),np.round(127*normals),np.round(65535*np.clip(uv,0,1)),np.round(255*np.clip(colors,0,1))]).astype(np.int32)
  verts,indices=np.unique(code,axis=0,return_inverse=True);v=len(verts);assert v<65536
  block=b''.join([verts[:,:3].astype('<i2').tobytes(),verts[:,3:6].astype('i1').tobytes(),verts[:,6:8].astype('<u2').tobytes(),verts[:,8:].astype('u1').tobytes(),indices.astype('<u2').tobytes()])
  record['parts'].append([part,len(binary),v,len(indices)]);binary.extend(block)
 models.append(record)
(out/'grid.json').write_text(json.dumps(models,separators=(',',':'))+'\n')
(out/'grid.bin.gz').write_bytes(gzip.compress(bytes(binary),compresslevel=9,mtime=0))
print([(m['id'],m['bounds'],m['parts'],m['wheels']) for m in models]);print('mesh bytes',(out/'grid.bin.gz').stat().st_size)
