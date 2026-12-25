"""Reimport local GLB assets with Blender and report their interchange coverage.

Blender -b -t 4 --python tools/verify-interchange.py -- /path/to/dir [--output report.json]
"""

import argparse
import hashlib
import json
import math
from pathlib import Path
import re
import struct
import sys

import bpy
import numpy as np


def read_glb(path):
    with path.open("rb") as stream:
        magic, version, length = struct.unpack("<4sII", stream.read(12))
        if magic != b"glTF" or version != 2 or length != path.stat().st_size:
            raise ValueError("invalid glTF 2.0 GLB header or file length")
        size, kind = struct.unpack("<I4s", stream.read(8))
        if kind != b"JSON" or size % 4 or size > length - 20:
            raise ValueError("invalid GLB JSON chunk")
        data = json.loads(stream.read(size))
        chunk = stream.read(8)
        if chunk:
            size, kind = struct.unpack("<I4s", chunk)
            if size % 4 or stream.tell() + size > length or kind != b"BIN\x00":
                raise ValueError("invalid GLB BIN chunk")
            binary = stream.read(size)
        else:
            binary = b""
    return data, binary


def values(collection, prop, width, dtype=np.float32):
    array = np.empty(len(collection) * width, dtype=dtype)
    collection.foreach_get(prop, array)
    return array.reshape(-1, width)


def rounded(vector):
    return [round(float(value), 7) if math.isfinite(value) else None for value in vector]


def bounds(low, high):
    if not np.isfinite(low).all() or not np.isfinite(high).all():
        return None
    return dict(min=rounded(low), max=rounded(high), extent=rounded(high - low))


def normal_counts(normals):
    if not len(normals):
        return dict(total=0, non_finite=0, zero=0, non_unit=0)
    finite = np.isfinite(normals).all(axis=1)
    length = np.linalg.norm(normals[finite], axis=1)
    return dict(total=len(normals), non_finite=int((~finite).sum()), zero=int((length < 1e-8).sum()),
                non_unit=int(((length >= 1e-8) & (np.abs(length - 1) > .025)).sum()))


def raw_array(gltf, binary, index, count_per_element):
    accessor = gltf["accessors"][index]
    if "sparse" in accessor or "bufferView" not in accessor:
        return None
    view = gltf["bufferViews"][accessor["bufferView"]]
    if view.get("buffer", 0) or gltf.get("buffers", [{}])[0].get("uri") or "EXT_meshopt_compression" in view.get("extensions", {}):
        return None
    dtype = {5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}.get(accessor["componentType"])
    if dtype is None:
        return None
    item_size = np.dtype(dtype).itemsize
    data = np.ndarray((accessor["count"], count_per_element), dtype=dtype, buffer=binary,
                      offset=view.get("byteOffset", 0) + accessor.get("byteOffset", 0),
                      strides=(view.get("byteStride", item_size * count_per_element), item_size))
    if accessor.get("normalized") and np.issubdtype(data.dtype, np.integer):
        return np.maximum(-1, data.astype(np.float32) / np.iinfo(data.dtype).max)
    return data


def inspect_accessors(gltf, binary, problems):
    reports = []
    for mesh_id, mesh in enumerate(gltf.get("meshes", [])):
        for primitive_id, primitive in enumerate(mesh["primitives"]):
            attributes = primitive.get("attributes", {})
            record = dict(mesh=mesh.get("name", f"mesh[{mesh_id}]"), primitive=primitive_id,
                          mode=primitive.get("mode", 4), material=primitive.get("material"), attributes={})
            problems_at = f'{record["mesh"]}, primitive {primitive_id}'
            if "POSITION" not in attributes:
                problems.append(f"{problems_at}: POSITION accessor missing")
            for semantic, index in attributes.items():
                accessor = gltf["accessors"][index]
                details = dict(count=accessor["count"], encoding=accessor["componentType"], storage="declared")
                if semantic in {"POSITION", "NORMAL"} or semantic.startswith("TEXCOORD_"):
                    data = raw_array(gltf, binary, index, 2 if semantic.startswith("TEXCOORD_") else 3)
                    if data is not None:
                        details.update(storage="checked_glb_bytes", non_finite=int((~np.isfinite(data).all(axis=1)).sum()))
                        if details["non_finite"]:
                            problems.append(f"{problems_at}: {semantic} has non-finite values")
                        if semantic == "NORMAL":
                            details.update(normal_counts(data))
                            if details["zero"] or details["non_unit"]:
                                problems.append(f"{problems_at}: accessor contains invalid normal lengths")
                record["attributes"][semantic] = details
            reports.append(record)
    return reports


