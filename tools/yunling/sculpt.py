"""Blender 4.5/5.x --background --factory-startup -P sculpt.py -- <survey-workdir>"""
import gzip
import json
from pathlib import Path
import struct
import sys

import bpy
import numpy as np

WORK = Path(sys.argv[sys.argv.index('--')+1])
DEST = Path(__file__).resolve().parents[2]/'assets'/'terrain'/'yunling'

def mesh_from_tin(name,xyz,faces):
    mesh=bpy.data.meshes.new(name)
    mesh.vertices.add(len(xyz))
    mesh.vertices.foreach_set('co',xyz.ravel())
    mesh.loops.add(faces.size)
    mesh.loops.foreach_set('vertex_index',faces.ravel())
    mesh.polygons.add(len(faces))
    mesh.polygons.foreach_set('loop_start',np.arange(0,faces.size,3,dtype='i4'))
    mesh.polygons.foreach_set('use_smooth',np.ones(len(faces),bool))
    mesh.update(calc_edges=True)
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    return obj

def normals(mesh):
    n=np.empty((len(mesh.vertices),3),'f4')
    mesh.vertices.foreach_get('normal',n.ravel())
    return n

def material(name,color):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*color,1)
    return m

def build(tier):
    data=np.load(WORK/f'{tier}.npz')
    xyz,faces,hab=data['xyz'],data['faces'],data['hab']
    obj=mesh_from_tin(tier,xyz,faces)
    obj['origin']='Yunling / headwater divides, river shelf and old pass, local metres'
    mesh=obj.data
    initial=normals(mesh)
    x,y,z=xyz.T
    # Cut the dipping schist planes into steep faces. The slope mask excludes
    # pavement and shingle. Preserve the erosion hollows instead of lifting
    # every rock face by a constant amplitude.
    bed=(z+.31*x+.18*y+3.2*np.sin(x*.043+y*.027)+.68*np.sin(.155*x-.03*y))
    joint=np.abs(np.sin(.092*x-.15*y+.029*z))**8
    delta=np.clip((.925-initial[:,2])*3,0,1)*(1-hab[:,1])
    offset=delta*(.77*np.sin(.34*bed)+.43*np.sin(1.15*bed+.32*joint)-1.73*joint)
    key=obj.shape_key_add(name='Survey and engineered grade')
    folded=obj.shape_key_add(name='Shale ribs and cross joints')
    z+=offset
    folded.data.foreach_set('co',xyz.ravel())
    folded.value=1
    for i,title in enumerate(['Sun exposure','Gravel berm','Snow retention','Sky access']):
        attr=mesh.attributes.new(title,'FLOAT','POINT')
        attr.data.foreach_set('value',hab[:,i].copy())
    # Re-evaluate after sculpting. Both tiers are exported with the Blender
    # surface normals, so lighting remains continuous across runtime chunks.
    bpy.context.view_layer.update()
    live=obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    live.vertices.foreach_get('co',xyz.ravel())
    n=normals(live)
    rock=np.clip((.928-n[:,2])*4.5,0,1)
    scree=np.maximum(rock,hab[:,1])
    snow=hab[:,2]*np.clip((n[:,2]-.30)*2.7,0,1)
    types=np.where(snow>.4,2,np.where(scree>.5,1,0)).astype('i4')
    for m in [grass,slate,firn]:
        mesh.materials.append(m)
    mesh.polygons.foreach_set('material_index',np.rint(types[faces].mean(axis=1)).astype('i4'))
    uv=mesh.uv_layers.new(name='Local metres')
    uv.data.foreach_set('uv',np.ascontiguousarray(xyz[faces.ravel(),:2]/5.0).ravel())
    # Compact local channels. Y is 1/64 m, X and Z are 1/8 m. The triangles
    # are ordered by patch then delta coded against the previous triangle.
    pos=np.rint(xyz[:,[0,2,1]]*[8,64,-8]).astype('<i2')
    assert z.min()>=0 and z.max()<1024
    normal=np.rint(n[:,[0,2,1]]*[127,127,-127]).clip(-127,127).astype('i1')
    packed=np.rint(hab*255).clip(0,255).astype('u1')
    # Keep the original winding while putting each triangle's smallest index first.
    face=np.take_along_axis(faces,(np.argmin(faces,axis=1)[:,None]+np.arange(3))%3,axis=1)
    tile=(np.floor(x[faces].mean(axis=1)/410)+8)+32*(np.floor(y[faces].mean(axis=1)/410)+8)
    ix=np.lexsort([face[:,1],face[:,0],tile])
    face=face[ix]
    breaks=np.nonzero(np.diff(tile[ix]))[0]+1
    patches=np.diff(np.r_[0,breaks,len(faces)]).astype('<u4')
    tri=np.column_stack([np.diff(face[:,0],prepend=0),face[:,1]-face[:,0],face[:,2]-face[:,0]]).astype('<i4')
    river=np.array(json.loads((WORK/'river.json').read_text()),dtype='<f4')
    # Byte planes improve deflate on quantized coordinates and index deltas.
    stream=b''.join([struct.pack('<4sIIII',b'YLN1',len(xyz),len(faces),len(patches),len(river)),
                    pos.T.tobytes(),normal.T.tobytes(),packed.T.tobytes(),
                    tri.T.tobytes(),patches.tobytes(),river.tobytes()])
    file=DEST/f'{tier}.bin.gz'
    staged=file.with_suffix('.tmp')
    with staged.open('wb') as sink, gzip.GzipFile(fileobj=sink,filename='',mode='wb',mtime=0,compresslevel=6) as out:
        out.write(stream)
    staged.replace(file)
    print(tier,len(patches),file.stat().st_size,len(n),n[:,2].min(),n[:,2].mean())
    obj.hide_set(tier.endswith('-low'))

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.unit_settings.system='METRIC'
grass=material('Subalpine meadow',(.235,.287,.115))
slate=material('Deqin slate',(.27,.24,.21))
firn=material('Glacier',(.87,.90,.94))
build('basin-low')
build('basin')
bpy.ops.wm.save_as_mainfile(filepath=str(WORK/'yunling.blend'),compress=True)
