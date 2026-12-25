"""Build continuous cliff sections over the surveyed Fruita inner valley in Blender."""
import gzip
import math
from pathlib import Path
import struct
import sys

# Keep embedded Python caches outside the signed application bundle.
sys.dont_write_bytecode = True
import bpy
import numpy as np

support, blend, folder = map(Path, sys.argv[sys.argv.index('--') + 1:])
data = np.load(support)
x0, z0 = data['origin']
ground, clearance, relief = (data[k] for k in ('ground', 'clearance', 'relief'))

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
bpy.context.preferences.filepaths.save_version=0
cliffs = bpy.data.collections.new('Bedded rock / editable reconstructed surfaces')
measurements = bpy.data.collections.new('Survey control / 3DEP and class-2 EPT')
scene.collection.children.link(cliffs)
scene.collection.children.link(measurements)

# Each row describes a position along the vertical profile and signed
# extension along the outward normal, in local height fractions.
zones = (
    ('East lobe / massive lower bed', ((34,161),(41,170),(51,178),(59,188),(65,197),(68,207),(71,216),(74,228),(80,242)),
     (-.68,.66), 6.5, .67, ((0,-.05),(.13,.16),(.24,.23),(.31,.07),(.40,.17),(.48,.38),(.54,.37),(.62,.10),(.77,.07),(.91,-.22),(1,-1.05))),
    ('Opposite spur / split cap and shale recess', ((51,146),(61,151),(71,155),(82,161),(94,168),(111,172),(124,175),(145,187)),
     (.19,-1), 6.8, .67, ((0,-.07),(.12,.14),(.26,.19),(.38,.10),(.46,.025),(.57,.27),(.62,.41),(.69,.37),(.77,.17),(.92,-.18),(1,-.92))),
    ('Return nose / thin undercut beds', ((33,158),(35,156),(41,156),(47,155),(54,154),(60,153)),
     (-.20,-1), 4.8, .66, ((0,-.09),(.14,.22),(.21,.29),(.27,.12),(.39,.09),(.48,.22),(.55,.32),(.62,.31),(.76,.04),(.91,-.19),(1,-1.09))),
    ('Receding headland / interrupted talus contact', ((296,326),(312,317),(330,301),(344,287),(365,275),(382,270),(406,279),(432,285)),
     (-1,-.54), 15.7, 1.32, ((0,-.08),(.13,.21),(.22,.18),(.29,.07),(.43,.11),(.49,.23),(.56,.44),(.62,.41),(.70,.22),(.89,-.21),(1,-.88)))
)


def tex(field, x, z):
    u = np.clip(np.asarray(x)-x0,0,field.shape[1]-1.001)
    v = np.clip(np.asarray(z)-z0,0,field.shape[0]-1.001)
    i,j = u.astype(int),v.astype(int)
    a,b = u-i,v-j
    return (field[j,i]*(1-a)+field[j,i+1]*a)*(1-b)+(field[j+1,i]*(1-a)+field[j+1,i+1]*a)*b


def smooth(a, b, x):
    t = np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)


def object_mesh(name, vertices, faces, collection):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(list(vertices),[],faces)
    mesh.update()
    ob=bpy.data.objects.new(name,mesh)
    collection.objects.link(ob)
    return ob