def named_features(name, extras):
    keys = [str(key) for key in extras.keys()]
    tags = [str(extras[key]) for key in ("role", "kind", "semantic", "purpose") if key in extras]
    label = re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", "_".join([name, *keys, *tags])).lower()
    stem = {"mount": r"mount(?:point)?|socket|attachment", "pivot": r"pivot|hinge",
            "collision": r"collision|collider|convex|ucx|ubx|ucp|usp"}
    found = [kind for kind, token in stem.items() if re.search(rf"(?:^|[^a-z0-9])(?:{token})(?:$|[^a-z0-9])", label)]
    lod = re.search(r"(?:^|[^a-z0-9])lod[_. -]*(\d+)(?:$|[^\d])", label)
    if lod:
        found.append(f"lod{lod.group(1)}")
    elif isinstance(extras.get("lod"), (int, str)) and str(extras["lod"]).isdigit():
        found.append(f"lod{extras['lod']}")
    return found


def inspect_mesh(obj, problems):
    mesh = obj.data
    local = values(mesh.vertices, "co", 3)
    matrix = np.asarray(obj.matrix_world, dtype=np.float64)
    if not np.isfinite(matrix).all() or abs(np.linalg.det(matrix[:3, :3])) < 1e-13:
        problems.append(f"{obj.name}: invalid or singular transform")
    world = local @ matrix[:3, :3].T + matrix[:3, 3]
    finite = np.isfinite(world).all(axis=1)
    if not finite.all():
        problems.append(f"{obj.name}: non-finite imported vertices")
    valid = world[finite]
    low = valid.min(axis=0) if len(valid) else np.full(3, np.inf)
    high = valid.max(axis=0) if len(valid) else np.full(3, -np.inf)

    mesh.calc_loop_triangles()
    triangles = values(mesh.loop_triangles, "vertices", 3, np.int32)
    loops = values(mesh.loop_triangles, "loops", 3, np.int32)
    points = world[triangles]
    area = .5 * np.linalg.norm(np.cross(points[:, 1] - points[:, 0], points[:, 2] - points[:, 0]), axis=1)
    good_area = np.isfinite(area) & (area > 1e-12)
    if hasattr(mesh, "corner_normals"):
        normals = values(mesh.corner_normals, "vector", 3)
        referenced = np.unique(loops[good_area])
        domain = "corner"
    else:
        normals = values(mesh.vertices, "normal", 3)
        referenced = np.unique(triangles[good_area])
        domain = "vertex"
    norm = normal_counts(normals)
    rendered = normal_counts(normals[referenced])
    norm.update(domain=domain, on_positive_area_faces=rendered,
                invalid_lengths_off_surface=norm["zero"] + norm["non_unit"] - rendered["zero"] - rendered["non_unit"])
    if norm["non_finite"] or norm["zero"] or norm["non_unit"]:
        length = np.linalg.norm(normals, axis=1)
        invalid = ~np.isfinite(length) | (np.abs(length - 1) > .025)
        elements = loops if domain == "corner" else triangles
        faces = np.flatnonzero(invalid[elements].any(axis=1))
        emittable = faces[good_area[faces]]
        norm["affected_triangles"] = dict(total=len(faces), positive_area=len(emittable),
                                           positive_area_m2=float(area[emittable].sum()),
                                           max_face_area_m2=float(area[emittable].max(initial=0)),
                                           positive_area_examples=[dict(triangle=int(i), area_m2=float(area[i]),
                                                                        corner_lengths=rounded(length[elements[i]]))
                                                                   for i in emittable[:8]])
    if norm["non_finite"] or rendered["zero"] or rendered["non_unit"]:
        problems.append(f"{obj.name}: invalid imported {domain} normals on renderable geometry")
    if len(triangles) and not good_area.any():
        problems.append(f"{obj.name}: all imported faces have zero area")

    uvs = []
    for layer in mesh.uv_layers:
        coords = (values(layer.uv, "vector", 2) if hasattr(layer, "uv") else values(layer.data, "uv", 2))[loops]
        ab, ac = coords[:, 1] - coords[:, 0], coords[:, 2] - coords[:, 0]
        uv_area = .5 * np.abs(ab[:, 0] * ac[:, 1] - ab[:, 1] * ac[:, 0])
        uv_finite = np.isfinite(coords).all(axis=(1, 2))
        if not uv_finite.all():
            problems.append(f"{obj.name}: {layer.name} has non-finite coordinates")
        uvs.append(dict(name=layer.name, triangles=len(loops), non_finite=int((~uv_finite).sum()),
                        collapsed_on_surface=int((good_area & uv_finite & (uv_area < 1e-12)).sum()),
                        summed_uv_area=round(float(uv_area[uv_finite].sum()), 7)))
    return dict(vertices=len(local), triangles=len(triangles), non_finite_vertices=int((~finite).sum()),
                degenerate_triangles=int((~good_area).sum()), area_m2=round(float(area[good_area].sum()), 7),
                normals=norm, custom_normals=mesh.has_custom_normals, bounds_m=bounds(low, high),
                uv_layers=uvs, vertex_colors=[attr.name for attr in mesh.color_attributes],
                material_slots=[slot.material.name if slot.material else None for slot in obj.material_slots]), low, high


