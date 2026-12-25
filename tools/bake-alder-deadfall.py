#!/usr/bin/env python3
"""Pack two CC0 Poly Haven trunk scans listed in woodland-v98/CREDITS.md."""
import argparse
import gzip
import json
from pathlib import Path
import struct

import fast_simplification
import numpy as np
from PIL import Image


ROOT = Path(__file__).resolve().parents[1] / 'assets/terrain/woodland-v98'


def pack_folder(folder, name, label):
    spec = json.loads((folder / f'{name}_1k.gltf').read_text())
    raw = (folder / f'{name}.bin').read_bytes()
    prim = spec['meshes'][0]['primitives'][0]

    def read(number, width, dtype):
        accessor = spec['accessors'][number]
        view = spec['bufferViews'][accessor['bufferView']]
        offset = accessor.get('byteOffset', 0) + view.get('byteOffset', 0)
        return np.frombuffer(raw, dtype=dtype, count=width * accessor['count'], offset=offset).reshape(-1, width)

    pos = read(prim['attributes']['POSITION'], 3, '<f4').copy()
    normal = read(prim['attributes']['NORMAL'], 3, '<f4')
    uv = read(prim['attributes']['TEXCOORD_0'], 2, '<f4')
    size = spec['accessors'][prim['indices']]['componentType']
    faces = read(prim['indices'], 1, '<u2' if size == 5123 else '<u4').reshape(-1, 3).astype(np.int32)
    # Positive X follows the trunk, with Y zero at the foot of the bark and
    # the orthogonal axes centered at the scan's own metre-scale bounds.
    pos[:, [0, 2]] -= (pos[:, [0, 2]].min(0) + pos[:, [0, 2]].max(0)) * .5
    pos[:, 1] -= pos[:, 1].min()
    for tier,count in enumerate((10800, 3600)):
        _, _, collapses = fast_simplification.simplify(pos.copy(), faces.copy(),
            target_count=count, return_collapses=True, preserve_border=tier == 0)
        points, out, remap = fast_simplification.replay_simplification(pos.copy(), faces.copy(), collapses.astype(np.int32))
        weights = np.bincount(remap, minlength=len(points))
        if len(points) >= 65536 or np.min(remap) < 0 or np.any(weights < 1):
            raise ValueError(name + ': unsupported vertex map')

        def gather(values):
            return np.column_stack([np.bincount(remap, weights=c, minlength=len(points))
                                    for c in values.T]) / weights[:, None]

        normals = gather(normal)
        normals /= np.linalg.norm(normals, axis=1, keepdims=True).clip(.0001)
        mapped = gather(uv)
        mapped[:, 1] = 1 - mapped[:, 1]
        dtype = np.dtype([('p','<i2',3),('n','i1',3),('pad','u1'),('uv','<u2',2)])
        out_vertices = np.zeros(len(points), dtype=dtype)
        out_vertices['p'] = np.rint(points * 3000)
        out_vertices['n'] = np.rint(normals * 127)
        out_vertices['uv'] = np.rint(mapped.clip(0, 1) * 65535)
        payload = struct.pack('<4sII', b'CLDG', len(points), out.size) + out_vertices.tobytes() + out.astype('<u2').tobytes()
        (ROOT / f'{label}-{tier}.geo.gz').write_bytes(gzip.compress(payload, compresslevel=7, mtime=0))
        print(f'{label} tier {tier}  {len(points)} vertices  {len(out)} triangles')

    for key,target,size,quality in [('diff','color',768,90),('nor_gl','normal',768,91),('arm','ao-rough',512,87)]:
        src=Image.open(folder / f'{name}_{key}_1k.jpg').convert('RGB')
        src.resize((size,size),Image.Resampling.LANCZOS).save(ROOT / f'{label}-{target}.webp',
                                                            quality=quality,method=6)


if __name__ == '__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('sources', type=Path)
    args=p.parse_args()
    pack_folder(args.sources, 'dead_tree_trunk', 'nurse-bole-a')
    pack_folder(args.sources, 'dead_tree_trunk_02', 'nurse-bole-b')
