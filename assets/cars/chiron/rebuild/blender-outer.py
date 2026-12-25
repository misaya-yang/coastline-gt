#!/usr/bin/env python3
"""Refit the Chiron outer skins in Blender, retaining the donor assembly and hard edges."""
import argparse
from collections import defaultdict
import gzip
import json
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from coachwork_subdivision import face_children, unit


MATERIALS = {0: 'Atelier blue', 1: 'Atlantic indigo', 3: 'Intake fillet',
             7: 'Machined wheels and signature C rails'}


def archive(folder):
    meta = json.loads((folder/'meta.mjs').read_text().strip().removeprefix('export default ').removesuffix(';'))
    source = gzip.decompress((folder/'model.bin.gz').read_bytes())

    def unpack(start, count, width):
        packed = np.frombuffer(source, dtype=np.uint8, count=count*width*2, offset=start)
        low, high = packed.reshape(width, 2, count).astype(np.int64).transpose(1, 0, 2)
        delta = low + 256*high
        return np.cumsum((delta >> 1) ^ -(delta & 1), axis=1).T.astype('<u2')

    data = {(key, slot): (unpack(vertices, count, 6).view('<i2'), unpack(indices, length, 1).reshape(-1, 3))
            for key, slot, vertices, count, indices, length in meta['entries']}
    return meta, data


def bounds(slot, p):
    x, y, z = p.T
    x = np.abs(x)
    if slot == 0:
        bonnet = (x < .75) & (y > .55) & (z > .69) & (z < 2.19)
        shoulder = (.48 < x) & (x < 1.024) & (y > .46) & (.70 < z) & (z < 1.835)
        apron = (x > .27) & (x < .98) & (.43 < y) & (y < .57) & (z > 1.82)
        return bonnet | shoulder | apron
    if slot == 1:
        window = (.38 < x) & (x < .90) & (y > .80) & (-1.12 < z) & (z < .93)
        return window | ((x > .43) & (y > .65) & (-2.03 < z) & (z < -.69))
    if slot == 7:
        return (x > .50) & (y > .79) & (-1.16 < z) & (z < .94)
    return (x > .955) & (y > .25) & (.935 < z) & (z < 1.758)


def welded(p, f):
    _, key = np.unique(np.round(p*1e4).astype('i4'), axis=0, return_inverse=True)
    edges = defaultdict(list)
    aliases = defaultdict(list)
    key = key.reshape(-1)
    for i, group in enumerate(key):
        aliases[group].append(i)
    for i, face in enumerate(f):
        for j, a in enumerate(face):
            b = face[(j+1) % 3]
            ka, kb = key[a], key[b]
            if ka > kb:
                ka, kb, a, b = kb, ka, b, a
            edges[ka,kb].append((i, a, b))
    return key, aliases, edges


def fit_vertex_normals(p, n, f, slot, key, aliases):
    tris = p[f]
    areas = np.cross(tris[:, 1]-tris[:, 0], tris[:, 2]-tris[:, 0])
    face_normals = unit(areas)
    incident = defaultdict(set)
    for i, face in enumerate(f):
        for a in face:
            incident[key[a]].add(i)
    final = n.copy()
    for i in np.flatnonzero(bounds(slot,p)):
        # Agree across duplicate vertices in the same smooth fan. Hard lip,
        # quarter glass, emblem and reflection edges retain the donor wedge.
        a = np.array(aliases[key[i]])
        friends = a[n[a] @ n[i] > .81]
        triangles = sorted(incident[key[i]])
        directions = face_normals[triangles]
        valid = directions @ n[i] > .69
        if len(friends)>1 or np.count_nonzero(valid)>1:
            fan = unit(n[friends].sum(axis=0))
            weight = (directions[valid] @ n[i]) ** 4
            gravity = ((directions[valid]*weight[:,None]).sum(axis=0) if len(weight) else fan)
            final[i] = unit(.73*fan+.27*unit(gravity))
    return final, face_normals


def arc_point(a, b, centers):
    mid = (a+b)*.5
    sign = 1 if mid[0] > 0 else -1
    ax = centers[sign]
    if abs(mid[0]) < .964 or a[1] < .29 or b[1] < .29:
        return None
    qa, qb = a[1:]-ax[1:], b[1:]-ax[1:]
    ra, rb = np.linalg.norm(qa), np.linalg.norm(qb)
    if min(ra,rb)<.367 or max(ra,rb)>.418 or abs(ra-rb)>.035:
        return None
    ua, ub = qa/ra, qb/rb
    if np.dot(ua,ub)<.80 or np.linalg.norm(qa-qb)<.03:
        return None
    # Circle the armature's measured front axle. The paint edge and liner
    # are authored as slightly separate, coaxial surfaces in the source.
    mid[1:] = ax[1:] + unit(ua+ub)*((ra+rb)*.5)
    return mid


