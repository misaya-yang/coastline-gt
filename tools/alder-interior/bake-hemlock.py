"""Model two western hemlock growth stages in Blender and package indexed LODs."""
import argparse
import gzip
import math
from pathlib import Path
import random
import runpy
import struct
import sys

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets/terrain/woodland-v98'
codec = runpy.run_path(str(ROOT / 'tools/bake-alder-pines.py'))
forms = ('sheltered hemlock', 'old hemlock')


def vec(x, y, z):
    return Vector((x,y,z))


def add_tube(points, radii, sides, destination):
    vertices, uv, faces = destination
    start = len(vertices)
    for j, (p, radius) in enumerate(zip(points, radii)):
        axis = (points[min(j+1, len(points)-1)] - points[max(j-1, 0)]).normalized()
        normal = axis.cross(vec(.13,-.98,.18)).normalized()
        tangent = axis.cross(normal).normalized()
        for k in range(sides + 1):
            angle = 2*math.pi*k/sides
            vertices.append(p + radius * (normal*math.cos(angle) + tangent*math.sin(angle)))
            uv.append((k/sides, min(1., max(0.,p.z*.88+.07))))
            if j and k:
                a = start + j*(sides+1)+k
                faces.append((a-sides-2,a-sides-1,a,a-1))


def make_mesh(name,data,tint):
    vertices,uv,faces=data
    geo=bpy.data.meshes.new(name)
    geo.from_pydata(vertices,[],faces)
    geo.update()
    tex=geo.uv_layers.new(name='Needle sprites' if 'needles' in name else 'Bark grain')
    for face in geo.polygons:
        face.use_smooth=True
        for i in face.loop_indices:
            tex.data[i].uv=uv[geo.loops[i].vertex_index]
    obj=bpy.data.objects.new(name,geo)
    bpy.context.collection.objects.link(obj)
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=tint
    geo.materials.append(mat)
    return obj


# Distinct species share the growing points at all tiers. A wind-firm fir
# carries rising sprays, young hemlock retains living branches near the
# ground and sheltered old hemlock has a pendant crown and an open bole.
# seed, height of first live branch, lateral span / H, droop, leader bend,
# trunk radius / H, number of primary branches.
HABIT = {
    'sheltered hemlock': (11792,.134,.312,.206,-.063,.0154,53),
    'old hemlock': (60121,.308,.327,.271,.048,.0191,57),
    'East Fork hemlock': (64531,.182,.347,.311,.062,.0184,55),
    'East Fork Douglas-fir': (39419,.248,.335,.087,-.021,.0159,56),
}


def stock(name, tier, wood):
    """One continuous, irregular bark skin from the buried collar to the top."""
    seed, _, _, _, lean, diameter, _ = HABIT[name]
    phase = (seed % 873) / 873 * math.tau
    hook = .013 if 'Douglas' in name else .073
    rings = 6 if tier == 'far' else 9 if tier == 'mid' else 12
    vertices, tex, faces = wood

    def axis(y):
        r = max(0., y)
        crook = max(0., (r-.87)/.13)**2
        return vec(lean*r*r + hook*crook*math.cos(phase),
                   .022*math.sin(r*5.74+phase)*r+hook*crook*math.sin(phase),y)

    levels = [-.071,-.013,.018,.052,.116,.28,.48,.63,.78,.87,.93,.97,1.]
    if tier == 'far':
        levels = [levels[i] for i in [0,1,3,5,7,9,10,12]]
    for j, y in enumerate(levels):
        p = axis(y)
        for k in range(rings+1):
            a = math.tau*(k % rings)/rings + phase
            toe = (.5+.5*math.cos(3*a+phase+.09*j))**2
            rib = .17*math.cos(5*a+1.1*phase)+.11*math.cos(2*a)
            flare = (1.05*toe+.31+rib)*max(0., 1-max(0.,y+.018)/.113)**2
            r = diameter * ((1.-.954*max(0., y))**.99 + flare)
            vertices.append(p+vec(math.cos(a)*r,math.sin(a)*r,0.))
            tex.append((k/rings,.072+.92*y))
            if j and k:
                v = j*(rings+1)+k
                faces.append((v-rings-2,v-rings-1,v,v-1))
    return axis


def plume(foliage, start, delta, half, roll, bow, tile, folded):
    """A drooping or twisted lateral shoot with an arched midrib.

    Span follows the physical branchlet. Coverage inside that span comes
    from the CC0 needle silhouette, including the gaps between side shoots.
    Each transverse section has its own bank and rise. No solid green core.
    """
    vertices, uv, faces = foliage
    along = delta.normalized()
    side = along.cross(vec(0,0,1)).normalized()
    up = side.cross(along)
    first = len(vertices)
    rows = (0.,.51,1.) if folded else (0.,1.)
    for j,t in enumerate(rows):
        angle = roll+(.91*t-.39)*(1 if tile else -1)
        span = side*math.cos(angle) + up*math.sin(angle)
        lift = span.cross(along)
        center = start+delta*t+up*(4*t*(1-t)*bow)+side*(t*t*.17*half*math.sin(roll*5.8))
        for i in (-1,0,1):
            tilt = .23*i*t*half*math.sin(roll*3.4+tile)
            edge = half*(.87+.25*math.sin(t*math.pi))*(1.+.23*i*math.sin(roll*4.+t*4.))
            points = center+span*(i*edge)+lift*(tilt-abs(i)*half*(.51+.38*t))
            vertices.append(points)
            uv.append(((tile+.018+.964*(i+1)/2)*.5,.012+.974*t))
        if j:
            a = first+(j-1)*3
            faces.extend(((a,a+1,a+4,a+3),(a+1,a+2,a+5,a+4)))


