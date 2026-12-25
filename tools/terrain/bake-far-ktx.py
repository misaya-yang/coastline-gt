#!/usr/bin/env python3
"""Bake selected background textures with Khronos KTX CLI and Pillow."""
import argparse
import gzip
from pathlib import Path
import subprocess
import tempfile

from PIL import Image


TERRAIN = Path(__file__).resolve().parents[2] / 'assets/terrain'
TEXTURES = (
    ('alpine-headwall.webp', 'alpine-headwall.ktx2', False, 'top-left', False),
    ('ginestre-upland-crowns.webp', 'ginestre-upland-crowns.ktx2', True, 'bottom-left', True),
)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--ktx', default='ktx', help='Khronos KTX Software v4.4.2 CLI')
    parser.add_argument('--threads', type=int, default=2)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix='coastline-far-ktx-') as scratch:
        for source, target, srgb, origin, wrap in TEXTURES:
            transfer = 'srgb' if srgb else 'linear'
            vk_format = 'ASTC_6x6_SRGB_BLOCK' if srgb else 'ASTC_6x6_UNORM_BLOCK'
            png = Path(scratch) / 'decoded.png'
            output = Path(scratch) / target
            with Image.open(TERRAIN / source) as image:
                image.convert('RGBA').save(png)
            cli = [args.ktx, 'create', '--format', vk_format, '--assign-tf', transfer,
                   '--assign-texcoord-origin', 'top-left', '--convert-texcoord-origin', origin,
                   '--generate-mipmap', '--mipmap-filter', 'box', '--astc-quality', 'thorough',
                   '--threads', str(args.threads), png, output]
            subprocess.run(cli, check=True)
            subprocess.run([args.ktx, 'validate', output], check=True)
            if wrap:
                (TERRAIN / 'compressed' / (target + '.gz')).write_bytes(
                    gzip.compress(output.read_bytes(), compresslevel=9, mtime=0),
                )
            else:
                output.replace(TERRAIN / 'compressed' / target)


if __name__ == '__main__':
    main()
