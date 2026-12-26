"""Build two red alder habits. Packed, editable meshes are in tree-height units.

blender -b -t 3 --python-exit-code 1 --python tools/alder-interior/bake-red-alder.py \
  -- --editable /tmp/alder.blend
Pass --source /tmp/alder.blend after sculpting to repack without regeneration.
"""
import argparse
import gzip
import importlib.util
import math
from pathlib import Path
import random
import struct
import sys

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[2]
LIB = ROOT / "tools/alder-north-fork/bake-maple.py"
SPEC = importlib.util.spec_from_file_location("woodland", LIB)
woodland = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(woodland)
OUTPUT = ROOT / "assets/terrain/woodland-v98"
UP = Vector((0, 0, 1))


def yaw(a):
    return Vector((math.cos(a), math.sin(a), 0))


def preview(obj, image, leaves):
    mat = obj.data.materials[0]
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = image
    shader = nodes.get("Principled BSDF")
    link = mat.node_tree.links.new
    if not leaves:
        coord = nodes.new("ShaderNodeTexCoord")
        uv = nodes.new("ShaderNodeMapping")
        uv.inputs["Scale"].default_value = (.47, 2.4, 1.)
        uv.inputs["Location"].default_value = (.012, .029, 0.)
        link(coord.outputs["UV"], uv.inputs[0])
        link(uv.outputs[0], tex.inputs[0])
    else:
        link(tex.outputs["Alpha"], shader.inputs["Alpha"])
    link(tex.outputs["Color"], shader.inputs["Base Color"])
    shader.inputs["Roughness"].default_value = .88


