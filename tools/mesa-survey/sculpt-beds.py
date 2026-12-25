"""Build exposed, undercut sandstone ledges on the southern return in Blender.

First run node tools/mesa-survey/trace-beds.mjs /tmp/contacts.json
Blender -b --factory-startup --python-exit-code 1 --python tools/mesa-survey/sculpt-beds.py -- /tmp/contacts.json /tmp/Fruita-south.blend
"""
import sys,struct,gzip,json,math,random
from pathlib import Path
# Keep embedded Python caches outside the signed application bundle.
sys.dont_write_bytecode = True
import bpy,bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

root=Path(__file__).resolve().parents[2]/'assets/terrain'
paths,project=sys.argv[sys.argv.index('--')+1:]
# Meter-scale frontal displacement from the existing CC0 cliff scans.
def scan(name):
    data=gzip.decompress((root/'mesa-outcrops'/(name+'-near.geo.gz')).read_bytes())
    magic,n,ni,size,extent=struct.unpack_from('<4sIIIf',data)
    assert magic==b'MSO1'
    pos=np.ndarray((n,3),'<i2',buffer=data,offset=20,strides=(13,2)).astype(float)*(extent/32767.)
    faces=np.frombuffer(data,dtype='<u'+str(size),count=ni,offset=20+13*n).reshape(-1,3)
    tree=BVHTree.FromPolygons(pos.tolist(),faces.tolist(),all_triangles=True)
    def cast(x,y):
        p=tree.ray_cast((x,y,1),(0,0,-1),2)[0]
        return p.z if p else None
    def relief(u,v):
        sample=cast(u,v)
        if sample is None:return 0.
        near=[cast(u+du,v+dv) for du,dv in ((.044,0),(-.044,0),(0,-.048),(0,.048))]
        mean=sum(n if n is not None else sample for n in near)*.25
        return math.tanh((sample-mean)*19.)
    return relief

bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.name='Fruita | southern escarpments'
scene.unit_settings.system='METRIC'
scene['Survey']='USGS 3DEP UT_StatewideSouth_2020_A20 · Fruita. Authored terrain cut and interpretive bed contacts.'
scene['Surface']='CC0 Namaqualand Cliff 01 and 02 · Poly Haven. See mesa-outcrops/CREDITS.md'
samples=[scan('cliff-01'),scan('cliff-02')]
ground=np.fromfile(paths+'.floor',dtype='<f4').reshape(475,608)
def floor_at(x,z):
    u=max(0,min(x+211,606.999))
    v=max(0,min(z+484,473.999))
    i,j=int(u),int(v)
    a,b=u-i,v-j
    return float((ground[j,i]*(1-a)+ground[j,i+1]*a)*(1-b)+(ground[j+1,i]*(1-a)+ground[j+1,i+1]*a)*b)
rng=random.Random(42091)
def step(a,b,x):
    x=min(1,max(0,(x-a)/(b-a)))
    return x*x*(3-2*x)
