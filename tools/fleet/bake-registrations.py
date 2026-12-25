#!/usr/bin/env python3
"""Author anonymous Coastline GT road plates, using Pillow's bundled font."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

out = Path(__file__).resolve().parents[2] / "assets/cars/registration"
out.mkdir(exist_ok=True)
spec = {"r8":"GT 52 R8", "amggt":"GT 40 AMG", "gt3":"GT 991 RS", "chiron":"GT 16 C",
        "svj":"GT 63 SV", "930":"GT 930"}
for key, number in spec.items():
    historic = key == "930"
    dark,light = (35,199) if historic else (215,29)
    size=(512,160)
    img=Image.new("RGB",size,(dark,dark,dark - (2 if historic else 7)))
    draw=ImageDraw.Draw(img)
    draw.rounded_rectangle((5,5,506,155),radius=13,outline=(light,light,light),width=4)
    begin=17
    if not historic:
        draw.rounded_rectangle((9,9,60,151),radius=9,fill=(26,49,107))
        draw.text((34,110),"CG",font=ImageFont.load_default(22),fill=(224,223,209),anchor="mm")
        for px,py in ((26,61),(36,56),(45,61),(26,73),(36,77),(45,73)):
            draw.ellipse((px-2,py-2,px+2,py+2),fill=(205,199,133))
        begin=70
    font=ImageFont.load_default(89)
    width=draw.textlength(number,font=font)
    shadow=(0,0,0) if historic else (246,243,230)
    cx=(begin+size[0]-13)/2
    if width>size[0]-begin-16:
        font=ImageFont.load_default(74)
    draw.text((cx+1,82),number,font=font,fill=shadow,anchor="mm",stroke_width=1)
    draw.text((cx,79),number,font=font,fill=(light,light,light-1),anchor="mm",stroke_width=1)
    for px in (73 if not historic else 25,482):
        for py in (24,135):
            draw.ellipse((px-5,py-5,px+5,py+5),fill=(155,153,142) if historic else (101,101,94))
            draw.line((px-3,py+1,px+3,py-1),fill=(54,56,52),width=2)
    img.save(out/(key+".webp"),quality=93,method=6)
