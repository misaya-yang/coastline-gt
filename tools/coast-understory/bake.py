"""Build meter-scale roadside plant groups from two CC0 Poly Haven glTF kits."""

import argparse
import gzip
import math
from pathlib import Path
import random
import struct
import sys


FAMILIES = {"turf": "grass_bermuda_01", "scrub": "searsia_lucida"}
SHRUBS = (("e", 1.40, .64), ("f", 1.19, .72), ("g", 1.53, .65))
GRASSES = (
    ((-.24, -.10), (-.16, .13), (-.07, -.29), (.01, .01), (.16, .13), (.25, -.06), (.35, -.13)),
    ((-.43, .02), (-.33, -.18), (-.25, .10), (-.11, -.28), (-.06, .04), (.10, .20),
     (.13, -.27), (.28, .02), (.35, .20), (.43, -.18)),
    ((-.26, -.02), (-.14, -.23), (-.12, .19), (0, .09), (.11, -.15), (.27, .02), (.30, .18), (.42, .10)),
)


def source_maps(source, name):
    photos = source / name / "textures"
    return {suffix: photos / f"{name}_{suffix}_1k.{extension}"
            for suffix, extension in [("diff", "jpg"), ("alpha", "png"),
                                      ("arm", "jpg"), ("nor_gl", "jpg")]}


def bake_textures(source, out):
    from PIL import Image

    for family, name in FAMILIES.items():
        files = source_maps(source, name)
        diffuse = Image.open(files["diff"]).convert("RGBA")
        alpha = Image.open(files["alpha"])
        if alpha.mode in ("I", "I;16", "I;16B"):
            alpha = alpha.point(lambda value: value / 257)
        diffuse.putalpha(alpha.convert("L"))
        diffuse.thumbnail((768, 768), Image.Resampling.LANCZOS)
        diffuse.save(out / f"{family}-color.webp", quality=89, method=6, exact=True)

        normal = Image.open(files["nor_gl"]).convert("RGB")
        normal.thumbnail((512, 512), Image.Resampling.LANCZOS)
        normal.save(out / f"{family}-normal.webp", lossless=True, method=6)
        surface = Image.open(files["arm"]).convert("RGB")
        surface.thumbnail((512, 512), Image.Resampling.LANCZOS)
        surface.save(out / f"{family}-surface.webp", quality=89, method=6)


