#!/usr/bin/env python3
"""Pack the source CC0 stump and forest-floor captures listed in CREDITS.md.

Pass a directory containing the Poly Haven 1K glTF exports and images.
Requires Pillow, NumPy and fast-simplification for the offline conversion.
"""

import argparse
import json
from pathlib import Path
import struct

import fast_simplification
import numpy as np
from PIL import Image


DEST=Path(__file__).resolve().parents[1]/'assets/terrain/woodland-v98'


def rescale(path):
    return Image.open(path).convert('RGB').resize((512,512),Image.Resampling.LANCZOS)


def pack_stump(sources):
    gltf=json.loads((sources/'tree_stump_01_1k.gltf').read_text())
    raw=(sources/'tree_stump_01.bin').read_bytes()
    primitive=gltf['meshes'][0]['primitives'][0]

    def unpack(index, width, dtype):
        a=gltf['accessors'][index]
        view=gltf['bufferViews'][a['bufferView']]
        offset=view.get('byteOffset',0)+a.get('byteOffset',0)
        return np.frombuffer(raw,dtype=dtype,count=a['count']*width,offset=offset).reshape(-1,width)

    position=unpack(primitive['attributes']['POSITION'],3,'<f4')
    normal=unpack(primitive['attributes']['NORMAL'],3,'<f4')
    uv=unpack(primitive['attributes']['TEXCOORD_0'],2,'<f4')
    indices=unpack(primitive['indices'],1,'<u2').reshape(-1,3).astype(np.int32)
    # UV islands already have duplicated boundary vertices. Preserve the
    # seams and gather interpolated attributes from each collapse group.
    _,_,collapses=fast_simplification.simplify(position,indices,
        target_count=3500,return_collapses=True,preserve_border=True)
    vertices,faces,original_to_new=fast_simplification.replay_simplification(
        position.copy(),indices,collapses.astype(np.int32))
    if len(vertices)>=65536 or np.min(original_to_new)<0:
        raise ValueError('Scan simplifies to an unsupported vertex map')
    population=np.bincount(original_to_new,minlength=len(vertices))

    def gather(values):
        return np.column_stack([np.bincount(original_to_new,weights=column,minlength=len(vertices))
            for column in values.T])/population[:,None]

    normals=gather(normal)
    normals/=np.linalg.norm(normals,axis=1,keepdims=True).clip(.0001)
    uvs=gather(uv)
    uvs[:,1]=1-uvs[:,1]
    vertex_dtype=np.dtype([('p','<i2',3),('n','i1',3),('padding','u1'),('uv','<u2',2)])
    points=np.zeros(len(vertices),dtype=vertex_dtype)
    points['p']=np.rint(vertices*3000)
    points['n']=np.rint(normals*127)
    points['uv']=np.rint(uvs.clip(0,1)*65535)
    header=struct.pack('<4sII',b'CLDG',len(vertices),faces.size)
    (DEST/'stump.geo').write_bytes(header+points.tobytes()+faces.astype('<u2').tobytes())
    rescale(sources/'tree_stump_01_diff_1k.jpg').save(DEST/'stump-color.webp',quality=83,method=6)
    rescale(sources/'tree_stump_01_nor_gl_1k.jpg').save(DEST/'stump-normal.webp',quality=83,method=6)
    print(f'Stump mesh {len(vertices)} vertices, {len(faces)} triangles')


def pack_litter(sources):
    rescale(sources/'forest_leaves_02_diff_1k.jpg').save(DEST/'leaf-litter-color.webp',quality=82,method=6)
    red,green,_=rescale(sources/'forest_leaves_02_nor_gl_1k.jpg').split()
    rough=rescale(sources/'forest_leaves_02_rough_1k.jpg').convert('L')
    Image.merge('RGB',(red,green,rough)).save(DEST/'leaf-litter-surface.webp',quality=83,method=6)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sources',type=Path)
    args=parser.parse_args()
    pack_litter(args.sources)
    pack_stump(args.sources)
