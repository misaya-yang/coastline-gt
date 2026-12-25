"""Author buried forest-floor shoulders and their exposed roots in Blender."""
import argparse
import gzip
import math
from pathlib import Path
import random
import runpy
import struct
import sys

import bpy

ROOT = Path(__file__).resolve().parents[2]
helpers = runpy.run_path(str(Path(__file__).with_name('bake-hemlock.py')))
v3 = helpers['vec']
forms = ('wet root ledge','dry duff edge')


def make_bank(name,wet,near):
    rng=random.Random(21404 if wet else 38832)
    ground=([],[],[])
    wood=([],[],[])
    div=16 if near else 8
    cross=[(-.52,-.15),(-.34,-.02),(-.24,.08),(-.15,.20),(-.088,.67),
           (.01,.79),(.17,.55),(.34,.14),(.52,-.14)]
    if not near:
        cross=[cross[i] for i in (0,2,3,4,5,7,8)]
    for a in range(div+1):
        u=(a/div)*2-1
        shape=1-abs(u)**3.5
        bend=.075*math.sin(u*3.1+(1.6 if wet else .27))
        chip=.08*math.cos(u*19.7)+.055*math.sin(u*37.3)
        notch=1-.43*max(0.,1-abs(u-.40)*5)-.40*max(0.,1-abs(u+.35)*6)
        for j,(depth,height) in enumerate(cross):
            v=depth+bend*shape
            h=(height*(.62+.38*notch)+chip*math.cos(j*.78))*shape-.2*(1-shape)
            ground[0].append(v3(u*.5,v,h))
            ground[1].append((a/div,j/(len(cross)-1)))
            if a and j:
                step=len(cross);i=a*step+j
                ground[2].append((i-step-1,i-1,i,i-step))
    roots=7 if near else 3
    for j in range(roots):
        u=-.38+j*.74/(roots-1)+rng.uniform(-.048,.05)
        v=-.10+.075*math.sin(u*6.2+(1.6 if wet else .27))
        lip=.63*(1-abs(u*1.83)**3.5)
        d=rng.uniform(-.07,.09)
        pts=[v3(u+d*.5,v+.09,lip),v3(u,v+.004,lip*.88),
             v3(u+d*.54,v-.063,lip*.55),v3(u+d,v-.114,lip*.22),
             v3(u+d*1.34,v-.195,-.069)]
        rad=rng.uniform(.009,.018)*(1.15 if wet else .95)
        helpers['add_tube'](pts,[rad*1.25,rad,rad*.65,rad*.29,rad*.08],5 if near else 4,wood)
        if near:
            fork=[pts[2],pts[2]+v3(.049,-.019,.021),
                  pts[3]+v3(.055,-.04,.0),pts[4]+v3(.110,-.017,0.)]
            helpers['add_tube'](fork,[rad*.55,rad*.38,rad*.15,rad*.065],4,wood)
    tier='near' if near else 'far'
    return (helpers['make_mesh'](f'{name} soil / {tier}',ground,(.19,.14,.095,1)),
            helpers['make_mesh'](f'{name} roots / {tier}',wood,(.24,.16,.10,1)))


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--editable',type=Path)
    parser.add_argument('--source',type=Path)
    parser.add_argument('--output-dir',type=Path,default=ROOT/'assets/terrain/woodland-v98')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    if args.source:
        bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()),load_ui=False)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        for i,name in enumerate(forms):
            for near in (True,False):
                make_bank(name,i==0,near)
    if args.editable:
        bpy.ops.wm.save_as_mainfile(filepath=str(args.editable.resolve()),compress=True)
    for tier in ('near','far'):
        blobs=[helpers['encode'](bpy.data.objects[f'{name} {role} / {tier}'])
               for name in forms for role in ('soil','roots')]
        data=struct.pack('<4sIIII',b'ALBK',*map(len,blobs))+b''.join(blobs)
        path=args.output_dir/f'duff-bank-{tier}.bin.gz'
        path.write_bytes(gzip.compress(data,mtime=0))
        print(tier,path.stat().st_size)


if __name__=='__main__':
    main()
