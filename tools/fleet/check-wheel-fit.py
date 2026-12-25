"""Inspect the Blender re-import at stock ride and the installed workshop tune.

Run after verify-interchange.py --blend-dir OUT/blend. Y is up in the report.
Sample the actual spinning tyre surface, not the caliper bounding box. A hit on
an interior baffle is a review flag, not proof of an exterior silhouette defect.
Steering poses are static measurements at the pivot. These are not lap data.
"""

from pathlib import Path
import argparse
import bpy
import json
import math
import numpy as np
import sys
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree


def geometry(objects):
    vertices, faces, names = [], [], []
    count = 0
    for obj in objects:
        mesh = obj.data
        position = np.empty((len(mesh.vertices), 3), np.float32)
        mesh.vertices.foreach_get("co", position.ravel())
        m = np.array(obj.matrix_world)
        p = position @ m[:3, :3].T + m[:3, 3]
        vertices.append(p[:, [0, 2, 1]] * [1, 1, -1])
        mesh.calc_loop_triangles()
        t = np.empty((len(mesh.loop_triangles), 3), np.int32)
        mesh.loop_triangles.foreach_get("vertices", t.ravel())
        faces.append(t + count)
        count += len(p)
        names.extend([obj.name] * len(t))
    points = np.concatenate(vertices)
    tree = BVHTree.FromPolygons(
        points.tolist(), np.concatenate(faces).tolist(), all_triangles=True
    )
    return tree, points, names


def wheel(obj):
    while obj:
        if obj.name.startswith("pivot_") and obj.name.endswith("_steer"):
            return obj.name.split("_")[1]
        obj = obj.parent
    return ""


def inspect(base, stem):
    meta = json.loads((base / (stem + ".json")).read_text())
    bpy.ops.wm.open_mainfile(
        filepath=str(base / "blend" / (stem + ".blend")), load_ui=False
    )
    objs = [o for o in bpy.data.objects if o.type == "MESH"]
    mounted = [
        o
        for o in objs
        if not wheel(o) and not o.name.startswith("Chassis / suspension links")
    ]
    body, vertices, names = geometry(mounted)
    report = {"bottom": [], "wheels": {}}
    for z in [-2, -1.4, -0.8, 0, 0.7, 1.3, 1.9]:
        for x in [0, 0.25, 0.46]:
            hit, _, idx, _ = body.ray_cast([x, -0.12, z], [0, 1, 0], 1)
            report["bottom"].append(
                [x, z, round(hit.y * 1000) if hit else None, names[idx] if hit else ""]
            )
    for mount in meta["mounts"]:
        tag = mount["id"]
        origin = Vector(mount["xyz"])
        sgn = 1 if origin.x > 0 else -1
        # A tyre spans the largest diameter of any primitive on this pivot.
        tyre = max((o for o in objs if wheel(o) == tag), key=lambda o: o.dimensions.z)
        tyre_tree, q, _ = geometry([tyre])
        outside = max(sgn * q[:, 0])
        inside = min(sgn * q[:, 0])
        radii = [
            abs(origin.x),
            outside - 0.074,
            outside - 0.045,
            outside - 0.022,
            outside - 0.007,
        ]
        tyre_data = dict(
            origin=mount["xyz"],
            part=tyre.name,
            width=round(1000 * (outside - inside), 2),
            top=round(1000 * max(q[:, 1]), 2),
            floor=round(1000 * min(q[:, 1]), 2),
            sweep={},
        )
        report["wheels"][tag] = tyre_data
        for steer in [0, -18, 18] if tag.startswith("F") else [0]:
            rotation = Matrix.Rotation(math.radians(steer), 3, "Y")
            rows = []
            for degrees in [-82, -65, -50, -34, -20, -10, 0, 10, 20, 34, 50, 65, 82]:
                a = math.radians(degrees)
                direction = Vector([0, math.cos(a), math.sin(a)])
                distances = []
                for u in radii:
                    offset = Vector([sgn * u - origin.x, 0, 0])
                    _, _, _, td = tyre_tree.ray_cast(
                        origin + offset + 0.5 * direction, -direction, 0.34
                    )
                    d = rotation @ direction
                    _, _, idx, bd = body.ray_cast(
                        origin + rotation @ offset + 0.19 * d, d, 0.42
                    )
                    gap = (
                        None
                        if td is None or bd is None
                        else round(1000 * (bd + td - 0.31), 1)
                    )
                    distances.append(
                        [round(u, 4), gap, names[idx] if idx is not None else ""]
                    )
                rows.append([degrees, distances])
            gaps = [v[1] for a, row in rows for v in row if v[1] is not None]
            tyre_data["sweep"][steer] = {
                "min": min(gaps),
                "negative": sum(v < 0 for v in gaps),
                "sections": rows,
            }
        if sgn > 0:
            print(
                "FIT",
                stem,
                tag,
                tyre_data["part"],
                tyre_data["width"],
                "crown",
                [v[1] for v in tyre_data["sweep"][0]["sections"][6][1]],
                "min",
                [v["min"] for v in tyre_data["sweep"].values()],
                flush=True,
            )
    report["lowestBody"] = round(1000 * min(vertices[:, 1]), 2)
    return report


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("base", type=Path)
parser.add_argument("--output", required=True, type=Path)
parser.add_argument(
    "--cars",
    nargs="+",
    default=["f40", "chiron", "930", "gt3", "amggt", "r8", "gtr", "svj"],
)
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
args.output.mkdir(exist_ok=True, parents=True)
for model in args.cars:
    for kit in ["", "-track"]:
        stem = "car-" + model + kit
        result = inspect(args.base.resolve(), stem)
        (args.output / (stem + ".json")).write_text(
            json.dumps(result, ensure_ascii=False, indent=1) + "\n"
        )
