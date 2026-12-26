"""Derive two real-time stone tiers from the retained CC0 Namaqualand Rocks 01 meshes."""
from pathlib import Path
import gzip
import struct
import sys
import bpy
import bmesh

root=Path(__file__).resolve().parents[2]
src=root/'assets/terrain/mesa-outcrops'
out=root/'assets/terrain/desert-survey'
editable=Path(sys.argv[sys.argv.index('--')+1])
bpy.ops.wm.read_factory_settings(use_empty=True)
material=bpy.data.materials.new('Namaqualand Rocks 01 / Greg Zaal & Jenelle van Heerden / CC0')
material.use_nodes=True
nodes=material.node_tree.nodes
links=material.node_tree.links
surface=nodes.get('Principled BSDF')
def texture(channel):
    node=nodes.new('ShaderNodeTexImage')
    node.image=bpy.data.images.load(str(src/f'rocks-01-{channel}.webp'))
    node.image.pack()
    if channel!='albedo':
        node.image.colorspace_settings.name='Non-Color'
    return node.outputs['Color']
links.new(texture('albedo'),surface.inputs['Base Color'])
normal=nodes.new('ShaderNodeNormalMap')
links.new(texture('normal'),normal.inputs['Color'])
links.new(normal.outputs['Normal'],surface.inputs['Normal'])
arm=nodes.new('ShaderNodeSeparateColor')
links.new(texture('arm'),arm.inputs[0])
links.new(arm.outputs['Green'],surface.inputs['Roughness'])

def model(letter,level,goal):
    raw=gzip.decompress((src/f'rocks-01-{letter}-near.geo.gz').read_bytes())
    magic,n,k,width,extent=struct.unpack_from('<4sIIIf',raw)
    assert magic==b'MSO1' and width==2
    rows=list(struct.iter_unpack('<hhhbbbHH',raw[20:20+n*13]))
    verts=[(x*extent/32767,-z*extent/32767,y*extent/32767) for x,y,z,*_ in rows]
    faces=list(struct.iter_unpack('<HHH',raw[20+n*13:]))
    name=f'Rocks 01 / {letter} / {level}'
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    uv=mesh.uv_layers.new(name='UVMap')
    for loop in mesh.loops:
        u,v=rows[loop.vertex_index][-2:]
        uv.data[loop.index].uv=(u/65535,1-v/65535)
    # Weld the original duplicated island borders geometrically while
    # retaining loop UVs. Re-split them on export to preserve texture seams.
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00002)
    bm.to_mesh(mesh)
    bm.free()
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location=(1.32*('abcd'.index(letter)),level*1.27,0)
    mesh.materials.append(material)
    for face in mesh.polygons:
        face.use_smooth=True
    reduction=obj.modifiers.new('Projected gravel size','DECIMATE')
    reduction.ratio=goal/len(faces)
    reduction.use_collapse_triangulate=True
    bpy.context.view_layer.update()
    evaluated=obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    result=evaluated.to_mesh()
    result.calc_loop_triangles()
    uv=result.uv_layers.active.data
    vertices={}
    indices=[]
    floor=min(v.co.z for v in result.vertices)
    for face in result.loop_triangles:
        for loop in face.loops:
            v=result.vertices[result.loops[loop].vertex_index]
            x,z,y=v.co
            nx,nz,ny=v.normal
            u,w=uv[loop].uv
            row=struct.pack('<hhhbbbHH',round(x*32767),round((y-floor)*32767),round(-z*32767),
                round(127*nx),round(127*ny),round(-127*nz),round(u*65535),round((1-w)*65535))
            indices.append(vertices.setdefault(row,len(vertices)))
    evaluated.to_mesh_clear()
    print(name,len(vertices),len(indices)//3)
    data=struct.pack('<4sIIIf',b'MSO1',len(vertices),len(indices),2,1.)
    return data+b''.join(vertices)+struct.pack('<%dH'%len(indices),*indices)
for tier,target in enumerate((412,118)):
    packed=[model(letter,tier,target) for letter in 'abcd']
    packet=b''.join(struct.pack('<I',len(data))+data for data in packed)
    name='scree-low.bin.gz' if tier else 'scree.bin.gz'
    (out/name).write_bytes(gzip.compress(packet,compresslevel=9,mtime=0))
editable.parent.mkdir(exist_ok=True,parents=True)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(editable),compress=True)
