"""Pack two registered cutout branch plates from Poly Haven Fir Tree 01."""
import argparse
import hashlib
from pathlib import Path
from urllib.request import Request, urlopen

from PIL import Image, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets/terrain/alpine-biome'
FILES = {
    'twig_diff': ('jpg', 'd267b1117a5d6dbbbd620bd997fb498e'),
    'twig_alpha': ('png', '02ab808c8b2ff77ad9fdb2f92892db80'),
    'twig_nor_gl': ('jpg', '1ef6c0d7c2dc74cc073a8c33f58f3795'),
    'trunk_a_diff': ('jpg', '304f688bc8212f90a39a3b77f6065ee5'),
    'trunk_a_nor_gl': ('jpg', '41b92112b3b9a48eb2e1b4b3562dd937'),
}


def source(cache, field, fetch):
    suffix, expected = FILES[field]
    path = cache / f'fir_tree_01-{field}.{suffix}'
    if fetch and not path.exists():
        url = f'https://dl.polyhaven.org/file/ph-assets/Models/{suffix}/1k/fir_tree_01/fir_tree_01_{field}_1k.{suffix}'
        with urlopen(Request(url, headers={'User-Agent': 'Coastline GT asset packer'}), timeout=30) as response:
            path.write_bytes(response.read())
    assert hashlib.md5(path.read_bytes()).hexdigest() == expected, path
    return Image.open(path)


def pack(cache, fetch):
    OUT.mkdir(exist_ok=True, parents=True)
    cache.mkdir(exist_ok=True, parents=True)
    alpha = source(cache, 'twig_alpha', fetch).convert('L')
    diffuse = source(cache, 'twig_diff', fetch).convert('RGB')
    normal = source(cache, 'twig_nor_gl', fetch).convert('RGB')
    tones = Image.new('RGBA', (512, 256))
    normals = Image.new('RGB', tones.size, (128, 128, 255))
    crops = [(91, 22, 234, 174), (345, 20, 513, 203), (158, 212, 331, 426)]
    for i, parts in enumerate((
        [(2, 131, 84, 123, 158, -9), (0, 80, 133, 107, 135, 39),
         (1, 174, 133, 115, 139, -43), (2, 135, 166, 119, 125, 10)],
        [(1, 121, 78, 120, 145, 6), (1, 76, 134, 91, 120, 40),
         (0, 172, 135, 104, 124, -43), (0, 115, 171, 95, 122, 5)],
    )):
        color_tile = Image.new('RGBA', (256, 256), (77, 99, 50, 0))
        normal_tile = Image.new('RGB', (256, 256), (128, 128, 255))
        ImageDraw.Draw(color_tile).line(((118, 250), (128, 181), (131, 75)), fill=(106, 103, 65, 255), width=4)
        for j, x, y, w, h, angle in parts:
            box = tuple(round(v*alpha.width/540) for v in crops[j])
            weight = alpha.crop(box).resize((w, h), Image.Resampling.LANCZOS).filter(ImageFilter.MaxFilter(3))
            fragment = diffuse.crop(box).resize((w, h), Image.Resampling.LANCZOS)
            brightness = ImageOps.grayscale(fragment).point(lambda value: round((value/255)**.72*255))
            fragment = ImageOps.colorize(brightness, (44, 59, 29), (188, 203, 139))
            fragment.putalpha(weight)
            fragment = fragment.rotate(angle, Image.Resampling.BICUBIC, expand=True)
            position = (x-fragment.width//2, y-fragment.height//2)
            color_tile.alpha_composite(fragment, position)
            relief = normal.crop(box).resize((w, h), Image.Resampling.LANCZOS)
            relief.putalpha(weight)
            relief = relief.rotate(angle, Image.Resampling.BICUBIC, expand=True)
            normal_tile.paste(relief, position, relief)
        mask = color_tile.getchannel('A')
        color_tile = Image.composite(color_tile.convert('RGB'), Image.new('RGB',(256,256),(68,85,46)), mask)
        color_tile.putalpha(mask)
        tones.paste(color_tile, (i*256, 0))
        normals.paste(normal_tile, (i*256, 0))
    tones.save(OUT/'needle-branch.webp', quality=88, method=6, exact=True)
    normals.save(OUT/'needle-normal.webp', quality=89, method=6)
    tones.resize((256, 128), Image.Resampling.LANCZOS).save(OUT/'needle-far.webp', quality=88, method=6, exact=True)
    for field, name in [('trunk_a_diff', 'limb-color'), ('trunk_a_nor_gl', 'limb-normal')]:
        map = source(cache, field, fetch)
        area = tuple(round(v*map.width/512) for v in (205, 139, 329, 300))
        tile = map.crop(area).resize((256, 256), Image.Resampling.LANCZOS)
        tile.save(OUT/f'{name}.webp', quality=88, method=6)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache', type=Path)
    parser.add_argument('--fetch', action='store_true')
    args = parser.parse_args()
    pack(args.cache, args.fetch)
