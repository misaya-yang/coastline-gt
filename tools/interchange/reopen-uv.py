import argparse
import hashlib
import json
import math
from pathlib import Path
import runpy
import sys

import bpy
from mathutils import Vector
import numpy as np

args = argparse.ArgumentParser()
args.add_argument('exchange', type=Path)
args.add_argument('staging', type=Path)
args.add_argument('verifier', type=Path)
options = args.parse_args(sys.argv[sys.argv.index('--') + 1:])
root, staging = options.exchange, options.staging
read = runpy.run_path(str(options.verifier))
read_glb, raw_array = read['read_glb'], read['raw_array']
layer_key = 'PaintUV'

def digest_buffer(collection, prop, count, dtype):
    data = np.empty(len(collection) * count, dtype=dtype)
    collection.foreach_get(prop, data)
    return hashlib.sha256(data.tobytes()).hexdigest()

def uv_values(mesh, layer):
    uv = np.empty(len(layer.uv)*2, dtype=np.float32)
    layer.uv.foreach_get('vector', uv)
    return uv.reshape(-1, 2)

def uv_aabb_area(uv, triangles):
    points = uv[triangles]
    ab, ac = points[:, 1]-points[:, 0], points[:, 2]-points[:, 0]
    area = .5*np.abs(ab[:, 0]*ac[:, 1]-ab[:, 1]*ac[:, 0])
    return dict(min=uv.min(axis=0).tolist(), max=uv.max(axis=0).tolist(),
                triangles=len(triangles), degenerate=int(np.sum(area<=1e-12)), summed_area=float(area.sum()))

def topology(mesh):
    mesh.calc_loop_triangles()
    tris = np.empty(len(mesh.loop_triangles)*3, dtype=np.int32)
    mesh.loop_triangles.foreach_get('loops', tris)
    return tris.reshape(-1, 3)

def open_blend(path):
    assert 'FINISHED' in bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False), path
    bpy.context.view_layer.update()

def snapshot(path, audit_paint=False):
    open_blend(path)
    meshes, uv_options, scene_links = {}, {}, {}
    for obj in bpy.context.scene.objects:
        scene_links[obj.name] = [obj.type, obj.parent.name if obj.parent else None,
                                 [list(row) for row in obj.matrix_local], dict((k,obj[k]) for k in ('role','range','sweep','gripRadius') if k in obj)]
        if obj.type != 'MESH':
            continue
        m = obj.data
        original_uvs = {layer.name: digest_buffer(layer.uv, 'vector', 2, np.float32)
                        for layer in m.uv_layers if layer.name != layer_key}
        meshes[obj.name] = dict(points=digest_buffer(m.vertices,'co',3,np.float32),
            corners=digest_buffer(m.loops,'vertex_index',1,np.int32),
            normals=digest_buffer(m.corner_normals,'vector',3,np.float32),
            material_indices=digest_buffer(m.polygons,'material_index',1,np.int32),
            materials=[slot.material.name if slot.material else None for slot in obj.material_slots],
            colors={layer.name:digest_buffer(layer.data,'color',4,np.float32) for layer in m.color_attributes},
            original_uv=original_uvs)
        if layer_key in m.uv_layers:
            assert audit_paint and not original_uvs, (path, obj.name)
            layer = m.uv_layers[layer_key]
            uv = uv_values(m, layer)
            assert np.isfinite(uv).all() and np.logical_and(uv>=-1e-6,uv<=1.000001).all(), obj.name
            stats = uv_aabb_area(uv, topology(m))
            assert stats['degenerate']==0, (obj.name, stats)
            stats['active_render'] = layer.active_render
            uv_options[obj.name] = stats
    images = sorted([(im.name, list(im.size), [hashlib.sha256(f.packed_file.data).hexdigest() for f in im.packed_files])
                     for im in bpy.data.images], key=lambda x:x[0])
    return meshes,images,uv_options,scene_links

def blender_point(xyz):
    return Vector((xyz[0], -xyz[2], xyz[1]))

