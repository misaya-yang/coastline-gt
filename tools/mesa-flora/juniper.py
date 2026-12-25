"""Bake the Fruita juniper atlas from two CC0 Utah juniper photographs."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

root = Path(__file__).resolve().parents[2] / 'assets/terrain/mesa-flora'
crown = Image.open(sys.argv[1]).convert('RGB').resize((1080, 810), Image.Resampling.LANCZOS)
trunk = Image.open(sys.argv[2]).convert('RGB').resize((810, 1080), Image.Resampling.LANCZOS)
atlas = Image.new('RGBA', (512, 256))
normal = Image.new('RGB', (512, 256), (128, 128, 255))

# Independent crown ends, with transparent sky. The frame includes fine
# unattached branches. Keep their original chroma after neutralizing the evening cast.
for i, box in enumerate(((136, 122, 271, 241), (259, 57, 360, 166), (604, 75, 742, 188))):
    patch = crown.crop(box).resize((116, 116), Image.Resampling.LANCZOS)
    rgb = np.asarray(patch, dtype=np.float32)
    r, g, b = rgb.transpose(2, 0, 1)
    sky = np.maximum(b-g, .74*(b-r))
    alpha = np.clip((26-sky)/18, 0, 1)
    y, x = np.indices(alpha.shape)
    # Keep isolated sprays at the outer crown. Lower photo edges include the
    # main crown behind them and would otherwise leave straight opaque seams.
    edge = np.clip(np.minimum.reduce((x, y, 115-x, 115-y))/10, 0, 1)
    sides = np.abs(x-57.5)
    shoulder = np.clip((58-sides-(y/115.)**3*30)/15, 0, 1)
    edge *= shoulder
    alpha *= edge
    # Preserve the brightness structure of twigs and foliage. Reject background
    # RGB in transparent texels so mips cannot introduce a pale blue fringe.
    rgb = np.clip(rgb*[1.14, 1.09, .79]+[5, 5, 6], 0, 255)
    rgb = np.where((alpha > .05)[..., None], rgb, [44, 55, 41])
    pixels = np.dstack((rgb, alpha*255)).astype(np.uint8)
    atlas.paste(Image.fromarray(pixels), (i*128+6, 6))

# Four-corner rectification follows the vertical grain between branches.
bark = trunk.transform((124, 244), Image.Transform.QUAD,
                       (277, 830, 25, 885, 31, 919, 288, 860),
                       Image.Resampling.BICUBIC)
rgb = np.asarray(bark, dtype=np.float32)
luminance = np.asarray(bark.convert('L'), dtype=np.float32)
soft = np.asarray(bark.convert('L').filter(ImageFilter.GaussianBlur(8)), dtype=np.float32)
contrast = .82*(luminance-soft)
# Low-frequency brightness is the illumination at capture. Keep the fissures
# and silver fibres while letting the scene lights determine the main shading.
gain = (108 / np.clip(soft, 47, 205))**.66
rgb = np.clip(rgb*gain[..., None]*[1.08, 1.04, .91]+contrast[..., None]*.25, 0, 255)
gY, gX = np.gradient(contrast/130)
N = np.dstack((-gX*2.15, gY*1.62, np.ones_like(gX)))
N /= np.linalg.norm(N, axis=2, keepdims=True)
atlas.paste(Image.fromarray(rgb.astype(np.uint8)).convert('RGBA'), (386, 6))
normal.paste(Image.fromarray((127.5*(1+N)).astype(np.uint8)), (386, 6))
atlas.save(root/'utah-juniper.webp', quality=91, method=6, exact=True)
normal.save(root/'utah-juniper-normal.webp', lossless=True, method=6)
