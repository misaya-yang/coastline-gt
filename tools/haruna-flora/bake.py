"""Author Haruna woodland meshes and the elevation-tier crown atlas in Blender.

Run Blender in background with this script. The arguments after -- are the
asset folder and a working directory for raw views and an optional .blend.
"""
import math
import gzip
import random
import struct
import sys
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

TAU = math.tau
ROOT = Path(__file__).resolve().parents[2]


class Model:
    def __init__(self):
        self.points = []
        self.normals = []
        self.uv = []
        self.tris = []
        self.exposure = []

    def vertex(self, point, normal, uv):
        self.points.append(tuple(point))
        self.normals.append(tuple(normal))
        self.uv.append(tuple(uv))

    def tube(self, path, radii, sides, jitter, pointed=False):
        start = len(self.points)
        length = 0
        frame = Vector((.16, 1, .22))
        for i, (point, radius) in enumerate(zip(path, radii)):
            aim = (path[min(i + 1, len(path) - 1)] - path[max(0, i - 1)]).normalized()
            frame = (frame - aim * frame.dot(aim)).normalized()
            if frame.length < .5:
                frame = aim.cross(Vector((1, .27, .16))).normalized()
            across = aim.cross(frame)
            if i:
                length += (point - path[i - 1]).length
            if pointed and i == len(path)-1:
                # A tapered three-face twig reaches its last leaf socket.
                # No floating tips and no redundant terminal ring on LOD1.
                tip = len(self.points)
                self.vertex(point,aim,(.5,.03+length*.89))
                for j in range(sides):
                    k=tip-sides-1+j
                    self.tris.append((k,k+1,tip))
                break
            for j in range(sides + 1):
                a = TAU * j / sides
                normal = frame * math.cos(a) + across * math.sin(a)
                swelling = 1 + (.17 if i == 0 else .072) * math.sin(a * 5 + i * .32 + jitter)
                self.vertex(point + radius * swelling * normal, normal, (j / sides, .03 + length * .89))
                if j and i:
                    k = start + i * (sides + 1) + j
                    self.tris.extend([(k - sides - 2, k - sides - 1, k),
                                      (k - sides - 2, k, k - 1)])

    def shoot(self, start, end, width, roll, tile, tiles, simple):
        """Keep a cupped, irregular spray attached to its branch at both tiers."""
        self.spray(start, end, width, roll, tile, tiles, simple, tree=True)

    def spray(self, start, end, width, roll, tile, tiles, simple, tree=False):
        aim = (end - start).normalized()
        across = aim.cross(Vector((0, 0, 1))).normalized()
        if across.length < .5:
            across = aim.cross(Vector((0, 1, .1))).normalized()
        across = across * math.cos(roll) + aim.cross(across) * math.sin(roll)
        normal = across.cross(aim).normalized()
        if normal.z < 0:
            normal *= -1
        index = len(self.points)
        section = [(0, .50), (1, .67)] if simple else [(0, .46), (.47, 1), (1, .55)]
        if tree:
            # A woody shoot carries the heavy basal leaves below its axis.
            # The terminal flush rolls back towards the sky. The old shape
            # shared one transverse vector, leaving entire lobes coplanar.
            phase = 3.7*roll + 1.38*tile + 17.2*start.z
            wind = .43*math.cos(phase) + .22*math.sin(phase*2.6)
            curl = (.37 + .19*math.cos(phase*1.8)) * width
            section = [(0,.79),(1,.83)] if simple else [(0,.46),(.51,1.10),(1,.72)]
        for row, (along, broad) in enumerate(section):
            if tree:
                twist = wind*(2*along-1)
                rib = across*math.cos(twist) + aim.cross(across)*math.sin(twist)
                local = rib.cross(aim).normalized()
                if local.z < 0:
                    local *= -1
            for edge in (-1, 0, 1):
                side = edge * broad * width
                if tree:
                    side *= 1 + .19*math.sin(phase+2.2*along)*edge
                    point = start.lerp(end, along) + rib * side
                    point.z += curl*(math.sin(math.pi*along)-.39*along) - (.31+.28*along)*abs(side)
                    point += aim * (side*wind*.46)
                    # Low branches turn upward instead of driving their
                    # tips through the root plane. Leave the socket fixed.
                    heel = min(.168,start.z)
                    if point.z < heel:
                        length = .69*heel
                        point.z = heel-length*math.tanh((heel-point.z)/length)
                    face = (local + rib*(.83*edge) + aim*(1.1*along-.34)).normalized()
                else:
                    point = start.lerp(end, along) + across * side
                    point.z += .20 * width * math.sin(math.pi * along) - .21 * abs(edge) * width
                    face = normal
                self.vertex(point, face, ((tile + .5 + .465 * edge) / tiles, .024 + .953 * along))
            if row:
                i = index + row * 3
                self.tris.extend([(i - 3, i - 2, i), (i - 2, i + 1, i),
                                  (i - 2, i - 1, i + 1), (i - 1, i + 2, i + 1)])

    def crown_exposure(self, canopy=None):
        """Sky gap across each folded spray. Only the first intercepted
        bough attenuates a ray. The partial leaf coverage is applied in GT.
        CLDG byte nine is spare on the other (non-foliage) meshes.
        """
        # Use the mature geometry to test gap fraction in both tiers.
        # Measuring the holes in a reduced model would brighten it at range.
        source = canopy or self
        tree = BVHTree.FromPolygons(source.points, source.tris, all_triangles=True)
        rays = []
        for i in range(16):
            z = (i + .5) / 16.
            rays.append(polar(2.399963 * i, math.sqrt(1. - z * z), z))
        self.exposure = []
        for point in self.points:
            vertex = Vector(point)
            gaps = sum(tree.ray_cast(vertex + ray * .013, ray, .39)[0] is None for ray in rays)
            self.exposure.append(1 + round(254 * gaps / len(rays)))

    def pack(self):
        assert len(self.points) < 65536
        result = bytearray(struct.pack('<4sII', b'CLDG', len(self.points), len(self.tris) * 3))
        for i, (v, n, uv) in enumerate(zip(self.points, self.normals, self.uv)):
            # Blender Z up to Three Y up. This is a rotation about X.
            result.extend(struct.pack('<hhhbbbBHH',
                round(v[0] * 3000), round(v[2] * 3000), -round(v[1] * 3000),
                round(n[0] * 127), round(n[2] * 127), -round(n[1] * 127),
                self.exposure[i] if self.exposure else 0,
                round(min(1, max(0, uv[0])) * 65535), round(min(1, max(0, uv[1])) * 65535)))
        for tri in self.tris:
            result.extend(struct.pack('<HHH', *tri))
        return result

    def height_scale(self, factor):
        self.points = [(x, y, z * factor) for x, y, z in self.points]
        self.normals = [tuple(Vector((x, y, z / factor)).normalized()) for x, y, z in self.normals]

    def mesh(self, name, material):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.points, [], self.tris)
        data.update()
        if self.exposure:
            light = data.attributes.new("Canopy sky gap", "FLOAT", "POINT")
            light.data.foreach_set("value", [(n - 1) / 254 for n in self.exposure])
        uv_layer = data.uv_layers.new()
        for loop in data.loops:
            uv_layer.data[loop.index].uv = self.uv[loop.vertex_index]
        form = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(form)
        form.data.materials.append(material)
        return form