def build(young, tier, images):
    """Axillary shoots are rooted on the woody axis shared by both LODs."""
    rnd = random.Random(60797 if young else 44577)
    wood, bark, faces, leaf, atlas, blades = [], [], [], [], [], []
    form = "stool" if young else "forked"
    near, far = tier == "near", tier == "far"

    def tube(points, radii, sides):
        woodland.add_tube(points, radii, wood, faces, sides, bark)

    def shoot(root, a, length, lift, twist, tile, fold, droop):
        # Three longitudinal rails with different curvatures. The central
        # rachis really starts at the parent. The lateral veins roll over
        # the pivot, giving back-lit shoots thickness in side elevation.
        start = len(leaf)
        f, side = yaw(a), yaw(a + math.pi / 2)
        for j, t in enumerate((0., .5, 1.) if near else (0., 1.)):
            turn = twist + (.58*t - .23) * fold
            width = side * math.cos(turn) + UP * math.sin(turn)
            normal = UP * math.cos(turn) - side * math.sin(turn)
            mid = root + length*(t*f + UP*(t*lift - droop*t*t)
                                 + side*(.14*t*t*fold))
            for k in (-1, 0, 1):
                tip = width*(.51 + .043*fold)*k - normal*(.185 + .09*t)*abs(k)
                leaf.append(mid + tip*length)
                atlas.append(((tile + .5 + .486*k)/4, .024 + .953*t))
            if j:
                n = start + j*3
                blades.extend(((n-3,n-2,n+1,n), (n-2,n-1,n+2,n+1)))

    phase = rnd.uniform(0, math.tau)
    # One continuous root flare meets four leaners. Three codominant
    # stems start higher on the older form. No cut crown or hidden discs.
    collar = [Vector((0, 0, -.072)), Vector((0, 0, .007)), UP*.051]
    if not young:
        collar += [UP*.14 + yaw(phase)*.021, UP*.236 + yaw(phase-.48)*.026]
    tube(collar, [.048, .038, .024, .018, .014][:len(collar)], 10 if near else 6)
    if near:
        for j in range(6):
            a = phase + j*1.047
            tube([collar[2], yaw(a)*.039 + UP*.007, yaw(a+.24)*.078 - UP*.042],
                 [.014, .011, .004], 4)
    count = 4 if young else 3
    for i in range(count):
        a = phase+i*2.39996
        origin = collar[-1] if i != 1 or young else collar[-2]
        top = (.884 if young else .943) - .051*i + rnd.uniform(-.026,.025)
        breadth = (.264 if young else .166) + rnd.uniform(-.02,.063)
        path = [origin]
        for j in range(1, 9):
            t = j/8
            off = breadth*t*(1.43-.49*t)
            drift = .022*math.sin(4.1*t+i)+.009*rnd.random()
            path.append(origin + yaw(a)*off + yaw(a+1.57)*drift + UP*((top-origin.z)*t))
        tube(path, [.015,.014,.012,.010,.008,.006,.004,.0027,.0011], 6 if near else 4)
        # The axes leave at alternating bearings. Long low limbs trail
        # down; younger wood at the leader flees upward and out of shade.
        for j in range(2, 9):
            t = (j-2)/6
            heading = a + (-1)**j*(.43 + .72*rnd.random()) + (j%3-1)*.43
            root = path[j]
            run = (.19 if young else .226)*(.96+.16*math.sin(3.8*t))*(1-.68*t*t)
            rise = (.07+.09*rnd.random())*(1-.59*t*t)
            elbow = root + yaw(heading-.13)*(.39*run) + UP*(rise*.6)
            fork = elbow + yaw(heading+.16)*(.36*run) + UP*(rise*.12)
            end = fork + yaw(heading)*(.25*run)+UP*(rise*.28)
            if far:
                tube([root,elbow,end], [.0067,.0047,.0012], 3)
            else:
                tube([root,elbow,fork,end], [.0067,.0047,.0033,.0012], 4 if near else 3)
            for k in range(6):
                parent = elbow.lerp(fork,(k+.05)*.34) if k<3 else fork.lerp(end,(k-3)*.5)
                if far:
                    parent = elbow.lerp(end,k*.2)
                angle = heading + (-1)**k*(.62+.61*rnd.random())
                tilt = -.21+.97*rnd.random()+.23*t
                length = (.111+.053*rnd.random())*(1.08-.27*t*t)
                bud = parent + (yaw(angle)+UP*tilt)*length*.59
                if near:
                    tube([parent,bud], [.0026,.00084], 3)
                # Compact meshes keep the same axes with longer folded
                # shoots. They do not replace the crown with crossed cards.
                turn = rnd.uniform(-.97,.97)
                side = (-1)**k
                tile = (j+k+2*i)%4
                size = length*(1.0 if near else 1.60 if far else 1.29)
                if not far or k!=(j+i)%6:
                    shoot(parent,angle,size,tilt+.14,turn,tile,side,.30)
                for h in range(4):
                    fan = angle + (-1)**h*(.52+.84*rnd.random())
                    roll = rnd.uniform(-1.2,1.2)
                    lift = -.08+.91*rnd.random()
                    drape = .33+.44*rnd.random()
                    span = length*(.68+.25*rnd.random())
                    if near or (not far and h==k%4):
                        start = parent.lerp(bud,.24+.25*h) if near else parent
                        shoot(start,fan,span*(1 if near else 1.39),lift,roll,(tile+h+1)%4,-side,drape)
    body = woodland.make_mesh(form+" wood "+tier,wood,faces,(.27,.24,.19),bark)
    crown = woodland.make_mesh(form+" leaf "+tier,leaf,blades,(.16,.31,.08),atlas)
    for obj, tex, leaves in [(body,images[0],False),(crown,images[1],True)]:
        preview(obj, tex, leaves)
        obj.location = (int(young)*1.6, int(not near)*-1.6, 0)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--editable", type=Path)
    parser.add_argument("--source", type=Path)
    parser.add_argument("--output-dir", type=Path, default=OUTPUT)
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    if args.source:
        bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()),load_ui=False)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        images = []
        for path in [OUTPUT.parent/"port-industrial/street-tree-bark.webp", OUTPUT/"alder-boughs.webp"]:
            im = bpy.data.images.load(str(path))
            im.pack()
            images.append(im)
        for tier in ("near","mid","far"):
            for young in (False,True):
                build(young,tier,images)
    if args.editable:
        args.editable.parent.mkdir(parents=True,exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(args.editable.resolve()),compress=True)
    args.output_dir.mkdir(parents=True,exist_ok=True)
    for tier in ("near","mid","far"):
        # Reuse the existing two-specimen, two-material forest container.
        parts = [woodland.pack(bpy.data.objects[f"{form} {part} {tier}"])
                 for form in ("forked","stool") for part in ("wood","leaf")]
        data = struct.pack("<4s4I",b"ALHM",*map(len,parts)) + b"".join(parts)
        result = gzip.compress(data,mtime=0)
        (args.output_dir/f"red-alder-{tier}.bin.gz").write_bytes(result)
        print(tier,len(result),[struct.unpack_from("<I",g,8)[0]//3 for g in parts])


if __name__ == "__main__":
    main()
