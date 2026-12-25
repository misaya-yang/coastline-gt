#!/usr/bin/env python3
"""Verify the Blender Chiron refit against an exact baseline pack."""
import argparse
from pathlib import Path
from runpy import run_path

import numpy as np


decode_pack = run_path(str(Path(__file__).with_name('verify-coachwork.py')))['decode_pack']


def area(p, f):
    a,b,c = np.moveaxis(p[f],1,0)
    return np.linalg.norm(np.cross(b-a,c-a), axis=1)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('before', type=Path)
    parser.add_argument('after', type=Path)
    args = parser.parse_args()
    meta,before=decode_pack(args.before)
    candidate,after=decode_pack(args.after)
    assert all(meta[key]==candidate[key] for key in ('bounds','corners','materials'))
    assert before.keys()==after.keys()
    changed={('body',slot) for slot in (0,1,3,7)}
    for key,(v1,f1) in before.items():
        v2,f2=after[key]
        if key not in changed:
            assert np.array_equal(v1,v2) and np.array_equal(f1,f2),key
            continue
        assert len(f1)<len(f2)<len(f1)*1.92, key
        p=v1[:,:3].astype('f4')*.0001
        q=v2[:,:3].astype('f4')*.0001
        assert np.count_nonzero(area(q,f2)<1e-7)<=np.count_nonzero(area(p,f1)<1e-7),key
        moves=[]
        for n in range(0,len(p),64):
            delta=p[n:n+64,None]-q[None]
            moves.extend(np.sqrt(np.sum(delta*delta,axis=2).min(axis=1)))
        assert max(moves)<.024,key
        print(f'{key[1]}: {len(f1)} → {len(f2)} faces, {max(moves)*1000:.2f} mm maximum fitted vertex displacement')
    print('Mounts, original glass, cabin, lights, brakes and donor wheel data are identical.')


if __name__=='__main__':
    main()