def polar(angle, x, z=0):
    return Vector((math.cos(angle) * x, math.sin(angle) * x, z))


def broadleaf(kind, simpler):
    rng = random.Random(62039 + 6413 * kind)
    wood, leaves = Model(), Model()
    azimuth = rng.uniform(0, TAU)
    # The crown is assembled from competing leaders. Oak branches are longer
    # and gnarled. The shade-grown maple has forked stems and flatter foliage.
    _, radius, limb_count, spread, start = [
        ('mizunara', .028, 10, .415, .35),
        ('maple', .038, 9, .365, .23),
        ('hornbeam', .026, 8, .334, .36),
    ][kind]
    root = Vector((0, 0, -.060))
    def spine(h):
        lean = Vector((.131*max(0,h)**1.4,0,0)) if kind==0 else Vector()
        return lean+polar(azimuth + 1.23 * h, .086 * h * h + .017 * math.sin(h * 9), h)
    heights = [-.059, .007, .098, .234, .428, .645, .822, .95]
    wood.tube([spine(h) for h in heights], [radius * n for n in [1.17, 1, .82, .71, .56, .40, .27, .035]], 6 if simpler else 10, kind)
    for i in range(5):
        a = azimuth + i * TAU / 5 + rng.uniform(-.24, .23)
        path = [spine(.047), polar(a, rng.uniform(.050, .081), .017), root + polar(a, rng.uniform(.091, .156))]
        wood.tube(path, [radius * .54, radius * .33, .0033], 3 if simpler else 6, a)

    for branch in range(limb_count):
        progress = branch / (limb_count - 1)
        angle = azimuth + branch * 2.39996 + rng.uniform(-.42, .42)
        if kind==0:
            # Multiple tall leaders rise from the low fork on the shaded
            # side of the oak. Longer side branches reach into the road gap.
            angle = [2.77,.21,-1.34,1.26,-2.09,-.57,2.04,.97,-2.73,.25][branch] + .12*math.sin(angle)
        height = start + (.42 if kind==0 else .50) * progress + rng.uniform(-.045, .039)
        span = spread * math.sin(math.pi * (.23 + .70 * progress)) ** .63 * rng.uniform(.81, 1.16)
        # The lit and crowded flanks of an oak form unequal lobes. The
        # lower branches turn up after spreading outwards, while younger
        # leaders compete for the opening above the parent bole.
        sunward = math.cos(angle if kind==0 else angle - azimuth)
        span *= .88 + .17 * sunward + .104 * math.sin(3. * angle)
        a, b = next((a, b) for a, b in zip(heights, heights[1:]) if a <= height <= b)
        fork = spine(a).lerp(spine(b), (height - a)/(b - a))
        rise = (.80+.12*math.sin(2.65*branch)-height) if kind==0 else .245+.094*math.sin(branch*2.84)
        elbow = fork + polar(angle, span * .32, .44*rise)
        tip = elbow + polar(angle + rng.uniform(-.51, .54), span * .66, .56*rise)
        corner = elbow.lerp(tip, .53) + polar(angle + 1.4, span * .16, -.069 + .094 * progress)
        taper = radius * (.68 - .34 * progress)
        wood.tube([fork, elbow, corner, tip], [taper, taper * .74, taper * .48, .0042 if simpler else .0026],
                  4 if simpler else 7, branch)
        for twig in range(7):
            t = .14 + twig * .14
            wing = -1 if twig % 2 else 1
            stem = (fork.lerp(elbow,t*2) if t < .5 else
                    elbow.lerp(corner,(t-.5)/.31) if t < .81 else corner.lerp(tip,(t-.81)/.19))
            bearing = angle + wing * rng.uniform(.48, 1.38)
            extension = rng.uniform(.093, .158) * (1 - .30 * progress) * (1.0 if kind != 2 else .86)
            bud = stem + polar(bearing, extension, rng.uniform(.012, .19) + .036 * progress)
            bend = stem.lerp(bud, .61) + polar(bearing, .011, -.017)
            if simpler:
                bend = stem.lerp(bud, .61)
                wood.tube([stem, bud], [max(.0051,taper*.39), 0.], 3, bearing, pointed=True)
            else:
                wood.tube([stem, bend, bud], [taper * .32, taper * .16, .0016], 4, bearing)

            for shoot in range(7):
                turn = bearing + rng.uniform(-1.94, 1.94)
                roll = rng.uniform(-1.20, 1.32)
                length = rng.uniform(.073, .138)
                lift = (rng.uniform(-.94, .93) + .46 * progress) * length
                # Keep a fan at the elbow and one on the distal twig.
                # Clustering every leaf at the tip left isolated clumps
                # where the thin woody axis dropped below a distant pixel.
                t = .28 + shoot*.116 + rng.uniform(-.039,.023)
                foot = stem.lerp(bend,t/.61) if t<.61 else bend.lerp(bud,(t-.61)/.39)
                tile = (kind + branch + twig + shoot) % 4
                if simpler and (shoot + twig) % 3:
                    continue
                length *= 1.51 if simpler else 1.28
                leaves.shoot(foot, foot + polar(turn, length, lift),
                             length * (.84 if simpler else .67), roll, tile, 4, simpler)
    for i in range(9):
        a = azimuth + i * 2.39996
        b = spine(.822).lerp(spine(.95), .12 + .097*i)
        # Originate the terminal shoot at the surface of the leader.
        socket = b + polar(a, .010 - .00095 * i)
        leaves.shoot(socket, b + polar(a, .12, .101), .077, .48 * math.sin(i), i % 4, 4, simpler)
    return wood, leaves


