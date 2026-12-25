"""Sculpt the Haruna shared watershed and export its coarse terrain controls."""
from math import ceil,cos,exp,sin
from pathlib import Path
import gzip
import json
import struct
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0,str(Path(__file__).resolve().parent))
from strata import SOURCE, OUTPUT, survey_at, terrain_coords


def saturate(t):
    return min(1.,max(0.,t))


def smooth(a,b,value):
    t=saturate((value-a)/(b-a))
    return t*t*(3-2*t)


def bell(distance,radius):
    return exp(-(distance/radius)**2)


def scan_depth():
    """Use the existing CC0 Mountainside scan for real cooling-joint relief."""
    data=gzip.decompress((SOURCE/'alpine-outcrops'/'mountainside-far.geo.gz').read_bytes())
    magic,points,nindices,iwidth,extent=struct.unpack_from('<4sIIIf',data)
    assert magic==b'MSO1' and iwidth in (2,4)
    positions=[Vector(v*extent/32767 for v in struct.unpack_from('<3h',data,20+13*i)) for i in range(points)]
    index=struct.unpack_from(f'<{nindices}{"H" if iwidth==2 else "I"}',data,20+13*points)
    faces=[index[i:i+3] for i in range(0,nindices,3)]
    tree=BVHTree.FromPolygons(positions,faces,all_triangles=True)
    direction=Vector((0,0,-1))
    y0,y1=min(v.y for v in positions),max(v.y for v in positions)

    def hit(u,v):
        origin=Vector(((u-.5)*.76,y0+(y1-y0)*(.13+.73*v),2))
        point,*_=tree.ray_cast(origin,direction,4)
        return point.z if point is not None else 0.

    def relief(u,v):
        centre=hit(u,v)
        average=sum(hit(saturate(u+du),saturate(v+dv))
            for du,dv in [(-.082,0),(.082,0),(0,-.09),(0,.09)])*.25
        return centre-average

    return relief


def wet_channel(site,x,z):
    water=0.
    for mark,width,depth,dip in site['channels']:
        across=x-mark-dip*(z-29)-1.3*sin(.206*(z-26)+mark*.041)
        water=max(water,bell(across,width)*depth)
    return water


def crest_height(site,scan,x,z):
    """The return leg rises through talus, two broken beds and the soft rim."""
    road=46.8-.031*(x+66)
    toe=21.25-.031*(x+67)+1.12*sin(.051*x+.7)
    run=max(0.,z-toe)
    channel=wet_channel(site,x,z)/6.9
    vertical=.22*run+.028*run*run
    nose=.57+.43*sin(.109*x-.20*z+.93*cos(.074*x))
    rockrun=x+.36*(z-27)+2.4*sin(.062*x+z*.19)
    # Where a vent's older lava reaches the surface it briefly becomes a
    # steep brow. The joints eat into the run and drop it into a soil pocket.
    dip=1.6*sin(x*.072+.6)+.4*cos(x*.16)
    first=bell(run-7.8-dip,3.15)*(1.6+3.3*nose)
    second=bell(run-15.4+dip*.8,5.1)*(1.5+2.4*cos(rockrun*.048+.4)**2)
    a=.5+.41*sin(.051*x+run*.057)
    b=.5+.41*cos(.038*x-run*.077+1.3)
    incised=(.78*scan(a,saturate(.18+.03*run))+.31*scan(b,saturate(.81-.029*run)))*8.0
    lip=(first+second+incised)*(1.-.78*channel)*smooth(.9,5.1,run)
    sediment=.7*bell(run-4.0,3.25)*(1+.84*nose)
    scour=channel*smooth(2.3,8.7,run)*(4.5+1.12*nose)
    return road+vertical+lip+sediment-scour


def material():
    mat=bpy.data.materials.new('Welded andesite and forest duff / supplied rock-face CC0')
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    links=mat.node_tree.links
    tex=nodes.new('ShaderNodeTexImage')
    tex.image=bpy.data.images.load(str(SOURCE/'regions/bedrock-albedo.webp'),check_existing=True)
    tex.image.pack()
    tex.projection='BOX'
    tex.projection_blend=.27
    coords=nodes.new('ShaderNodeTexCoord')
    links.new(coords.outputs['Generated'],tex.inputs['Vector'])
    pbr=nodes.get('Principled BSDF')
    links.new(tex.outputs['Color'],pbr.inputs['Base Color'])
    pbr.inputs['Roughness'].default_value=.95
    return mat


def ground_mesh(name,site,mesh_height,mat=None,step=1.25):
    cols=ceil((site['right']-site['left'])/step)
    rows=ceil((site['back']-site['front'])/step)
    verts,faces=[],[]
    for j in range(rows+1):
        z=site['front']+(site['back']-site['front'])*j/rows
        for i in range(cols+1):
            x=site['left']+(site['right']-site['left'])*i/cols
            verts.append(terrain_coords(x,z,mesh_height(x,z)))
    for j in range(rows):
        for i in range(cols):
            a=i+(cols+1)*j
            b=a+cols+1
            faces.extend([(a,b,a+1),(a+1,b,b+1)])
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    for face in mesh.polygons:
        face.use_smooth=True
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.scene.collection.objects.link(obj)
    if mat:
        mesh.materials.append(mat)
    return obj


def export_bedrock(surface):
    # Native mesh spacing is 6 m in high and 12 m in low. Export the Blender
    # terrain in metres on a finer control lattice; the engine interpolates
    # it before creating either quality tier.
    left,front,step_x,step_z,nx,nz=-148,17,4,2,61,17
    cells=[]
    for iz in range(nz):
        cells.append('  '+','.join(str(round(surface(left+ix*step_x,front+iz*step_z)*20)) for ix in range(nx))+',')
    text=(
      '// Haruna watershed controls baked by tools/haruna-geology/watershed.py.\n'
      '// Heights in 5 cm units, with X increasing first.\n'
      f'export const watershedGrid={{left:{left},front:{front},stepX:{step_x},stepZ:{step_z},nx:{nx},nz:{nz}}};\n'
      'export const watershedHeights=new Int16Array([\n'+'\n'.join(cells)+'\n]);\n'
    )
    (OUTPUT/'watershed-field.mjs').write_text(text)


def main():
    survey_file,source_file=sys.argv[sys.argv.index('--')+1:]
    site=json.loads(Path(survey_file).read_text())['watershed']
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    scan=scan_depth()
    shelf=lambda x,z:crest_height(site,scan,x,z)
    ground_mesh('Editable weathered lava watershed / cut target',site,shelf,material())
    base=dict(site,right=site['right']-.001,back=site['back']-.001)
    original=ground_mesh('Reference triangles / sampled game terrain',base,lambda x,z:survey_at(site,x,z)[0])
    original.hide_set(True)
    original.hide_render=True
    export_bedrock(shelf)
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(source_file).resolve()))


if __name__=='__main__':
    main()
