"""Blender background conversion of the Poly Haven pine meshes for Alder Mill.

Blender -b -t 4 --python tools/bake-alder-pines.py -- SOURCE [--editable DIR]
SOURCE contains the vendor files named by tools and the Pine Forest credits.
"""

import argparse
from collections import defaultdict
import gc
import gzip
import hashlib
import json
import math
from pathlib import Path
import struct
import sys
import tempfile

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "assets/terrain/woodland-v98"
# Each form traces real branches of one exported specimen. The age bands
# use different skeletons with different points of crown competition.
FORMS = (
    ("pine_sapling_small", "a", "seedling"),
    ("pine_sapling_medium", "a", "young-pine"),
    ("pine_sapling_medium", "c", "shelter-pine"),
    ("pine_tree_01", "a", "mature-pine"),
)
TIERS = ((.048, 118, 620), (.072, 64, 270), (.097, 42, 160))
BROADLEAF = ("red-alder", "alder-regrowth")


def unit(vector):
    return vector / max(1e-9, np.linalg.norm(vector))


def find_models(source, model, variants):
    folder = source / model
    if model == "pine_sapling_small":
        bpy.ops.wm.read_factory_settings(use_empty=True)
        original=folder/(model+"_1k.gltf")
        geometry=json.loads(original.read_text())
        # The game uses the existing locally authored needle atlas. Keep
        # Blender material groups without downloading unused texture images.
        geometry["materials"]=[{"name":m["name"]} for m in geometry["materials"]]
        for key in ("images","textures","samplers","extensionsUsed"):
            geometry.pop(key,None)
        with tempfile.NamedTemporaryFile(mode="w",dir=folder,suffix=".gltf") as asset:
            json.dump(geometry,asset)
            asset.flush()
            bpy.ops.import_scene.gltf(filepath=asset.name)
    else:
        paths = sorted(folder.glob("*.blend"))
        if not paths:
            raise FileNotFoundError(folder)
        name = next((n for n in paths if n.name.endswith(".parallel.blend")), paths[0])
        bpy.ops.wm.open_mainfile(filepath=str(name), load_ui=False)
    out = []
    for variant, name in variants:
        base = f"{model}_{variant}"
        choices = [base + "_LOD2", base + "_LOD1", base, model + "_LOD2", model]
        obj = next((bpy.data.objects.get(k) for k in choices if k in bpy.data.objects), None)
        if obj is None:
            raise ValueError(f"Missing specimen {base}: {[o.name for o in bpy.data.objects if o.type == 'MESH'][:24]}")
        out.append((obj, name))
    return out


def source_tree(obj):
    mesh = obj.data
    points = np.empty((len(mesh.vertices), 3), dtype=np.float32)
    mesh.vertices.foreach_get("co", points.ravel())
    points /= float(points[:, 2].max())
    # A buried trunk collar avoids an exposed bottom on sloped ground.
    points[:, 2] -= .044 * np.square((1 - points[:, 2] / .048).clip(0, 1))
    mats = [m.name.lower() if m else "" for m in mesh.materials]
    leaves, bark = [], []
    for polygon in mesh.polygons:
        row = tuple(polygon.vertices)
        if "twig" in mats[polygon.material_index] or "needle" in mats[polygon.material_index]:
            leaves.append(row)
        else:
            bark.append((row, tuple(polygon.loop_indices)))
    return mesh, points, leaves, bark


def connected_polygons(vertices, polygons):
    parent = list(range(vertices))

    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for first, *others in polygons:
        base = root(first)
        for i in others:
            parent[root(i)] = base
    components = defaultdict(list)
    for i,row in enumerate(polygons):
        components[root(row[0])].append(i)
    return components.values()


def group_sprays(points, polygons):
    components = connected_polygons(len(points),polygons)
    estimates = []
    for rows in components:
        cluster = set(v for i in rows for v in polygons[i])
        # The vendor mesh has small individual needles between its larger
        # twig meshes. The latter supply the shape and orientation here.
        if len(cluster) < 23:
            continue
        cloud = points[sorted(cluster)]
        center = cloud.mean(axis=0)
        size = float(np.linalg.norm(np.ptp(cloud, axis=0)))
        if size < .021 or size > .57:
            continue
        estimates.append((size, center, cloud))
    if len(estimates) < 36:
        raise ValueError(f"Only {len(estimates)} load-bearing twig clusters")
    return estimates


def group_bark(points, faces):
    groups = connected_polygons(len(points),[row for row,_ in faces])
    ranked = []
    for indices in groups:
        cluster = points[sorted(set(v for i in indices for v in faces[i][0]))]
        d = np.sort(np.ptp(cluster,axis=0))
        score = d[2]*(d[1]+d[0]*.5)
        ranked.append((score, [faces[i] for i in indices]))
    return [group for _,group in sorted(ranked,key=lambda row:row[0],reverse=True)]