def describe_materials(gltf, objects, problems):
    materials = {slot.material for obj in objects if obj.type == "MESH" for slot in obj.material_slots if slot.material}
    imported = []
    for material in sorted(materials, key=lambda item: item.name):
        images = []
        for node in material.node_tree.nodes if material.node_tree else []:
            if node.type != "TEX_IMAGE":
                continue
            image = node.image
            if not image or min(image.size) <= 0:
                problems.append(f"{material.name}: missing image for Blender nodes {node.name}")
            images.append(dict(node=node.name, name=image.name if image else None,
                               pixels=list(image.size) if image else None, packed=bool(image and image.packed_file),
                               color_space=image.colorspace_settings.name if image else None))
        imported.append(dict(name=material.name, image_nodes=images,
                             node_types=sorted({node.type for node in material.node_tree.nodes}) if material.node_tree else []))
    declared = []
    for i, material in enumerate(gltf.get("materials", [])):
        pbr = material.get("pbrMetallicRoughness", {})
        channels = {name: channel for name, channel in {**material, **pbr}.items()
                    if name.endswith("Texture") and isinstance(channel, dict)}
        declared.append(dict(name=material.get("name", f"material[{i}]"), textures=channels,
                             base_color=pbr.get("baseColorFactor", [1, 1, 1, 1]), alpha_mode=material.get("alphaMode", "OPAQUE"),
                             roughness=pbr.get("roughnessFactor", 1), metallic=pbr.get("metallicFactor", 1),
                             extensions=sorted(material.get("extensions", {}))))
    source_images = []
    for i, image in enumerate(gltf.get("images", [])):
        storage = ("embedded" if "bufferView" in image or image.get("uri", "").startswith("data:")
                   else "external" if "uri" in image else "unspecified")
        source_images.append(dict(name=image.get("name", f"image[{i}]"), storage=storage, mime=image.get("mimeType")))
    return dict(declared=declared, imported=imported, image_count=len(source_images), source_images=source_images,
                texture_count=len(gltf.get("textures", [])))