def verify_rig(car, ranges, radius):
    path = root / f'car-{car}.glb'
    gltf, encoded = read_glb(path)
    document = json.loads(path.with_suffix('.json').read_text())
    assert document['sha256']==hashlib.sha256(path.read_bytes()).hexdigest()
    named = {node['name']: (i,node) for i,node in enumerate(gltf['nodes']) if 'name' in node}
    report = dict(glb=path.name,sha256=document['sha256'])
    open_blend(root/'blend'/f'car-{car}.blend')
    objects = bpy.context.scene.objects
    ci,column = named['driver-steering-column']
    wi,wheel = named['driver-steering-wheel']
    assert wi in column['children'] and wheel['extras']==dict(role='pivot',gripRadius=radius)
    col = objects['driver-steering-column']
    pivot = objects['driver-steering-wheel']
    assert pivot.parent==col and abs(pivot['gripRadius']-radius)<1e-8 and pivot['role']=='pivot'
    assert (col.matrix_world.translation-blender_point(column['translation'])).length<1e-6
    report['grips'] = {'radiusMetres':radius,'columnWorldBlender':list(col.matrix_world.translation),'mounts':{}}
    sidecar = {node['name']:node for node in document['driverRig']}
    assert 'driver-steering-wheel' in sidecar and sidecar['driver-steering-wheel']['gripRadius']==radius
    for side,sign in [('left',1),('right',-1)]:
        name=f'steering-grip-{side}'
        i,data = named[name]
        assert i in wheel['children'] and data['translation']==[sign*radius,0,0]
        anchor = objects[name]
        assert anchor.type=='EMPTY' and anchor.parent==pivot and anchor['role']=='mount'
        assert (anchor.location-Vector((sign*radius,0,0))).length<1e-7
        assert (anchor.matrix_world.translation-blender_point(sidecar[name]['xyz'])).length<1e-6
        report['grips']['mounts'][side]=dict(offset=list(anchor.location),world=list(anchor.matrix_world.translation))
    gap=(objects['steering-grip-left'].matrix_world.translation-objects['steering-grip-right'].matrix_world.translation).length
    assert abs(gap-2*radius)<1e-6
    normal=pivot.matrix_world.to_3x3() @ Vector((0,-1,0))
    tilt=math.asin(column['rotation'][0])*2
    expected=blender_point((0,-math.sin(tilt),math.cos(tilt)))
    assert (normal-expected).length<1e-6
    report['grips']['forwardAxisBlender']=list(normal)
    report['needles'] = {}
    for kind,reading in ranges.items():
        name = f'driver-{kind}-needle'
        _,item = named[name]
        extras = item['extras']
        assert extras['role']=='pivot' and extras['range']==reading
        assert abs(extras['sweep']-1.38*math.pi)<1e-8
        assert sidecar[name]['range']==reading and sidecar[name]['sweep']==extras['sweep']
        primitive = gltf['meshes'][item['mesh']]['primitives'][0]
        pos = raw_array(gltf, encoded, primitive['attributes']['POSITION'], 3)
        far=max(pos,key=lambda p:float(np.linalg.norm(p)))
        assert abs(math.atan2(far[1],far[0])+.19*math.pi)<1e-6
        needle = objects[name]
        assert needle.type=='MESH' and len(needle.data.polygons)==1
        assert needle['role']=='pivot' and needle['range']==reading and abs(needle['sweep']-extras['sweep'])<1e-8
        assert (needle.matrix_world.translation-blender_point(item['translation'])).length<1e-6
        far_blender=max((point.co for point in needle.data.vertices), key=lambda p:p.length)
        zero=math.atan2(far_blender.z,far_blender.x)
        assert abs(zero+.19*math.pi)<1e-6
        report['needles'][kind]=dict(range=reading,sweepRadians=extras['sweep'],zeroRadians=zero,
                                     worldBlender=list(needle.matrix_world.translation))
    return report