def choose_sprays(estimates, pitch, maximum):
    cells = {}
    # Give the outer branchlets a seat in each occupied cell. A single
    # global importance cut would leave only the largest lower boughs.
    for size, center, cloud in estimates:
        key = tuple(np.floor(center / pitch).astype(np.int32))
        edge = 1 + .56 * np.linalg.norm(center[:2]) + .48 * center[2]
        rank = size * edge
        if key not in cells or cells[key][0] < rank:
            cells[key] = rank, center, cloud
    cells = list(cells.values())
    selected = []
    # The last cells protect the crown apex where all branches are small.
    for stripe in range(10):
        band = sorted((c for c in cells if min(9, int(c[1][2]*10)) == stripe),
                      reverse=True, key=lambda c: c[0])
        selected.extend(band[:int(maximum/10+.5)])
    return selected


def needles(estimates, wood, source, tier):
    pitch, maximum, _ = TIERS[tier]
    points, normals, uv, faces = [], [], [], []

    def fan(center, axis, across, normal, start, end, span, depth, tile, profiles):
        for length, scale, lean, lift in profiles:
            offset = len(points)
            side = unit(across+normal*lean)
            up = unit(np.cross(axis, side))
            for j, (marker, width) in enumerate(((0.,.28),(.45,1.03),(1.,.25))):
                for i in (-1,0,1):
                    point = center+axis*(start+(end-start)*marker*length)
                    point += side*i*span*width*scale + up*depth*(lift-.46*abs(i)+.21*marker)
                    points.append(point)
                    normals.append(unit(up+.19*side*i+.25*axis*marker))
                    uv.append(((tile+.035+.93*(i+1)*.5)*.5,.015+.968*marker))
                if j:
                    a = offset+(j-1)*3
                    faces.extend(((a,a+4,a+3),(a,a+1,a+4),(a+1,a+5,a+4),(a+1,a+2,a+5)))

    # Connect the sparse tips with sprays along the source's branching axes.
    # Preserve the open lower bole and the real slopes of the upper branches.
    feeders=[]
    for group in wood:
        cloud=source[sorted(set(v for row,_ in group for v in row))]
        radial=np.linalg.norm(cloud[:,:2],axis=1)
        start=cloud[np.argmin(radial)]
        end=cloud[np.argmax(radial)]
        along=end-start
        length=float(np.linalg.norm(along))
        if length<.051 or abs(along[2])>length*.64 or end[2]<.17:
            continue
        feeders.append((start,end,length))
    for k,(start,end,length) in enumerate(feeders[:(43,32,23)[tier]]):
        axis=unit(end-start)
        across=unit(np.cross(np.array([0.,0.,1.]),axis))
        lean=np.sin(k*1.63)*.39
        across=unit(across+np.array([0.,0.,lean]))
        normal=unit(np.cross(axis,across))
        fork=[(1.,1.,0.,0.)]
        if tier<2 or k%2==0:
            fork.append((.82,.79,(-1)**k*.82,.44))
        side=.29+(.09+.03*tier)*np.sin(k*17.19)**2
        fan(start,axis,across,normal,length*.27,length*1.09,
            length*side,length*.22,k%2,fork)
        if tier==0 and k%2==1:
            # Alternate oblique lateral shoots from the woody axis.
            lateral=unit(axis+across*.82)
            diagonal=unit(np.cross(normal,lateral))
            fan(start+axis*length*.57,lateral,diagonal,normal,0.,length*.57,
                length*.23,length*.108,1-k%2,[(1.,1.,0.,.32)])

    for k, (_, center, cloud) in enumerate(choose_sprays(estimates, pitch, maximum)):
        bounds = cloud - center
        _, vectors = np.linalg.eigh(bounds.T @ bounds)
        axis = vectors[:, -1]
        radial = np.array([center[0], center[1], max(.014, center[2]-.85)*.67])
        if np.dot(radial, axis) < 0:
            axis = -axis
        across = vectors[:, 1]
        normal = unit(np.cross(axis, across))
        if normal[2] < 0:
            across, normal = -across, -normal
        wind = (bounds @ axis)
        start, end = np.quantile(wind, (.012, .989))
        margin = (end-start)*(.14 if tier==0 else .18)
        start -= margin
        end += margin
        depth = max(.0038, np.quantile(np.abs(bounds @ normal), .91))
        span = max(.018, np.quantile(np.abs(bounds @ across), .94))*(1.39+.12*tier)
        tile = k % 2
        profiles = [(1.,1.,0.,0.)]
        if tier==0 and k%3==0:
            profiles.append((.78,.84,.86*(-1)**k,.63))
        fan(center,axis,across,normal,start,end,span,depth,tile,profiles)
    return arrays(points, normals, uv, faces)


