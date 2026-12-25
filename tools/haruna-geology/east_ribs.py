"""Fit articulated CC0 volcanic rock faces to the Haruna east-basin survey."""
import gzip
from math import cos,floor,hypot,sin
import struct

import bpy

from strata import SOURCE


def mesh_source():
    raw=gzip.decompress((SOURCE/'alpine-outcrops'/'mountainside-far.geo.gz').read_bytes())
    magic,count,indices,index_bytes,extent=struct.unpack_from('<4sIIIf',raw)
    assert magic==b'MSO1'
    layout='<3h3b2H'
    values=[struct.unpack_from(layout,raw,20+13*i) for i in range(count)]
    xyz=[(x*extent/32767,-z*extent/32767,y*extent/32767) for x,y,z,*_ in values]
    face_indices=struct.unpack_from(f'<{indices}{"H" if index_bytes==2 else "I"}',raw,20+13*count)
    faces=[face_indices[i:i+3] for i in range(0,indices,3)]
    mesh=bpy.data.meshes.new('Mountainside CC0 / photo projection')
    mesh.from_pydata(xyz,[],faces)
    mesh.update()
    uv=mesh.uv_layers.new(name='Source UV')
    for loop in mesh.loops:
        u,v=values[loop.vertex_index][-2:]
        uv.data[loop.index].uv=(u/65535,1-v/65535)
    obj=bpy.data.objects.new(mesh.name,mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def template(obj,low):
    if low:
        simplify=obj.modifiers.new('Distant rock silhouette','DECIMATE')
        simplify.ratio=.34
    scene=bpy.context.evaluated_depsgraph_get()
    evaluated=obj.evaluated_get(scene)
    mesh=evaluated.to_mesh()
    p=[(v.co.x,v.co.z,-v.co.y) for v in mesh.vertices]
    mesh.calc_loop_triangles()
    faces=[tuple(mesh.loops[i].vertex_index for i in tri.loops) for tri in mesh.loop_triangles]
    uv=[tuple(mesh.uv_layers.active.data[i].uv) for tri in mesh.loop_triangles for i in tri.loops]
    evaluated.to_mesh_clear()
    return p,faces,uv


def face_material():
    result=bpy.data.materials.new('Andesite / CC0 Mountainside photo')
    result.use_nodes=True
    nodes=result.node_tree.nodes
    links=result.node_tree.links
    principled=nodes.get('Principled BSDF')
    principled.inputs['Roughness'].default_value=.93
    for kind in ('albedo','normal'):
        texture=nodes.new('ShaderNodeTexImage')
        texture.image=bpy.data.images.load(str(SOURCE/'alpine-outcrops'/f'mountainside-{kind}.webp'),check_existing=True)
        texture.image.pack()
        if kind=='normal':
            texture.image.colorspace_settings.name='Non-Color'
            normal=nodes.new('ShaderNodeNormalMap')
            normal.inputs['Strength'].default_value=.66
            links.new(texture.outputs['Color'],normal.inputs['Color'])
            links.new(normal.outputs['Normal'],principled.inputs['Normal'])
        else:
            links.new(texture.outputs['Color'],principled.inputs['Base Color'])
    return result


def cliff_geometry(data,patch,height,road_gap,formation,material,collection):
    cx,cz,w,h,angle,relief=patch
    ix=height(cx+2,cz)-height(cx-2,cz)
    iz=height(cx,cz+2)-height(cx,cz-2)
    grade=max(.02,hypot(ix,iz))
    gx,gz=ix/grade,iz/grade
    if grade<.25:
        return None
    # Right-handed frame. The positive depth of the original scan faces
    # downhill. Rotate in the tangent plane, not on a horizontal map. This
    # keeps the photographic UVs at a consistent scale on upright banks.
    cs,sn=cos(angle),sin(angle)
    tangent_x,tangent_z=-gz,gx
    slope=min(2.85,grade*.25)
    horizontal=1/hypot(slope,1.)
    vertical=slope*horizontal
    origin_y=height(cx,cz)

    def smooth(q):
        t=min(1.,max(0.,q))
        return t*t*(3.-2.*t)

    src,faces,uv=data
    positions=[]
    for u,raw_v,depth in src:
        v=raw_v-.498
        edge=smooth((.475-max(abs(u+.021*sin(v*17+formation)),abs(v)*.98))/.18)
        width=w*u
        climb=h*v
        along=cs*width-sn*climb
        upslope=sn*width+cs*climb
        px=cx+tangent_x*along+gx*horizontal*upslope
        pz=cz+tangent_z*along+gz*horizontal*upslope
        contact=smooth((road_gap(px,pz)-17.9)/4.5)
        strike=.28*u+v
        joint=.036*sin(12.*strike+formation*.68)+.019*cos(13.8*u-6.1*v)
        project=(depth+joint-.010)*relief*edge*contact
        x,z=px-gx*project*vertical,pz-gz*project*vertical
        contact=min(contact,smooth((road_gap(x,z)-17.9)/4.5))
        ready=edge*contact
        # Blend the measured surface and the local tangent so the centre
        # retains the photographed fracture rather than every DEM facet.
        plane=origin_y+vertical*upslope
        local=height(px,pz)
        substrate=height(x,z)
        expose=local+max(-1.2,min(1.2,plane-local))*.43+project*horizontal
        lift=min(relief*.39,expose-substrate)*ready-.88*(1.-ready)
        positions.append((x-cx,cz-z,substrate+lift-origin_y))
    mesh=bpy.data.meshes.new(f'East lava flow {formation+1:02d}')
    mesh.from_pydata(positions,[],faces)
    mesh.update()
    layer=mesh.uv_layers.new(name='Source photograph UV')
    for poly in mesh.polygons:
        poly.use_smooth=True
    for i,point in enumerate(uv):
        layer.data[i].uv=point
    mesh.materials.append(material)
    obj=bpy.data.objects.new(mesh.name,mesh)
    obj.location=(cx,-cz,origin_y)
    collection.objects.link(obj)
    return obj


def encode_tile(obj,height):
    lookup,verts,indices={},{},[]
    mesh=obj.data
    cx,cz=obj.location.x,-obj.location.y
    mesh.calc_loop_triangles()
    for triangle in mesh.loop_triangles:
        for loop in triangle.loops:
            vertex=mesh.vertices[mesh.loops[loop].vertex_index].co
            x,z=cx+vertex.x,cz-vertex.y
            dy=vertex.z+obj.location.z-height(x,z)
            normal=mesh.corner_normals[loop].vector
            u,v=mesh.uv_layers.active.data[loop].uv
            key=(round(vertex.x*300),round(dy*300),round(-vertex.y*300),round(normal.x*127),
                 round(normal.z*127),round(-normal.y*127),round(u*65535),round((1-v)*65535))
            if key not in lookup:
                index=len(lookup)
                lookup[key]=index
                verts[index]=struct.pack('<3h3b x2H',*key)
            indices.append(lookup[key])
    assert len(verts)<65536
    content=(struct.pack('<4sII',b'CLDG',len(verts),len(indices))+b''.join(verts.values())
             +struct.pack(f'<{len(indices)}H',*indices))
    return struct.pack('<3fI',cx,cz,10.,len(content))+content


def bake_east_ribs(grid,height,output,*,stem='east-ribs',label='East lava cuts'):
    src=mesh_source()
    material=face_material()
    x0,z0,step,nx=(grid[k] for k in ('left','front','step','nx'))

    def gap(x,z):
        i,j=floor((x-x0)/step+.5),floor((z-z0)/step+.5)
        return abs(grid['samples'][i+j*nx][2])

    for low in (False,True):
        detail='low' if low else 'high'
        group=bpy.data.collections.new(f'{label} / {detail}')
        bpy.context.scene.collection.children.link(group)
        data=template(src,low)
        tiles=[]
        for i,patch in enumerate(grid['eastRibs']):
            face=cliff_geometry(data,patch,height,gap,i,material,group)
            if face:
                tiles.append(encode_tile(face,height))
        payload=struct.pack('<4sI',b'HGST',len(tiles))+b''.join(tiles)
        (output/f'{stem}-{detail}.bin.gz').write_bytes(gzip.compress(payload,compresslevel=9,mtime=0))
        group.hide_viewport=group.hide_render=low
    bpy.data.objects.remove(src,do_unlink=True)
