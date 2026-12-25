#!/usr/bin/env python3
"""Compare exact Chiron topology and landmarks before/after a panel rebuild."""
from collections import Counter
import argparse
import gzip
import json
from pathlib import Path

import numpy as np


def decode_pack(path):
    meta=json.loads((path/'meta.mjs').read_text().removeprefix('export default ').strip().removesuffix(';'))
    lane_bytes=gzip.decompress((path/'model.bin.gz').read_bytes())

    def lanes(offset,count,width):
        v=np.frombuffer(lane_bytes,dtype=np.uint8,count=count*width*2,offset=offset)
        v=v.reshape(width,2,count).astype(np.uint32)
        encoded=v[:,0,:]+v[:,1,:]*256
        delta=(encoded>>1).astype(np.int32) ^ -(encoded.astype(np.int32)&1)
        return np.cumsum(delta,axis=1).T.astype(np.int16)

    return meta, {
        (part,material):(lanes(v,n,6),lanes(i,l,1).view(np.uint16).reshape(-1,3))
        for part,material,v,n,i,l in meta['entries']
    }


def measured_edges(vertex_data,faces):
    p=[tuple(v[:3]) for v in vertex_data]
    edges=Counter()
    for tri in faces:
        for i in range(3):
            a,b=p[tri[i]],p[tri[(i+1)%3]]
            edges[tuple(sorted((a,b)))]+=1
    return edges


def valence_boundary(edges):
    return {edge for edge,count in edges.items() if count!=2}


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('before',type=Path)
    parser.add_argument('after',type=Path)
    a=parser.parse_args()
    before,origin=decode_pack(a.before)
    after,candidate=decode_pack(a.after)
    for key in ('corners','bounds','materials'):
        assert before[key]==after[key],key
    assert set(origin)==set(candidate)
    for part in origin:
        p,f=origin[part]
        q,g=candidate[part]
        if part not in [('body',0),('body',1)]:
            assert np.array_equal(p,q) and np.array_equal(f,g),part
            continue
        assert len(f)<len(g)<1.48*len(f),part
        assert {tuple(v) for v in p}.issubset({tuple(v) for v in q}),part
        e1,e2=measured_edges(p,f),measured_edges(q,g)
        assert valence_boundary(e1)==valence_boundary(e2),part
        for axis in range(3):
            assert p[:,axis].min()==q[:,axis].min(),(part,axis)
            assert p[:,axis].max()==q[:,axis].max(),(part,axis)
        displacement=len(g)-len(f)
        print(f"{part}: {displacement} added faces, all donor vertices, extents and edge boundaries preserved")
    print('Wheel, caliper, glass, optics, brightwork, diffuser and cabin entries are byte-identical.')
