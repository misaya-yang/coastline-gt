"""Generate a packed paint UV layer on a separate editable vehicle copy.

Blender -b -t 4 --python tools/interchange/paint-uv.py -- INPUT.blend --output-dir DIR
"""

import argparse
import json
import math
from pathlib import Path
import re
import sys

import bmesh
import bpy
import numpy as np


# These are exterior paint materials in this game's offline export. Several
# lamp, wheel and interior materials also have coat, so coat alone is unsafe.
PAINT = re.compile(
    r"^(?:930 \| Silver metallic enamel|amggt / coat|r8 / coat|Carrera jade metallic|"
    r"GT3 front, rear and mirrors|Atelier blue · forward shell|Atlantic indigo · clamshell|"
    r"R35 \| bayside cobalt metallic, lacquer base|SVJ / three-coat arancio atlas)$", re.I,
)
LAYER = "PaintUV"


def selected_paint(obj, extra):
    paint = []
    for slot in obj.material_slots:
        material = slot.material
        label = re.sub(r"\.\d{3}$", "", material.name) if material else ""
        f40 = re.fullmatch(r"F40 / material(?:\.\d+)?", obj.name, re.I) and label == "material"
        if material and (PAINT.fullmatch(label) or f40 or (extra and extra.search(material.name))):
            paint.append(material)
        else:
            paint.append(None)
    return paint


def untextured_lacquer(material):
    nodes = list(material.node_tree.nodes) if material.node_tree else []
    if any(node.type == "TEX_IMAGE" for node in nodes):
        return False
    return any(node.type == "BSDF_PRINCIPLED" and node.inputs.get("Coat Weight")
               and node.inputs["Coat Weight"].default_value > .04 for node in nodes)


def collect_faces(extra):
    vertices, faces, sources, records = [], [], [], []
    for obj in list(bpy.context.scene.objects):
        if obj.type != "MESH":
            continue
        materials = selected_paint(obj, extra)
        if not any(materials):
            continue
        mesh = obj.data
        data = dict(object=obj.name, matching_materials=sorted({item.name for item in materials if item}),
                    existing_uv=[layer.name for layer in mesh.uv_layers])
        records.append(data)
        if mesh.uv_layers:
            data["status"] = "preserved_existing_uv"
            continue
        eligible = {index for index, material in enumerate(materials) if material and untextured_lacquer(material)}
        if not eligible:
            data["status"] = "no_untextured_clearcoat"
            continue
        # Weld identical positions on the scratch mesh only. Exported panel
        # normals split vertices at seams and the source topology stays intact.
        index_by_key = {}
        index_by_vertex = {}
        for vertex in mesh.vertices:
            point = obj.matrix_world @ vertex.co
            key = tuple(round(value, 6) for value in point)
            if key not in index_by_key:
                index_by_key[key] = len(vertices)
                vertices.append(tuple(point))
            index_by_vertex[vertex.index] = index_by_key[key]
        count = skipped = 0
        for face in mesh.polygons:
            if face.material_index not in eligible:
                continue
            indices = tuple(index_by_vertex[vertex] for vertex in face.vertices)
            if len(set(indices)) != len(indices) or face.area <= 1e-12:
                skipped += 1
                continue
            faces.append(indices)
            sources.append((obj, tuple(face.loop_indices)))
            count += 1
        data.update(status="selected" if count else "no_positive_area_faces", selected_faces=count, skipped_degenerate_faces=skipped)
    return vertices, faces, sources, records


def overlapping_faces(mesh):
    if "FINISHED" not in bpy.ops.uv.select_overlap(extend=False):
        raise RuntimeError("Blender could not verify paint UV overlaps")
    edit = bmesh.from_edit_mesh(mesh)
    layer = edit.loops.layers.uv.active
    edit.faces.index_update()
    has_corner_selection = hasattr(bmesh.types.BMLoop, "uv_select_vert")
    faces = []
    count = 0
    for face in edit.faces:
        selected = sum(loop.uv_select_vert if has_corner_selection else loop[layer].select for loop in face.loops)
        if selected:
            faces.append(face.index)
            count += selected
    return faces, count


def pack(margin):
    bpy.ops.uv.select_all(action="SELECT")
    if "FINISHED" not in bpy.ops.uv.pack_islands(udim_source="ACTIVE_UDIM", margin_method="FRACTION",
                                               margin=margin, rotate=True, merge_overlap=False):
        raise RuntimeError("Blender did not finish packing paint UVs")