def grow_crown(name, tier):
    wood, foliage = ([],[],[]), ([],[],[])
    seed, base, span, slump, _, _, count = HABIT[name]
    stem = stock(name,tier,wood)
    fir = 'Douglas' in name
    near, far = tier == 'near', tier == 'far'
    east = name.startswith('East')
    veteran = name == 'old hemlock'
    rng = random.Random(seed)
    shelter = rng.uniform(0.,math.tau)
    for k in range(count):
        t = k/(count-1)
        # Unequal internodes and groups of overlapping branches keep light
        # windows through the crown. Retain the narrower East Fork profile.
        y = base+(.967-base)*t + rng.uniform(-.016,.017)
        # Upper limbs group into broad fans. The tree does not grow on an
        # axisymmetric cone, even with all the secondary shoots removed.
        a = k*2.399963+shelter+rng.uniform(-.43,.43)+.41*math.sin(10.7*t+shelter)
        out = vec(math.cos(a),math.sin(a),0.)
        cross = vec(-out.y,out.x,0.)
        light = .5+.5*math.sin(a-shelter+.8*math.sin(9*t))
        # Long-lived solitary fir develop a broad upper crown while
        # understorey hemlock grows out over low side shoots. Groups of
        # limbs share a gap where wind damage exposed a side of the stem.
        mature = min(1.,(.82 if fir else .98)+1.38*t)
        hole = math.exp(-((t-(.39 if fir else .53))/.114)**2)*light**2
        if 'old' in name:
            hole += .58*math.exp(-((t-.13)/.11)**2)*(1.-light)
        rough = .96+.095*math.sin(t*22.6+3.1*light+shelter)
        # Releases on the sunward side produce a lower, broader shoulder.
        # A narrow live core continues through the old windthrow scar.
        rough *= (.91+.15*light) * (1.+.085*math.cos(2*a+.76))
        mature *= rough*(1-.52*hole)
        radial = span*mature*(1-.84*t**(1.68 if fir else 1.57))
        reach = radial*rng.uniform(.78,1.10)*(.85+.23*light)
        if veteran:
            # Wind-pruned adults retain the long weight-bearing limbs by
            # the bole and lose lateral extent toward the hooked leader.
            # Open a few off-axis windows without removing a single limb.
            opening = math.exp(-((t-.43)/.087)**2)*(.05+.27*light)
            shoulder = 1.06-.049*t-.62*t**4
            reach *= shoulder*(1.-opening)*(.99+.16*math.sin(k*4.37+.52))
            if reach > .29:
                reach = .29+.055*math.tanh((reach-.29)/.055)
        root = stem(y)
        age = 1-t
        dip = reach*(slump*(.61+.67*age)*rng.uniform(.64,1.32)-.23*t**3)
        sweep = reach*rng.uniform(-.24,.24)
        rise = reach*(rng.uniform(-.016,.23) if fir else rng.uniform(-.04,.16))
        # Weight bows a whole lower bough. The ends turn back up and the
        # next whorl can be seen below it through gaps in the finer shoots.
        load = reach*(.034 if fir else .093)*age*(.43+light)
        if veteran:
            dip *= .63
            load *= .71
        def branch(u):
            dy = -dip*u+rise*u**3-4*load*u*(1.-u)
            # A low primary bends back into the light as it approaches
            # the young tree's basal skirt. Leave its buttress bare.
            floor = max(.017,y-.109)
            if dy < 0:
                dy = floor*math.tanh(dy/floor)
            return root+out*(reach*u)+cross*(sweep*u*u)+vec(0,0,dy)

        # The spine is present for every living bough including distant
        # branches. The decorative secondary tubes become subpixel first.
        diameter = .0004 + .021*reach
        if far:
            add_tube([root,branch(.96)],[diameter,.00052],3,wood)
        else:
            add_tube([root,branch(.42),branch(.84),branch(1.)],
                     [diameter,diameter*.58,diameter*.24,.0006],4 if near else 3,wood)

        flip = 1 if k%2 else -1
        tile = k%2
        offset = rng.uniform(-.5,.5)
        # Near the camera the inner and outer shoots have different banks.
        # One broad spray down the whole limb would magnify the same few
        # twigs to several metres. Only the distant tier collapses this fork.
        tail = branch(1.09)+vec(0,0,(.042 if fir else -.042)*reach)
        shoot = branch(.046 if far else .54)
        # Older sprays separate into lobes rather than merging into a
        # continuous skirt on the low-polygon, long-distance mesh.
        vane = (.356 if far else .238) if veteran else (.515 if far else .285)
        plume(foliage,shoot,tail-shoot,reach*vane,
              offset+.39*flip,(.12 if fir else .07)*reach,tile,True)
        if not far:
            shoot = branch(.075)
            end = branch(.693)+cross*(.133*reach*flip)
            plume(foliage,shoot,end-shoot,reach*.331,
                  offset-.76*flip,.060*reach,1-tile,False)
        # Each bough carries a pair of lateral fans and a lower fringe.
        # Keep the same growth points at all scales. The inner wood, the
        # bowed tips and the upturned renewal shoots occupy different
        # vertical layers even when viewed along the primary.
        for j in range(10):
            sign = flip if j%2 else -flip
            u = (.26,.38,.12,.20,.51,.58,.71,.78,.84,.90)[j]+rng.uniform(-.044,.034)
            r = reach*rng.uniform(.55,.76)*(1.-.41*u)
            yaw = sign*rng.uniform(.70,1.25)
            # Younger shoots replace the drooping outer growth. Douglas-
            # fir has a shorter pendant fringe than western hemlock.
            rise_angle = rng.uniform(-.70,-.16) if fir else rng.uniform(-1.13,-.30)
            if j in (2,5,8):
                rise_angle = rng.uniform(.17,.66)
            heading = (out*math.cos(yaw)+cross*math.sin(yaw))*.95+vec(0,0,rise_angle+.26*t)
            start = branch(u)
            delta = heading*r
            if delta.z < 0:
                spare = max(.008,start.z-.083)
                delta.z = spare*math.tanh(delta.z/spare)
            size = r*rng.uniform(.49,.66)*(.73 if veteran else 1.)
            roll = sign*rng.uniform(.37,1.31)
            if far and j>=2 or tier=='mid' and j>=6 or near and not east and j>=8:
                continue
            plume(foliage,start,delta,size*(1.36 if far else 1.),
                  roll,.16*r,(k+j)%2,not far and (j<3 or near and east and j<6))
            if near and j<4:
                add_tube([start,start+delta*.74],[diameter*.41,.0004],3,wood)
            if near and j<(8 if east else 3) or tier=='mid' and j==1:
                fork = start+delta*(.43+.12*math.sin(k*2.54+j))
                drop = (-.77 if fir else -1.12)+.52*t+.23*math.sin(k*3.7+j*1.2)
                direction = heading*.26 + out*.61 - cross*(.44*sign) + vec(0,0,drop)
                plume(foliage,fork,direction*r*.75,r*.38,
                      -.76*roll,.11*r,1-tile,east and near and j<2)
    # A living leader and an upright plume hide the cut end of the trunk.
    for k in range(11):
        u = k/10
        y = .769+.211*u
        a = k*2.399963+shelter
        length = (.123-.082*u)*(.67 if veteran else 1.)
        delta = vec(math.cos(a),math.sin(a),.37+.45*u)*length
        plume(foliage,stem(y),delta,length*.65,(-1)**k*.71,.007,k%2,not far)
    # Lowest flexible tips turn outward instead of crossing the soil.
    for p in foliage[0]:
        if veteran and p.z < .32:
            p.z = .32+.114*math.tanh((p.z-.32)/.114)
        elif p.z < .118:
            p.z = .118+.084*math.tanh((p.z-.118)/.084)
    return [make_mesh(f'{name} wood / {tier}',wood,(.24,.19,.13,1)),
            make_mesh(f'{name} needles / {tier}',foliage,(.10,.24,.12,1))]


