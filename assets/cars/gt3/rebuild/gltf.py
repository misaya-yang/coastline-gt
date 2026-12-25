import struct,sys,json,numpy as np
from scipy.spatial.transform import Rotation
d=open(sys.argv[1],'rb').read();ln=struct.unpack_from('<I',d,12)[0];j=json.loads(d[20:20+ln]);b=d[28+ln:]
def A(idx):
 a=j['accessors'][idx];v=j['bufferViews'][a['bufferView']];n={'VEC2':2,'VEC3':3,'VEC4':4,'SCALAR':1}[a['type']];t=np.dtype({5123:'<u2',5125:'<u4',5126:'<f4',5121:'u1',5122:'<i2',5120:'i1'}[a['componentType']]);r=np.ndarray((a['count'],n),dtype=t,buffer=b,offset=v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',n*t.itemsize),t.itemsize))
 return r/np.iinfo(t).max if a.get('normalized') else r
def objs(idx,mt=np.eye(4)):
 node=j['nodes'][idx]
 if 'matrix' in node: tm=np.array(node['matrix']).reshape(4,4).T
 else:
  tm=np.eye(4);tm[:3,:3]=Rotation.from_quat(node.get('rotation',[0,0,0,1])).as_matrix() @ np.diag(node.get('scale',[1,1,1]));tm[:3,3]=node.get('translation',[0,0,0])
 mt=mt@tm
 if 'mesh' in node:
  for pr in j['meshes'][node['mesh']]['primitives']:
   pos=A(pr['attributes']['POSITION'])@mt[:3,:3].T+mt[:3,3];nor=A(pr['attributes']['NORMAL'])@np.linalg.inv(mt[:3,:3]);ix=A(pr['indices']).astype('u4').reshape(-1,3);yield (node['mesh'],pr.get('material',0),pos,nor,ix)
 for k in node.get('children',[]):yield from objs(k,mt)
data=list(objs(j['scenes'][j.get('scene',0)]['nodes'][0]))
if __name__=='__main__':
 print('materials');print([(i,m.get('pbrMetallicRoughness',{}).get('baseColorFactor'),m.get('alphaMode')) for i,m in enumerate(j['materials'])]);print('scene',len(data),'xyz low/high');print([np.round(np.concatenate([p for _,_,p,_,_ in data]).min(0),3),np.round(np.concatenate([p for _,_,p,_,_ in data]).max(0),3)])
 for i,m,p,n,ix in data:print(i,m,len(ix),' '.join('%.3f'%v for v in p.min(0)),'/', ' '.join('%.3f'%v for v in p.max(0)))