def bark_mesh(original, points, faces, budget):
    used = sorted(set(v for row, _ in faces for v in row))
    lookup = {old: new for new, old in enumerate(used)}
    mesh = bpy.data.meshes.new("Source bark and branches")
    mesh.from_pydata(points[used], [], [[lookup[v] for v in row] for row, _ in faces])
    mesh.update()
    uv = mesh.uv_layers.new()
    original_uv = original.uv_layers.active
    for polygon, (vertices, loops) in zip(mesh.polygons, faces):
        polygon.use_smooth = True
        for dst, src, vertex in zip(polygon.loop_indices, loops, vertices):
            if original_uv:
                uv.data[dst].uv = original_uv.data[src].uv
            else:
                x, y, z = points[vertex]
                uv.data[dst].uv = (.5 + np.arctan2(y, x)/np.pi*.49,
                                   .06+.74*z+.43*min(.45,np.hypot(x,y)))
    obj = bpy.data.objects.new("Bark reduction", mesh)
    bpy.context.scene.collection.objects.link(obj)
    mesh.calc_loop_triangles()
    if len(mesh.loop_triangles) > budget:
        decimate = obj.modifiers.new("Collapse shaded branch surfaces", 'DECIMATE')
        decimate.ratio = budget / len(mesh.loop_triangles)
    depsgraph = bpy.context.evaluated_depsgraph_get()
    reduced = obj.evaluated_get(depsgraph).to_mesh()
    reduced.calc_loop_triangles()
    uv = reduced.uv_layers.active.data
    out, normals, uvs, triangles, keys = [], [], [], [], {}
    for tri in reduced.loop_triangles:
        corners = []
        for loop in tri.loops:
            j = reduced.loops[loop].vertex_index
            p = tuple(reduced.vertices[j].co)
            n = tuple(reduced.vertices[j].normal)
            u = tuple(uv[loop].uv)
            key = (j, *u)
            if key not in keys:
                keys[key] = len(out)
                out.append(p)
                normals.append(n)
                uvs.append(u)
            corners.append(keys[key])
        triangles.append(tuple(corners))
    obj.evaluated_get(depsgraph).to_mesh_clear()
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(mesh)
    return arrays(out, normals, uvs, triangles)


def arrays(points, normals, uv, triangles):
    # Blender Z-up to Three.js Y-up. The sign change preserves winding.
    basis = np.array([[1,0,0],[0,0,-1],[0,1,0]], dtype=np.float32)
    return (np.asarray(points,dtype=np.float32) @ basis,
            np.asarray(normals,dtype=np.float32) @ basis,
            np.asarray(uv,dtype=np.float32), np.asarray(triangles,dtype=np.uint16))