def bake_blender(source, out, blend):
    import bpy
    from mathutils import Matrix, Vector

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.length_unit = "METERS"
    originals = bpy.data.collections.new("Original source plants / Poly Haven CC0")
    scene.collection.children.link(originals)

    def imported_kit(name):
        previous = set(scene.objects)
        bpy.ops.import_scene.gltf(filepath=str(source / name / f"{name}_1k.gltf"))
        bpy.context.view_layer.update()
        return {obj.name: obj for obj in scene.objects if obj not in previous and obj.type == "MESH"}

    def roots(obj):
        rotation = obj.matrix_world.to_3x3()
        points = [rotation @ vertex.co for vertex in obj.data.vertices]
        floor = min(point.z for point in points)
        lowest = [point for point in points if point.z <= floor + .028]
        return rotation.to_4x4(), Vector((
            sum(point.x for point in lowest) / len(lowest),
            sum(point.y for point in lowest) / len(lowest), floor))

    def add_part(obj, x, y, angle, width, height):
        rotation, root = roots(obj)
        stretch = Matrix.Diagonal(Vector((width, width, height, 1.0)))
        mesh = obj.data.copy()
        matrix = (Matrix.Translation(Vector((x, y, 0))) @ Matrix.Rotation(angle, 4, 'Z')
                  @ stretch @ Matrix.Translation(-root) @ rotation)
        mesh.transform(matrix)
        part = bpy.data.objects.new(obj.name + " / rooted", mesh)
        scene.collection.objects.link(part)
        return part

    def shrub_part(obj, width, height):
        axis = obj.matrix_world.to_3x3()
        boundary = [axis @ Vector(point) for point in obj.bound_box]
        size = [max(p[k] for p in boundary) - min(p[k] for p in boundary) for k in range(3)]
        return add_part(obj, 0, 0, 0, width / max(size[0], size[1]), height / size[2])

    def join(parts, name, collection):
        for obj in bpy.context.selected_objects:
            obj.select_set(False)
        for obj in parts:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = parts[0]
        if len(parts) > 1:
            bpy.ops.object.join()
        obj = parts[0]
        obj.name = name
        scene.collection.objects.unlink(obj)
        collection.objects.link(obj)
        return obj

    def export(obj, path):
        mesh = obj.data
        mesh.calc_loop_triangles()
        uv_layer = mesh.uv_layers.active.data
        positions = [vertex.co for vertex in mesh.vertices]
        keys = {}
        indices = []
        for triangle in mesh.loop_triangles:
            face = []
            for corner in triangle.loops:
                x, y, z = positions[mesh.loops[corner].vertex_index]
                nx, ny, nz = mesh.corner_normals[corner].vector
                u, v = uv_layer[corner].uv
                face.append((
                    round(x * 3000), round(z * 3000), round(-y * 3000),
                    round(nx * 127), round(nz * 127), round(-ny * 127),
                    round(max(0, min(1, u)) * 65535), round(max(0, min(1, v)) * 65535),
                ))
            if len({key[:3] for key in face}) == 3:
                indices.extend(keys.setdefault(key, len(keys)) for key in face)

        payload = bytearray(struct.pack("<4sII", b"CLDG", len(keys), len(indices)))
        soil = min(key[1] for key in keys)
        for x, y, z, nx, ny, nz, u, v in keys:
            payload.extend(struct.pack("<3h3bx2H", x, y - soil, z, nx, ny, nz, u, v))
        payload.extend(struct.pack(f"<{len(indices)}H", *indices))
        path.write_bytes(gzip.compress(payload, compresslevel=8, mtime=0))
        print(path.name, len(indices) // 3, "triangles")

    for family, name in FAMILIES.items():
        imported = imported_kit(name)
        collection = bpy.data.collections.new(f"Coastal understory / {family}")
        scene.collection.children.link(collection)
        opacity = bpy.data.images.load(str(source_maps(source, name)["alpha"]), check_existing=True)
        opacity.colorspace_settings.name = "Non-Color"
        for material in {m for obj in imported.values() for m in obj.data.materials if m}:
            graph = material.node_tree
            shader = next(node for node in graph.nodes if node.type == "BSDF_PRINCIPLED")
            texture = graph.nodes.new("ShaderNodeTexImage")
            texture.label = "Original 1K leaf coverage"
            texture.image = opacity
            graph.links.new(texture.outputs["Color"], shader.inputs["Alpha"])
        for variant, group in enumerate(GRASSES if family == "turf" else SHRUBS):
            for tier in ("near", "mid"):
                rng = random.Random(6449 + variant * 143)
                members = []
                if family == "turf":
                    for i, (x, y) in enumerate(group):
                        key = f"{name}_seedling_{'abcd'[(i + variant) % 4]}"
                        yaw, size, stretch = rng.uniform(0, math.tau), rng.uniform(.99, 1.67), rng.uniform(1.03, 1.89)
                        if tier == "mid" and i % 2 == 1:
                            continue
                        members.append(add_part(imported[key], .82*x, .82*y, yaw, size*1.30, stretch))
                else:
                    form, width, height = group
                    members.append(shrub_part(imported[f"{name}_{form}_LOD0"], width, height))
                stem = f"{family}-{variant}-{tier}"
                obj = join(members, stem, collection)
                if family == "scrub":
                    modifier = obj.modifiers.new("Runtime leaf contours", "DECIMATE")
                    obj.data.calc_loop_triangles()
                    modifier.ratio = (3100 if tier == "near" else 980) / len(obj.data.loop_triangles)
                    modifier.use_collapse_triangulate = True
                    bpy.ops.object.modifier_apply(modifier=modifier.name)
                soil = min(vertex.co.z for vertex in obj.data.vertices)
                obj.data.transform(Matrix.Translation(Vector((0, 0, -soil))))
                export(obj, out / f"{stem}.geo.gz")
                obj.location.x = variant * 2.4
                obj.location.y = 3.6 * int(tier == "mid") + (7.5 if family == "scrub" else 0)
        for obj in imported.values():
            if family == "scrub" and not any(obj.name == f"{name}_{form}_LOD0" for form, _, _ in SHRUBS):
                bpy.data.objects.remove(obj, do_unlink=True)
                continue
            for container in tuple(obj.users_collection):
                container.objects.unlink(obj)
            originals.objects.link(obj)
    if blend:
        originals.hide_render = True
        originals.hide_viewport = True
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["blender", "textures"])
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--blend", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else None)
    args.output.mkdir(parents=True, exist_ok=True)
    if args.mode == "blender":
        bake_blender(args.source.resolve(), args.output.resolve(), args.blend.resolve() if args.blend else None)
    else:
        bake_textures(args.source, args.output)


if __name__ == "__main__":
    main()
