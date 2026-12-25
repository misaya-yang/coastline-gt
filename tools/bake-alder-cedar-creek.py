"""Bake the editable Cedar Creek shoulders against the Alder survey.

blender -b -t 4 --python tools/bake-alder-cedar-creek.py -- \
  --editable /tmp/alder-cedar-creek.blend

XY is the game's XZ plane. Height is an offset to the Skagit survey.
Use --source to rebake edited terrain; preserve the XY lattice.
"""

import argparse
import base64
import json
import math
from pathlib import Path
import sys

import bpy


STEP = 5
# x, z, channel width, cut, up-bank height. The outer rock shoulder
# keeps the shelf above the stream while the low road bank follows its toe.
REACHES = (
    ("Cedar Creek and gravel fan", "riparian", (3275, 3705), (
        (190, 333, 28, 3.7, 4.9), (175, 320, 36, 4.8, 7.4),
        (157, 296, 42, 6.2, 8.0), (143, 276, 47, 8.8, 11.6),
        (138, 253, 45, 8.1, 10.8), (129, 230, 40, 4.8, 8.0),
        (111, 218, 36, 6.2, 6.8), (94, 208, 29, 5.0, 3.6),
        (79, 198, 26, 2.1, 2.6),
    )),
    ("Retained hemlock over the creek", "cedar", (3240, 3820), (
        (86, 327, 40, 3.3, 6.8), (110, 310, 48, 4.6, 10.8),
        (132, 289, 49, 6.1, 10.9), (160, 265, 47, 4.8, 10.0),
        (173, 244, 44, 3.8, 8.2), (191, 218, 38, 3.0, 5.0),
        (230, 200, 30, 2.4, 2.8),
    )),
    ("Lower alder flood ledge", "riparian", (3460, 3890), (
        (313, 292, 33, 4.6, 8.2), (303, 275, 34, 6.2, 8.6),
        (301, 256, 31, 5.7, 7.0), (294, 235, 31, 3.3, 5.2),
        (280, 214, 28, 4.9, 5.6), (249, 202, 26, 4.3, 4.4),
        (215, 199, 27, 2.8, 3.2),
    )),
    ("East traverse wooded rock shelves", "cedar", (3760, 4300), (
        (364, 357, 40, 3.9, 5.9), (385, 384, 48, 5.0, 8.3),
        (429, 412, 58, 6.4, 11.0), (478, 438, 62, 7.4, 12.4),
        (523, 462, 58, 7.9, 11.6), (572, 467, 53, 7.3, 10.2),
        (606, 462, 50, 5.4, 8.5), (654, 434, 46, 3.7, 6.0),
    )),
)


def clamp(v, lo=0., hi=1.):
    return min(hi, max(lo, v))


def smooth(a, b, x):
    v = clamp((x-a)/(b-a))
    return v*v*(3-2*v)


def lerp(a, b, t):
    return a+(b-a)*t


def build_coordinates(nodes):
    lengths = [0.]
    spans = []
    for a, b in zip(nodes, nodes[1:]):
        dx, dy = b[0]-a[0], b[1]-a[1]
        length = math.hypot(dx, dy)
        spans.append((a, b, dx, dy, length, lengths[-1]))
        lengths.append(lengths[-1] + length)
    return spans, lengths[-1]