def alder(young, tier):
    # Thin, ascending forked branches and a loose, oval crown. The younger
    # trees regenerate as two asymmetric leaders above a common root crown.
    rng=np.random.default_rng(17181+int(young)*376)
    bark, foliage=([[],[],[],[]] for _ in range(2))
    def vertex(part,p,n,u,v):
        part[0].append(p);part[1].append(n);part[2].append((u,v))
    def tube(points,radii,offset=0.):
        count=(8,6,5)[tier]
        start=len(bark[0])
        for j,(center,r) in enumerate(zip(points,radii)):
            axis=unit(points[min(j+1,len(points)-1)]-points[max(0,j-1)])
            radial=unit(np.cross(axis,np.array([.2,.97,.01])))
            other=unit(np.cross(axis,radial))
            for i in range(count+1):
                a=i/count*2*np.pi
                n=radial*np.cos(a)+other*np.sin(a)
                vertex(bark,center+n*r,n,i/count,np.clip(center[2]*.93+offset+.043,0,1))
                if i and j:
                    v=start+j*(count+1)+i
                    bark[3].extend(((v-count-2,v-count-1,v),(v-count-2,v,v-1)))

    def spray(base, axis, lift, length, width, tile, roll):
        axis=unit(axis);side=unit(np.cross(lift,axis));up=unit(np.cross(axis,side))
        root=len(foliage[0])
        for j,(v,spread) in enumerate(((0.,.55),(.48,1.12),(1.,.70))):
            tilt=roll+.60*(v-.46)
            edge=side*math.cos(tilt)+up*math.sin(tilt)
            cross=up*math.cos(tilt)-side*math.sin(tilt)
            mid=base+axis*length*v+up*length*(.57*v-.83*v*v)
            for i in (-1,0,1):
                p=mid+edge*width*i*spread-cross*width*.51*abs(i)
                vertex(foliage,p,unit(cross+edge*.43*i),(tile+.025+.95*(i+1)/2)*.25,.025+.95*v)
            if j:
                a=root+(j-1)*3
                foliage[3].extend(((a,a+1,a+4),(a,a+4,a+3),(a+1,a+2,a+5),(a+1,a+5,a+4)))

    def trunk(y,lean):
        return np.array([lean*y**1.64,.043*np.sin(y*3.2)*y,y])
    leaders=[(0.,.092 if young else -.075,1.)]
    if young:
        leaders.append((.17,-.228,.84))
    for stem,(start,lean,top) in enumerate(leaders):
        rings=np.linspace(start,top,9 if tier==0 else 6)
        if stem==0:
            rings=np.r_[-.058,rings]
        heights=np.maximum(rings,0)
        points=[trunk(y,lean) for y in heights]
        points[0][2]=rings[0]
        radii=[(.036 if young else .035)*(1.-.97*y)**.91*(1.-.36*stem) for y in heights]
        radii[0]*=1.32
        tube(points,radii)
        # Generate the same branch hierarchy at every LOD. The medium and
        # far silhouettes keep the outer spray from each branch.
        for k,y in enumerate(np.linspace(.30 if young else .34,.96,15)):
            if y>top-.023:
                break
            a=k*2.399963+rng.uniform(-.19,.22)+stem*1.8
            length=(.27 if young else .34)*(np.sin((y-.24)/.84*np.pi)**.77+.11)
            length*=rng.uniform(.74,1.18)*(1.-.30*stem)
            reach=np.array([np.cos(a),np.sin(a),.49+rng.uniform(-.32,.36)])
            origin=trunk(y,lean)
            # Light gaps favour curved ascending limbs, with subordinate
            # forks carried below the outer crown instead of a radial fan.
            drift=.36*math.sin(3.41*k+1.67*stem)
            bend=origin+reach*length*.43
            end=bend+(reach+np.array([drift*np.sin(a),-drift*np.cos(a),.12]))*length*.57
            tube([origin,bend,end],[.011*(1.-y*.38),.005,.0018],.12)
            for j in range(5):
                angle=a+(-1)**j*(.34+.19*j)+rng.uniform(-.17,.18)
                inclination=.44+.54*math.sin(2.23*j+1.75*k)+.17*y
                axis=np.array([np.cos(angle),np.sin(angle),inclination])
                v=.11+.155*j+.18*rng.random()
                base=bend+(end-bend)*v
                l=length*rng.uniform(.29,.67)
                w=l*rng.uniform(.30,.50)
                if j<tier or (tier==2 and j==4 and k%2==1):
                    continue
                tip=base
                roll=.87*math.sin(3.92*k+.81*j)
                spray(tip,axis,np.array([0.,0.,1.]),l*1.13,w*.97,(k+j)%4,roll)
                if tier==0:
                    opposite=np.array([np.cos(angle-.98),np.sin(angle-.98),.45-inclination*.68])
                    spray(tip,opposite,np.array([0.,0.,1.]),l*.90,w*.88,(k+j+2)%4,-roll-.32)
    return arrays(*bark),arrays(*foliage)