def seat_lower_beds(columns, coordinates, normal, rows, span, face_height, seam):
    """Carry the existing cap through a broken, ground-supported lower bed."""
    cap_row = np.searchsorted(rows, .78)
    projection = np.sum((columns[..., (0, 2)]-coordinates) * normal, axis=2)
    front_limit = np.full(len(coordinates), 6.5)
    for d in np.arange(.25, 6.75, .25):
        point = coordinates+normal*d
        safe = tex(clearance,point[:,0],point[:,1]) >= 18.65
        front_limit = np.where(safe,front_limit,np.minimum(front_limit,d-.25))
    contact = smooth(.16,.77,span)
    # Slip and collapse broaden the toe by different amounts along the beds.
    # Each lower station supports the one above, with a chipped reveal at joints.
    slip = .36+.17*np.cos(coordinates[:,0]*.154+coordinates[:,1]*.183)
    for j in range(cap_row-1,-1,-1):
        v = rows[j]
        fall = (rows[j+1]-v)*face_height*slip
        floor = projection[j+1]+fall
        added = np.maximum(0.,np.minimum(front_limit,floor)-projection[j])*contact
        before = tex(ground,columns[j,:,0],columns[j,:,2])
        columns[j,:,0] += added*normal[:,0]
        columns[j,:,2] += added*normal[:,1]
        after = tex(ground,columns[j,:,0],columns[j,:,2])
        seat = 1-smooth(.04,.47,v)
        columns[j,:,1] += (after-before)*seat
        projection[j] += added
    if seam is not None:
        # Close the near spur's thin overlap with a banked contact that shares
        # the same upper vertices. Its foot runs into the existing colluvium.
        shoulder = np.searchsorted(rows,.65)
        anchor = columns[shoulder].copy()
        solid_height = np.maximum(0.,anchor[:,1]-tex(ground,anchor[:,0],anchor[:,2]))
        width = np.maximum(0.,np.minimum(front_limit-projection[shoulder],1.93+.42*slip))
        spread = seam*contact*smooth(.24,1.24,solid_height)
        for j in range(shoulder):
            f = rows[j]/rows[shoulder]
            splay = width*(1-f)**1.18
            x = anchor[:,0]+normal[:,0]*splay
            z = anchor[:,2]+normal[:,1]*splay
            dy = solid_height*f**.81-.79*(1-smooth(0,.32,f))
            # Preserve occasional hard ribs where the floor receives small
            # fragments on the downhill side of a joint.
            dy += .18*np.sin(coordinates[:,0]*.83+coordinates[:,1]*.27)*math.sin(math.pi*f)
            fill = np.stack((x,tex(ground,x,z)+dy,z),axis=1)
            columns[j] += (fill-columns[j])*spread[:,None]
    columns[0,:,1] = tex(ground,columns[0,:,0],columns[0,:,2])-.78


def split_face(columns, normal, rows, span, distance, seed):
    # Cut fractures through the supported shelf. The displaced columns
    # still meet the same foot and the original surface of the cap.
    rng = np.random.default_rng(seed)
    stops = np.cumsum(rng.uniform(1.4, 6.1, 165))-12.
    strength = rng.uniform(.19, .87, len(stops))
    offset = rng.uniform(-.18, .21, len(stops))
    for row, v in zip(columns, rows):
        x, y, z = row.T
        joint = distance+.32*np.sin(distance*.33+v*3.9)+.67*v
        slot = np.searchsorted(stops, joint)
        side = np.clip((joint-stops[slot-1])/(stops[slot]-stops[slot-1]),0.,1.)
        gap = np.minimum(stops[slot]-joint, joint-stops[slot-1])
        dip = y+.168*x+.114*z+.13*np.sin(distance*.77)
        weak = np.abs(np.sin(dip*1.69+.46*np.cos(dip*.19)))
        bevel = .11*np.tanh(5.*np.sin(dip*1.32))-.12*np.exp(-weak*5.)
        seam = strength[slot]*(1.-smooth(.01,.47,gap))
        face = bevel+.19*(side-.5)+offset[slot]-seam+.05*rng.uniform(-1,1,len(x))
        mask = span*smooth(.10,.31,v)*(1.-smooth(.71,.845,v))
        mask *= smooth(18.15,19.,tex(clearance,x,z))
        mask *= smooth(.12,.74,y-tex(ground,x,z))
        row[:,0] += normal[:,0]*mask*face
        row[:,2] += normal[:,1]*mask*face


