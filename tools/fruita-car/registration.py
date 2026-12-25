"""Model the detachable Fruita F40 display plate in Blender and export its evaluated meshes.

Blender --background --python tools/fruita-car/registration.py -- /path/F40-plate.blend
Dimensions are metres. On the bench, +X is viewer-right, +Z is up and -Y
faces the viewer. The exporter rotates this assembly into F40 coachwork axes.
"""
import base64
import json
import math
from pathlib import Path
import struct
import sys

# Keep embedded Python caches outside the signed application bundle.
sys.dont_write_bytecode = True
import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import tessellate_polygon


PLY = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
ROOT = Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"

def linear(color):
    return tuple(((a / 255 + .055) / 1.055) ** 2.4 if a > 10 else a / 3294.6
                 for a in bytes.fromhex(color))

# Shared by the evaluated Blender model and the game mesh export.
FINISH = {
    "Rolled aluminum and fasteners": (.64, .34, .04),
    "Reflective film and printed inks": (.045, .46, .27),
    "Powder-coated steel and rubber": (.24, .69, .04),
    "Thin screened and reflective face": (.045, .46, .27),
}
materials = {}
for name, (metal, rough, coat) in FINISH.items():
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    shader = nodes.get("Principled BSDF")
    tint = nodes.new("ShaderNodeVertexColor")
    tint.layer_name = "Tint"
    material.node_tree.links.new(tint.outputs["Color"], shader.inputs["Base Color"])
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Coat Weight"].default_value = coat
    shader.inputs["Coat Roughness"].default_value = .29
    materials[name] = material
ALLOY, FILM, FRAME, SCREEN = materials.keys()

class Mesh:
    def __init__(self, name, finish):
        self.name = name
        self.finish = finish
        self.vertices, self.colors, self.faces = [], [], []

    def point(self, x, z, depth, color):
        self.vertices.append((x, -depth, z))
        self.colors.append(color)
        return len(self.vertices) - 1

    def ring(self, outline, depth, color):
        return [self.point(x, z, depth, color) for x, z in outline]

    def bridge(self, a, b):
        for i in range(len(a)):
            j = (i + 1) % len(a)
            self.faces.append((a[i], a[j], b[j], b[i]))

    def polygon(self, points, depth, color):
        ring = self.ring(points, depth, color)
        coords = [Vector((x, z, 0)) for x, z in points]
        for a, b, c in tessellate_polygon([coords]):
            self.faces.append((ring[a], ring[b], ring[c]))

    def solid(self, points, near, far, color, front=None):
        rear = self.ring(points, far, color)
        face = self.ring(points, near, color)
        self.bridge(rear, face)
        self.faces.append(tuple(reversed(rear)))
        if front is None:
            self.faces.append(tuple(face))
        else:
            self.polygon(points, near, front)

    def object(self):
        data = bpy.data.meshes.new(self.name)
        data.from_pydata(self.vertices, [], self.faces)
        data.materials.append(materials[self.finish])
        data.update()
        color = data.color_attributes.new(name="Tint", type="FLOAT_COLOR", domain="POINT")
        for target, rgb in zip(color.data, self.colors):
            target.color = (*rgb, 1)
        obj = bpy.data.objects.new(self.name, data)
        scene.collection.objects.link(obj)
        return obj

def rounded(x, z, rx, rz, r, segments=5):
    result = []
    for i, (a, b) in enumerate(((1, -1), (1, 1), (-1, 1), (-1, -1))):
        for j in range(segments + 1):
            angle = (-1 + i + j / segments) * math.pi / 2
            result.append((x + a * (rx - r) + r * math.cos(angle),
                           z + b * (rz - r) + r * math.sin(angle)))
    return result

def rim(part, rows):
    rings = [part.ring(rounded(0, 0, x, z, r), depth, color) for x, z, r, depth, color in rows]
    for a, b in zip(rings, rings[1:]):
        part.bridge(a, b)
    return rings

def rectangle(x, z, w, h):
    return [(x-w/2, z-h/2), (x+w/2, z-h/2), (x+w/2, z+h/2), (x-w/2, z+h/2)]