def rounded_edges(p,n,f,slot,centers,minimum):
    key, aliases, edges = welded(p,f)
    smooth, planes = fit_vertex_normals(p,n,f,slot,key,aliases)
    candidates = bounds(slot,p[f].mean(axis=1))
    relocated = {}
    out = list(p)
    normals = list(smooth)
    border=defaultdict(list)
    window_slot=slot in (1,7)
    if window_slot:
        for group in edges.values():
            if len(group)==1:
                _,a,b=group[0]
                if bounds(slot,p[[a,b]]).all():
                    border[key[a]].append((key[b],a,b))
                    border[key[b]].append((key[a],b,a))
    for edge, group in edges.items():
        if len(group)>2 or edge[0]==edge[1]:
            continue
        _,a,b = group[0]
        distance=np.linalg.norm(p[b]-p[a])
        if distance<minimum or distance>.44:
            continue
        at_edge = arc_point(p[a],p[b],centers) if slot in (0,3) and len(group)==1 else None
        if window_slot and len(group)==1 and len(border[key[a]])==len(border[key[b]])==2:
            back=next(q for neighbor,_,q in border[key[a]] if neighbor!=key[b])
            ahead=next(q for neighbor,_,q in border[key[b]] if neighbor!=key[a])
            line=unit(p[b]-p[a])
            ta=unit(p[b]-p[back]);tb=unit(p[ahead]-p[a])
            if min(ta@line,tb@line)>.91 and (n[a]@n[b])>.88:
                offset=.125*distance*(ta-tb)
                offset-=line*(line@offset)
                if np.linalg.norm(offset)>.00025:
                    at_edge=(p[a]+p[b])*.5+offset*min(1.,.0045/np.linalg.norm(offset))
        if at_edge is None and (len(group)!=2 or not all(candidates[i] for i,_,_ in group)):
            continue
        u,v=smooth[a],smooth[b]
        if at_edge is None:
            (i,a,b),(j,c,d)=group
            u,v=unit(smooth[a]+smooth[c]),unit(smooth[b]+smooth[d])
            if planes[i]@planes[j]<.75 or min(n[a]@n[c],n[b]@n[d])<.73 or u@v<.74:
                continue
            direction=p[b]-p[a]
            delta=.125*(v*(v@direction)-u*(u@direction))
            delta-=direction*((direction@delta)/(distance*distance))
            span=np.linalg.norm(delta)
            if span<.00042:
                continue
            delta *= min(1,.015/max(1e-8,span), .095*distance/max(1e-8,span))
            at_edge=(p[a]+p[b])*.5+delta
        at_edge=np.round(np.clip(at_edge,p.min(axis=0),p.max(axis=0))*1e4)*1e-4
        relocated[edge]=len(out)
        out.append(at_edge)
        normals.append(unit(u+v))
    out=np.asarray(out)

    def keys(face):
        return [tuple(sorted((key[a],key[face[(i+1)%3]]))) for i,a in enumerate(face)]

    face_edge_keys=[keys(face) for face in f]
    while True:
        bad=set()
        for i,(face, edge) in enumerate(zip(f,face_edge_keys)):
            split=[relocated.get(e) for e in edge]
            if not any(x is not None for x in split):
                continue
            q=out[np.asarray(face_children(face,split))]
            normal=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0])
            if np.min(normal@planes[i])<=.000008:
                bad.update(e for e in edge if e in relocated)
        if not bad: break
        for edge in bad: relocated.pop(edge)
    refined=np.array([child for face,edges in zip(f,face_edge_keys)
                      for child in face_children(face,[relocated.get(e) for e in edges])], dtype='u2')
    return out, np.asarray(normals), refined


def refit(p0, f, slot, centers):
    p=p0[:,:3].astype('f8')*.0001
    n=unit(p0[:,3:].astype('f8'))
    # The first pass redistributes long curved chords. A second pass only
    # addresses the original remaining long spans and wheel arc segments.
    for step in (.085,.054):
        p,n,f=rounded_edges(p,n,f,slot,centers,step)
    used, compact=np.unique(f,return_inverse=True)
    return p[used], n[used], compact.reshape(-1,3).astype('u2')


def scan_section(tree, axis, direction, limits):
    a,b=[i for i in range(3) if i!=axis]
    u=np.linspace(*limits[0]);v=np.linspace(*limits[1]);samples=[]
    for x in u:
        for y in v:
            origin=np.zeros(3);origin[a]=x;origin[b]=y;origin[axis]=2.8*direction
            travel=np.zeros(3);travel[axis]=-direction
            hit,_,_,_=tree.ray_cast(Vector(origin),Vector(travel),3.4)
            if hit is not None:
                samples.append((x,y,hit[axis]))
    return a,b,np.array(samples)


