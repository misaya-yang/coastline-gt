"""Rebuild the drooping leaf clusters and branched Cedar Creek maple.

blender -b --python tools/alder-north-fork/bake-cedar-creek-maple.py -- \
  --editable tools/alder-cedar-creek/rebuild/closed-maple.blend

The neighbouring bake-maple.py provides the original tube, leaf and mesh
packing primitives. This understory form has smaller leaves and more
shoots, with a separate low-detail export. It uses original geometry.
"""

import argparse
import gzip
import math
from pathlib import Path
import random
import struct
import sys

import bpy

from importlib.util import spec_from_file_location, module_from_spec


def build(tier, base):
    low = tier == 'low'
    rnd = random.Random(499751)
    trunks, wood_faces, leaves, leaf_faces, uv = [], [], [], [], []
    bark_uv = []
    v = base.vector
    for tree in range(4):
        heading = tree*2.39996+.44
        turn = v(math.cos(heading),math.sin(heading),0)
        cross = v(-turn.y,turn.x,0)
        height = .74+.19*rnd.random()
        span = .30+.16*rnd.random()

        def axis(t):
            return turn*(span*math.sin(1.88*t))*max(0,t)**.42+cross*(.092*math.sin(t*4.1+tree)*t)+v(0,0,height*t)
        base.add_tube([axis(t) for t in [-.025,.05,.19,.38,.58,.77,.93,1]],
                      [.021,.018,.014,.010,.007,.0045,.0022,.001],trunks,wood_faces,5 if low else 7,bark_uv)
        for branch,t in enumerate([.38,.50,.62,.73,.84,.95]):
            heading2 = heading+(-1)**branch*(.44+.21*branch)
            direction = v(math.cos(heading2),math.sin(heading2),.34+.31*rnd.random())
            length = (.29+.16*math.sin(4.0*t))*(.66+.40*rnd.random())
            root = axis(t)
            bend = root+direction*length*.44
            tip = root+direction*length-v(0,0,.045*rnd.random())
            base.add_tube([root,bend,tip],[.007,.0042,.001],trunks,wood_faces,4 if low else 5,bark_uv)
            for n in range(6):
                fan = heading2+(-1)**n*(.58+.33*(n/4))+.32*(rnd.random()-.5)
                spray = v(math.cos(fan),math.sin(fan),.25+.44*rnd.random())
                step = bend.lerp(tip,(n+.62)/6.66)
                end = step+spray*(.085+.089*rnd.random())
                if not low or n in [1,3]:
                    base.add_tube([step,step.lerp(end,.51),end],[.0028,.0015,.00058],trunks,wood_faces,3 if low else 4,bark_uv)
                base.shoot(step,spray,(end-step).length*(1.27 if low else 1.14),
                           (-1)**n*.74,(n+branch)%4,leaves,leaf_faces,uv,not low)
                for blade in range(8):
                    hp = fan+(-1)**blade*(.51+.77*rnd.random())
                    facing = v(math.cos(hp),math.sin(hp),.20+.42*rnd.random())
                    leaf = .029+.023*rnd.random()
                    roll = rnd.uniform(-.52,.52)
                    origin = step.lerp(end,(blade+.42)/8.55)
                    if not low or blade==n%8:
                        base.shoot(origin,facing,leaf*(3.68 if low else 2.93),roll,
                                   (n+branch+blade)%4,leaves,leaf_faces,uv)
    return (base.make_mesh("cedar creek wood / "+tier,trunks,wood_faces,(.23,.24,.15),bark_uv),
            base.make_mesh("cedar creek leaf / "+tier,leaves,leaf_faces,(.19,.30,.10),uv))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--primitives",type=Path,default=Path(__file__).with_name("bake-maple.py"))
    parser.add_argument("--editable",type=Path)
    parser.add_argument("--source",type=Path)
    parser.add_argument("--output-dir",type=Path,default=Path(__file__).resolve().parents[2]/"assets/terrain/woodland-v98")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    spec = spec_from_file_location("vine_maple",args.primitives)
    base = module_from_spec(spec)
    spec.loader.exec_module(base)
    if args.source:
        bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()),load_ui=False)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        for tier in ["high","low"]:
            build(tier,base)
    if args.editable:
        bpy.ops.wm.save_as_mainfile(filepath=str(args.editable.resolve()),compress=True)
    for tier in ["high","low"]:
        body,leaves = [base.pack(bpy.data.objects[f"cedar creek {part} / {tier}"]) for part in ["wood","leaf"]]
        payload = gzip.compress(struct.pack("<I",len(body))+body+leaves,mtime=0)
        (args.output_dir/f"cedar-creek-maple-{tier}.bin.gz").write_bytes(payload)


if __name__ == "__main__":
    main()
