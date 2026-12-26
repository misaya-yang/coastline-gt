"""Create and export the Twin Ridges terrain and editable cut-and-fill keys."""
from pathlib import Path
import argparse
import gzip
import struct
import sys
import bpy
import numpy as np

ROOT=Path(__file__).resolve().parents[2]
args=argparse.ArgumentParser()
args.add_argument('work',type=Path)
args.add_argument('--out',type=Path,default=ROOT/'assets/terrain/haruna-traverse')
args.add_argument('--no-blend',action='store_true')
options=args.parse_args(sys.argv[sys.argv.index('--')+1:])
options.out.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.unit_settings.system='METRIC'


def smooth(a,b,v):
    u=np.clip((v-a)/(b-a),0,1)
    return u*u*(3-2*u)


def build(low):
    name='ridge-low' if low else 'ridge'
    data=np.load(options.work/(name+'.npz'))
    x,z=np.meshgrid(data['x'],data['z'])
    y=data['y']
    nz,nx=y.shape
    pts=np.stack([x,-z,y],axis=-1).reshape(-1,3).astype('f4')
    ids=np.arange(len(pts),dtype='i4').reshape(nz,nx)
    k=ids[:-1,:-1].flatten()
    faces=np.stack([k,k+nx,k+1,k+1,k+nx,k+nx+1],axis=1).reshape(-1,3)
    mesh=bpy.data.meshes.new('Haruna caldera / '+name)
    mesh.vertices.add(len(pts))
    mesh.vertices.foreach_set('co',pts.ravel())
    mesh.loops.add(faces.size)
    mesh.loops.foreach_set('vertex_index',faces.ravel())
    mesh.polygons.add(len(faces))
    mesh.polygons.foreach_set('loop_start',np.arange(0,faces.size,3,dtype='i4'))
    mesh.polygons.foreach_set('use_smooth',np.ones(len(faces),bool))
    mesh.update(calc_edges=True)
    obj=bpy.data.objects.new('Eastern and western traverse / '+name,mesh)
    bpy.context.collection.objects.link(obj)
    obj.shape_key_add(name='Survey, lake and graded carriageways')
    dihedral=obj.shape_key_add(name='Dipping lava flows, gullies and joint planes')
    dz,dx=np.gradient(y,data['z'],data['x'])
    steep=np.hypot(dz,dx)
    wet=data['hollow']
    gy=data['grain']
    margin=data['margin']
    ash=smooth(.16,.81,steep)*smooth(6.,18.,margin)*smooth(28,43,y)
    bed=y-.132*x+.212*z+3.6*gy
    # Break the cooling fronts at joints, and cut through thin shelves
    # close to the apron. The protected carriageway stays on its own grade.
    eruption=.42*np.tanh(np.sin(bed*.30+gy)*3.)+.31*np.sin(.12*bed+.023*x)
    fracture=np.minimum(0,gy+.63)*1.12
    fall=ash*(eruption+fracture+.88*gy)*(.74+.97*data['rock'])
    pts[:,2]+=np.clip(fall,-4.7,2.45).ravel()
    dihedral.data.foreach_set('co',pts.ravel())
    dihedral.value=1
    for title,values in [('Tyre exclusion',1-smooth(1.,7.,margin)),('Ash drainage',wet),('Joint exposure',ash)]:
        attr=mesh.attributes.new(title,'FLOAT','POINT')
        attr.data.foreach_set('value',values.astype('f4').ravel())
    # A single origin in metres keeps texel scale across both levels.
    uv=mesh.uv_layers.new(name='Slope metres')
    uv.data.foreach_set('uv',np.ascontiguousarray(pts[faces.ravel(),:2]/5).ravel())
    for title,col in [('Sugi root bed',(.13,.117,.063)),('Andesite',(.157,.156,.144)),('Sediment',(.239,.154,.091))]:
        m=bpy.data.materials.new(title)
        m.diffuse_color=(*col,1.)
        mesh.materials.append(m)
    slots=np.where(y<30,2,np.where(steep>.68,1,0)).astype('i4')
    mesh.polygons.foreach_set('material_index',slots.flatten()[faces[:,0]])
    bpy.context.view_layer.update()
    baked=obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    baked.vertices.foreach_get('co',pts.ravel())
    ns=np.empty_like(pts)
    baked.vertices.foreach_get('normal',ns.ravel())
    if ns[:,2].min()<0:raise ValueError('Reversed bank')
    h=np.rint(pts[:,2]*64).reshape(nz,nx).astype('<i4')
    dh=h.copy()
    dh[:,1:]=np.diff(h,axis=1)
    if np.max(np.abs(dh[:,1:]))>32766 or h.min()<0 or h.max()>65535:
        raise ValueError('Grade out of bounds')
    # The two slope channels reconstruct a unit normal on the upper hemisphere.
    slope=np.rint(ns[:,[0,1]]*[127,-127]).clip(-127,127).astype('i1')
    pore=np.rint(255*wet).astype('u1')
    packed=b''.join((struct.pack('<4sHH',b'HGT1',nx,nz),data['x'].astype('<i2').tobytes(),
        data['z'].astype('<i2').tobytes(),dh.astype('<u2').view('u1').reshape(-1,2).T.tobytes(),
        slope.T.tobytes(),pore.tobytes()))
    payload=gzip.compress(packed,compresslevel=6,mtime=0)
    file=options.out/(name+'.bin.gz')
    scratch=file.with_suffix('.tmp')
    scratch.write_bytes(payload)
    scratch.replace(file)
    obj.hide_set(low)
    print(name,pts.shape,ns[:,2].min(),len(payload),flush=True)


build(True)
build(False)
if not options.no_blend:
    bpy.ops.wm.save_as_mainfile(filepath=str(options.work/'Haruna-Twin-Ridges.blend'),compress=True)