metal = Mesh("Plate / rolled aluminum blank", ALLOY)
edge = rim(metal, [
    (.1509, .0747, .0098, -.0023, linear("7c7d77")),
    (.1524, .0762, .0104, -.0013, linear("a6a59e")),
    (.1524, .0762, .0104, -.0004, linear("b8b7ad")),
    (.1518, .0756, .0101, .0003, linear("cfccc0")),
    (.1514, .0752, .0098, .0016, linear("aaaba2")),
])
metal.faces.append(tuple(reversed(edge[0])))

film = Mesh("Plate / rolled lip and screened Centennial design", FILM)
rim(film, [
    (.1514, .0752, .0098, .0016, linear("aaaba2")),
    (.1494, .0732, .0093, .0023, linear("ded7c5")),
    (.1473, .0711, .0091, .0021, linear("d3cdbc")),
    (.1444, .0682, .0082, .00068, linear("c7c2ad")),
])
# The screen print lies on a continuous thin reflective sheet. A slight
# tonal transition is built into the print, with no copied reference imagery.
print_rows = [
    (-.0682, "cead83"),(-.065, "d5b88e"),(-.052, "dabe95"),
    (-.034, "d7c5a7"),(-.012, "d4d2bb"),(.010, "d8d8c6"),
    (.028, "d7d9d2"),(.045, "becdd0"),(.061, "afc4cc"),
    (.065, "abc2cc"),(.0682, "abc3cc"),
]
picture = Mesh("Plate / original sandstone and mountain print", FILM)
screen = Mesh("Plate / fused reflective face", SCREEN)
pairs = []
game_pairs = []
for z, hex_color in print_rows:
    rad = .0082
    dx = .1444 - rad + math.sqrt(rad**2 - max(0., abs(z)-.0682+rad)**2)
    pairs.append([picture.point(-dx,z,.00068,linear(hex_color)),picture.point(dx,z,.00068,linear(hex_color))])
    game_pairs.append([screen.point(-dx,z,.00068,(1,1,1)),screen.point(dx,z,.00068,(1,1,1))])
for a, b in zip(pairs, pairs[1:]):
    picture.faces.append((a[0],a[1],b[1],b[0]))
for a, b in zip(game_pairs, game_pairs[1:]):
    screen.faces.append((a[0],a[1],b[1],b[0]))

picture.polygon([(-.136,-.030),(-.130,-.003),(-.107,.003),(-.079,.017),(-.057,.010),(-.032,.020),
              (-.010,.016),(.019,.024),(.058,.008),(.078,.014),(.119,.003),(.137,-.004),(.137,-.031)],
             .00079,linear("c7d0c2"))
picture.polygon([(-.133,-.038),(-.116,-.027),(-.085,-.023),(-.062,-.030),(-.031,-.026),(.001,-.032),
              (.040,-.026),(.077,-.030),(.116,-.022),(.132,-.025),(.135,-.049),(-.135,-.049)],
             .00085,linear("cfb28d"))
picture.polygon([(-.049,-.049),(-.045,-.029),(-.041,-.011),(-.034,.009),(-.021,.021),(-.006,.029),
              (.011,.029),(.024,.022),(.036,.005),(.042,-.011),(.050,-.030),(.060,-.050),
              (.039,-.050),(.032,-.028),(.023,-.006),(.015,.006),(.006,.012),(-.007,.012),
              (-.015,.006),(-.022,-.007),(-.024,-.028),(-.030,-.049)],
             .00091,linear("bf9675"))