def project(vertices, faces, margin):
    mesh = bpy.data.meshes.new("Temporary welded paint mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.uv_layers.new(name=LAYER)
    scratch = bpy.data.objects.new("Temporary paint projection", mesh)
    bpy.context.collection.objects.link(scratch)
    active = bpy.context.view_layer.objects.active
    selected = list(bpy.context.selected_objects)
    tools = bpy.context.scene.tool_settings
    sync, sticky = tools.use_uv_select_sync, tools.uv_sticky_select_mode
    try:
        for obj in selected:
            obj.select_set(False)
        scratch.select_set(True)
        bpy.context.view_layer.objects.active = scratch
        tools.use_uv_select_sync = False
        tools.uv_sticky_select_mode = "DISABLED"
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        if "FINISHED" not in bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=margin,
                                                     margin_method="FRACTION", correct_aspect=False, scale_to_bounds=False):
            raise RuntimeError("Blender did not finish the paint UV projection")
        pack(margin)
        conflicts, overlap = overlapping_faces(mesh)
        separated = 0
        for _ in range(3):
            if not conflicts:
                break
            # A few folded or duplicate translucent surfaces can overlap
            # inside one projected chart. Give those faces separate islands
            # without flattening their shapes again or altering the paint mesh.
            edit = bmesh.from_edit_mesh(mesh)
            edit.faces.ensure_lookup_table()
            layer = edit.loops.layers.uv.active
            for i, index in enumerate(conflicts):
                for loop in edit.faces[index].loops:
                    uv = loop[layer].uv
                    uv.x += 1.03
                    uv.y += .04 + .91 * i / len(conflicts)
            separated += len(conflicts)
            bmesh.update_edit_mesh(mesh, loop_triangles=False, destructive=False)
            pack(margin)
            conflicts, overlap = overlapping_faces(mesh)
        bpy.ops.object.mode_set(mode="OBJECT")
        layer = mesh.uv_layers.active
        coords = np.empty(len(mesh.loops) * 2, dtype=np.float32)
        layer.uv.foreach_get("vector", coords)
        coords = coords.reshape(-1, 2)
        if overlap:
            raise ValueError(f"Blender detected {overlap} UV corners in overlapping faces")
        if not np.isfinite(coords).all() or np.any(coords < -1e-6) or np.any(coords > 1.000001):
            raise ValueError("paint UV coordinates lie outside the 0–1 tile or are non-finite")
        mesh.calc_loop_triangles()
        triangles = np.empty(len(mesh.loop_triangles) * 3, dtype=np.int32)
        mesh.loop_triangles.foreach_get("loops", triangles)
        uv = coords[triangles.reshape(-1, 3)]
        ab, ac = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
        area = .5 * np.abs(ab[:, 0] * ac[:, 1] - ab[:, 1] * ac[:, 0])
        if np.any(area <= 1e-12):
            raise ValueError(f"{int((area <= 1e-12).sum())} painted triangles collapsed in the UV tile")
        if len(mesh.polygons) != len(faces):
            raise ValueError("projection changed scratch face correspondence")
        stats = dict(uv_triangles=len(area), summed_uv_area=float(area.sum()), overlap_selected_corners=overlap,
                     separately_packed_faces=separated,
                     min=coords.min(axis=0).tolist(), max=coords.max(axis=0).tolist(), requested_island_margin=margin)
        return coords, stats
    finally:
        if scratch.mode == "EDIT":
            bpy.ops.object.mode_set(mode="OBJECT")
        tools.use_uv_select_sync, tools.uv_sticky_select_mode = sync, sticky
        bpy.data.objects.remove(scratch, do_unlink=True)
        if not mesh.users:
            bpy.data.meshes.remove(mesh)
        for obj in selected:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = active


def write_variant(path, directory, extra, margin, replace):
    bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False)
    bpy.context.view_layer.update()
    vertices, faces, sources, objects = collect_faces(extra)
    report = dict(file=path.name, objects=objects)
    if not sources:
        return dict(**report, status="no_new_paint_uv_needed")
    output = directory / f"{path.stem}-paint-uv.blend"
    if output.exists() and not replace:
        raise FileExistsError(f"paint UV copy already exists: {output}")
    coordinates, stats = project(vertices, faces, margin)
    transfers = {}
    cursor = 0
    for obj, loops in sources:
        if obj not in transfers:
            if obj.data.users > 1:
                obj.data = obj.data.copy()
            layer = obj.data.uv_layers.new(name=LAYER)
            transfers[obj] = (layer, np.zeros((len(obj.data.loops), 2), dtype=np.float32))
        _, target = transfers[obj]
        target[np.asarray(loops)] = coordinates[cursor:cursor + len(loops)]
        cursor += len(loops)
    if cursor != len(coordinates):
        raise ValueError("scratch paint UV did not map to all selected source corners")
    for layer, target in transfers.values():
        layer.uv.foreach_set("vector", target.ravel())
    temp = output.with_name(f".{output.stem}.part.blend")
    try:
        bpy.ops.file.pack_all()
        bpy.context.preferences.filepaths.save_version = 0
        if "FINISHED" not in bpy.ops.wm.save_as_mainfile(filepath=str(temp), compress=True, copy=True, check_existing=False):
            raise RuntimeError("Blender did not save the paint UV copy")
        temp.replace(output)
    finally:
        temp.unlink(missing_ok=True)
    return dict(**report, status="saved", output=output.name, objects_unwrapped=len(transfers), **stats)


def main():
    if not bpy.app.background:
        raise RuntimeError("Run this offline UV tool with Blender -b")
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("input", type=Path, help="one vehicle .blend or a directory of car-*.blend files")
    p.add_argument("--output-dir", required=True, type=Path)
    p.add_argument("--material", help="additional regular expression for exterior paint material names")
    p.add_argument("--margin", type=float, default=.006, help="fraction of the 0–1 texture tile between islands")
    p.add_argument("--replace", action="store_true", help="replace existing generated paint UV copies")
    args = p.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    if not .001 <= args.margin <= .04:
        p.error("--margin must be between .001 and .04")
    src = args.input.resolve()
    paths = sorted(path for path in src.glob("car-*.blend") if not path.stem.endswith("-paint-uv")) if src.is_dir() else [src] if src.is_file() and src.suffix == ".blend" else []
    if not paths:
        p.error(f"no vehicle .blend files found at {src}")
    output = args.output_dir.resolve()
    output.mkdir(parents=True, exist_ok=True)
    extra = re.compile(args.material) if args.material else None
    results = []
    for path in paths:
        try:
            results.append(write_variant(path, output, extra, args.margin, args.replace))
        except (ValueError, RuntimeError, OSError) as error:
            results.append(dict(file=path.name, status="failed", problem=str(error)))
    (output / "paint-uv-report.json").write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 1 if any(asset["status"] == "failed" for asset in results) else 0


if __name__ == "__main__":
    sys.exit(main())
