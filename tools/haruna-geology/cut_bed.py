"""Build a reduced weathering profile from the same CC0 Mountainside scan."""
from pathlib import Path
import gzip
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from east_ribs import mesh_source, face_material, template
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "haruna-flora"))
from bake import Model


def main():
    work, output = (Path(p).resolve() for p in sys.argv[sys.argv.index('--') + 1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    obj = mesh_source()
    obj.data.materials.append(face_material())
    obj.modifiers.new('Retain joint ridges', 'DECIMATE').ratio = .293
    points, faces, uv = template(obj, False)
    # Keep individual corners at all photographic UV seams. The renderer
    # recomputes normals after fitting to either visible terrain grid.
    shape = Model()
    entries = {}
    for j, indices in enumerate(faces):
        result = []
        for k, index in enumerate(indices):
            u, v = uv[3*j+k]
            key = index, u, v
            if key not in entries:
                x, y, z = points[index]
                entries[key] = len(shape.points)
                shape.vertex((x, -z, y), (0, -1, 0), (u, 1-v))
            result.append(entries[key])
        shape.tris.append(tuple(result))
    output.write_bytes(gzip.compress(shape.pack(), compresslevel=9, mtime=0))
    obj.name = 'Haruna / scan with reduced cut-face modifier'
    bpy.ops.wm.save_as_mainfile(filepath=str(work))


if __name__ == '__main__':
    main()