ink = Mesh("Plate / original screened type and renewal decals", FILM)
navy = linear("25425d")
# Original hand-built stroke alphabet for the tiny silk-screened text.
STROKES = {
    "A":[[(0,0),(.48,1),(1,0)],[(.23,.38),(.78,.38)]],
    "C":[[(1,.90),(.73,1),(.21,1),(0,.77),(0,.23),(.21,0),(.73,0),(1,.10)]],
    "E":[[(1,1),(0,1),(0,0),(1,0)],[(0,.52),(.78,.52)]],
    "H":[[(0,0),(0,1)],[(1,0),(1,1)],[(0,.53),(1,.53)]],
    "I":[[(.5,0),(.5,1)],[(.15,0),(.85,0)],[(.15,1),(.85,1)]],
    "L":[[(0,1),(0,0),(1,0)]],
    "N":[[(0,0),(0,1),(1,0),(1,1)]],
    "S":[[(1,.9),(.75,1),(.19,1),(0,.82),(.08,.65),(.89,.36),(1,.19),(.81,0),(.2,0),(0,.11)]],
    "T":[[(0,1),(1,1)],[(.5,1),(.5,0)]],
    "U":[[(0,1),(0,.23),(.2,0),(.81,0),(1,.23),(1,1)]],
    "V":[[(0,1),(.48,0),(1,1)]],
    "O":[[(.2,0),(.81,0),(1,.2),(1,.8),(.81,1),(.2,1),(0,.8),(0,.2),(.2,0)]],
    "1":[[(.14,.74),(.50,1),(.50,0)],[(.10,0),(.86,0)]],
    "6":[[(.91,.96),(.35,1),(0,.59),(0,.21),(.20,0),(.8,0),(1,.2),(1,.42),(.80,.58),(0,.59)]],
    "8":[[(.36,.53),(.02,.68),(.02,.86),(.22,1),(.78,1),(.98,.86),(.98,.68),(.6,.52),
           (.14,.39),(0,.27),(0,.15),(.19,0),(.81,0),(1,.15),(1,.28),(.83,.41),(.36,.53)]],
    "9":[[(0,.05),(.67,0),(1,.38),(1,.8),(.8,1),(.17,1),(0,.81),(0,.58),(.19,.45),(1,.46)]]
}

def printed_line(text, center, base, height, width, gap, stroke, depth, color):
    x = center - (width * len(text) + gap * (len(text) - 1)) / 2
    for char in text:
        for path in STROKES.get(char, []):
            for (a,b),(c,d) in zip(path,path[1:]):
                u,v = x+a*width, base+b*height
                w,z = x+c*width, base+d*height
                length = math.hypot(w-u,z-v)
                px,pz = -(z-v)/length*stroke/2,(w-u)/length*stroke/2
                ink.polygon([(u+px,v+pz),(u-px,v-pz),(w-px,z-pz),(w+px,z+pz)],depth,color)
        x += width + gap

printed_line("UTAH",0,.044,.016,.012,.0046,.00205,.00101,navy)
printed_line("1896  CENTENNIAL  1996",0,-.062,.0064,.0045,.0015,.00080,.00101,navy)
ink.polygon(rounded(-.113,.050,.0117,.0073,.0011,3),.00108,linear("b7c2c0"))
ink.polygon(rounded(.114,.050,.0119,.0075,.0011,3),.00108,linear("bca670"))
printed_line("NOV",-.113,.047,.0048,.0038,.0013,.00062,.00112,linear("425257"))
printed_line("96",.114,.047,.0063,.0045,.0014,.00075,.00112,linear("484438"))

serial = Mesh("Plate / CST 040 pressed serial dies", FILM)
GLYPHS = {
    "C":[(.99,.17),(.82,0),(.21,0),(0,.20),(0,.81),(.21,1),(.83,1),(.99,.84),(.80,.67),
         (.71,.77),(.33,.77),(.26,.69),(.26,.31),(.33,.23),(.71,.23),(.80,.33)],
    "S":[(.98,.83),(.82,.68),(.70,.77),(.34,.77),(.26,.70),(.26,.65),(.37,.59),(.80,.48),(.98,.32),
         (.98,.17),(.79,0),(.20,0),(0,.17),(.18,.34),(.34,.23),(.68,.23),(.75,.29),(.75,.33),
         (.64,.38),(.22,.50),(.02,.63),(.02,.82),(.20,1),(.80,1)],
    "T":[(0,1),(1,1),(1,.76),(.64,.76),(.64,0),(.36,0),(.36,.76),(0,.76)],
    "4":[(.12,1),(.39,1),(.21,.38),(.60,.38),(.60,.79),(.86,.79),(.86,.38),(1,.38),(1,.16),
         (.86,.16),(.86,0),(.60,0),(.60,.16),(0,.16),(0,.39)],
}
ZERO = [(0,.17),(.18,0),(.82,0),(1,.17),(1,.83),(.82,1),(.18,1),(0,.83)]

def die_outline(glyph, x, base, sx, sy, inset=0):
    return [(x + (.5+(u-.5)*(1-inset))*sx, base + (.5+(v-.5)*(1-inset))*sy) for u,v in glyph]

