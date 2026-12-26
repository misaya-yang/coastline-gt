"""Blender -b --factory-startup --python tools/alpine-cirques/firn-cut.py -- /tmp/firn
Run it after sculpting the five locked-section meshes with --reuse path.blend
to repack an edited set. Coordinates are transverse / along road / up, in m.
"""
from pathlib import Path
import argparse
import json
import math
import sys
import bpy
from mathutils import Vector, noise

ROOT = Path(__file__).resolve().parents[2]
# Profile knots from ditch to snowfield. Keep the face of the road cut
# nearly vertical while melt undercuts the dirty layer at the bottom.
CROSS = [
    (0, -.29), (.18, .08), (.34, .14), (.47, .27), (.53, .48), (.52, .62),
    (.57, .78), (.60, .95), (.70, 1.02), (.93, 1.11), (1.32, 1.08),
    (1.82, .93), (2.47, .69), (3.12, .32), (3.52, -.33),
]
ROWS = 33


def section(k, label, drop, drift, drift_z):
    points, faces = [], []
    n = len(CROSS)
    for j in range(ROWS):
        t = j / (ROWS-1)
        along = 13*t
        # Zero displacements at the socket rings. Adjacent profiles weld
        # even when the approach switches to the reverse side of a crest.
        envelope = math.sin(math.pi*t)**.86
        for i, (x, z) in enumerate(CROSS):
            p = Vector((x*.97, along*.45, z*3.7+41*k))
            noise_x = noise.fractal(p, .81, 2.28, 3)
            noise_z = noise.noise(p*2.6)
            melt = math.exp(-((along-drop)/drift)**2)
            ledge = .17*math.exp(-((z-.31)/.26)**2)
            exposure = math.exp(-((x-.62)/.87)**2)
            dx = (.115*noise_x+.21*melt+ledge*melt)*exposure
            dz = (.14*noise_z+.26*noise_x-drift_z*melt)*max(.06,min(1.,.3+z))
            points.append((x+dx*envelope,along,z+dz*envelope))
            a = j*n+i
            if i*j:
                faces.append((a-n-1,a-n,a,a-1))
    mesh = bpy.data.meshes.new(label)
    mesh.from_pydata(points,[],faces)
    mesh.update()
    tex = mesh.uv_layers.new(name='Snow in metres')
    for poly in mesh.polygons:
        poly.use_smooth = True
        for loop in poly.loop_indices:
            a = mesh.loops[loop].vertex_index
            tex.data[loop].uv = (a%n/(n-1), (a//n)/(ROWS-1))
    obj = bpy.data.objects.new(label,mesh)
    bpy.context.collection.objects.link(obj)
    obj.location.x = k*4.5
    return obj


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('dest',type=Path)
    parser.add_argument('--reuse',type=Path)
    opt=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    opt.dest.mkdir(exist_ok=True,parents=True)
    if opt.reuse:
        bpy.ops.wm.open_mainfile(filepath=str(opt.reuse))
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
    noise.seed_set(39267)
    packed=[]
    for k,args in enumerate([('Melt arch',4.6,1.2,.58),('Overhang',9.5,1.8,.25),
                             ('Scoured gap',5.5,2.4,.84),('Firn cap',3,.7,.14),
                             ('Gravel lens',8.,1.4,.51)]):
        obj=bpy.data.objects[args[0]] if opt.reuse else section(k,*args)
        assert len(obj.data.vertices)==len(CROSS)*ROWS
        values=[]
        for v in obj.data.vertices:
            x,y,z=v.co
            assert abs(y-v.index//len(CROSS)*13/(ROWS-1))<.002
            # Centimetre residuals. Runtime interpolates and drapes the two
            # channels onto the actual local survey, including the low LOD.
            u,w=CROSS[v.index%len(CROSS)]
            values.extend([round((x-u)*100),round((z-w)*100)])
        packed.append(values)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(opt.dest/'firn.blend'))
    bpy.ops.export_scene.gltf(filepath=str(opt.dest/'firn.glb'),export_format='GLB')
    js='// Generated in Blender by tools/alpine-cirques/firn-cut.py\n'
    js+='export const firnSections='+json.dumps(dict(knots=CROSS,rows=ROWS,shapes=packed),separators=(',',':'))+';\n'
    (ROOT/'assets/terrain/alpine-cirques/firn-data.mjs').write_text(js)


if __name__=='__main__':main()
