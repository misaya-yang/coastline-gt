"""Build two branching conifer silhouettes for the sheltered East Fork.

Blender -b -t 4 --python tools/alder-interior/bake-east-fork-boughs.py -- \
  --editable tools/alder-east-fork/rebuild/east-fork-conifers.blend

Branch origins, the swept leader and the root flare survive all three
geometry tiers. Use --source to export an edited Blender file.
"""
import argparse
import gzip
from pathlib import Path
import runpy
import struct
import sys

import bpy

specimens = ("East Fork hemlock", "East Fork Douglas-fir")


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--primitives',type=Path,default=Path(__file__).with_name('bake-hemlock.py'))
    parser.add_argument('--editable',type=Path)
    parser.add_argument('--source',type=Path)
    parser.add_argument('--output-dir',type=Path,default=Path(__file__).resolve().parents[2]/'assets/terrain/woodland-v98')
    args=parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    base=runpy.run_path(str(args.primitives))
    if args.source:
        bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()),load_ui=False)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        for name in specimens:
            for tier in ("near","mid","far"):
                base['grow_crown'](name,tier)
    if args.editable:
        bpy.ops.wm.save_as_mainfile(filepath=str(args.editable.resolve()),compress=True)
    for tier in ("near","mid","far"):
        data=[base["encode"](bpy.data.objects[f"{name} {part} / {tier}"])
              for name in specimens for part in ("wood","needles")]
        pack=struct.pack('<4sIIII',b'ALHM',*map(len,data))+b''.join(data)
        (args.output_dir/f"east-fork-conifers-{tier}.bin.gz").write_bytes(gzip.compress(pack,mtime=0))
        print(tier,[struct.unpack_from('<I',mesh,8)[0]//3 for mesh in data])


if __name__ == "__main__":
    main()