def encode(obj):
    mesh=obj.data
    mesh.calc_loop_triangles()
    loops=mesh.uv_layers.active.data
    index={}
    xyz, normals, tex, indices = [], [], [], []
    for face in mesh.loop_triangles:
        row=[]
        for i in face.loops:
            k=mesh.loops[i].vertex_index
            uv=tuple(loops[i].uv)
            key=(k,*uv)
            if key not in index:
                index[key]=len(xyz)
                v=mesh.vertices[k]
                xyz.append(tuple(v.co))
                normals.append(tuple(v.normal))
                tex.append(uv)
            row.append(index[key])
        indices.append(row)
    return codec['coastal'](codec['arrays'](xyz,normals,tex,indices))


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--editable',type=Path)
    ap.add_argument('--source',type=Path)
    ap.add_argument('--output-dir',default=OUT,type=Path)
    args=ap.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    if args.source:
        bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()),load_ui=False)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        for name in forms:
            for near in (True,False):
                grow_crown(name,'near' if near else 'far')
    if args.editable:
        bpy.ops.wm.save_as_mainfile(filepath=str(args.editable.resolve()),compress=True)
    for tier in ('near','far'):
        data=[encode(bpy.data.objects[f'{name} {role} / {tier}'])
              for name in forms for role in ('wood','needles')]
        pack=struct.pack('<4sIIII',b'ALHM',*map(len,data))+b''.join(data)
        file=args.output_dir/f'hemlock-{tier}.bin.gz'
        file.write_bytes(gzip.compress(pack,mtime=0))
        print(tier,file.stat().st_size,[struct.unpack_from('<I',blob,8)[0]//3 for blob in data])


if __name__=='__main__':
    main()
