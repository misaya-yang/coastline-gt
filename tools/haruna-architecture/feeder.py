"""Pole fittings, separate line transformer and terminal. See CREDITS.md."""
from pathlib import Path
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build import options, setup, bake, component, block, beam, pipe, finish, b
from build import ZINC, DARK, PAINT, OXIDE, CONCRETE

def vertical(name, x, z, y, height, radius, mat, shade=1):
    return pipe(name, (x,y,z), (x,y+height,z), radius, mat, 16, shade)


def pole(low):
    component("01 Roadside feeder | tapered concrete and pin insulators", 0)
    bpy.ops.mesh.primitive_cone_add(vertices=9 if low else 16, radius1=.184, radius2=.094,
                                   depth=11.7, location=b((0,4.93,0)))
    mast = bpy.context.object
    for poly in mast.data.polygons:
        poly.use_smooth = len(poly.vertices) == 4
    finish(mast, "Centrifugally cast pole", CONCRETE, shade=2.32)
    vertical("Water line",0,0,-.29,.76,.18,ZINC,.65)
    for h in [7.72,9.29,10.24]:
        vertical("Compression band",0,0,h,.093,.145,ZINC)
    block("Distribution crossarm",(0,10.30,.15),(2.44,.117,.08),ZINC)
    for side in (-1,1):
        beam("Knee brace",(0,9.31,.129),(side*.95,10.3,.15),.06,.042,ZINC)
    for x in [-1,0,1]:
        vertical("Insulator core",x,.15,10.34,.317,.038,DARK)
        for i in range(2 if low else 4):
            vertical("Glazed skirt",x,.15,10.385+i*.062,.04,.082-.006*i,PAINT,1.32)
    block("Service rack",(.16,7.8,0),(.49,.08,.085),DARK)
    vertical("Messenger spool",.327,0,7.835,.16,.052,DARK)
    if not low:
        for i in range(13):
            sign=1 if i%2 else -1
            pipe("Climbing iron",(.08*sign,3.49+i*.415,0),(.295*sign,3.49+i*.415,0),.013,ZINC,8)
        block("Service number enamel",(0,2.65,.164),(.16,.30,.021),PAINT,shade=1.39)
        for y in (2.61,2.68):
            block("ID stamp",(0,y,.177),(.12,.028,.013),DARK,edge=0)


def transformer(low):
    component("02 Pole transformer | tank, bushings and return",1)
    for h in (6.24,6.82):
        block("Can saddle",(.365,h,-.04),(.795,.113,.28),ZINC)
    vertical("Oil tank",.535,0,6.23,.81,.309,PAINT,.85)
    for h in (6.18,6.45,7.04):
        vertical("Sealed rim",.535,0,h,.061,.34,ZINC)
    for x in (.416,.652):
        vertical("Connection",x,0,7.08,.25,.062,DARK)
        pipe("Insulated jumper",(x,7.31,0),(.327,7.927,0),.017,DARK,8)
    if not low:
        for i in range(10):
            block("Cooling fin",(.305+i*.05,6.774,.274),(.014,.43,.14),ZINC,edge=0)


def sleeve():
    component("03 Foot | impact jacket and identification bands",2)
    vertical("Black sleeve",0,0,.57,1.33,.18,DARK,.48)
    for i in range(4):
        vertical("Faded bands",0,0,.62+i*.335,.135,.185,OXIDE,1.43)


args=options()
for tier in ["low","high"]:
    setup(tier)
    pole(tier=="low")
    transformer(tier=="low")
    sleeve()
    bake(args.output/f"feeder-{tier}.bin.gz")
if args.blend:
    bpy.context.scene.unit_settings.system="METRIC"
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()))