def section(x, y, spans, length, index):
    nearest = math.inf
    for a, b, dx, dy, width, start in spans:
        u, v = x-a[0], y-a[1]
        t = clamp((u*dx+v*dy)/(width*width))
        dist = (u-t*dx)**2+(v-t*dy)**2
        if dist < nearest:
            nearest = dist
            signed = (u*dy-v*dx)/width
            along = start+t*width
            half, cut, shoulder = (lerp(a[i], b[i], t) for i in (2, 3, 4))
    edge = smooth(0, 26, along)*(1-smooth(length-34, length, along))
    if not edge or nearest > (half*1.54)**2:
        return 0., 0., 0.
    sway = .105*math.sin(along*.058+index*.78)+.049*math.cos(along*.107-index)
    v = signed/half-sway
    trench = 1-smooth(.08,.39,abs(v))
    lip = (1-smooth(.10,.59,abs(v-.58)))*(.69+.31*math.sin(along*.085+v*7)**2)
    shale = (1-smooth(.06,.19,abs(v-.43+.13*math.sin(along*.044)))) * smooth(32, 72, along)
    opposite = (1-smooth(.07,.45,abs(v+.74)))*.47
    branch = (1-smooth(.07,.26,abs(v+.31+.18*math.sin(along*.041)))) * smooth(36,62,along)*(1-smooth(.68*length,.92*length,along))
    relief = edge * (-cut*(trench+.36*branch)+shoulder*(.75*lip+.31*shale+.52*opposite))
    return max(-12.7,min(12.6,relief)), edge*max(trench*.91,branch*.63), edge*max(lip*.93,opposite,shale*.83)


def build_mesh(name, kind, stations, nodes, index):
    spans, length = build_coordinates(nodes)
    border = max(o[2] for o in nodes)*1.54+STEP
    x0 = math.floor((min(n[0] for n in nodes)-border)/STEP)*STEP
    y0 = math.floor((min(n[1] for n in nodes)-border)/STEP)*STEP
    nx = math.ceil((max(n[0] for n in nodes)+border-x0)/STEP)+1
    ny = math.ceil((max(n[1] for n in nodes)+border-y0)/STEP)+1
    vertices, faces, wash, cover = [], [], [], []
    for j in range(ny):
        for i in range(nx):
            x, y = x0+i*STEP, y0+j*STEP
            height, moisture, floor = section(x,y,spans,length,index)
            vertices.append((x,y,height))
            wash.append(moisture)
            cover.append(floor)
            if i and j:
                k = j*nx+i
                faces.append((k-nx-1,k-nx,k,k-1))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    for label, values in (("wash",wash),("cover",cover)):
        stream = mesh.attributes.new(label,"FLOAT","POINT")
        stream.data.foreach_set("value",values)
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    obj["cedar_creek"] = [x0,y0,nx,ny,STEP,*stations]
    obj["habitat"] = kind


def bake(obj):
    x,y,nx,ny,step,a,b = obj["cedar_creek"]
    wash = obj.data.attributes["wash"].data
    cover = obj.data.attributes["cover"].data
    stream = bytearray()
    zeros = 0
    for i,vertex in enumerate(obj.data.vertices):
        relief = round(clamp(vertex.co.z,-12.7,12.7)*10)+128
        mask = round(clamp(wash[i].value)*15)*16+round(clamp(cover[i].value)*15)
        if relief == 128 and not mask and zeros < 255:
            zeros += 1
            continue
        if zeros:
            stream.extend((0,zeros))
            zeros = 0
        stream.extend((relief,mask))
    if zeros:
        stream.extend((0,zeros))
    return [obj.name,obj["habitat"],[a,b],x,y,nx,ny,step,base64.b64encode(stream).decode()]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--editable",type=Path)
    parser.add_argument("--source",type=Path)
    parser.add_argument("--output",type=Path,default=Path(__file__).resolve().parents[1]/"assets/terrain/woodland-v98/alder-cedar-creek-fields.mjs")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    if args.source:
        bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()),load_ui=False)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        for index,(name,kind,stations,nodes) in enumerate(REACHES):
            build_mesh(name,kind,stations,nodes,index)
    if args.editable:
        bpy.ops.wm.save_as_mainfile(filepath=str(args.editable.resolve()),compress=True)
    data = [bake(obj) for obj in bpy.data.objects if "cedar_creek" in obj]
    args.output.write_text("// Generated with tools/bake-alder-cedar-creek.py.\n"
                           "export const alderCedarCreekFields = "+json.dumps(data,separators=(",",":"))+";\n")


if __name__ == "__main__":
    main()
