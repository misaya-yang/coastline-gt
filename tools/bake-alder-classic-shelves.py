"""Build the Alder classic return's retained till and regeneration shelves.

The editable XY lattice stores signed elevation in Z. Only the uphill banks
are added to the runtime terrain. The low points guide the wet soil mask.
"""
import argparse
import json
from pathlib import Path
import runpy
import sys

import bpy

SHELVES = (
    ("Old slope above the clear-cut","cedar",(1380,1585),(
        (339,-119,40,3.8,6.5),(332,-158,43,4.6,8.8),
        (303,-182,44,4.4,10.4),(280,-213,41,3.8,7.5),
        (260,-242,31,2.5,5.2),
    )),
    ("Intermittent draw on the regeneration bank","riparian",(1490,1725),(
        (277,-237,35,3.4,5.7),(248,-268,47,3.7,8.1),
        (203,-297,57,3.9,9.1),(156,-313,48,3.2,7.4),
        (113,-318,45,2.5,6.3),(85,-311,35,2.2,4.6),
    )),
    ("Gravel sill above the low alder margin","riparian",(1620,1830),(
        (88,-385,37,2.1,4.8),(74,-351,44,3.4,7.2),
        (61,-325,47,3.8,8.4),(42,-306,46,3.8,7.9),
        (13,-291,35,3.2,5.2),(-22,-291,31,2.1,3.6),
    )),
    ("Northern toe and retained canopy","cedar",(1730,1940),(
        (58,-186,33,2.2,5.2),(20,-200,41,3.3,7.7),
        (-22,-212,52,4.1,9.6),(-65,-229,43,4.0,8.5),
        (-96,-249,37,2.8,5.7),(-129,-263,30,2.4,4.6),
    )),
    ("Glacial scour on the finish approach","cedar",(1830,2010),(
        (-89,-398,43,3.9,6.2),(-111,-384,44,4.0,9.1),
        (-144,-368,46,3.9,8.6),(-181,-357,42,2.7,6.0),
        (-200,-339,37,2.2,4.1),
    )),
)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--primitives",type=Path,default=Path(__file__).with_name("bake-alder-cedar-creek.py"))
    parser.add_argument("--editable",type=Path)
    parser.add_argument("--source",type=Path)
    parser.add_argument("--output",type=Path,default=Path(__file__).resolve().parents[1]/"assets/terrain/woodland-v98/alder-classic-shelves.mjs")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    mesh = runpy.run_path(str(args.primitives))
    if args.source:
        bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()),load_ui=False)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        for index,(name,kind,stations,nodes) in enumerate(SHELVES):
            mesh["build_mesh"](name,kind,stations,nodes,index+3)
    if args.editable:
        bpy.ops.wm.save_as_mainfile(filepath=str(args.editable.resolve()),compress=True)
    out = [mesh["bake"](obj) for obj in bpy.data.objects if "cedar_creek" in obj]
    args.output.write_text("// Generated with tools/bake-alder-classic-shelves.py.\n"
                           "export const alderClassicShelves = "+json.dumps(out,separators=(",",":"))+";\n")


if __name__ == "__main__":
    main()
