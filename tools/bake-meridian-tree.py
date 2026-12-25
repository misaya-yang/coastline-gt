#!/usr/bin/env python3
"""Build compact Meridian street trees from Poly Haven Tree Small 02.

Supply the 1K source glTF, its binary buffer, and the four original images
listed in assets/terrain/port-industrial/SOURCES.md. Install numpy, scipy,
Pillow and fast-simplification in an offline asset tooling environment.
"""
import argparse
import json
import struct
from pathlib import Path

import fast_simplification
import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree


def geometry(path, positions, normals, uv, indices):
    count = len(positions)
    flat = indices.ravel()
    assert 0 < count < 65536 and np.abs(positions).max() < 10
    packed = np.zeros(count, [
        ('p', '<i2', (3,)), ('n', 'i1', (3,)), ('pad', 'u1'), ('uv', '<u2', (2,))
    ])
    packed['p'] = np.round(positions * 3000).astype('<i2')
    packed['n'] = np.round(np.clip(normals, -1, 1) * 127).astype('i1')
    packed['uv'] = np.round(np.clip(uv, 0, 1) * 65535).astype('<u2')
    path.write_bytes(b'CLDG' + struct.pack('<II', count, len(flat))
                     + packed.tobytes() + flat.astype('<u2').tobytes())


def foliage(source, destination, base):
    positions, normals, uv, index = source.primitive(1)
    neighbours = coo_matrix(
        (np.ones(index.size, dtype=np.uint8), (index.ravel(), index[:, [1, 2, 0]].ravel())),
        shape=(len(positions), len(positions))
    ).tocsr()
    islands, label = connected_components(neighbours, directed=False)
    sizes = np.bincount(label, minlength=islands)
    centres = np.stack([
        np.bincount(label, weights=axis, minlength=islands)/sizes for axis in positions.T
    ], axis=1)

    # Sample complete sprigs from the source. Compact compound leaf meshes
    # are distributed across occupied cells to preserve holes in the canopy.
    # Expand individual surviving sprigs about their centres as coverage LOD.
    for name, spacing, budget, scale in [
            ('near', .215, 510, 5.45), ('far', .32, 192, 8.05)]:
        rng = np.random.default_rng(1723)
        cells = np.floor((centres - base) / spacing).astype('i4')
        candidates = np.flatnonzero((sizes >= 37) & (sizes <= 42))
        rng.shuffle(candidates)
        _, first = np.unique(cells[candidates], axis=0, return_index=True)
        coverage = candidates[np.sort(first)]
        if len(coverage) < budget:
            rest = np.setdiff1d(candidates, coverage)
            rng.shuffle(rest)
            coverage = np.concatenate((coverage, rest))
        keep = np.zeros(islands, dtype=bool)
        keep[coverage[:budget]] = True
        selected = index[keep[label[index[:, 0]]]]
        vertices, remap = np.unique(selected, return_inverse=True)
        centre = centres[label[vertices]]
        packed_pos = centre + (positions[vertices] - centre) * scale - base
        texcoord = uv[vertices].copy()
        texcoord[:, 1] = 1 - texcoord[:, 1]
        geometry(destination / f'street-tree-{name}.geo', packed_pos, normals[vertices],
                 texcoord, remap.reshape(-1, 3))
        print(name, len(vertices), len(selected))


def wood(source, destination, base):
    parts = []
    for primitive, target in [(0, 2350), (2, 1150)]:
        positions, normals, uv, indices = source.primitive(primitive)
        # Join duplicate positions from UV seams before simplification.
        # Look up normals and UVs in the original source after reducing.
        _, first, inverse = np.unique(np.rint(positions*100000).astype('i4'), axis=0,
                                      return_index=True,return_inverse=True)
        simplified, faces = fast_simplification.simplify(
            positions[first].astype('f8'), inverse[indices].astype('i4'), target_count=target
        )
        original = cKDTree(positions).query(simplified, k=1)[1]
        if primitive == 0:
            uv = uv.copy()
            uv[:, 0] *= 3
            uv[:, 1] = uv[:, 1] * .6 + .4
        texcoord = uv[original].copy()
        texcoord -= np.floor(texcoord)
        texcoord[:, 1] = 1 - texcoord[:, 1]
        # Put trunk and smaller branches on opposite halves of one atlas.
        texcoord[:, 0] = .003 + texcoord[:, 0] * .494 + (.5 if primitive == 2 else 0)
        parts.append((simplified-base, normals[original], texcoord, faces))
    a, b = parts
    geometry(destination/'street-tree-wood.geo',
             np.concatenate((a[0], b[0])), np.concatenate((a[1], b[1])),
             np.concatenate((a[2], b[2])), np.concatenate((a[3], b[3]+len(a[0]))))


class Source:
    def __init__(self, directory):
        self.doc = json.loads((directory/'source.gltf').read_text())
        self.raw = (directory/'tree_small_02.bin').read_bytes()

    def attr(self, index):
        accessor = self.doc['accessors'][index]
        view = self.doc['bufferViews'][accessor['bufferView']]
        width = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[accessor['type']]
        dtype = {5123: '<u2', 5125: '<u4', 5126: '<f4'}[accessor['componentType']]
        return np.frombuffer(self.raw, dtype=dtype, count=accessor['count']*width,
                             offset=view.get('byteOffset', 0)+accessor.get('byteOffset', 0)
                             ).reshape(-1, width)

    def primitive(self, index):
        item = self.doc['meshes'][0]['primitives'][index]
        p,n,uv = (self.attr(item['attributes'][field])
                  for field in ['POSITION', 'NORMAL', 'TEXCOORD_1' if index == 0 else 'TEXCOORD_0'])
        return p, n, uv, self.attr(item['indices']).reshape(-1, 3)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('destination', type=Path)
    args = parser.parse_args()
    source = Source(args.source)
    args.destination.mkdir(parents=True, exist_ok=True)
    trunk = source.primitive(2)[0]
    lowest = trunk[trunk[:, 1] <= trunk[:, 1].min()+.075]
    base = lowest.mean(axis=0)
    base[1] = lowest[:,1].min()
    foliage(source, args.destination, base)
    wood(source, args.destination, base)
    leaves = Image.open(args.source/'leaf-rgb.jpg').convert('RGBA')
    alpha = np.asarray(Image.open(args.source/'leaf-alpha.png'), dtype=np.float32)
    leaves.putalpha(Image.fromarray(np.rint(alpha/257).astype('uint8')))
    leaves.resize((512,512), Image.Resampling.LANCZOS).save(
        args.destination/'street-tree-leaves.webp', quality=87, method=6)
    bark = Image.new('RGB',(512,512))
    for i,name in enumerate(['branch.jpg','bark.jpg']):
        bark.paste(Image.open(args.source/name).convert('RGB').resize(
            (256,512), Image.Resampling.LANCZOS), (i*256,0))
    bark.save(args.destination/'street-tree-bark.webp',quality=86,method=6)


if __name__ == '__main__':
    main()
