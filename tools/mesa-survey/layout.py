"""Create an editable course-scale alignment scene with the car in situ.
Blender -b --factory-startup --python-exit-code 1 --python tools/mesa-survey/layout.py -- /tmp/layout.bin /tmp/Fruita.blend
Build F40.blend and F40-plate.blend beside the destination first.
"""
import sys
sys.dont_write_bytecode=True
from pathlib import Path
import json,struct
import bpy
import numpy as np
from mathutils import Vector, Euler
from math import radians

src,dest=map(Path,sys.argv[sys.argv.index('--')+1:])
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.name='Fruita | Road and profile alignment'
scene.unit_settings.system='METRIC'
scene['Coordinate system']='Game X, -Z, Y in metres. Refer to assets/terrain/mesa-survey/README.md.'
scene['Credit']='USGS 3DEP / Utah · Poly Haven CC0 cliff detail · F40 by Black Snow, CC BY 4.0, modified for Coastline GT.'
scene['F40 source']='https://sketchfab.com/3d-models/ferrari-f40-52a66c41cfcd4f999fb1b1c49bf24d70'
scene['License']='https://creativecommons.org/licenses/by/4.0/'
scene['Use']='Alignment aids and solid swatches. Drive the game to inspect lighting, weather, trackside dressing and the final paint.'
collections={}
mats={}
def group(name):
    if name not in collections:
        collections[name]=bpy.data.collections.new(name)
        scene.collection.children.link(collections[name])
    return collections[name]
for key,rgb in {
    'tarmac':(.068,.063,.061),'white':(.76,.70,.61),'stripe':(.78,.45,.084),
    'rail':(.31,.33,.34),'verge':(.268,.156,.091),'slope':(.29,.142,.080),
    'cliff':(.26,.094,.050),'bed':(.39,.204,.113)}.items():
    m=bpy.data.materials.new('Reference / '+key)
    m.diffuse_color=(*rgb,1.)
    m.roughness=.89 if key!='rail' else .42
    m.metallic=.75 if key=='rail' else 0
    mats[key]=m
with src.open('rb') as handle:
    header=json.loads(handle.read(struct.unpack('<I',handle.read(4))[0]))
    for o in header['objects']:
        n,t=o['points'],o['triangles']
        p=np.frombuffer(handle.read(12*n),dtype='<f4').reshape(n,3)
        q=np.column_stack((p[:,0],-p[:,2],p[:,1])).astype(np.float32)
        indices=np.frombuffer(handle.read(t*12),dtype='<i4')
        assert int(indices.max())<n
        geo=bpy.data.meshes.new(o['name'])
        geo.vertices.add(n)
        geo.vertices.foreach_set('co',q.ravel())
        geo.loops.add(3*t)
        geo.loops.foreach_set('vertex_index',indices)
        geo.polygons.add(t)
        geo.polygons.foreach_set('loop_start',np.arange(0,3*t,3,dtype=np.int32))
        geo.polygons.foreach_set('use_smooth',np.full(t,o['paint'] in ('slope','cliff','bed','rail'),dtype=np.bool_))
        geo.update(calc_edges=True)
        geo.materials.append(mats[o['paint']])
        obj=bpy.data.objects.new(o['name'],geo)
        group(o['group']).objects.link(obj)
    assert not handle.read()
scene['Lap length m']=header['length']
def at(p):return Vector((p['x'],-p['z'],p['y']))
path=bpy.data.curves.new('Centreline | 4 m station spacing','CURVE')
path.dimensions='3D'
line=path.splines.new('POLY')
line.points.add(len(header['marker'])-1)
for v,p in zip(line.points,header['marker']):
    v.co=(*at(p),1.)
line.use_cyclic_u=True
group('06  Alignment').objects.link(bpy.data.objects.new('Fruita centreline',path))
# Embed the local editable car and each wheel as geometry. No linked files
# need to be alongside the saved assembly when opening it on another Mac.
body=bpy.data.objects.new('F40 · vehicle origin',None)
target=group('07  Vehicle')
target.objects.link(body)
body.empty_display_type='PLAIN_AXES'
body.empty_display_size=.3
def append(name,parent):
    with bpy.data.libraries.load(str(dest.parent/name),link=False) as (donor,local):
        local.objects=[x for x in donor.objects]
    for obj in local.objects:
        if obj is None or obj.type!='MESH':continue
        target.objects.link(obj)
        obj.parent=parent
append('F40.blend',body)
mount=bpy.data.objects.new('Removable CST 040',None)
target.objects.link(mount)
mount.parent=body
mount.location=(0,2.124,.654)
mount.rotation_euler=(-.022,0,radians(180))
append('F40-plate.blend',mount)
for p in header['lineup']:
    cm=bpy.data.cameras.new(f"Road {p['s']:04d} m")
    camera=bpy.data.objects.new(cm.name,cm)
    group('08  Station views').objects.link(camera)
    cm.clip_start=.04
    cm.clip_end=5600.
    cm.lens=34.
    look=at(p)+Vector((0,0,.7))
    backward=Vector((0,7.3,2.52))
    backward.rotate(Euler((0,0,p['yaw'])))
    camera.location=at(p)+backward
    camera.rotation_euler=(look-camera.location).to_track_quat('-Z','Y').to_euler()
    if p['s']==1790:
        scene.camera=camera
        body.location=at(p)
        body.rotation_euler=(-p['grade'], -p['bank'], p['yaw'])
        body['Station m']=p['s']
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type!='VIEW_3D':continue
        space=area.spaces.active
        space.overlay.show_overlays=False
        space.shading.color_type='MATERIAL'
        space.shading.show_cavity=True
        space.clip_start=.05
        space.clip_end=6200.
        view=space.region_3d
        view.view_location=body.location+Vector((0,0,.7))
        view.view_rotation=scene.camera.rotation_euler.to_quaternion()
        view.view_distance=10.
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=True)
print('Saved',len(scene.objects),'objects, length',header['length'],'m',dest.stat().st_size,'bytes.')