def inspect_sidecar(path, nodes, features, actual_bounds, source_digest, problems):
    source = path.with_suffix(".json")
    if not source.is_file():
        return None
    data = json.loads(source.read_text(encoding="utf-8"))
    if data.get("sha256") and data["sha256"] != source_digest:
        problems.append("GLB SHA-256 differs from the export sidecar")
    positions = {node["name"]: node["origin_m"] for node in nodes}
    targets = [(f"pivot_{mount['id']}_steer", mount["xyz"]) for mount in data.get("mounts", [])]
    targets.extend((f"mount_pipe_{i}", port["xyz"]) for i, port in enumerate(data.get("ports", [])))
    driver = data.get("driverRig", [])
    targets.extend((part["name"], part["xyz"]) for part in driver)
    for part in driver:
        imported = next((q for q in features[part["role"]] if q["name"] == part["name"]), None)
        if imported is None:
            problems.append(f"{part['name']}: missing rig metadata")
            continue
        for key in ("gripRadius", "sweep", "range"):
            if key in part and not math.isclose(part[key], imported["extras"].get(key, -1), abs_tol=.00001):
                problems.append(f"{part['name']}: mismatched {key}")
    checks = []
    for name, (x, y, z) in targets:
        expected = [x, -z, y]
        imported = positions.get(name)
        error = math.dist(expected, imported) if imported and None not in imported else None
        checks.append(dict(name=name, expected_m=rounded(expected), imported_m=imported, error_m=error))
        if error is None or error > .001:
            problems.append(f"{name}: missing or mismatched position from the export sidecar")
    expected_collision = data.get("collision")
    if expected_collision:
        collision = next((entry for entry in features["collision"] if entry["name"] == "collision_road_footprint"), None)
        metadata = collision["extras"] if collision else {}
        for key in ("type", "halfWidth", "halfLength"):
            if expected_collision.get(key) != metadata.get(key):
                problems.append(f"collision_road_footprint: {key} differs from the export sidecar")
    extent_delta = None
    if actual_bounds and (display := data.get("displayBounds")):
        size = np.asarray(display[1]) - np.asarray(display[0])
        extent_delta = rounded(np.asarray(actual_bounds["extent"]) - size[[0, 2, 1]])
    return dict(file=source.name, declared_space=data.get("space"), expected_mounts=checks,
                declared_collision=expected_collision, export_variant=data.get("lod"),
                source_lod_distances=data.get("mesh", {}).get("levels", []),
                display_extent_delta_m=extent_delta, layout=data.get("layout"), map_origin_gltf_m=data.get("origin"))


def inspect(path):
    gltf, binary = read_glb(path)
    problems = []
    raw = inspect_accessors(gltf, binary, problems)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.scene.unit_settings.scale_length = 1
    if "FINISHED" not in bpy.ops.import_scene.gltf(filepath=str(path)):
        raise RuntimeError("Blender's glTF importer did not finish")
    bpy.context.view_layer.update()
    objects = sorted(bpy.context.scene.objects, key=lambda obj: obj.name)
    low, high = np.full(3, np.inf), np.full(3, -np.inf)
    nodes, features = [], {key: [] for key in ("mount", "pivot", "collision", "lod")}
    for obj in objects:
        kinds = named_features(obj.name, obj)
        info = dict(name=obj.name, type=obj.type, parent=obj.parent.name if obj.parent else None,
                    origin_m=rounded(obj.matrix_world.translation), scale=rounded(obj.matrix_world.to_scale()), features=kinds)
        if obj.type == "MESH":
            mesh, minimum, maximum = inspect_mesh(obj, problems)
            info["mesh"] = mesh
            low, high = np.minimum(low, minimum), np.maximum(high, maximum)
        for kind in kinds:
            extra = {}
            for name in ("radii", "type", "halfWidth", "halfLength", "lod", "gripRadius", "sweep", "range"):
                if name in obj:
                    value = obj[name]
                    extra[name] = value.to_list() if hasattr(value, "to_list") else value
            features["lod" if kind.startswith("lod") else kind].append(dict(name=obj.name, type=obj.type, label=kind,
                                                                           origin_m=info["origin_m"], mesh=info.get("mesh", {}).get("bounds_m"), extras=extra))
        nodes.append(info)
    geometry = [node["mesh"] for node in nodes if "mesh" in node]
    if not geometry or not any(mesh["area_m2"] > 0 for mesh in geometry):
        problems.append("no positive-area imported mesh surface")
    features["lod_extension_nodes"] = []
    gltf_nodes = gltf.get("nodes", [])
    for i, node in enumerate(gltf_nodes):
        if (data := node.get("extensions", {}).get("MSFT_lod")) is None:
            continue
        linked = data.get("ids", [])
        if any(not isinstance(target, int) or target == i or not 0 <= target < len(gltf_nodes) for target in linked):
            problems.append(f"{node.get('name', i)}: invalid MSFT_lod node reference")
        features["lod_extension_nodes"].append(dict(node=node.get("name", i), linked_nodes=linked))
    material = describe_materials(gltf, objects, problems)
    for primitive in raw:
        if primitive["material"] is None:
            continue
        for role, binding in material["declared"][primitive["material"]]["textures"].items():
            if not 0 <= binding.get("index", -1) < material["texture_count"]:
                problems.append(f'{primitive["mesh"]}: {role} references a missing texture')
                continue
            texcoord = binding.get("extensions", {}).get("KHR_texture_transform", {}).get("texCoord", binding.get("texCoord", 0))
            if f"TEXCOORD_{texcoord}" not in primitive["attributes"]:
                problems.append(f'{primitive["mesh"]}: {role} requires missing TEXCOORD_{texcoord}')
    kind = "car" if path.stem.startswith("car-") else "environment" if path.stem.startswith(("env-", "environment-", "site-")) else "unclassified"
    actual_bounds = bounds(low, high)
    with path.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    sidecar = inspect_sidecar(path, nodes, features, actual_bounds, digest, problems)
    return dict(file=path.name, bytes=path.stat().st_size, sha256=digest, kind=kind, valid=not problems, problems=problems,
                bounds_m=actual_bounds, vertices=sum(mesh["vertices"] for mesh in geometry),
                triangles=sum(mesh["triangles"] for mesh in geometry), area_m2=round(sum(mesh["area_m2"] for mesh in geometry), 7),
                interchanged_extensions=gltf.get("extensionsUsed", []), glb_primitives=raw,
                materials=material, features=features, imported_objects=nodes, export_sidecar=sidecar)