def conifer(kind, simpler=False):
    rng = random.Random(10783 + 2911 * kind)
    wood, leaves = Model(), Model()
    offset = rng.uniform(0, TAU)
    def spine(h):
        return polar(offset, .048 * h * h, h)
    wood.tube([spine(h) for h in [-.052, .01, .11, .28, .56, .79, 1.02]],
              [.043, .033, .023, .016, .010, .004, .001], 6 if simpler else 9, kind)
    for i in range(5):
        a = offset + i * .2 * TAU
        wood.tube([spine(.049), polar(a, .093, -.039), polar(a, .117, -.066)],
                  [.020, .009, .0015], 3 if simpler else 5, i)
    start = .19 if kind == 0 else .27
    for level in range(19):
        t = level / 19
        height = start + (.97 - start) * t
        profile = (.74 + .34 * math.sin(t * math.pi)) * (1 - t) ** (.82 if kind == 0 else .65)
        branches = 5 - math.floor(t * 2)
        for branch in range(branches):
            angle = offset + level * 2.39996 + (branch + rng.uniform(-.23, .22)) * TAU / branches
            span = (.275 if kind == 0 else .325) * profile * rng.uniform(.69, 1.25)
            span *= .84 + .13 * math.sin(2.7 * angle + offset) + .19 * math.cos(1.76 * level + angle)
            center = spine(height + rng.uniform(-.021, .032))
            elbow = center + polar(angle, span * .43, -.17 * span)
            tip = center + polar(angle, span, (.23 if kind == 0 else -.11) * span)
            wood.tube([center, elbow, tip], [.007 * (1 - .61*t), .003, .001], 3 if simpler else 4, angle, pointed=simpler)
            for leaf in range(6):
                root = center.lerp(elbow, .46+.33*leaf) if leaf<2 else elbow.lerp(tip, .02+.21*(leaf-2))
                a = angle + (-1 if leaf % 2 else 1) * rng.uniform(.30, 1.31)
                length = span * rng.uniform(.51, .99) * (1.07 - leaf * .075)
                rise = length * (rng.uniform(-.93, .42) + .52*t + (.29 if leaf==5 else 0.))
                roll = rng.uniform(-1.26, 1.27)
                if simpler and (leaf + branch) % 2:
                    continue
                leaves.shoot(root, root + polar(a, length * (1.15 if simpler else 1), rise),
                             length * (.80 if simpler else .67), roll, (level + leaf) % 2, 2, simpler)
    return wood, leaves