def anchor_shoots(pair, tier, broadleaf):
    """Keep the photographed growth points connected after bark decimation.

    Each textured shoot is a curved 3x3 lattice, even in the distant mesh.
    Graft the base onto a retained branch and put the unsupported buds back
    on fine woody pedicels. Keep the slender original silhouette of sampled
    pines. The two alder crowns spread on alternate axes around their stem.
    """
    (wood, normals, bark, faces),(leaves, leaf_n, atlas, sprays) = pair
    # Use the same precise inputs as a rebake from the previously shipped
    # CLDG packs. This operation intentionally starts after simplification.
    wood=np.rint(wood*3000)/3000.
    leaves=np.rint(leaves*3000)/3000.
    if len(leaves)%9 or len(sprays)*9!=len(leaves)*8:
        raise ValueError("Expected registered 3x3 shoots")
    foliage = leaves.copy().reshape(-1,9,3)
    points, shade, tex, index = [list(a) for a in (wood,normals,bark,faces)]
    order = np.argsort(-foliage[:,4,1],kind='stable')
    for number in order:
        frond=foliage[number]
        butt=frond[1].copy()
        delta=wood-butt
        # Favour support just inside or below the branchlet over an
        # unrelated neighbouring twig above it.
        penalty=np.maximum(0,delta[:,1])*.66
        base=wood[np.argmin((delta*delta).sum(axis=1)+penalty*penalty)]
        gap=float(np.linalg.norm(butt-base))
        outer=frond[7]-butt
        line=frond[[1,4,7]].copy()
        # The template only covered the outer part of the photo. Carry a
        # second growth flush along each surviving twig to the attachment.
        span=float(np.linalg.norm(outer))
        if not broadleaf and gap>.009:
            migration=(base-butt)*min(.84,.74*span/gap)
            line[0]+=migration
            line[1]+=migration*.43
        line[2]+=outer*(.44 if broadleaf else .15)
        extent=(1.69 if broadleaf else 1.52)+.07*tier
        for row in range(3):
            center=frond[3*row+1].copy()
            for side in (-1,0,1):
                k=3*row+1+side
                offset=frond[k]-center
                frond[k]=line[row]+offset*extent
                frond[k,1]+=span*(.21*row*(1-row*.5)
                                    +side*.23*math.sin(2.39*number+.37*row)
                                    -.11*abs(side))
        if broadleaf or gap<.012:
            continue
        # The branch tapers inside the textured midrib. Low tier retains
        # two faces of each fine support instead of dropping whole branches.
        reach=frond[4]-base
        radial=unit(np.cross(reach,np.array([.18,.44,.96])))
        normal=unit(np.cross(radial,reach))
        radius=max(.00076,min(.0037,.012*gap+.007*span))
        first=len(points)
        for j in range(3):
            a=2*np.pi*j/3
            d=math.cos(a)*radial+math.sin(a)*normal
            points.append(base+radius*d)
            shade.append(d)
            tex.append((j/3,.17))
        points.append(frond[4].copy())
        shade.append(radial)
        tex.append((.5,.82))
        for j in range(3 if tier==0 else 2):
            index.append((first+j,first+(j+1)%3,first+3))
    stem=(np.asarray(points,np.float32),np.asarray(shade,np.float32),
          np.asarray(tex,np.float32),np.asarray(index,np.uint16))
    points=foliage.reshape(-1,3)
    a,b,c=points[sprays].transpose(1,0,2)
    normal=np.cross(b-a,c-a)
    adjusted=np.zeros_like(leaf_n)
    for corners in sprays.T:
        np.add.at(adjusted,corners,normal)
    adjusted/=np.maximum(np.linalg.norm(adjusted,axis=1,keepdims=True),1e-10)
    return stem,(points,adjusted,atlas,sprays)