def save_editable(path, directory, replace):
    output = directory / f"{path.stem}.blend"
    if output.exists() and not replace:
        raise FileExistsError(f"editable destination already exists: {output}; use --replace-blend to overwrite")
    temp = output.with_name(f".{output.stem}.part.blend")
    try:
        bpy.ops.file.pack_all()
        images = [image for image in bpy.data.images if image.source in {"FILE", "TILED"} and image.users]
        remaining = [image.name for image in images if not image.packed_files]
        if remaining:
            raise RuntimeError("editable copy still references external images: " + ", ".join(remaining))
        bpy.context.scene.name = path.stem
        bpy.context.preferences.filepaths.save_version = 0
        if "FINISHED" not in bpy.ops.wm.save_as_mainfile(filepath=str(temp), compress=True, copy=True, check_existing=False):
            raise RuntimeError("Blender did not save the editable copy")
        temp.replace(output)
    finally:
        temp.unlink(missing_ok=True)
    return dict(file=output.name, bytes=output.stat().st_size, packed_images=len(images))


def main():
    if not bpy.app.background:
        raise RuntimeError("Use Blender background mode (-b); this audit resets the scene before each import")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", type=Path, help="directory of GLBs or one GLB file")
    parser.add_argument("--output", type=Path, help="write structured UTF-8 JSON to this path")
    parser.add_argument("--blend-dir", type=Path, help="save validated assets as editable .blend files with packed textures")
    parser.add_argument("--replace-blend", action="store_true", help="allow overwriting existing generated .blend files")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    source = args.path.resolve()
    paths = sorted(p for p in source.iterdir() if p.is_file() and p.suffix.lower() == ".glb") if source.is_dir() else [source] if source.is_file() and source.suffix.lower() == ".glb" else []
    if not paths:
        parser.error(f"no .glb files found at {source}")
    blend_dir = args.blend_dir.resolve() if args.blend_dir else None
    if blend_dir:
        blend_dir.mkdir(parents=True, exist_ok=True)
    results = []
    for path in paths:
        try:
            asset = inspect(path)
        except (ValueError, RuntimeError, OSError, KeyError, IndexError, TypeError, struct.error) as error:
            asset = dict(file=path.name, valid=False, problems=[str(error)])
        if blend_dir and asset["valid"]:
            try:
                asset["editable_blend"] = save_editable(path, blend_dir, args.replace_blend)
            except (OSError, RuntimeError) as error:
                asset["editable_blend"] = dict(saved=False, problem=str(error))
                asset["valid"] = False
        results.append(asset)
    report = dict(schema=1, blender=bpy.app.version_string, coordinates="Blender world X/Y/Z (Z up); one unit equals one metre",
                  checks=dict(optional_features="Empty lists mean no matching names or metadata in the imported asset",
                              bounds="Overall bounds include all imported meshes; named collisions and LOD meshes have separate bounds",
                              normals="All raw normals are checked when directly readable; Blender normals on degenerate triangles are counted separately",
                              uv_area="Sum of triangle UV areas; does not measure UV island packing or overlap",
                              accessibility="JS materials, shaders, collision rules and runtime LOD selection require separate verification"),
                  valid=all(asset["valid"] for asset in results), assets=results)
    output = json.dumps(report, ensure_ascii=False, allow_nan=False, indent=2) + "\n"
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(output, encoding="utf-8")
    else:
        print(output)
    return 0 if report["valid"] else 1


if __name__ == "__main__":
    sys.exit(main())