def verify_original_930(preset):
    stem='car-930'+preset
    path=root/f'{stem}.glb'
    gltf, encoded=read_glb(path)
    original=[]
    uv_corners=[]
    for mesh in gltf['meshes']:
        for primitive in mesh['primitives']:
            material=gltf['materials'][primitive['material']]
            if not material.get('name','').startswith('930 | Silver metallic enamel'):
                continue
            uvi=primitive['attributes']['TEXCOORD_0']
            coords=raw_array(gltf,encoded,uvi,2)
            li=raw_array(gltf,encoded,primitive['indices'],1) if 'indices' in primitive else np.arange(len(coords))
            assert len(coords)>0 and np.isfinite(coords).all()
            coords = coords.copy()
            coords[:, 1] = 1.-coords[:, 1]
            li = li.reshape(-1, 3)
            uv_corners.extend(map(tuple, coords[li.reshape(-1)]))
            stats=uv_aabb_area(coords,li)
            assert stats['summed_area']>0
            original.append(dict(mesh=mesh.get('name'),material=material['name'],vertices=len(coords),**stats))
    assert original
    open_blend(root/'blend'/f'{stem}.blend')
    original_blend=[]
    blender_uv_corners=[]
    for obj in bpy.context.scene.objects:
        if obj.type!='MESH' or not any(s and s.name.startswith('930 | Silver metallic enamel') for s in obj.data.materials):
            continue
        mesh=obj.data
        assert len(mesh.uv_layers)>0 and layer_key not in mesh.uv_layers
        layer=mesh.uv_layers.active
        uv=uv_values(mesh,layer)
        assert np.isfinite(uv).all()
        triangles=topology(mesh)
        blender_uv_corners.extend(map(tuple, uv[triangles.reshape(-1)]))
        stats=uv_aabb_area(uv,triangles)
        assert stats['summed_area']>0
        original_blend.append(dict(mesh=obj.name,layer=layer.name,vertices=len(mesh.vertices),**stats))
    assert original_blend
    assert sum(v['triangles'] for v in original)==sum(v['triangles'] for v in original_blend)
    live_images=[im for im in bpy.data.images if im.users and im.source in {'FILE','TILED'}]
    assert live_images and all(im.packed_files for im in live_images)
    max_delta = float(np.abs(np.asarray(sorted(uv_corners))-np.asarray(sorted(blender_uv_corners))).max())
    assert max_delta < 1e-7, max_delta
    return dict(glb=original,blend=original_blend,packed_images=len(live_images),imported_uv_max_difference=max_delta)

def verify_paint_uv():
    cases=json.loads((staging/'paint-uv-report.json').read_text())
    assert len(cases)==8
    results=[]
    for asset in cases:
        source=root/'blend'/asset['file']
        if asset['status']=='no_new_paint_uv_needed':
            assert asset['file']=='car-930.blend' and asset['objects'] and all(
                   c['status']=='preserved_existing_uv' for c in asset['objects'])
            results.append(dict(source=source.name,existing_uv_retained=True))
            continue
        assert asset['status']=='saved'
        paint=staging/asset['output']
        original,images,_,links = snapshot(source)
        derived,packed,uv_changes,new_links = snapshot(paint, audit_paint=True)
        assert original==derived and images==packed and links==new_links, asset['file']
        assert sorted(uv_changes)==sorted(o['object'] for o in asset['objects'] if o['status']=='selected')
        assert sum(stats['triangles'] for stats in uv_changes.values())==asset['uv_triangles']
        assert all(stats['active_render'] for stats in uv_changes.values())
        assert asset['overlap_selected_corners']==0
        results.append(dict(source=source.name,copy=paint.name,uv_triangles=asset['uv_triangles'],
                            summed_uv_area=asset['summed_uv_area'],unchanged_meshes=len(derived),
                            packed_images=len([record for record in packed if record[2]]),paint_meshes=uv_changes))
        print(source.name,asset['uv_triangles'],'verified PaintUV triangles',len(uv_changes),'paint mesh(es)',flush=True)
    return results

result=dict(rigs=[verify_rig('f40',{'speedometer':360,'tachometer':10000},.172),
                  verify_rig('chiron',{'speedometer':500},.151)],
            original_930=[verify_original_930(''),verify_original_930('-track')],
            reopened_paint=verify_paint_uv())
(staging/'reopen-check.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('PASS driver mounts, instrument axes, original 930 stock/track UV, and all eight stock projects',flush=True)