def shelter_crown(pair, tier):
    """Rebuild the three live upper forks of Pine Sapling Medium, specimen C.

    Coordinates trace the retained branch cross-sections in the packed
    Y-up frame, in units of tree height. A common branching line keeps the
    attachment stable when switching tiers. The lower growth, trunk foot
    and neighbouring species keep the original conversion.
    """
    from mathutils import Vector
    from mathutils.geometry import closest_point_on_tri

    (wood, normal, grain, bark), (leaf, shade, uv, tips) = pair
    wood = np.rint(wood*3000.)/3000.
    keep = np.ones(len(bark),dtype=bool)
    for group in connected_polygons(len(wood),bark):
        indices = np.asarray(group)
        level = wood[bark[indices],1]
        if level.min()>.74 and level.max()>.78:
            keep[indices] = False
    used, mapped = np.unique(bark[keep],return_inverse=True)
    p, n, tex = (list(data[used]) for data in (wood,normal,grain))
    faces = list(map(tuple,mapped.reshape(-1,3)))
    points, normals, atlas, sprays = map(list,(leaf.copy(),shade.copy(),uv.copy(),tips.copy()))

    # Split the actual stem triangle at the fork. The root is a shared
    # index, not a tip positioned close to a separate bark mesh.
    trunk = next(c for c in connected_polygons(len(p),faces)
                 if min(p[j][1] for i in c for j in faces[i])<-.03)
    def graft(anchor):
        v=Vector(anchor)
        def distance(i):
            a,b,c=(Vector(p[j]) for j in faces[i])
            return (closest_point_on_tri(v,a,b,c)-v).length
        k=min(trunk,key=distance)
        if distance(k)>.009:
            raise ValueError('Specimen C stem is missing at the registered branch fork')
        a,b,c=faces[k]
        r=len(p)
        p.append(np.asarray(anchor))
        n.append(unit(n[a]+n[b]+n[c]))
        tex.append((.5,anchor[1]))
        faces[k]=(a,b,r)
        trunk.extend((len(faces),len(faces)+1))
        faces.extend(((b,c,r),(c,a,r)))
        return r

    # The uppermost collar continues directly from the old leader.
    crown = max((j for i in trunk for j in faces[i]),key=lambda j:p[j][1])
    p[crown]=np.array([.029,.805,-.006])
    left = graft((.022,.718,-.003))
    right = graft((.027,.769,-.007))
    paths = [
        (left,[(-.005,.751,0),(-.022,.782,-.023),(-.052,.822,-.058),
               (-.061,.840,-.077),(-.064,.877,-.090)]),
        (right,[(.036,.791,-.020),(.047,.832,-.067),(.057,.872,-.112),
                (.062,.901,-.130),(.062,.915,-.135)]),
        (crown,[(.029,.821,.012),(.032,.841,.024),(.029,.856,.033),
                (.026,.875,.039),(.030,.939,.081)])]
    sides=(5,4,3)[tier]
    joints=[]
    for arm,(root,path) in enumerate(paths):
        axis=np.asarray([p[root],*path])
        prev=None
        for j,at in enumerate(axis):
            a=unit(axis[min(j+1,len(path))]-axis[max(j-1,0)])
            u=unit(np.cross(a,[.51,.09,.83]))
            v=unit(np.cross(a,u))
            radius=(.0046 if arm!=2 else .0033)*(1-.79*j/len(path))
            center=at+.0012*a if j==0 else at
            ring=[]
            for i in range(sides):
                angle=math.tau*i/sides
                radial=u*math.cos(angle)+v*math.sin(angle)
                ring.append(len(p));p.append(center+radial*radius)
                n.append(radial);tex.append((i/sides,.18+.70*j/len(path)))
            for i in range(sides):
                k=(i+1)%sides
                if prev is None:
                    faces.append((root,ring[k],ring[i]))
                else:
                    faces.extend(((prev[i],prev[k],ring[k]),(prev[i],ring[k],ring[i])))
            if j:
                joints.append((arm,j,at,a,u,v,ring))
            prev=ring

    # Plant the existing photographed apex shoots on the tapered wood.
    # Keep the observed terminal position and move just the basal row.
    support=np.array([p[k] for *_,ring in joints for k in ring])
    for i in range(0,len(points),9):
        if points[i+4][1]<.8:
            continue
        foot=points[i+1]
        target=support[np.argmin(np.linalg.norm(support-foot,axis=1))]
        if np.linalg.norm(foot-target)>.033:
            raise ValueError('Upper shoot outside registered fork')
        delta=target-foot
        for k in range(3):
            points[i+k]=points[i+k]+delta
            points[i+3+k]=points[i+3+k]+.27*delta

    # A short flush along each repaired limb. Each curved, banked spray
    # starts at the actual bark ring. Reduce the secondary shoots first.
    for h,(arm,j,at,a,u,v,ring) in enumerate(joints):
        if tier==2 and j%2==0:
            continue
        for side in (1,-1) if tier==0 else (1,):
            theta=arm*1.7+j*2.4+side*1.9
            axis_weight=1.34 if j==5 else .73
            ray=unit(a*axis_weight+u*math.sin(theta)+v*math.cos(theta)+np.array([0.,.29,0.]))
            lateral=unit(np.cross(ray,[0.,1.,0.]))
            up=unit(np.cross(lateral,ray))
            base=p[ring[(h+side)%sides]]
            length=(.094-.006*j)*(1.+.12*tier)
            if j==5 and side==1:
                # A woody midrib reaches under the terminal needles even
                # when the edge of their photographed shoot is subpixel.
                bud=len(p)
                p.append(at+a*length*.73)
                n.append(a)
                tex.append((.5,.99))
                for k in range(sides):
                    faces.append((ring[k],ring[(k+1)%sides],bud))
            start=len(points)
            for f in (0.,.56,1.):
                for k in (-1,0,1):
                    span=length*k*(.41+.15*math.sin(math.pi*f))
                    pt=base+ray*(f*length)+lateral*span+up*(.09*length*f-.51*abs(span)+.32*span*side)
                    points.append(pt);normals.append(unit(up+.32*k*lateral))
                    atlas.append((((h+int(side<0))%2+.026+.474*(k+1))*.5,.014+.969*f))
            for row in (0,3):
                i=start+row
                sprays.extend(((i,i+1,i+4),(i,i+4,i+3),(i+1,i+2,i+5),(i+1,i+5,i+4)))
    def mesh(parts):
        return tuple(np.asarray(data,dtype=np.uint16 if i==3 else np.float32) for i,data in enumerate(parts))
    return mesh((p,n,tex,faces)),mesh((points,normals,atlas,sprays))


