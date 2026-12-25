"""Build the original Bayin flock meshes in Blender and pack the game geometry.

Blender -b -t 2 --python tools/bayin/sheep.py -- assets/terrain/bayin
Add --blend /tmp/bayin-sheep.blend after the output directory to save the scene.
"""

import argparse
import gzip
import math
import struct
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector


def field(x, y, z, seed):
    return (0.54 * math.sin(26*x + 37*y + 12*z + seed)
            + 0.30 * math.sin(63*x - 24*y + 48*z + seed*1.7)
            + 0.16 * math.cos(91*x + 71*y - 30*z + seed*5.3))


class Sheep:
    def __init__(self, low):
        self.low = low
        self.points = []
        self.quads = []
        self.tone = []

    def loft(self, sections, wool, sides, crimp=0.0, reference=(1, 0, 0), flat_tip=False):
        """Circular cross sections on a curved anatomical centerline."""
        axes = [Vector(section[:3]) for section in sections]
        root = len(self.points)
        ref = Vector(reference)
        for r, (center, section) in enumerate(zip(axes, sections)):
            tangent = (axes[min(r+1, len(axes)-1)] - axes[max(0, r-1)]).normalized()
            axis = (ref - tangent * tangent.dot(ref)).normalized()
            across = tangent.cross(axis)
            for i in range(sides):
                angle = math.tau*i/sides
                ray = math.cos(angle)*axis*section[3] + math.sin(angle)*across*section[4]
                point = center + ray
                curl = field(*point, r*.34)
                point += crimp*curl*ray.normalized()
                if flat_tip and r==len(sections)-1:
                    point.z = center.z
                self.points.append(tuple(point))
                under = max(0.0, min(1.0, (point.z-.35)*1.9))
                self.tone.append((wool, 0.47 + (0.27*under if wool > .5 else .12) + 0.13*curl))
        for j in range(len(sections)-1):
            for i in range(sides):
                a, b = root+j*sides+i, root+j*sides+(i+1) % sides
                self.quads.append((a, b, b+sides, a+sides))
        self.quads.append(tuple(root+i for i in reversed(range(sides))))
        end = root+sides*(len(sections)-1)
        self.quads.append(tuple(end+i for i in range(sides)))

    def build(self, grazing):
        fleece_sides, limb_sides = (12, 6) if self.low else (22, 9)
        # Wider fat-tailed hindquarters and a lower brisket in front.
        fleece = [
            (0,-.664,.615,.044,.057),(0,-.595,.609,.161,.188),
            (0,-.497,.612,.237,.244),(0,-.350,.619,.264,.265),
            (0,-.172,.613,.258,.259),(0,.025,.624,.234,.255),
            (0,.209,.629,.225,.253),(0,.354,.638,.191,.218),
            (0,.471,.630,.151,.162),(0,.519,.629,.079,.104),
        ]
        self.loft(fleece, 1, fleece_sides, .009 if self.low else .018)
        self.loft([(0,-.542,.687,.124,.164),(0,-.672,.644,.137,.119),
                   (0,-.723,.560,.108,.082),(0,-.732,.494,.044,.032)],
                  .96, limb_sides, .006)

        for side in (-1, 1):
            fore = .378 if side < 0 else .423
            hind = -.448 if side < 0 else -.462
            x0, x1 = (.161, .168) if side < 0 else (.155, .172)
            self.loft([(side*.135,.298,.666,.095,.103),
                       (side*.163,.352,.520,.084,.090),
                       (side*.166,.370,.391,.047,.055)],
                      .93, limb_sides, .006)
            self.loft([(side*.155,.353,.469,.052,.059),
                       (side*.161,.382,.303,.033,.037),
                       (side*x0,fore-.023,.135,.024,.032),
                       (side*x0,fore,.083,.029,.033)], .29, limb_sides)
            self.loft([(side*.155,-.425,.619,.094,.149),
                       (side*.173,-.374,.479,.084,.112),
                       (side*.166,-.356,.381,.052,.067)],
                      .95, limb_sides, .008)
            self.loft([(side*.172,-.370,.463,.055,.067),
                       (side*.166,-.506,.251,.032,.043),
                       (side*x1,hind-.043,.132,.024,.034),
                       (side*x1,hind,.073,.027,.031)], .29, limb_sides)
            for x, y in ((x0, fore), (x1, hind)):
                for split in (-1, 1):
                    u = side*x + split*.014
                    self.loft([(u,y-.006,.091,.016,.029),(u,y+.004,.046,.017,.039),
                               (u,y+.013,.002,.016,.036)], .04, 6, flat_tip=True)

        if grazing:
            neck = [(0,.350,.670,.133,.170),(0,.511,.574,.108,.130),
                    (0,.633,.417,.081,.108),(0,.725,.296,.065,.077)]
            head = [(0,.670,.359,.049,.053),(0,.749,.270,.072,.067),
                    (0,.819,.196,.060,.053),(0,.886,.114,.045,.041),
                    (0,.915,.093,.039,.027)]
            cheek, back, high = .742, .688, .270
        else:
            neck = [(0,.360,.660,.133,.166),(0,.493,.746,.110,.126),
                    (0,.501,.891,.079,.094),(0,.563,.972,.063,.081)]
            head = [(0,.505,1.007,.048,.064),(0,.597,.994,.079,.085),
                    (0,.684,.952,.070,.070),(0,.764,.911,.058,.048),
                    (0,.794,.903,.045,.034)]
            cheek, back, high = .608, .567, 1.015
        self.loft(neck, .18, fleece_sides, .003)
        self.loft(head, .11, fleece_sides, .002)
        for side in (-1, 1):
            self.loft([(side*.054,back,high,.030,.017),
                       (side*.111,back-.041,high-.032,.037,.013),
                       (side*.151,back-.093,high-.085,.026,.009),
                       (side*.168,back-.117,high-.120,.006,.004)],
                      .16, limb_sides, reference=(0,1,0))
            self.loft([(side*.063,cheek,high-.031,.010,.009),
                       (side*.078,cheek+.004,high-.031,.006,.005)],
                      .005, 6, reference=(0,0,1))

    def object(self, name, offset):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.quads)
        mesh.update()
        edits = bmesh.new()
        edits.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(edits, faces=list(edits.faces))
        edits.to_mesh(mesh)
        edits.free()
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.location.x = offset
        for poly in mesh.polygons:
            poly.use_smooth = True
        coat = mesh.attributes.new('coats', 'FLOAT_COLOR', 'POINT')
        for color, (wool, value) in zip(coat.data,self.tone):
            color.color = (wool, value, .0, 1.0)
        return obj