def fair_hood_and_wings(p,n,f,donor,donor_faces):
    # Use Blender's BVH to survey the donor shell on transverse and fore-aft
    # sections. Retain the crease at the lamps, the centre ridge, and the
    # actual wheel cutout. Interpolate the pressed skin between those edges.
    example=donor[:,:3].astype('f8')*.0001
    tree=BVHTree.FromPolygons(example.tolist(),donor_faces.tolist(),all_triangles=True)
    top=scan_section(tree,1,1,((-.99,.99,67),(.68,2.21,62)))
    wings={s:scan_section(tree,0,s,((.42,.915,29),(.80,1.92,45))) for s in (-1,1)}
    key,aliases,edges=welded(p,f)
    boundary={v for edge,faces in edges.items() if len(faces)!=2 for v in edge}
    refined=p.copy();new_normals=n.copy()

    def smoothstep(a,b,x):
        q=np.clip((x-a)/(b-a),0.,1.)
        return q*q*(3.-2.*q)

    def sample(section, q, axis, sign, spread):
        a,b,samples=section
        d=samples[:,:2]-q[[a,b]]
        r=(d[:,0]/spread[0])**2+(d[:,1]/spread[1])**2
        near=(r<4.)&(np.abs(samples[:,2]-q[axis])<.13)
        if near.sum()<10:return None
        u,v=d[near].T
        X=np.column_stack((np.ones(len(u)),u,v,u*u,u*v,v*v))
        weights=np.exp(-r[near]*.58)
        coefficients=np.linalg.lstsq(X*weights[:,None],samples[near,2]*weights,rcond=None)[0]
        tangent=np.zeros(3)
        tangent[[a,b,axis]]=np.array([-coefficients[1],-coefficients[2],1.])*sign
        return coefficients[0]-q[axis],unit(tangent)

    for entries in aliases.values():
        i=entries[0];x,y,z=p[i];side=1 if x>0 else -1;ax=abs(x)
        if z<.72 or z>2.18 or y<.43 or ax>1.025:continue
        sources=[]
        feather=smoothstep(.73,.98,z)*(1.-smoothstep(2.035,2.176,z))
        if y>.537 and ax<.974:
            sample_top=sample(top,p[i],1,1,(.103,.124))
            if sample_top is not None:
                shift,normal=sample_top
                strength=feather*(1.-smoothstep(.83,.984,ax))*smoothstep(.535,.646,y)
                # Preserve the original modest crisp ridge near the symmetry plane.
                strength*=.65+.35*smoothstep(.026,.143,ax)
                sources.append((1,shift,normal,strength))
        if ax>.731 and .48<y<.885 and .825<z<1.89:
            wing=sample(wings[side],p[i],0,side,(.075,.104))
            if wing is not None:
                shift,normal=wing
                strength=smoothstep(.741,.884,ax)*smoothstep(.49,.631,y)*(1.-smoothstep(.791,.884,y))
                strength*=smoothstep(.826,1.01,z)*(1.-smoothstep(1.725,1.885,z))
                sources.append((0,shift,normal,strength))
        if not sources:continue
        moves=np.zeros(3)
        for i in entries:
            for axis,shift,normal,strength in sources:
                alignment=normal@n[i]
                blend=np.clip(strength*smoothstep(.68,.93,alignment),0.,.94)
                new_normals[i]=unit(new_normals[i]*(1.-blend)+normal*blend)
                moves[axis]=np.copysign(max(abs(moves[axis]),abs(np.clip(shift,-.021,.021)*blend)),shift)
        if key[entries[0]] not in boundary:
            refined[entries]+=moves
    refined=np.round(refined*1e4)*.0001
    old=p[f];old_normals=unit(np.cross(old[:,1]-old[:,0],old[:,2]-old[:,0]))
    for _ in range(3):
        q=refined[f]
        unacceptable=np.flatnonzero(np.einsum('ij,ij->i',old_normals,np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]))<=1.e-7)
        if not len(unacceptable):break
        for i in np.unique(f[unacceptable]):
            refined[aliases[key[i]]]=p[i]
            new_normals[i]=n[i]
    return refined,new_normals