def mature_boughs(pair,tier):
    """Rejoin the outer sprays of Pine Tree 01 to its decimated scaffold."""
    body,(positions,normals,uv,faces)=pair
    p,n,t,f=map(list,(positions,normals,uv,faces))
    wood=body[0]
    # Use the actual retained bark nearest the bole as each origin. Branch
    # azimuth follows the large outlying sprays before adding lateral forks.
    radial=np.linalg.norm(wood[:,[0,2]],axis=1)
    for i in range((37,25,19)[tier]):
        y=.34+.54*((i*13)%37)/36.
        root=wood[np.argmin(radial*.77+np.abs(wood[:,1]-y))]
        a=2.399963*i+.62
        reach=.174*(1.-.71*max(0.,(y-.55)/.36))*(.81+.24*math.cos(1.76*i))
        heading=unit(np.array([math.cos(a),.16+.37*math.sin(i*5.73),math.sin(a)]))
        side=unit(np.array([-math.sin(a),.68*math.cos(i*4.13),math.cos(a)]))
        up=unit(np.cross(side,heading))
        first=len(p)
        for j in range(2):
            for k in (-1,0,1):
                lift=.067*(1-j)-.17*abs(k)
                v=root+reach*(heading*j+side*k*.49+up*lift)
                p.append(v)
                n.append(unit(up+k*.43*side))
                t.append(((i%2+.021+.479*(k+1))*.5,.027+.956*j))
        a=first
        f.extend(((a,a+3,a+4),(a,a+4,a+1),(a+1,a+4,a+5),(a+1,a+5,a+2)))
    return body,(np.asarray(p,np.float32),np.asarray(n,np.float32),
                 np.asarray(t,np.float32),np.asarray(f,np.uint16))


def coastal(model):
    p, n, uv, faces = model
    if len(p) >= 65535 or not len(faces) or np.max(np.abs(p))>10:
        raise ValueError("Unexpected Alder geometry")
    layout = np.dtype([("p","<i2",3),("n","i1",3),("pad","u1"),("uv","<u2",2)])
    data = np.zeros(len(p), dtype=layout)
    data["p"] = np.rint(p*3000).astype(np.int16)
    data["n"] = np.rint(n.clip(-1,1)*127).astype(np.int8)
    data["uv"] = np.rint(uv.clip(0,1)*65535).astype(np.uint16)
    return struct.pack("<4sII",b"CLDG",len(p),faces.size)+data.tobytes()+faces.astype("<u2").tobytes()


def write_pack(path, built, tiers):
    blobs = [coastal(g) for lods in built for tier in tiers for g in lods[tier]]
    body = struct.pack("<4sII",b"ALPN",len(blobs),sum(map(len,blobs)))
    body += struct.pack("<"+"I"*len(blobs),*map(len,blobs))
    payload=gzip.compress(body+b"".join(blobs),compresslevel=9,mtime=0)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as output:
        output.write(payload)
    Path(output.name).replace(path)


