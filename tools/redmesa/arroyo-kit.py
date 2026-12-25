"""Author and pack the Red Mesa clast, wash and shrub geometry in Blender 5."""
import argparse
import gzip
from math import cos, pi, sin, sqrt
from pathlib import Path
from random import Random
import struct
import sys

import bpy
import bmesh
from mathutils import Vector


PALETTE = [
    ("Grey twig bark", (.32, .24, .16)),
    ("Creosote leaf", (.31, .37, .215)),
    ("Sage leaf silver", (.43, .46, .32)),
    ("Rabbitbrush branch tips", (.54, .52, .29)),
    ("Ephedra shoots", (.36, .41, .25)),
    ("Saltbush leaf", (.48, .49, .36)),
    ("Iron-cemented sandstone", (.48, .31, .217)),
    ("Weathered red rind", (.343, .204, .154)),
    ("Fresh sandstone cleavage", (.582, .401, .274)),
    ("Thin shale fragments", (.43, .286, .196)),
    ("Pale caliche", (.66, .50, .343)),
    ("Crust on dry wash", (.51, .349, .231)),
    ("Silt and fine sand", (.61, .443, .319)),
    ("Coarse arroyo floor", (.46, .302, .207)),
]
TAU = 2*pi
ROOT = Path(__file__).resolve().parents[2] / 'assets/terrain/desert-survey'


class Mesh:
    def __init__(self):
        self.points = []
        self.surfaces = []
        self.pigments = []

    def poly(self, indices, color):
        self.surfaces.append(tuple(indices))
        self.pigments.append(color)

    def ring(self, vertices):
        first = len(self.points)
        self.points.extend(vertices)
        return range(first, len(self.points))

    def join(self, a, b, color):
        for i in range(len(a)):
            j = (i+1) % len(a)
            self.poly((a[i], a[j], b[j], b[i]), color(i) if callable(color) else color)

    def stem(self, a, b, start, end, sides, color):
        axis = (b-a).normalized()
        across = axis.cross(Vector((.17, .94, .02))).normalized()
        other = axis.cross(across)
        circle = [across*cos(i*TAU/sides)+other*sin(i*TAU/sides) for i in range(sides)]
        first = self.ring([a+v*start for v in circle])
        last = self.ring([b+v*end for v in circle])
        self.join(first, last, color)
        self.poly(reversed(first), color)
        self.poly(last, color)

    def leaf(self, center, heading, length, width, color):
        head = heading.normalized()*length
        side = head.cross(Vector((.12, 0, 1))).normalized()*width
        upper = side.cross(head).normalized()*width*.25
        a, b, c, d, e, f = self.ring([
            center+head, center+side, center-head, center-side, center+upper, center-upper
        ])
        for u, v in [(a,b),(b,c),(c,d),(d,a)]:
            self.poly((u,v,e), color)
            self.poly((v,u,f), color)

    def object(self, name, collection, palette, open_surface=False):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.points, [], self.surfaces)
        for mat in palette:
            data.materials.append(mat)
        data.polygons.foreach_set('material_index', self.pigments)
        if not open_surface:
            bm = bmesh.new()
            bm.from_mesh(data)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            bm.to_mesh(data)
            bm.free()
        data.update()
        obj = bpy.data.objects.new(name, data)
        collection.objects.link(obj)
        return obj


def shrub(kind, lod, seed):
    m, rng = Mesh(), Random(seed)
    long = kind == 1
    width, height = [(.57, .77), (.36, .94), (.68, .58)][kind]
    count = (8, 6, 4)[lod]
    rotation = rng.uniform(0, TAU)
    for i in range(8):
        angle = rotation+i*2.399963
        reach = width*rng.uniform(.39, .93)
        rise = height*rng.uniform(.50, 1.)
        start = Vector((rng.uniform(-.05,.05), rng.uniform(-.05,.05), -.12))
        mid = Vector((cos(angle)*reach*.49, sin(angle)*reach*.47, rise*.41))
        crown = Vector((cos(angle)*reach, sin(angle)*reach, rise))
        if i >= count:
            continue
        m.stem(start, mid, (.022,.016,.015)[kind], .010, 4 if lod<2 else 3, 0)
        m.stem(mid, crown, .010, .003, 4 if lod<2 else 3, 4 if long else 0)
        forks = (3, 2, 1)[lod]
        for j in range(forks):
            heading = angle+(j-1)*rng.uniform(.53,1.28)
            base = mid.lerp(crown, .28+j*.22)
            length = height*(.26 if long else .18)*rng.uniform(.73,1.32)
            run = length*(.42 if long else 1.12)
            tip = base+Vector((cos(heading)*run,sin(heading)*run,length))
            m.stem(base,tip,.006 if long else .008,.0026,3,4 if long else 0)
            if long:
                # Ephedra has jointed upright green twigs and tiny scale leaves.
                split = tip+Vector((cos(heading+1.4)*run*.59,sin(heading+1.4)*run*.59,length*.58))
                m.stem(tip.lerp(base,.3),split,.004,.0019,3,4)
                continue
            leaves = (4, 3, 2)[lod]
            for n in range(leaves):
                phi = heading+2.399963*n+rng.uniform(-.24,.24)
                directed = Vector((cos(phi),sin(phi),rng.uniform(.33,.81)))
                center = base.lerp(tip,.41+.59*(n/leaves))+directed*rng.uniform(.012,.028)
                leaf = rng.uniform(.055,.118) * (1.13 if lod==1 else 1.39 if lod==2 else 1.)
                color = (1,2,3)[(i+n+j)%3] if kind == 0 else (2,5,5)[(i+j+n)%3]
                m.leaf(center,directed,leaf,leaf*(.28 if kind==0 else .44),color)
    return m