for glyph, x in zip("CST040",[-.121,-.082,-.043,.009,.048,.087]):
    outline = ZERO if glyph == "0" else GLYPHS[glyph]
    outer = die_outline(outline,x,-.030,.034,.063)
    beveled = die_outline(outline,x,-.030,.034,.063,.035)
    dark = linear("19364e")
    serial.bridge(serial.ring(outer,.00100,linear("506473")),serial.ring(outer,.00163,navy))
    serial.bridge(serial.ring(outer,.00163,navy),serial.ring(beveled,.00225,dark))
    if glyph == "0":
        hole = [(x+.034*(.5+(u-.5)*.48),-.030+.063*(.5+(v-.5)*.63)) for u,v in ZERO]
        inner = [(x+.034*(.5+(u-.5)*.54),-.030+.063*(.5+(v-.5)*.67)) for u,v in ZERO]
        serial.bridge(serial.ring(beveled,.00225,dark),serial.ring(hole,.00214,dark))
        serial.bridge(serial.ring(hole,.00214,dark),serial.ring(inner,.00102,linear("526e77")))
    else:
        serial.polygon(beveled,.00225,dark)

holder = Mesh("Bracket / black stamped steel carrier and rubber pads", FRAME)
holder.solid(rounded(0,0,.1548,.0780,.0112),-.0035,-.0062,linear("323536"))
for x in [-.098,.098]:
    # Bent carrier arms. The rear tabs sit just inside the existing grille.
    holder.solid(rectangle(x,0,.018,.126),-.0062,-.0090,linear("383b3c"))
    holder.solid(rectangle(x,.044,.015,.014),-.009,-.0255,linear("3c3e41"))
    holder.solid(rectangle(x,-.044,.015,.014),-.009,-.0255,linear("36393b"))
    for z in [-.044,.044]:
        holder.solid(rounded(x,z,.013,.008,.002,4),-.023,-.0266,linear("282c2c"))

fasteners = Mesh("Fasteners / four slotted bolts and aluminum washers", ALLOY)
for x in [-.089,.089]:
    for z in [-.059,.059]:
        rings = []
        for radius, depth, color in [
            (.0049,.00095,"797a71"),(.0049,.00145,"b7b5ad"),(.0041,.00175,"9e9f97"),
            (.00354,.00193,"9fa29b"),(.00372,.00275,"bcbab2"),(.00343,.00386,"d0ccc0"),
            (.00257,.00435,"b7b8ad"),
        ]:
            coords=[(x+radius*math.cos(i*math.tau/16),z+radius*math.sin(i*math.tau/16)) for i in range(16)]
            rings.append(fasteners.ring(coords,depth,linear(color)))
        for a,b in zip(rings,rings[1:]):
            fasteners.bridge(a,b)
        fasteners.faces.append(tuple(rings[-1]))
        slot = rectangle(x,z,.0043,.00065)
        # Raised perimeters produced by the forming dies remain separate.
        fasteners.polygon(slot,.00437,linear("565752"))

assembler = bpy.data.objects.new("F40 rear plate / removable assembly", None)
scene.collection.objects.link(assembler)
objects = [part.object() for part in (metal,film,picture,ink,serial,holder,fasteners)]
for obj in objects:
    obj.parent = assembler
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)

def track(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z","Y").to_euler()

bpy.ops.object.camera_add(location=(.24,-.67,.13))
scene.camera = bpy.context.object
scene.camera.name = "Plate assembly inspection"
scene.camera.data.lens = 61
track(scene.camera, (0,0,0))
scene.render.resolution_x = 1040
scene.render.resolution_y = 650
scene.render.resolution_percentage = 100
for location,power,size in [((-.26,-.25,.33),20,.35),((.27,-.17,.07),6,.26),((.07,.14,.24),10,.23)]:
    bpy.ops.object.light_add(type="AREA",location=location)
    light=bpy.context.object
    light.data.energy=power
    light.data.shape="DISK"
    light.data.size=size
    track(light,(0,0,0))
scene.view_settings.view_transform="AgX"
bpy.context.preferences.filepaths.save_version = 0
PLY.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(PLY))

