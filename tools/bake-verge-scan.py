"""Bake the 2 m shoulder and 30 m wearing course for the existing sampler slots.

blender --background --factory-startup --python-exit-code 1 --python tools/bake-verge-scan.py -- /path/to/inputs
Uses Blender's bundled NumPy and cwebp. See assets/track/asphalt/CREDITS.md.
"""
import hashlib
from pathlib import Path
import subprocess
import sys
import tempfile

import bpy
import numpy as np

SOURCES = {
    "diff": "ac9874264762a9e8d337e684259d51dac41a012933f0d8013033fee7076383f3",
    "nor_gl": "7db09804733f912bd120a1a3179bb867a01819ab9539a1c80eadfaff7e22509e",
    "rough": "5efe350a5e27408bf85c6aebdf725127d7ef064e2c4eaf888fc1a1744e2d7bb6",
}
source = Path(sys.argv[sys.argv.index("--") + 1])
folder = Path(__file__).resolve().parents[1] / "assets/track/asphalt"


def sample(channel):
    path = source / f"gravel_floor_02_{channel}_1k.jpg"
    if hashlib.sha256(path.read_bytes()).hexdigest() != SOURCES[channel]:
        raise ValueError(f"Unexpected input for {channel}")
    image = bpy.data.images.load(str(path), check_existing=False)
    image.colorspace_settings.name = "Non-Color"
    assert tuple(image.size) == (1024, 1024)
    data = np.empty(1024 * 1024 * 4, np.float32)
    image.pixels.foreach_get(data)
    bpy.data.images.remove(image)
    # Lower-left Blender image origin. Average the uncompressed samples,
    # preserving normal direction until the 2x2 box filter is complete.
    return data.reshape(512, 2, 512, 2, 4).mean(axis=(1, 3))


normal = sample("nor_gl")[:, :, :3] * 2 - 1
normal /= np.maximum(.02, np.linalg.norm(normal, axis=2, keepdims=True))
colour = sample("diff")[:, :, :3]
y = np.power((colour + .055) / 1.055, 2.4) @ [.2126, .7152, .0722]
# Linear albedo ratio retains the hollows without changing local geology.
packed = np.dstack((normal[:, :, :2] * .5 + .5, y / (2 * y.mean()), sample("rough")[:, :, 0]))
# Data channels, never colour-managed or premultiplied. A four-channel
# PAM avoids an sRGB conversion when passing numeric fields to cwebp.
def encode(planes, name):
    h, w, _ = planes.shape
    output = folder / name
    header = f"P7\nWIDTH {w}\nHEIGHT {h}\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n"
    with tempfile.TemporaryDirectory() as tmp:
        pam = Path(tmp) / "linear.pam"
        pam.write_bytes(header.encode("ascii") + planes[::-1].tobytes())
        subprocess.run(["cwebp", "-quiet", "-lossless", "-exact", "-m", "6", str(pam), "-o", str(output)], check=True)
    print(output.name, output.stat().st_size, hashlib.sha256(output.read_bytes()).hexdigest())
    print("RGBA averages", planes.mean(axis=(0, 1)).round(1), "standard deviation", planes.std(axis=(0, 1)).round(1))


encode(np.rint(np.clip(packed, 0, 1) * 63).astype(np.uint8) * 4 + 2, "shoulder-stone.webp")


resolution = 896