def weathered_toe(site, columns, normal, rows):
    """Broken ferruginous blocks settle below each exposed joint."""
    rng = np.random.default_rng(852016+7829*site)
    fans = (
        ((.24,.033,9),(.53,.029,7),(.77,.041,7)),
        ((.127,.027,13),(.219,.030,10),(.432,.052,10)),
    )[site]
    foot = columns[np.searchsorted(rows,.15)]
    vertices, faces = [], []
    for center, spread, count in fans:
        for block in range(count):
            i = min(len(foot)-1,max(0,round((center+rng.normal(0,spread))*(len(foot)-1))))
            out = normal[i]
            tangent = np.array((out[1],-out[0]))
            position = foot[i,[0,2]]+out*rng.uniform(.075,1.95)+tangent*rng.uniform(-.41,.41)
            radius = rng.uniform(.55,1.02) if block<2 else rng.uniform(.16,.52)
            if tex(clearance,*position)<18.35+radius:
                continue
            number = int(rng.integers(5,8))
            theta = rng.uniform(-math.pi,math.pi)
            angle = theta+np.arange(number)*math.tau/number+rng.uniform(-.23,.23,number)
            span = radius*rng.uniform(.62,1.0,number)
            reach = np.stack((span*np.cos(angle),span*rng.uniform(.63,.88)*np.sin(angle)),axis=1)
            height = radius*rng.uniform(.36,.61)
            pivot = len(vertices)
            for layer, shrink in ((0,1.),(1,rng.uniform(.61,.83))):
                for arm in reach:
                    x,z = position+arm*shrink+out*height*layer*.15
                    y = tex(ground,x,z)+height*(-.27 if layer==0 else rng.uniform(.69,1.14))
                    vertices.append((x,-z,y))
            centre = len(vertices)
            y = tex(ground,*position)
            vertices.extend(((position[0],-position[1],y+height*rng.uniform(.90,1.19)),
                             (position[0],-position[1],y-.29*height)))
            for j in range(number):
                k=(j+1)%number
                faces.append((pivot+j,pivot+number+j,pivot+number+k,pivot+k))
                faces.append((centre,pivot+number+k,pivot+number+j))
                faces.append((centre+1,pivot+j,pivot+k))
    return vertices,faces


