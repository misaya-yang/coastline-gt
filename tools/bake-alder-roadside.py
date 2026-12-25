#!/usr/bin/env python3
"""Pack Rico Cilliers' Poly Haven Dry Branches Medium 01 as local woodland scans."""

import argparse
import hashlib
import json
from pathlib import Path
import struct

import fast_simplification
import numpy as np
from PIL import Image


ASSET = 'dry_branches_medium_01'
ROOT = Path(__file__).resolve().parents[1] / 'assets/terrain/woodland-v98'
SOURCES = {
    f'{ASSET}_1k.gltf': '23f328ded9be1e151ccd7994b303c70221551544c4857a71474c1c01a14b8a22',
    f'{ASSET}.bin': '969da1e8cbb2d8201e7fa0fc0dac5b19ef354b32c3d8c62dd9faa7cb3833d8ca',
    f'textures/{ASSET}_diff_1k.jpg': '1fbaf810a9ca29d2faf0a179834e8dce10cf4854bafe13f63af111030b3ec660',
    f'textures/{ASSET}_nor_gl_1k.jpg': '62f5205bfec599000bb7a430e003bbada939bc8d7976a7d3ab7709fd5893413c',
    f'textures/{ASSET}_arm_1k.jpg': '6d1ba6f4763d2815301a15bf62eaf68c345cecafb107e2681d12f26fbc657f5a',
}


def bake(sources):
    for name, fingerprint in SOURCES.items():
        if hashlib.sha256((sources / name).read_bytes()).hexdigest() != fingerprint:
            raise ValueError(f'Verified source checksum differs: {name}')
    spec = json.loads((sources / f'{ASSET}_1k.gltf').read_text())
    raw = (sources / f'{ASSET}.bin').read_bytes()

    def read(number, width, dtype):
        accessor = spec['accessors'][number]
        view = spec['bufferViews'][accessor['bufferView']]
        offset = accessor.get('byteOffset', 0) + view.get('byteOffset', 0)
        return np.frombuffer(raw, dtype=dtype, count=width*accessor['count'], offset=offset).reshape(-1, width)

    for node in spec['nodes']:
        label = node['name'][-1]
        mesh = spec['meshes'][node['mesh']]['primitives'][0]
        attrs = mesh['attributes']
        pos = read(attrs['POSITION'], 3, '<f4').copy()
        normals = read(attrs['NORMAL'], 3, '<f4')
        uv = read(attrs['TEXCOORD_0'], 2, '<f4')
        faces = read(mesh['indices'], 1, '<u2').reshape(-1, 3).astype(np.int32)
        pos[:, [0, 2]] -= (pos[:, [0, 2]].max(0) + pos[:, [0, 2]].min(0))*.5
        pos[:, 1] -= pos[:, 1].min()
        for tier, budget in [('high', 720), ('low', 220)]:
            _, _, collapses = fast_simplification.simplify(pos.copy(), faces.copy(),
                target_count=budget, return_collapses=True)
            points, tris, mapping = fast_simplification.replay_simplification(
                pos.copy(), faces.copy(), collapses.astype(np.int32))
            valid = mapping >= 0
            mapping = mapping[valid]
            weights = np.bincount(mapping, minlength=len(points))
            if len(tris) > budget + 40 or np.any(weights < 1):
                raise ValueError(f'Unexpected simplification of {label} {tier}')

            def remap(values):
                return np.column_stack([np.bincount(mapping, weights=c[valid], minlength=len(points))
                                        for c in values.T]) / weights[:, None]

            mapped = remap(uv)
            mapped[:, 1] = 1. - mapped[:, 1]
            normal = remap(normals)
            normal /= np.linalg.norm(normal, axis=1, keepdims=True).clip(.0001)
            packed = np.zeros(len(points), dtype=[('p', '<i2', 3), ('n', 'i1', 3),
                                                  ('pad', 'u1'), ('uv', '<u2', 2)])
            packed['p'] = np.rint(points*3000)
            packed['n'] = np.rint(normal*127)
            packed['uv'] = np.rint(mapped.clip(0, 1)*65535)
            payload = struct.pack('<4sII', b'CLDG', len(points), tris.size)
            payload += packed.tobytes() + tris.astype('<u2').tobytes()
            (ROOT / f'drainwood-{label}-{tier}.geo').write_bytes(payload)
            print(f'{label} {tier}: {len(tris)} triangles, {len(payload)} bytes')

    def image(key):
        return Image.open(sources / f'textures/{ASSET}_{key}_1k.jpg').convert('RGB')

    base = np.asarray(image('diff'), dtype=np.float32)
    ao = np.asarray(image('arm'), dtype=np.float32)[..., :1] / 255.
    # Use only the source occlusion channel to grade the photographed albedo.
    shaded = Image.fromarray(np.rint(base*(.80+.20*ao)).astype(np.uint8))
    for name, bitmap, size in [('color', shaded, 512), ('normal', image('nor_gl'), 384)]:
        bitmap.resize((size, size), Image.Resampling.LANCZOS).save(
            ROOT / f'drainwood-{name}.webp', quality=87, method=6)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sources', type=Path, help='Unmodified 1K glTF and textures directory')
    bake(parser.parse_args().sources)
