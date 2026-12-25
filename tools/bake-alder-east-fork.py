"""Model the linked East Fork shelves and bake them in the Skagit frame.

Blender -b -t 4 --python tools/bake-alder-east-fork.py -- \
  --editable tools/alder-east-fork/rebuild/terraces.blend
"""
import argparse
import json
from pathlib import Path
import runpy
import sys

import bpy


REACHES = (
    ("Wet bench downstream of the truss","riparian",(4470,4600),(
        (770,96,29,3.6,5.3),(800,105,40,6.2,10.3),(825,93,43,5.9,9.8),
        (847,75,36,5.7,8.1),(870,56,39,4.2,6.3),(893,45,32,2.7,4.6),
    )),
    ("Old hemlock over the bend","cedar",(4540,4810),(
        (851,29,37,3.7,6.7),(891,6,49,5.2,8.8),(907,-32,57,6.4,10.2),
        (920,-69,55,7.4,11.9),(934,-105,48,6.7,10.4),(953,-139,43,4.8,6.3),
    )),
    ("Forest seep and eroded knob","cedar",(4730,4900),(
        (889,-151,35,4.7,6.5),(864,-182,41,6.1,9.3),(829,-205,47,7.5,11.1),
        (804,-224,43,7.1,9.7),(780,-234,42,5.9,8.6),(744,-237,37,4.1,6.1),
    )),
    ("Younger stand across the former track","harvest",(4650,4990),(
        (799,-94,36,3.1,4.9),(774,-120,42,4.8,7.7),(749,-151,39,5.4,8.0),
        (719,-184,45,6.2,8.8),(684,-220,46,6.0,8.3),(657,-244,41,4.7,6.8),
    )),
    ("Retained fir at the south transition","cedar",(4860,5100),(
        (756,-253,34,3.7,6.0),(729,-283,42,4.4,7.2),(704,-314,35,5.2,7.9),
        (675,-345,36,5.9,9.1),(649,-379,43,6.3,9.5),(621,-407,42,4.2,6.8),
    )),
)


def main():
    root=Path(__file__).resolve().parents[1]
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--primitives",type=Path,default=Path(__file__).with_name("bake-alder-cedar-creek.py"))
    parser.add_argument("--editable",type=Path)
    parser.add_argument("--source",type=Path)
    parser.add_argument("--output",type=Path,default=root/"assets/terrain/woodland-v98/alder-east-fork-fields.mjs")
    args=parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    bake=runpy.run_path(str(args.primitives))
    if args.source:
        bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()),load_ui=False)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        for index,(name,kind,stations,points) in enumerate(REACHES):
            bake["build_mesh"](name,kind,stations,points,index+2)
    if args.editable:
        bpy.ops.wm.save_as_mainfile(filepath=str(args.editable.resolve()),compress=True)
    values=[bake["bake"](obj) for obj in bpy.data.objects if "cedar_creek" in obj]
    args.output.write_text("// Generated with tools/bake-alder-east-fork.py.\n"
                           "export const alderEastForkFields = "+json.dumps(values,separators=(",",":"))+";\n")


if __name__=="__main__":
    main()