def encode(data):
    """Bounded back references keep the small game asset synchronous."""
    output = bytearray()
    literals = bytearray()
    last = {}

    def flush():
        if literals:
            output.append(len(literals) - 1)
            output.extend(literals)
            literals.clear()

    i = 0
    while i < len(data):
        key = bytes(data[i:i+3])
        start = last.get(key, -65536)
        distance = i - start
        length = 0
        if len(key) == 3 and distance <= 65535:
            limit = min(130, len(data) - i)
            while length < limit and data[start+length] == data[i+length]:
                length += 1
        if length < 4:
            last[key] = i
            literals.append(data[i])
            if len(literals) == 128:
                flush()
            i += 1
            continue
        flush()
        output.extend((128 | (length - 3), distance & 255, distance >> 8))
        for j in range(i, i+length):
            last[bytes(data[j:j+3])] = j
        i += length
    flush()
    return base64.b64encode(output).decode("ascii")

def bake_screen(width,height):
    # Fuse the modeled print passes into their actual single film thickness.
    # Bake at 2×, before downsampling to the small in-game, mipmapped image.
    x = ((np.arange(width*2)+.5)/(width*2)-.5)*.2888
    z = ((np.arange(height*2)+.5)/(height*2)-.5)*.1364
    X,Z = np.meshgrid(x,z)
    colors = np.empty((height*2,width*2,3),dtype=np.float32)
    colors[:,:,:] = linear("c7c2ad")
    for obj in objects:
        if obj.name not in (picture.name,ink.name):
            continue
        mesh = obj.data
        mesh.calc_loop_triangles()
        tints = mesh.color_attributes["Tint"].data
        for triangle in mesh.loop_triangles:
            a,b,c = (mesh.vertices[i].co for i in triangle.vertices)
            area = (b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x)
            if abs(area)<1e-12:
                continue
            b_weight=((X-a.x)*(c.z-a.z)-(Z-a.z)*(c.x-a.x))/area
            c_weight=((b.x-a.x)*(Z-a.z)-(b.z-a.z)*(X-a.x))/area
            a_weight=1-b_weight-c_weight
            inside=(a_weight>=0)&(b_weight>=0)&(c_weight>=0)
            weights=np.stack((a_weight[inside],b_weight[inside],c_weight[inside]),axis=1)
            colors[inside]=weights @ np.array([tints[i].color[:3] for i in triangle.vertices])
    colors=np.mean(colors.reshape(height,2,width,2,3),axis=(1,3))
    srgb=np.where(colors<.00313,colors*12.92,1.055*colors**(1/2.4)-.055)
    rgba=np.full((height,width,4),255,dtype=np.uint8)
    rgba[:,:,:3]=np.rint(np.clip(srgb,0,1)*255).astype(np.uint8)
    return encode(rgba.tobytes())

OUT = ROOT/"assets/cars/f40/plate-data.mjs"
screen_image=[192,96,bake_screen(192,96)]
runtime = [obj for obj in objects if obj.name not in (picture.name,ink.name)]
runtime.append(screen.object())
payload = []
for name,(metal,rough,coat) in FINISH.items():
    vertices = {}
    packed = bytearray()
    indices = []
    for obj in runtime:
        mesh = obj.data
        if mesh.materials[0].name != name:
            continue
        mesh.calc_loop_triangles()
        tints = mesh.color_attributes["Tint"].data
        for triangle in mesh.loop_triangles:
            for loop in triangle.loops:
                vertex = mesh.loops[loop].vertex_index
                x,depth,y = mesh.vertices[vertex].co
                nx,nd,ny = mesh.corner_normals[loop].vector
                tint = tints[vertex].color[:3]
                key = (*[round(a*100000) for a in (-x,y,depth)],
                       *[round(a*127) for a in (-nx,ny,nd)],
                       *[round(a*255) for a in tint])
                if key not in vertices:
                    vertices[key] = len(vertices)
                    packed.extend(struct.pack("<3h3b3B", *key))
                indices.append(vertices[key])
    payload.append([name,metal,rough,coat,len(vertices),len(indices),
                    encode(packed),encode(struct.pack(f"<{len(indices)}H",*indices))])
    print(name, len(vertices), "vertices", len(indices)//3, "triangles")
OUT.write_text("// Generated in Blender by tools/fruita-car/registration.py.\nexport default "+
               json.dumps([payload,screen_image],separators=(",",":"))+";\n",encoding="utf-8")
print("Wrote", OUT)