def lower_cooling_ducts(packed,faces):
    # Seat each outlet's rolled return on a ray intersection with the original
    # duct wall. The long aperture is a rounded rectangle in the front plane.
    original=packed[:,:3].astype('f8')*.0001
    depth=BVHTree.FromPolygons(original.tolist(),faces.tolist(),all_triangles=True)
    points=[]
    triangles=[]

    def at(x,y,relief):
        hit,_,_,_=depth.ray_cast(Vector((x,y,2.65)),Vector((0,0,-1)),1.4)
        z=hit.z if hit is not None else 2.239-abs(x)*.463
        z=np.clip(z,1.78,2.13)
        return (x,y,z+relief)

    # Filled profile radius and a short conical return. The slots remain open
    # between the inset radiator bars; the back surface is the original duct.
    for side in (-1,1):
        start=len(points)
        div=40
        for radius,front in [(1.,.016),(.989,.023),(.952,.020),(.907,.003)]:
            for i in range(div):
                angle=2*np.pi*i/div
                c,s=np.cos(angle),np.sin(angle)
                x=side*(.597+.256*np.copysign(abs(c)**.32,c)*radius)
                y=.358+.065*np.copysign(abs(s)**.47,s)*radius
                points.append(at(x,y,front))
        for ring in range(3):
            for i in range(div):
                a=start+ring*div+i
                b=start+ring*div+(i+1)%div
                triangles.extend(((a,b,a+div),(b,b+div,a+div)))
        for row,y in enumerate(np.linspace(.316,.401,7)):
            reach=.234*(1.-abs(y-.358)**2/.10**2)
            for x0,x1 in zip(np.linspace(.597-reach,.597+reach,7)[:-1],
                             np.linspace(.597-reach,.597+reach,7)[1:]):
                i=len(points)
                for x,h,bump in [(x0,y-.0025,.004),(x1,y-.0025,.004),
                                (x0,y+.0025,.010),(x1,y+.0025,.010)]:
                    points.append(at(side*x,h,bump))
                triangles.extend(((i,i+1,i+2),(i+1,i+3,i+2)))
    p=np.asarray(points);f=np.asarray(triangles,dtype='u2')
    q=p[f]
    nf=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]);flip=nf[:,2]<0
    f[flip]=f[flip][:,[0,2,1]]
    nf[flip]*=-1
    total=np.zeros(p.shape)
    for vertex in f.T:
        np.add.at(total,vertex,nf)
    return p,unit(total),f


def write_pack(meta,data,folder):
    raw=bytearray()
    entries=[]
    for key,slot,*_ in meta['entries']:
        vertices,faces=data[key,slot]
        index=faces.reshape(-1)
        start=len(raw)
        for a in (vertices,index.reshape(-1,1)):
            v=a.astype('<u2').astype('i8')
            d=np.diff(v,axis=0,prepend=np.zeros((1,v.shape[1]),dtype='i8')).astype('<i2').astype('i8')
            packed=((d<<1)^(d>>15)).astype('<u2')
            raw.extend(packed.reshape(len(v),v.shape[1],1).view('u1').transpose(1,2,0).tobytes())
        entries.append([key,slot,start,len(vertices),start+vertices.nbytes,len(index)])
    meta={**meta,'entries':entries,'rawBytes':len(raw)}
    packed=bytearray(gzip.compress(raw,compresslevel=9,mtime=0));packed[9]=3
    folder.mkdir(parents=True,exist_ok=True)
    (folder/'model.bin.gz').write_bytes(packed)
    (folder/'meta.mjs').write_text('export default '+json.dumps(meta,separators=(',',':'))+';\n')


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input',type=Path,help='Baseline generated by pack-chiron.py')
    parser.add_argument('output',type=Path)
    parser.add_argument('--blend',type=Path,required=True,help='Editable stage output. Open the original assembled Blender car first.')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    meta,data=archive(args.input)
    centers={c['sign']:np.asarray(c['xyz']) for c in meta['corners'] if c['axle']=='front'}
    for slot,name in MATERIALS.items():
        original,faces=data['body',slot]
        p,n,index=refit(original,faces,slot,centers)
        if slot==0:
            p,n=fair_hood_and_wings(p,n,index,original,faces)
        if slot==3:
            wall,normal,duct=lower_cooling_ducts(original,faces)
            index=np.concatenate((index,duct+len(p)))
            p=np.concatenate((p,wall));n=np.concatenate((n,normal))
        mesh=bpy.data.meshes.new(name+' / fitted pressed surface')
        mesh.from_pydata([(x,-z,y) for x,y,z in p],[],index.tolist())
        mesh.update()
        mesh.polygons.foreach_set('use_smooth',np.ones(len(index),dtype=bool))
        mesh.normals_split_custom_set_from_vertices([(x,-z,y) for x,y,z in n])
        obj=next(o for o in bpy.context.scene.objects if o.type=='MESH' and o.name.startswith('Chiron / '+name))
        material=obj.data.materials[0]
        obj.data=mesh
        mesh.materials.append(material)
        data['body',slot]=(np.column_stack((np.rint(p*1e4),np.rint(n*32767))).astype('<i2'),index)
        print(name, len(faces),'→',len(index),'triangles')
    write_pack(meta,data,args.output)
    bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()),compress=True)


if __name__=='__main__':
    main()