def write_editable(dest, built):
    dest.mkdir(exist_ok=True, parents=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    materials={}
    for role, texture in (("bark",DEST.parent/"pine-bark.webp"),("needles",DEST/"bough.webp"),
                          ("alder leaf",DEST.parent/"regions/akina-broadleaf.webp"),("alder bark",None)):
        material=bpy.data.materials.new("Alder Mill / "+role)
        material.use_nodes=True
        shader=material.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Roughness"].default_value=.95
        if texture:
            image=material.node_tree.nodes.new("ShaderNodeTexImage")
            image.image=bpy.data.images.load(str(texture),check_existing=True)
            image.image.pack()
            material.node_tree.links.new(image.outputs["Color"],shader.inputs["Base Color"])
        else:
            shader.inputs["Base Color"].default_value=(.24,.22,.17,1.)
        if role in ("needles","alder leaf"):
            clip=material.node_tree.nodes.new("ShaderNodeMath")
            clip.operation="GREATER_THAN"
            clip.inputs[1].default_value=.25
            material.node_tree.links.new(image.outputs["Alpha"],clip.inputs[0])
            material.node_tree.links.new(clip.outputs[0],shader.inputs["Alpha"])
        materials[role]=material
    for name, lods in zip([r[2] for r in FORMS]+list(BROADLEAF),built):
        collection = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(collection)
        for tier, pair in enumerate(lods):
            names=("alder bark","alder leaf") if name in BROADLEAF else ("bark","needles")
            for role, (points, normals, uv, triangles) in zip(names,pair):
                name_lod = f"{name}-LOD{tier}-{role}"
                mesh = bpy.data.meshes.new(name_lod)
                mesh.from_pydata(points[:,[0,2,1]]*[1,-1,1],[],triangles)
                mesh.materials.append(materials[role])
                for face in mesh.polygons:
                    face.use_smooth=True
                mesh.normals_split_custom_set_from_vertices((normals[:,[0,2,1]]*[1,-1,1]).tolist())
                layer = mesh.uv_layers.new()
                for loop in mesh.loops:
                    layer.data[loop.index].uv = uv[loop.vertex_index].tolist()
                obj = bpy.data.objects.new(name_lod,mesh)
                collection.objects.link(obj)
                obj.location.x = (len(bpy.data.collections)-1)*2.3
                obj.location.y = tier*1.45
    bpy.ops.wm.save_as_mainfile(filepath=str(dest/"alder-pine-lods.blend"),compress=True)
    bpy.ops.export_scene.gltf(filepath=str(dest/"alder-pine-lods.glb"),export_format="GLB")


def rethread_shelter(source, editable):
    """Offline rebuild using frozen, already simplified ALPN geometry."""
    # This is a repair of the released derivative, not an additive step.
    # Refuse reprocessing and unknown pack layouts before writing anything.
    originals={
        'pine-detail.bin.gz':'a4efa56501570b9e832a335a954ab595251dc731d3ad466ac31a72ddf378dae3',
        'pine-far.bin.gz':'6c7b0cad3a974b2968e0593ac81b26c3299a60af84e5cabf4ec0ac04edcf755b',
    }
    def unpack(name):
        packed=(source/name).read_bytes()
        if hashlib.sha256(packed).hexdigest()!=originals[name]:
            raise ValueError('Use the two unmodified ALPN files listed in PINE-FOREST-SOURCES.md')
        data=gzip.decompress(packed)
        magic,count,size=struct.unpack_from('<4sII',data)
        off=12+4*count
        if magic!=b'ALPN' or off+size!=len(data):
            raise ValueError(name)
        entries=[]
        for length in struct.unpack_from('<'+'I'*count,data,12):
            block=data[off:off+length]
            typ,vertices,indices=struct.unpack_from('<4sII',block)
            if typ!=b'CLDG' or length!=12+vertices*14+indices*2:
                raise ValueError('Unexpected tree mesh')
            def stream(offset,n,fmt):
                return np.ndarray((vertices,n),fmt,block,12+offset,strides=(14,np.dtype(fmt).itemsize)).astype(np.float32)
            model=(stream(0,3,'<i2')/3000,stream(6,3,'i1')/127,stream(10,2,'<u2')/65535,
                   np.frombuffer(block,dtype='<u2',count=indices,offset=12+14*vertices).reshape(-1,3))
            entries.append(model)
            off+=length
        return entries

    detail=unpack('pine-detail.bin.gz')
    far=unpack('pine-far.bin.gz')
    built=[[tuple(detail[4*i:4*i+2]),tuple(detail[4*i+2:4*i+4]),tuple(far[2*i:2*i+2])] for i in range(6)]
    built[2]=[shelter_crown(pair,tier) for tier,pair in enumerate(built[2])]
    for tier,pair in enumerate(built[2]):
        print('shelter-pine',tier,[len(x[-1]) for x in pair])
    if editable:
        write_editable(editable,built)
    write_pack(DEST/'pine-detail.bin.gz',built,(0,1))
    write_pack(DEST/'pine-far.bin.gz',built,(2,))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source",type=Path)
    parser.add_argument("--editable",type=Path)
    parser.add_argument("--shelter-only",action="store_true",
                        help="Read the unmodified ALPN pair from SOURCE instead of the vendor library")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    if args.shelter_only:
        return rethread_shelter(args.source,args.editable)
    built = []
    for source in dict.fromkeys(row[0] for row in FORMS):
        for obj, name in find_models(args.source,source,[(r[1],r[2]) for r in FORMS if r[0]==source]):
            mesh, vertices, twig_faces, wood_faces = source_tree(obj)
            estimates = group_sprays(vertices,twig_faces)
            wood=group_bark(vertices,wood_faces)
            lods = [(bark_mesh(mesh,vertices,[f for group in wood[:parts] for f in group],budget),
                     needles(estimates,wood,vertices,tier))
                    for tier, (parts,(_,_,budget)) in enumerate(zip((36,12,6),TIERS))]
            lods=[anchor_shoots(pair,tier,False) for tier,pair in enumerate(lods)]
            if name=='shelter-pine':
                lods=[shelter_crown(pair,tier) for tier,pair in enumerate(lods)]
            if name=='mature-pine':
                lods=[mature_boughs(pair,tier) for tier,pair in enumerate(lods)]
            built.append(lods)
            print(json.dumps({"source":obj.name,"form":name,"candidate_sprays":len(estimates),
                 "triangles":[sum(len(part[-1]) for part in pair) for pair in lods]}),flush=True)
        gc.collect()
    for young,name in enumerate(BROADLEAF):
        lods=[anchor_shoots(alder(young,tier),tier,True) for tier in range(3)]
        built.append(lods)
        print(json.dumps({"form":name,"triangles":[sum(len(part[-1]) for part in pair) for pair in lods]}),flush=True)
    write_pack(DEST/"pine-far.bin.gz",built,(2,))
    write_pack(DEST/"pine-detail.bin.gz",built,(0,1))
    if args.editable:
        write_editable(args.editable,built)


if __name__=="__main__":
    main()