def pack(obj, filepath):
    mesh = obj.data
    mesh.calc_loop_triangles()
    indices = [i for face in mesh.loop_triangles
               for i in (face.vertices[0],face.vertices[2],face.vertices[1])]
    payload = bytearray(struct.pack("<4sII",b"CLDG",len(mesh.vertices),len(indices)))
    coat = mesh.attributes['coats'].data
    for vertex, color in zip(mesh.vertices,coat):
        x, y, z = vertex.co
        nx, ny, nz = vertex.normal
        wool, shade = color.color[:2]
        payload.extend(struct.pack("<hhhbbbBHH",
                                   round(x*3000),round(z*3000),round(y*3000),
                                   round(nx*127),round(nz*127),round(ny*127),0,
                                   round(wool*65535),round(shade*65535)))
    payload.extend(struct.pack(f"<{len(indices)}H",*indices))
    filepath.write_bytes(gzip.compress(payload, mtime=0))
    print(filepath.name, len(mesh.vertices), len(indices)//3)


def main():
    args = argparse.ArgumentParser()
    args.add_argument("output",type=Path)
    args.add_argument("--blend",type=Path)
    options = args.parse_args(sys.argv[sys.argv.index("--")+1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    options.output.mkdir(parents=True,exist_ok=True)
    for lod, low in enumerate((False,True)):
        for i, pose in enumerate(("graze","watch")):
            sheep = Sheep(low)
            sheep.build(i==0)
            obj = sheep.object(f"Bayin sheep {pose} LOD{lod}", 2*i+5*lod)
            suffix = "-lo" if low else ""
            pack(obj,options.output/f"sheep-{pose}{suffix}.geo.gz")
    if options.blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(options.blend))


if __name__=="__main__":
    main()