def section(site, definition):
    name,points,hint,rel,spacing,levels=definition
    ctl=np.array(points,dtype=float)
    ds=np.linalg.norm(np.diff(ctl,axis=0),axis=1)
    course=np.r_[0,np.cumsum(ds)]
    u=np.linspace(0,course[-1],int(course[-1]/spacing)+1)
    coord=np.stack((np.interp(u,course,ctl[:,0]),np.interp(u,course,ctl[:,1])),axis=-1)
    for _ in range(5):
        coord[1:-1]=.73*coord[1:-1]+.135*(coord[:-2]+coord[2:])
    dr=np.gradient(coord,axis=0)
    n=np.stack((-dr[:,1],dr[:,0]),axis=-1)
    n/=np.linalg.norm(n,axis=1)[:,None]
    wind=1 if np.mean(n @ np.asarray(hint))>0 else -1
    n*=wind
    x,z=coord.T
    base=tex(ground,x,z)
    span=smooth(0,8,u)*smooth(0,11,u[-1]-u)*smooth(17.7,24.5,tex(clearance,x,z))
    # Beds disappear under rubbly gullies, then emerge where the rock headland
    # carries the load. Set each contact by eye against the measured profile.
    heads=(
        ((.26,.121,1.12),(.52,.095,.91),(.78,.119,1.20)),
        ((.17,.094,.94),(.41,.112,1.18),(.72,.144,1.09),(.92,.043,.70)),
        ((.28,.173,1.12),(.70,.145,.89)),
        ((.20,.126,.86),(.46,.089,1.19),(.72,.142,1.14),(.95,.053,.75))
    )[site]
    t=u/u[-1]
    support_mass=np.maximum.reduce([h*np.exp(-np.square((t-c)/w)) for c,w,h in heads])
    span*=smooth(.15,.78,support_mass)
    # The lip varies between stout buttresses and locally narrow ledges.
    rng=np.random.default_rng(713419+site*2947)
    gaps=np.r_[0,np.cumsum(rng.uniform(4.1,17.9,100))]
    fault=np.arange(100)*.618033
    dip=base+.168*x+.114*z
    layer=np.round(np.median(dip))
    phase=np.sin(u*.138+site*.94)+.56*np.sin(u*.313+site*.78)
    face_height=rel*(.76+.19*np.sin(u*.061+site*.63)+.16*np.sin(u*.113+site*2.31))
    face_height=np.maximum(face_height,3.4)
    rows=np.interp(np.linspace(0,len(levels)-1,29),np.arange(len(levels)),np.asarray(levels)[:,0])
    columns=[]
    for v in rows:
        joint_phase=u+1.93*v*np.sin(u*.024+site)+.77*np.sin(v*13+u*.2)
        ix=np.clip(np.searchsorted(gaps,joint_phase),1,len(gaps)-1)
        interval=gaps[ix]-gaps[ix-1]
        d=np.minimum(np.abs(joint_phase-gaps[ix]),np.abs(joint_phase-gaps[ix-1]))
        joint=(1-smooth(.06,.99+.63*(fault[ix]%1),d))*(.62+.38*np.cos(v*8.6+ix*3.2))
        rib=np.sin(math.pi*np.clip((joint_phase-gaps[ix-1])/interval,0,1))*.82
        epi=tex(relief,x-.31*v*face_height*n[:,0],z-.31*v*face_height*n[:,1])
        warp=v+math.sin(math.pi*v)*(.074*np.sin(u*.073+site)+.045*np.cos(u*.231)+.033*joint)
        lips=np.interp(warp,np.asarray(levels)[:,0],np.asarray(levels)[:,1])
        toe=.46*smooth(.02,.30,v)*(1-smooth(.55,.91,v))
        # The massive lower unit keeps the cliff above it attached to the
        # ravine. Its rounded front can project farther than the harder cap.
        lip=np.where(lips>0,.43*lips+toe*support_mass,lips)
        continuity=.58+.34*smooth(-.6,.72,phase)+.22*np.sin(u*.055+site)
        swell=span*(lip*face_height*(1+.19*phase)*continuity+((.60*rib-.82*joint)*(0.52+1.09*v)+.50*epi)*
                    smooth(.025,.17,v)*(1-smooth(.76,1,v)))
        X=x+swell*n[:,0]
        Z=z+swell*n[:,1]
        # Pull the exposed return back beneath the rock if a bend enters its footprint.
        safe=smooth(17.5,21.3,tex(clearance,X,Z))
        X=x+(X-x)*safe
        Z=z+(Z-z)*safe
        base_ground=tex(ground,X,Z)
        contact=.37 if site<3 else .36
        bed=base+face_height*(v-contact)
        target=layer-.168*X-.114*Z+face_height*(v-contact)
        bed=bed+(target-bed)*.28*smooth(.09,.24,v)*(1-smooth(.80,1,v))
        bed+=span*(.27*epi+.37*np.sin(u*.21+v*8.14+site)*math.sin(v*math.pi))
        buried=(1-smooth(0,.125,v))*1.10+smooth(.78,1,v)
        join=.64*(1-smooth(.14,.57,span))
        Y=base_ground+(bed-base_ground)*span*(1-buried*.96)-.76*buried-join
        if v==rows[0] or v==rows[-1]:
            Y=base_ground-.78
        columns.append(np.stack((X,Y,Z),axis=1))
    columns=np.asarray(columns)
    if site in (0,1):
        seam=smooth(.015,.097,t)*(1-smooth(.246,.366,t)) if site==1 else None
        seat_lower_beds(columns,coord,n,rows,span,face_height,seam)
        split_face(columns,n,rows,span,u,741+54*site)
    verts=columns.reshape((-1,3))[:,(0,2,1)]
    verts[:,1] *= -1
    width=len(u);faces=[]
    for j in range(len(rows)-1):
        for i in range(width-1):
            k=i+j*width
            quad=(k,k+1,k+width+1,k+width)
            faces.append(quad if wind>0 else quad[::-1])
    cliff_face_count=len(faces)
    cliff_vertex_count=len(verts)
    if site in (0,1):
        fragments, fragment_faces=weathered_toe(site,columns,n,rows)
        if fragments:
            verts=np.concatenate((verts,np.asarray(fragments)))
            faces.extend(tuple(k+cliff_vertex_count for k in f) for f in fragment_faces)
    ob=object_mesh(name,verts,faces,cliffs)
    ob['construction']='3DEP ground support, local EPT offsets, hand-shaped beds and fractures'
    if site in (0,1):
        ob['lower_bed']='Rock mass seated through graded skirting; original cap retained'
        if len(verts)>cliff_vertex_count:
            chips=ob.vertex_groups.new(name='Loose sandstone at the lower bed')
            chips.add(list(range(cliff_vertex_count,len(verts))),1.0,'REPLACE')
    ob['world_frame']='Blender (x,-z,y) = game (x,y,z), metres'
    for f in ob.data.polygons:
        f.use_smooth=f.index<cliff_face_count
    slab=bpy.data.materials.new('Weathered sandstone · '+name)
    slab.diffuse_color=((.43,.24,.153,1),(.52,.305,.20,1),(.37,.21,.13,1),(.46,.275,.183,1))[site]
    ob.data.materials.append(slab)
    return ob


