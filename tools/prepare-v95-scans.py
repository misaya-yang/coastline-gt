"""Run under Blender: blender -b -P tools/prepare-v95-scans.py -- raw-source-dir output-dir
The original PBR UVs/attributes stay attached after decimation. CC0 objects are independently normalized.
"""
import bpy,os,sys,pathlib,struct,math
from mathutils import Vector
root,dest=map(pathlib.Path,sys.argv[sys.argv.index('--')+1:]);dest.mkdir(exist_ok=True,parents=True)
def pack(path,mesh):
 mesh.calc_loop_triangles();uv=mesh.uv_layers.active.data;cs=[];idx=[];lookup={}
 # Blender local XYZ -> original glTF's Y-up. Omit source pack's display-node offsets.
 for tri in mesh.loop_triangles:
  for li in tri.loops:
   loop=mesh.loops[li];v=mesh.vertices[loop.vertex_index];xyz=(v.co[0],v.co[2],-v.co[1]);vn=(v.normal[0],v.normal[2],-v.normal[1]);t=uv[li].uv
   key=tuple(round(z*3000) for z in xyz)+tuple(round(z*127) for z in vn)+tuple(max(0,min(65535,round(float(z)*65535))) for z in t);idx.append(lookup.setdefault(key,len(lookup)))
 # Pack same 14-byte CLDG as other local surveyed meshes.
 for k in lookup:cs.append(struct.pack('<hhhbbbxHH',*k))
 path.write_bytes(struct.pack('<4sII',b'CLDG',len(lookup),len(idx))+b''.join(cs)+struct.pack('<'+'H'*len(idx),*idx));print(path.name,len(lookup),len(idx)//3,path.stat().st_size,flush=True)
for slug,plan in [('fern_02',[(0,'akina-fern',660)]),('rock_face_02',[(0,'bayin-cut',1250)]),('rock_moss_set_01',[(0,'akina-moss-a',440),(2,'akina-moss-b',470),(4,'akina-moss-c',470)])]:
 bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(root/slug/(slug+'.gltf')));obs=sorted([o for o in bpy.context.scene.objects if o.type=='MESH'],key=lambda o:o.name);print('import',slug,[o.name for o in obs],flush=True)
 for i,name,N in plan:
  o=obs[i];bpy.context.view_layer.objects.active=o;o.select_set(True);mod=o.modifiers.new('UV error-preserving decimation','DECIMATE');mod.ratio=min(1,N/max(1,len(o.data.polygons)));mod.use_collapse_triangulate=True;bpy.ops.object.modifier_apply(modifier=mod.name);pack(dest/(name+'.geo'),o.data)
