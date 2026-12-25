#!/usr/bin/env python3
"""Bake original sidewall mould details in cylindrical UVs.

Run with Pillow. Ship the grayscale relief, not fonts, manufacturer graphics,
or manufacturer texture maps. Each half of the atlas describes one axle.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[2]
target = root / "assets/cars/tyre-relief"
target.mkdir(exist_ok=True)
specs = {
    "r8": ("235/35 ZR19", "295/30 ZR19", "ASYMMETRIC", 185, 100),
    "amggt": ("255/35 ZR19", "295/35 ZR19", "RADIAL TUBELESS", 160, 110),
    "gt3": ("245/35 ZR20", "305/30 ZR20", "ULTRA HIGH PERFORMANCE", 177, 125),
    "chiron": ("285/30 R20", "355/25 R21", "HIGH SPEED RADIAL", 143, 150),
    "gtr": ("255/40 ZRF20", "285/35 ZRF20", "RUN FLAT", 191, 115),
    "svj": ("255/30 ZR20", "355/25 ZR21", "CORSA RADIAL", 167, 90),
}
width, height, oversample = 1024, 128, 2
font = ImageFont.load_default
for model, (front, rear, service, ticks, code) in specs.items():
    image = Image.new("L", (width * oversample, 2 * height * oversample))
    d = ImageDraw.Draw(image)

    def line(at, shade, thickness):
        y = at * oversample
        d.line((0, y, image.width, y), fill=shade, width=thickness * oversample)

    def lettering(offset, text, center, top, size, shade):
        f = font(size * oversample)
        z = int(d.textlength(text, font=f))
        x = int(center * oversample - z / 2)
        y = (offset + top) * oversample
        for wrap in (-image.width, 0, image.width):
            d.text((x + wrap, y), text, fill=shade, font=f)

    for i, size in enumerate((rear, front)):
        offset = i * height
        line(offset + 13, 74, 2)
        line(offset + 23, 33, 1)
        line(offset + 90, 40, 2)
        line(offset + 101, 109, 3)
        line(offset + 107, 63, 2)
        lettering(offset, size, 127, 62, 27, 208)
        lettering(offset, service, 613, 57, 23, 151)
        lettering(offset, "OUTSIDE", 249, 36, 14, 163)
        lettering(offset, "R  •  CG"+str(code + i), 820, 37, 12, 107)
        lettering(offset, "TWI", 950, 33, 11, 109)
        for j in range(ticks):
            x = int(j * image.width / ticks)
            d.line((x, (offset + 112) * oversample, x + 2, (offset + 122) * oversample),
                   fill=(72 if j % 7 else 156), width=2)
        for j in range(9):
            x = int((j * 109 + code * 3) % width) * oversample
            y = (offset + 31) * oversample
            d.polygon([(x-4,y+6),(x+5,y+6),(x,y-2)], fill=128)

    image.resize((width,2*height),Image.Resampling.LANCZOS).save(
        target / (model+".webp"), lossless=True, method=6
    )
