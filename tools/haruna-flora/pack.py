"""Pack the Blender renders while keeping unlit texture colors in transparent edges."""
from pathlib import Path
import argparse

from PIL import Image
from scipy.ndimage import distance_transform_edt
import numpy as np


def pack_shoots(work,dest):
    for channel in ('shoots','normal'):
        data=np.asarray(Image.open(work/f'hardwood-{channel}.png').convert('RGBA')).copy()
        # Fill the transparent gutters separately, so even coarse mips of
        # the cutouts cannot pull black from empty pixels between sub-twigs.
        for tile in np.split(data,4,axis=1):
            opaque=tile[:,:,3]>55
            nearest=distance_transform_edt(~opaque,return_distances=False,return_indices=True)
            tile[~opaque,:3]=tile[*nearest][:,:,:3][~opaque]
        if channel=='normal':
            data=data[:,:,:3]
        Image.fromarray(data).save(dest/f'hardwood-{channel}.webp','WEBP',
                                   quality=93 if channel=='shoots' else 85,method=6,exact=True)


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
    parser.add_argument('--shoots',action='store_true')
    args = parser.parse_args()
    (pack_shoots if args.shoots else pack)(args.work, args.dest)