def make_material(name, path, leaves):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    nodes.clear()
    link = material.node_tree.links.new
    output = nodes.new('ShaderNodeOutputMaterial')
    photo = nodes.new('ShaderNodeTexImage')
    photo.image = bpy.data.images.load(str(path), check_existing=True)
    if leaves:
        neutral = nodes.new('ShaderNodeEmission')
        link(photo.outputs['Color'], neutral.inputs['Color'])
        material.surface_render_method = 'DITHERED'
        mask = nodes.new('ShaderNodeMath')
        mask.operation = 'GREATER_THAN'
        mask.inputs[1].default_value = .33
        link(photo.outputs['Alpha'], mask.inputs[0])
        cutout = nodes.new('ShaderNodeMixShader')
        blank = nodes.new('ShaderNodeBsdfTransparent')
        link(mask.outputs[0], cutout.inputs[0])
        link(blank.outputs[0], cutout.inputs[1])
        link(neutral.outputs[0], cutout.inputs[2])
        link(cutout.outputs[0], output.inputs[0])
    else:
        neutral = nodes.new('ShaderNodeEmission')
        link(photo.outputs['Color'], neutral.inputs['Color'])
        link(neutral.outputs[0], output.inputs[0])
    return material


def main():
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from biomes import cedar, maple
    out, work = [Path(s).resolve() for s in sys.argv[sys.argv.index('--') + 1:]]
    out.mkdir(parents=True, exist_ok=True)
    work.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.file_format = 'PNG'
    scene.render.resolution_percentage = 100
    scene.render.resolution_x = 128
    scene.render.resolution_y = 160
    scene.view_settings.view_transform = 'Standard'

    assets = ROOT / 'assets' / 'terrain'
    hardwood = make_material('CC0 leaf shoots / oak and maple', assets / 'haruna-flora/hardwood-shoots.webp', True)
    needle = make_material('CC0 fir twig photograph / Japanese cedar silhouette', assets / 'woodland-v98/fir-sprays.webp', True)
    bark = make_material('CC0 bark from Tree Small 02', assets / 'port-industrial/street-tree-bark.webp', False)
    bark_needle = make_material('CC0 bark from Pine Tree 01', assets / 'pine-bark.webp', False)

    specimens, packs = [], [bytearray(), bytearray()]
    for kind, name in enumerate(['oak', 'maple', 'hornbeam']):
        build = maple if kind == 1 else lambda light: broadleaf(kind, light)
        parts = build(False)
        height_scale = 1.032 / max(p[2] for m in parts for p in m.points)
        for tier, meshes in enumerate([parts, build(True)]):
            for channel, mesh in zip(['wood', 'leaf'], meshes):
                mesh.height_scale(height_scale)
                if channel == 'leaf':
                    mesh.crown_exposure(parts[1])
                payload = mesh.pack()
                packs[tier].extend(struct.pack('<I', len(payload)))
                packs[tier].extend(payload)
        specimens.append([part.mesh(name + ' / ' + channel, mat)
                          for part, channel, mat in zip(parts, ['wood', 'foliage'], [bark, hardwood])])
    for kind, name in enumerate(['sugi', 'hinoki']):
        build = cedar if kind == 0 else lambda light: conifer(kind, light)
        parts = build(False)
        for tier, meshes in enumerate([parts, build(True)]):
            for j, mesh in enumerate(meshes):
                if j == 1:
                    mesh.crown_exposure(parts[1])
                payload = mesh.pack()
                packs[tier].extend(struct.pack('<I', len(payload)))
                packs[tier].extend(payload)
        specimens.append([part.mesh(name + ' / ' + channel, mat)
                          for part, channel, mat in zip(parts, ['wood', 'foliage'], [bark_needle, needle])])
    for name, buffer in zip(['woods.bin.gz', 'woods-light.bin.gz'], packs):
        (out / name).write_bytes(gzip.compress(buffer, compresslevel=9, mtime=0))

    camera = bpy.data.objects.new('Atlas orthographic', bpy.data.cameras.new('Atlas orthographic'))
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 1.66
    selected = [0, 1, 3, 4]
    for row, index in enumerate(selected):
        for i, parts in enumerate(specimens):
            for obj in parts:
                obj.hide_render = i != index
        for slot in range(4):
            angle = slot * math.pi / 4
            camera.location = polar(angle, 4, .475)
            camera.rotation_euler = (Vector((0, 0, .475)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
            scene.render.filepath = str(work / f'{row}-{slot}.png')
            bpy.ops.render.render(write_still=True)

    for i, parts in enumerate(specimens):
        for obj in parts:
            obj.hide_render = False
            obj.location.x = (i - 2) * 1.65
            obj.select_set(True)
            for material in obj.data.materials:
                for node in material.node_tree.nodes:
                    if node.type == 'TEX_IMAGE':
                        node.image.pack()
    bpy.ops.wm.save_as_mainfile(filepath=str(work / 'haruna-woodland.blend'))


if __name__ == '__main__':
    main()
