"""Pack the Blender renders while keeping unlit texture colors in transparent edges."""
from pathlib import Path
import argparse

from PIL import Image
from scipy.ndimage import distance_transform_edt
import numpy as np


def pack(work, dest):
    atlas = Image.new('RGBA', (512, 512))
    for row in range(4):
        for column in range(4):
            source = Image.open(work / f'{row}-{column}.png').convert('RGBA')
            # 128px/1.328m of camera width with 128px centered on y=.475.
            # This crops the original 160px image down to the square views.
            source = source.crop((0, 16, 128, 144))
            data = np.asarray(source).copy()
            opaque = data[:, :, 3] > 35
            if not opaque.any() or opaque[0].any() or opaque[-1].any():
                raise ValueError(f'Missing crown or clipped camera at row {row}, column {column}')
            nearest = distance_transform_edt(~opaque, return_distances=False, return_indices=True)
            data[~opaque, :3] = data[*nearest][:, :, :3][~opaque]
            atlas.paste(Image.fromarray(data), (column * 128, row * 128))
    atlas.save(dest, 'WEBP', quality=89, method=6, exact=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('work', type=Path)
    parser.add_argument('dest', type=Path)
    args = parser.parse_args()
    pack(args.work, args.dest)