cliffs=[]
# Below the ledge, the apron intersects the toe. Recess the softer bed
# behind the exposed upper lip. Both root rings run into the parent hill.
section=[(-.14,-.79),(.27,-.59),(.33,-.38),(.295,-.24),(.357,-.06),(.292,.15),(.155,.24),(-.52,.28)]
strata={}
for record in json.loads(Path(paths).read_text()):
    line=record['points']
    h,level=record['thick'],record['level']
    # Restrict the selected bed to areas exposed in the south gorge. Avoid
    # constructing a second full landscape or extruding all contour lines.
    x,_,z,*_=line[len(line)//2]
    if z>-75 and (x<100 or x>364): continue
    if -202<z<-75 and x<0: continue
    if len(line)<13 or (len(line)<20 and rng.random()<.42):continue
    if rng.random()<.17: continue
    if level not in strata:
        coll=bpy.data.collections.new(f'Contact {level:+.1f} m')
        scene.collection.children.link(coll)
        strata[level]=coll
    # A common winding for generated quads and the packed WebGL strips.
    mid=len(line)//2
    dx=line[mid+1][0]-line[mid-1][0]
    dz=line[mid+1][2]-line[mid-1][2]
    if dx*line[mid][4]-dz*line[mid][3]<0:line.reverse()
    verts=[]
    length=0
    phase=rng.uniform(1,20)
    previous=None
    fracture=rng.uniform(1.5,6.)
    stamp=rng.choice(samples)
    shift=rng.random()-.5
    for j,(x,y,z,a,b,g) in enumerate(line):
        if previous:length+=math.hypot(x-previous[0],z-previous[1])
        previous=x,z
        taper=step(0,3.8,min(j,len(line)-j-1))
        if length>fracture+1.35:
            fracture+=rng.uniform(3.7,11.9)
            shift=rng.random()-.5
        joint=1-step(.05,rng.uniform(.65,1.31),abs(length-fracture))
        loss=(.48*math.sin(.21*length+phase)+.21*math.sin(.77*length-2.3*phase))
        # Strong blocks persist down to a buried foot. The thickness
        # dies off at joint breaks and changes on the scale of individual
        # ribs, preventing a contour held out at a constant distance.
        block=.55*math.cos(length*.31+phase)+.23*math.cos(length*.69+1.7*phase)
        width=min(9.,h*(1.64+.72*block+.59*loss))*taper
        recess=step(-.48,.13,block+.44*loss)
        # Vary projection by the thickness, fracture and fall of the bed.
        toe=(.53+.43*recess-.34*joint+.15*loss)*width
        strike=.16*math.sin(.43*length+phase)+.14*shift
        u=.39*math.sin(phase+.138*length)
        for band,(edge,height) in enumerate(section):
            relief=stamp(u,.156+height*.263) if band not in (0,7) else 0.
            scale=1./max(.72,g)**.71
            dist=(edge*toe*scale if edge>=0 else edge*width/max(.5,g))+.13*relief*width
            dist+=max(0,-height-.26)*.51*width*scale
            dist-=.23*joint*width+.28*(1-recess)
            dist-=.46*(1-taper)+(.90 if band in (0,7) else 0)
            elev=y+(height+.067*relief+.078*loss-.093*joint+.022*strike)*width+.083*strike
            px,pz=x+dist*a-strike*b,z+dist*b+strike*a
            support=floor_at(px,pz)
            if band in (0,7) or taper==0:
                elev=min(elev,support-1.02)
            elif elev>support:
                # Roots of a projecting bed should not hang in open air
                # where the contour happens to cross a side ravine.
                limit=(.25,.39,.62,.75,1.3,1.53,1.2,.4)[band]*min(2.4,.58+.28*width)
                elev=support+limit*math.tanh((elev-support)/limit)
            verts.append((px,elev,pz))
    v=np.array(verts)
    faces=[]
    for i in range(len(line)-1):
        for j in range(7):
            k=i*8+j
            faces.append((k,k+8,k+9,k+1))
    mesh=bpy.data.meshes.new('Fractured bed')
    mesh.from_pydata([(x,-z,y) for x,y,z in verts],[],faces)
    mesh.update()
    obj=bpy.data.objects.new(f'Sandstone {len(cliffs):03d}',mesh)
    strata[level].objects.link(obj)
    # Fair just the backing of each lip. Recesses, fractured ends and
    # cantilever angles are preserved, along with the two buried margins.
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.smooth_vert(bm,verts=[p for p in bm.verts if p.index%8 in (1,2,5,6)],
                         factor=.21,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    for f in bm.faces:f.smooth=True
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    points=np.array([v.co[:] for v in mesh.vertices],dtype=np.float64)
    packed=np.column_stack((points[:,0],points[:,2],-points[:,1]))
    cliffs.append(packed)
# The narrow excavation reveals the sides of thin, detached courses.
# Build them through the slope in both directions. Capture relief in the
# specimen plane, bury the full perimeter and never expose an open scan.
terrace=bpy.data.collections.new('Excavated sandstone | contact sheets')
scene.collection.children.link(terrace)
for block, lens in enumerate(json.loads(Path(paths+'.lenses').read_text())):
    rows, relief, width = lens['rows'], lens['relief'], lens['width']
    stamp = samples[block%2]
    phase = rng.uniform(0., 6.28)
    gaps = np.cumsum([rng.uniform(1.5, 6.3) for _ in range(30)])
    pedestal = [rng.uniform(.41, 1.27) for _ in range(len(gaps)+1)]
    # The underside meets the grade below the toe, and the lip stands
    # above a shallower weathered layer. Follow local rise along the strike.
    shape = [-1.34,.18,.30,.91,1.,.72,.19,-1.51]
    vertices, faces = [], []
    for i, section in enumerate(rows):
        u = i/(len(rows)-1)
        span = step(0, min(.22,1.92/width), min(u,1.-u))
        for j, (x, floor, z, d) in enumerate(section):
            t = j/7.
            p = u*width+.27*t+.26*math.sin(phase+u*5.2-.3*t)
            margin = min(abs(g-p) for g in gaps)
            joint = 1-step(.03,.41,margin)
            ledge = pedestal[np.searchsorted(gaps,p)]
            sample = stamp(.83*(u-.5),.043+t*(.25 if block%2 else .48))
            high = relief*(ledge*(shape[j]+.39*sample)-.76*joint+.12*math.sin(p*3.1+t*2.9))
            cover = span*step(15.7,18.1,d)
            y = floor-1.09+(1.09+high)*cover
            if j in (0, 7) or i in (0,len(rows)-1):
                y = floor-1.24
            vertices.append((x,-z,y))
            if i and j:
                k = i*8+j
                faces.append((k-9,k-1,k,k-8))
    mesh = bpy.data.meshes.new('Registered escarpment')
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    obj=bpy.data.objects.new(f'Bench {block:02d}',mesh)
    terrace.objects.link(obj)
    # Blend narrow scan noise across shared edges. Roots and joints stay put.
    bm=bmesh.new()
    bm.from_mesh(mesh)
    core=[v for v in bm.verts if v.index%8 in (1,2,3,4,5,6) and 0 < v.index//8 < len(rows)-1]
    bmesh.ops.smooth_vert(bm,verts=core,factor=.27,use_axis_x=False,use_axis_y=False,use_axis_z=True)
    for f in bm.faces:f.smooth=True
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    points=np.array([v.co[:] for v in mesh.vertices],dtype=np.float64)
    cliffs.append(np.column_stack((points[:,0],points[:,2],-points[:,1])))

# Reconstruct strip connectivity at load. Centimetre positions relative
# to each exposure keep the transport footprint well below a second DEM.
payload=bytearray(struct.pack('<4sI',b'BED1',len(cliffs)))
for strip in cliffs:
    origin=np.floor(strip[0])
    xyz=np.rint((strip-origin)*100)
    assert np.abs(xyz).max()<32767
    payload.extend(struct.pack('<Hhhh',len(strip)//8,*origin.astype(int)))
    payload.extend(xyz.astype('<i2').tobytes())
asset=root/'mesa-survey/southern-beds.bin.gz'
asset.write_bytes(gzip.compress(payload,compresslevel=9,mtime=0))
bpy.context.preferences.filepaths.save_version=0
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type!='VIEW_3D':continue
        v=area.spaces.active
        v.shading.show_cavity=True
        v.overlay.show_overlays=False
        v.region_3d.view_location=(32,268,36)
        v.region_3d.view_distance=253
        v.region_3d.view_rotation=Vector((-4.,5.,-2.)).to_track_quat('-Z','Y')
bpy.ops.wm.save_as_mainfile(filepath=project,compress=True)
print('Ledged sections',len(cliffs),'triangles',sum(len(v)//8-1 for v in cliffs)*14,'bytes',asset.stat().st_size)