def surface_convexity(mesh,p,triangles):
    normals=np.zeros_like(p)
    mesh.vertices.foreach_get('normal',normals.ravel())
    delta=np.zeros_like(p)
    support=np.zeros(len(p),dtype=np.float32)
    for i in range(3):
        a,b=triangles[:,i],triangles[:,(i+1)%3]
        arm=p[a]-p[b]
        length=np.linalg.norm(arm,axis=1)
        np.add.at(delta,a,arm)
        np.add.at(delta,b,-arm)
        np.add.at(support,a,length)
        np.add.at(support,b,length)
    curve=np.sum(delta*normals,axis=1)/np.maximum(.001,support)
    return np.rint(191+62*np.clip(curve*4.2,-.82,.84)).astype(np.uint8)


def encode(objects, dest, low):
    deps=bpy.context.evaluated_depsgraph_get()
    packet=bytearray(struct.pack('<4sH',b'UPL2',len(objects)))
    for ob in objects:
        if low:
            dec=ob.modifiers.new('Browser low-quality mesh','DECIMATE')
            dec.ratio=.38
            bpy.context.view_layer.update()
        eval_ob=ob.evaluated_get(deps)
        mesh=eval_ob.to_mesh()
        mesh.calc_loop_triangles()
        p=np.zeros((len(mesh.vertices),3),np.float32)
        mesh.vertices.foreach_get('co',p.ravel())
        xyz=np.stack((p[:,0],p[:,2],-p[:,1]),axis=-1)
        base=tex(ground,xyz[:,0],xyz[:,2])
        v=np.column_stack((xyz[:,0]-200,xyz[:,1],xyz[:,2]-200,base))
        ix=np.array([tri.vertices[:] for tri in mesh.loop_triangles],dtype='<u2')
        assert len(p)<65536 and np.max(np.abs(v))*100<32767
        packet.extend(struct.pack('<II',len(p),len(ix)))
        packet.extend(np.rint(v*100).astype('<i2').tobytes())
        packet.extend(surface_convexity(mesh,p,ix).tobytes())
        packet.extend(ix.tobytes())
        print(ob.name, 'low' if low else 'high', len(p), len(ix))
        eval_ob.to_mesh_clear()
        if low:
            ob.modifiers.remove(dec)
    dest.write_bytes(gzip.compress(packet,compresslevel=7,mtime=0))


built=[section(i,zone) for i,zone in enumerate(zones)]
cloud=data['points']
pts=object_mesh('EPT bare earth specimens / NAVD88 minus 1646m',zip(cloud[:,0],-cloud[:,1],cloud[:,2]-1646),[],measurements)
pts.hide_set(True)
xx,zz=np.meshgrid(x0+np.arange(ground.shape[1])[::4],z0+np.arange(ground.shape[0])[::4])
g=ground[::4,::4]
w=xx.shape[1]
quads=[(i+j*w,i+j*w+1,i+(j+1)*w+1,i+(j+1)*w) for j in range(xx.shape[0]-1) for i in range(w-1)]
frame=object_mesh('Survey-derived driving field / aligned support',zip(xx.ravel(),-zz.ravel(),g.ravel()),quads,measurements)
frame.display_type='WIRE'
frame.hide_set(True)
for ob in [pts,frame]:
    ob.hide_render=True
for ob in built:
    ob.select_set(True)
bpy.context.view_layer.objects.active=built[0]
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.clip_end=1500
        from mathutils import Quaternion
        view=area.spaces.active.region_3d
        view.view_rotation=Quaternion((.7603,.4247,.2810,.4057)).normalized()
        view.view_location=(107,-226,49)
        view.view_distance=136
folder.mkdir(parents=True,exist_ok=True)
blend.parent.mkdir(parents=True,exist_ok=True)
encode(built,folder/'upper-ledges.bin.gz',False)
encode(built,folder/'upper-ledges-low.bin.gz',True)
bpy.ops.wm.save_as_mainfile(filepath=str(blend))
