"""Read Coastline GT's CC BY F40 metre-scale indexed mesh without modifying it."""
import json
import gzip
import hashlib
from pathlib import Path
import numpy as np

ROOT=Path(__file__).resolve().parents[2]/'assets/cars/f40'
ORIGINAL='a0912845926d6a23fccb115d0e639aa76a3af9b87155bb321d3deb45eeafe74b'


def read_vehicle():
    info=json.loads((ROOT/'meta.mjs').read_text().split('export default ')[1].strip().rstrip(';'))
    raw=gzip.decompress((ROOT/'model.bin.gz').read_bytes())
    if len(raw)!=info['rawBytes']:
        raise ValueError('Unexpected F40 stream length')
    decoded=bytearray(raw)
    def lane(offset,count,columns,signed=False):
        words=np.frombuffer(raw,dtype='u1',count=count*columns*2,offset=offset)
        lanes=words.reshape(columns,2,count).astype(np.int64)
        bits=lanes[:,0]+256*lanes[:,1]
        arr=np.cumsum((bits>>1)^-(bits&1),axis=1).T.astype('<i2' if signed else '<u2')
        decoded[offset:offset+arr.nbytes]=arr.tobytes()
        return arr
    pivots={q['id']:q['xyz'] for q in info['corners']}
    vehicle=[]
    for id,(part,slot,v,n,index,l) in enumerate(info['entries']):
        attr=lane(v,n,6,True)
        pos=attr[:,:3].astype(np.float64)*.0001
        normals=attr[:,3:].astype(np.float64)/32767.
        triangles=lane(index,l,1).reshape((-1,3))
        name=info['materials'][slot].get('name',f'Material {slot}')
        pivot=pivots.get(part[:2],(0,0,0))
        vehicle.append((id,slot,part,name,pos+np.asarray(pivot),normals,triangles))
    if hashlib.sha256(decoded).hexdigest()!=ORIGINAL:
        raise ValueError('Body panels no longer match the licensed donor')
    return info,vehicle
