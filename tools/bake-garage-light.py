#!/usr/bin/env python3
"""Pack the licensed HDRI named in assets/lighting/studio/SOURCES.md."""
import argparse
import gzip
import hashlib
from pathlib import Path

import cv2
import numpy as np


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    raw = args.source.read_bytes()
    expected = 'e7cfda5f4e98e623db12b8bfd0184e048488e4855d9c83e2751fb44a32e80c45'
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError('Expected the original 1K Studio Small 09 Radiance file')
    rgb = cv2.imdecode(np.frombuffer(raw, 'uint8'), cv2.IMREAD_UNCHANGED)[:, :, ::-1]
    rgb = cv2.resize(rgb, (512, 256), interpolation=cv2.INTER_AREA)
    luminance = rgb @ np.array([.2126, .7152, .0722])
    # Retain the photographed contrast in softboxes and white bounces. A
    # shoulder on peak pixels keeps the small exposure-bracket hot spots
    # usable alongside the large car-sized diffusion panels.
    radiant = (rgb*.44) / (1+.076*luminance[:, :, None])
    # Studio Small 09 has a white floor. The local cyclorama uses charcoal
    # paint. Scale the corresponding hemisphere to its darker reflectance.
    below = np.clip((np.arange(rgb.shape[0], dtype='float32')-127.5)/14., 0., 1.)
    radiant *= 1-.53*below[:, None, None]
    e = np.floor(np.log2(np.maximum(np.finfo('float32').tiny, radiant.max(axis=2)))).astype(int)+1
    colors = (radiant*np.exp2(8-e)[:, :, None]).clip(0,255).astype('uint8')
    exponent = np.where(colors.max(axis=2)>0, e+128, 0).clip(0,255).astype('uint8')
    out = np.concatenate((colors, exponent[:, :, None]), axis=2).transpose(2, 0, 1)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_bytes(gzip.compress(out.tobytes(), compresslevel=8, mtime=0))


if __name__ == '__main__':
    main()