def clast(kind, lod, seed):
    m, rng = Mesh(), Random(seed)
    angles = [i*TAU/9+rng.uniform(-.15,.15) for i in range(9)]
    footprint = [rng.uniform(.39,.54) for _ in angles]
    h = (.73, .42, .57)[kind]
    depth = (.83, 1.22, .88)[kind]
    rows = [
        (-.32,.82),(-.12,1.00),(.06,1.),(.17,.87),(.23,.97),(.41,.88),(.52,.91),(.70,.59)
    ]
    if lod == 1:
        rows = [rows[j] for j in (0,2,4,5,7)]
    elif lod == 2:
        rows = [rows[j] for j in (0,3,7)]
    rows = list(rows)
    last = None
    for j, (y, scale) in enumerate(rows):
        wobble = sin(j*1.71+kind)
        rim = m.ring([(cos(a)*q*scale+y*.18+kind*.028,
                       sin(a)*q*scale*depth+.055*wobble,
                       y*h+q*(.072*cos(a+.9*kind)+.092*sin(2*a+j))) for a,q in zip(angles,footprint)])
        if last is None:
            m.poly(reversed(rim), 7 if kind!=2 else 10)
        else:
            m.join(last, rim, lambda i: [6, 7, 8, 9, 10][
                (j*(kind+1)+int(i in (2,5,7))+kind)%5] if kind==2 else
                (7 if j%3==1 else (9 if kind==1 else 6)+(i+j)%2*(0 if kind==1 else 2)))
        last = rim
    m.poly(last, (8,9,10)[kind])
    return m


def arroyo(lod, seed):
    m, rng = Mesh(), Random(seed)
    length, width = ((18,12),(12,8),(8,6))[lod]
    for row in range(length+1):
        z = row/length
        for col in range(width+1):
            x = col*2/width-1
            seam = sin(z*8.1+(seed%11)*.47)*.23+.12*sin(z*19.2)
            envelope = max(0., sin(pi*z))**.72*max(0., 1.-x*x)**1.8
            bed = max(0., 1.-abs(x-seam)*4.6)**1.25
            shoulders = .48+.31*cos((x-seam)*7.4)+.15*sin(x*19+z*31)
            # Positive incision relief means the central floor closes against
            # the existing ground, and the deposited banks rise around it.
            y = envelope*(.23+(1.-bed)*shoulders+.08*rng.random())
            m.points.append((x,-z,y))
            a = row*(width+1)+col
            if row and col:
                b, c, d = a-1, a-width-1, a-width-2
                color = (13 if bed>.57 else 12 if z>.62 else 11)
                m.poly((d,a,c),color)
                m.poly((d,b,a),color)
    return m


def pack(mesh):
    mesh.calc_loop_triangles()
    vertices, indices, lookup = [], [], {}
    for t in mesh.loop_triangles:
        color = PALETTE[mesh.polygons[t.polygon_index].material_index][1]
        # Store linear RGB as a byte. Values retain the same units as material
        # base colours and are lit normally by the game.
        rgb = tuple(round(channel*255) for channel in color)
        for k in t.loops:
            loop = mesh.loops[k]
            x,d,y = mesh.vertices[loop.vertex_index].co
            nx,nd,ny = mesh.corner_normals[k].vector
            item = (round(x*10000),round(y*10000),round(-d*10000),
                    round(nx*127),round(ny*127),round(-nd*127),*rgb)
            if item not in lookup:
                lookup[item] = len(vertices)
                vertices.append(item)
            indices.append(lookup[item])
    data = b''.join(struct.pack('<hhhbbbBBB', *v) for v in vertices)
    return struct.pack('<HH', len(vertices),len(indices)) + data + struct.pack(f'<{len(indices)}H',*indices)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--blend', type=Path, required=True)
    parser.add_argument('--output', type=Path, default=ROOT)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene['Asset licence'] = 'Coastline GT original environmental meshes · CC0 1.0'
    palette = []
    for title, rgb in PALETTE:
        mat = bpy.data.materials.new(title)
        mat.diffuse_color = (*rgb,1)
        shader = mat.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value = (*rgb,1)
        shader.inputs['Roughness'].default_value = .87
        palette.append(mat)
    tiers = []
    for lod in range(3):
        collection = bpy.data.collections.new(('Near','Middle','Distant')[lod])
        scene.collection.children.link(collection)
        packed = []
        for name, factory, kind in [
            ('Rabbitbrush',shrub,0),('Ephedra',shrub,1),('Fourwing saltbush',shrub,2),
            ('Sandstone blocks',clast,0),('Shale stringers',clast,1),('Caliche slabs',clast,2),
            ('Banked arroyo',arroyo,None)
        ]:
            for variant in range(2):
                seed = 64513+variant*53017+(kind or 0)*7769
                cage = factory(lod,seed) if kind is None else factory(kind,lod,seed)
                obj = cage.object(f'{name} {variant+1}',collection,palette,kind is None)
                obj.location = ((len(packed)%7)*2.65,(len(packed)//7)*3.1+lod*8,0)
                packed.append(pack(obj.data))
        tiers.append(b''.join(packed))
    args.output.mkdir(parents=True,exist_ok=True)
    args.blend.parent.mkdir(parents=True,exist_ok=True)
    args.output.joinpath('arroyo-kit.bin.gz').write_bytes(gzip.compress(b'RAK1\x03'+b''.join(tiers),compresslevel=9,mtime=0))
    args.output.joinpath('arroyo-kit-low.bin.gz').write_bytes(gzip.compress(b'RAK1\x02'+b''.join(tiers[1:]),compresslevel=9,mtime=0))
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(args.blend),compress=True)


if __name__ == '__main__':
    main()