def tile(path):
    image = bpy.data.images.load(str(path), check_existing=False)
    image.alpha_mode = "CHANNEL_PACKED"
    image.colorspace_settings.name = "Non-Color"
    image.scale(resolution, resolution)
    pixels = np.empty(resolution * resolution * 4, np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    return pixels.reshape(resolution, resolution, 4)


# Use the existing high-resolution CC0 derivative as an offline input.
# Remove the constant slope of the survey rig from both tangent axes.
normal_path = source / "aerial_asphalt_01_nor_gl_2k.jpg"
if hashlib.sha256(normal_path.read_bytes()).hexdigest() != "cb7e5b75ff47ad672ab820f71b77566419b612e52e7791c5ed90a7fa27b71807":
    raise ValueError("Unexpected aerial normal source")
large = tile(folder.parent / "mesa-pavement" / "aged-asphalt.webp")
slope = tile(normal_path)[:, :, :2]
slope -= slope.mean(axis=(0, 1), dtype=np.float64)
lum = large[:, :, :3] @ [.2126, .7152, .0722]
# Separate swales from stone-scale exposure, retaining the natural
# footprint of the survey without projecting the whole image twice.
mean = lum.copy()
for step in (1, 2, 4, 8):
    for axis in (0, 1):
        mean = .5 * mean + .25 * (np.roll(mean, step, axis) + np.roll(mean, -step, axis))
density = .5 + 1.52 * (mean - mean.mean()) + 2.6 * (lum - mean)
field = np.dstack((density, .5 + 1.9 * slope, large[:, :, 3]))
# Centred quantisation of slopes keeps a flat pixel neutral.
q = np.rint(np.clip(field * 256, 0, 248) / [4, 8, 8, 8]) * [4, 8, 8, 8]
encode(q.astype(np.uint8), "asphalt-relief.webp")


# Find isolated local maxima in the calibrated 2 m elevation survey. Trace
# six spokes to the half-height contour on each stone. The outer skirt
# closes below the bed so no open edge is visible when a piece is tilted.
def extract_clasts(directory):
    path = directory / "gravel_floor_02_disp_1k.png"
    if hashlib.sha256(path.read_bytes()).hexdigest() != "5dacf918b3cd7c30d72add402448f1afe4221e40768af6f72f6e24662b9c0962":
        raise ValueError("Unexpected source for angular gravel")
    image = bpy.data.images.load(str(path), check_existing=False)
    image.colorspace_settings.name = "Non-Color"
    texels = np.empty(1024 * 1024 * 4, np.float32)
    image.pixels.foreach_get(texels)
    bpy.data.images.remove(image)
    z = texels.reshape(1024, 1024, 4)[:, :, 0]
    z = sum(np.roll(z, (u, v), (0, 1)) for u in range(-1, 2) for v in range(-1, 2)) / 9
    templates = []
    angles = np.arange(6) * (np.pi / 3)
    axis = np.column_stack((np.cos(angles), np.sin(angles)))
    for row in range(4):
        for col in range(4):
            x0, y0 = col * 256 + 24, row * 256 + 24
            field = z[y0:y0+208, x0:x0+208]
            j, i = np.unravel_index(field.argmax(), field.shape)
            x, y = x0 + i, y0 + j
            samples = np.rint(axis[:, None] * np.arange(1, 24)[None, :, None]).astype(int)
            profile = z[y + samples[:, :, 1], x + samples[:, :, 0]]
            top = z[y, x]
            delta = max(top - np.percentile(profile, 15), .01)
            drop = (top - profile) / delta
            radii = np.asarray([next((k+1 for k,v in enumerate(line) if v > .76), 21)
                                for line in drop]).clip(4, 21)
            inner = np.rint(.59 * radii).astype(int)
            height = np.clip(1-drop[np.arange(6), inner-1], .15, 1)
            points = [[0, 0, 1]]
            for t, r, a, h in zip(axis, radii, inner, height):
                points += [[*(t*a), h], [*(t*r), -.22]]
            shape = np.array(points)
            # Scale XY together, retaining the measured facet aspect ratio.
            shape[:, :2] *= min(1 / radii.mean(), 1.45 / radii.max())
            triangles = []
            for k in range(6):
                a, b = 2*k+1, 2*((k+1) % 6)+1
                triangles.extend([(0, a, b), (a, a+1, b+1), (a, b+1, b)])
            # Editable metre-scale asset prior to per-site variations.
            mesh = bpy.data.meshes.new(f"Shoulder gravel {row}-{col}")
            mesh.from_pydata((shape * [.046, .046, .019]).tolist(), [], triangles)
            assert not mesh.validate()
            ob = bpy.data.objects.new(mesh.name, mesh)
            bpy.context.collection.objects.link(ob)
            ob.location = (col*.15, row*.15, 0)
            templates.append(np.rint(shape * [84, 84, 120]).astype(np.int8))
    dest = folder / "gravel-shapes.bin"
    dest.write_bytes(np.stack(templates).tobytes())
    print(dest.name, dest.stat().st_size, hashlib.sha256(dest.read_bytes()).hexdigest())


bpy.ops.wm.read_factory_settings(use_empty=True)
extract_clasts(source)
if "--blend" in sys.argv:
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[sys.argv.index("--blend") + 1]).resolve()))
