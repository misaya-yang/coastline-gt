"""Editable Red Mesa resistant beds, intersecting joints and debris lobes."""
from argparse import ArgumentParser
import gzip
from math import floor
from pathlib import Path
from random import Random
import runpy
import sys

import bpy
from mathutils import Vector, Quaternion
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parent
rig = runpy.run_path(str(ROOT / 'river-terraces.py'))
from east_valley import joint, palette
ease, mix = rig['smooth'], rig['mix']
rock = runpy.run_path(str(ROOT / 'salt_return.py'))['source_cliff']()

# Survey metres along strike, offset of resistant member, cornice elevation.
# Each cut has an independent plan, joint network and surviving cap lengths.
MEMBERS = (
    ('Lenticular sandstone',
     ((-78,9,0),(-64,3,13),(-55,-6,25),(-49,-4,26),(-40,6,17),(-34,8,10),
      (-25,1,29),(-17,-4,33),(-7,-7,32),(3,-1,29),(15,5,12),(23,-1,22),
      (34,-4,27),(46,5,23),(61,6,17),(78,13,0)),
     ((-60,3,.35,.23),(-36,9,.68,-.42),(-23,2,.3,-.12),(-9,3,.42,.21),
      (12,7,.71,.37),(26,3,.25,-.21),(42,4,.47,-.18),(56,6,.44,.32))),
    ('Split crown',
     ((-91,8,0),(-73,-3,18),(-57,-5,20),(-37,7,10),(-26,1,17),(-20,3,38),
      (-14,-2,42),(-7,-5,43),(2,4,23),(9,7,18),(18,4,33),(25,-4,38),
      (28,-5,36),(40,5,12),(51,1,13),(64,-4,22),(75,-1,21),(91,11,0)),
     ((-75,3,.29,-.22),(-46,5,.52,.36),(-32,6,.72,.32),(-15,2,.22,.06),
      (5,6,.61,-.37),(15,2,.34,-.31),(32,4,.28,.08),(43,9,.71,.57),(66,3,.41,-.19))),
    ('Slipped fault block',
     ((-64,4,0),(-49,5,13),(-42,0,14),(-27,-6,18),(-21,-5,20),(-13,-2,20),
      (5,8,6),(14,-1,12),(21,-5,16),(33,-6,17),(42,-1,18),(49,6,8),(64,5,0)),
     ((-48,2,.42,.22),(-33,4,.50,.49),(-19,2,.22,.17),(0,6,.61,-.42),
      (17,4,.25,.50),(30,2,.27,-.39),(46,6,.42,.42))),
    ('Shale runout',
     ((-56,0,0),(-47,-2,3),(-38,-6,6),(-26,-7,6),(-16,-2,8),(-8,2,5),
      (7,4,4),(14,2,5),(27,-4,9),(32,-3,8),(39,1,3),(46,4,3),(56,3,0)),
     ((-46,3,.47,.22),(-33,2,.41,-.16),(-17,3,.38,.13),(-3,6,.74,-.28),
      (11,3,.32,.34),(22,4,.47,.18),(38,5,.64,-.14))),
)


def profile(nodes, x):
    for a, b in zip(nodes, nodes[1:]):
        if x <= b[0]:
            p = (x-a[0])/(b[0]-a[0])
            return mix(a[1], b[1], p), mix(a[2], b[2], p)
    return nodes[-1][1:]


def rock_window(x, height, seed):
    # Frontal slices through Namaqualand Cliff 02, never a displaced photograph.
    u = (x + seed) / 20.23
    h = height / 6.04 + .19 * joint(x*.14, seed*.29)
    a = (u - floor(u) - .5) * (-.91 if floor(u) % 2 else .91)
    b = .035 + .24 * abs(2 * (h * .5 - floor(h * .5)) - 1)
    hit = rock.ray_cast(Vector((a, 1, b)), Vector((0, -1, 0)), 1.69)[0]
    return 0 if hit is None else (hit.y - .059) * 16.4 * ease(.46, .28, abs(a))


def column(index, x, low):
    _, plan, joints = MEMBERS[index]
    terminal = plan[-1][0]
    inside = ease(0, 12, terminal-abs(x))
    centre, height = profile(plan, x)
    small = index == 3
    unit = [.94, 1.1, .78, .45][index]
    strike = x + 301*index
    throw = joint(.043*strike, 1.67)
    block = joint(.144*strike, 3.1)
    step = ease(-.18, .12, block)
    # Oblique joints run down to the same creek heads that feed the soil fans.
    openings = [item for item in joints if abs(x-item[0]) < 27]
    breach = max((amount*ease(1.37, .22, abs(x-source)/width)
                  for source, width, amount, drift in openings), default=0)
    # A resistant cap fails along irregular block edges. Its almost level
    # surviving parts are interrupted by deep, narrow shoulders of the joint.
    fracture = joint(.077*strike+.19*throw, .65)
    gouge = ease(.14,.016,abs(fracture+.16*block))
    cutter = ease(-.048,.04,fracture)
    rim = round(height/(4.8*unit))*4.8*unit
    height = mix(height, rim, .78*ease(6,17,height/unit))
    wear = .21*breach + .22*gouge + .07*(1-cutter)
    height = max(.3, height*(1-wear) + unit*(2.5*throw + 1.81*block - 1.17*step))
    toe = min(.68*height, unit*(6.7+3.5*throw+4.1*breach+1.88*block))
    face = centre + (3.75*block + 2.82*step + 3.65*breach + 2.33*gouge - 1.92*cutter) * unit
    row = []

    def vertex(y, z, bed, water, gravel, oxide, fade):
        z = mix(-2.5, z, inside*fade)
        mineral = palette((.307, .147, .072), (.117, .042, .021), min(1, max(0, oxide)))
        soil = palette((.360, .202, .10), (.219, .095, .047), gravel)
        colour = palette(soil, mineral, bed)
        tint = .98 - .23*water + .18*joint(.31*strike, .38*z)
        row.append(((x, y, z), tuple(c*tint for c in colour), bed, water, gravel))

    # Coalescing deposits. A deep joint leaves a concave slot between two
    # diverging debris levees. The point sampled at the toe stays continuous.
    n = 7 if low else 13
    for j in range(n+1):
        t = j/n
        y = mix(-23 if not small else -16, face, t)
        coarse = joint(.145*strike + .065*y, .134*y)
        grit = joint(.4*strike, .39*y)
        scour = levee = 0
        for source, width, amount, drift in openings:
            q = (x-source) - (face-y)*drift*1.7 - 1.15*coarse
            breadth = width*(2.2-1.65*t) + 1.
            dx = abs(q)/breadth
            scour = max(scour, ease(.75, .02, dx)*amount)
            levee = max(levee, ease(.05, .65, dx)*ease(1.65, .85, dx)*amount)
        spread = ease(.03,.38,t)*ease(1.,.75,t)
        base = toe*t**1.42 + unit*spread*(2.67*levee-3.16*scour+1.74*coarse+1.12*grit)
        gravel = min(1., .31+.43*t+.42*coarse+.49*levee)
        vertex(y, base, .14*t, scour, gravel, .26, ease(0,.21,t))
    # The lower soft unit falls away beneath a harder projecting upper bed.
    # Cross-joints progress in height, independent of the apparent road grade.
    n = (9 if small else 15) if low else (18 if small else 32)
    for j in range(1,n+1):
        f = j/n
        h = mix(toe,height,f)
        rock_x = strike+.135*h+.78*joint(.19*strike,.21*h)
        drift = joint(.092*rock_x, 1.24+.019*h)
        gash = ease(.136,.012,abs(drift-.07))
        # Alternating recessive silt and harder roof layers have irregular
        # thickness. Bed heights stay in metres across neighbouring buttes.
        grade = h/unit + .028*x + .63*joint(.052*strike, h*.32)
        grain = joint(.043*strike, grade*.18)
        part = max(ease(1.32,.13,abs(grade-level)) for level in (6.2, 9.1, 14.7, 22., 26.1, 36.))
        lip = ease(.11,.36,grain)*ease(.74,.28,breach)
        body = ease(0,.18,f)
        failure = ease(.19,.54,breach)
        plane = 1.63*drift + gash*1.02 + part*(.35+.62*cutter) - lip*.61
        crag = rock_window(x, h, 11.69*index)
        fold = joint(.225*strike-.07*h,.48*h)
        shoulder = height*(.09+.12*throw) + failure*6.5
        y = face + shoulder*f + 1.19*ease(.88,1,f)*unit
        y += unit*body*(plane + .63*fold - .63*crag + .21*joint(.54*rock_x,.19*h))
        if index == 2:
            y += 6.23*ease(-26,6,x)*ease(34,17,x)*f
        water = min(1., .21*gash+.13*part+.26*breach)
        oxide = .16+.15*lip+.26*part+.11*step+.32*drift+.17*gash
        vertex(y, h, .81+.19*body, water, .06+.21*failure, oxide, 1)
    # Return face is another real cross section, so the same member can be
    # seen across the basin from a different arm of the road.
    rim = y
    n = 7 if low else 13
    for j in range(1,n+1):
        f = j/n
        y = rim + (31 + 8*throw)*f
        upper = ease(.80,.28,f)
        stain = joint(.11*strike,.19*y)
        h = height*(1-.46*ease(.24,.95,f)) + unit*(stain*2.6 + 1.65*throw)
        vertex(y,h,.37+.53*upper,.19*breach,.22,.24+.43*stain,ease(1,.36,f))
    return row


def sculpt(index, low):
    label, plan, _ = MEMBERS[index]
    span = 2*plan[-1][0]
    arrays = [[], [], [], [], [], []]
    cols = round(span/(2.14 if low else 1.04))
    for i in range(cols+1):
        row = column(index, span*(i/cols-.5), low)
        for j, data in enumerate(row):
            for lane, value in zip(arrays, data):
                lane.append(value)
            if i and j:
                a = (i-1)*len(row)+j-1
                arrays[5].append((a,a+len(row),a+len(row)+1,a+1))
    return arrays


# Splayed foot deposits in local metres. Each branch drains obliquely towards
# the road, carrying a pair of elevated, coarse gravel bars at its lower end.
DRAINS = (
    ((-32, 9, 4.7, 6), (-13, -6, 7.2, 9), (1, -12, 5.8, 11), (28, 9, 4.1, 8)),
    ((-22, 13, 5.5, 8), (-4, -4, 3.1, 10), (22, -17, 4.9, 13)),
    ((-33, -3, 3.2, 9), (-13, 16, 4.9, 11), (11, 7, 6.5, 8), (26, 4, 5.4, 12)),
)


def deposit(index, low, forms):
    channels = DRAINS[index]
    arrays = [[], [], [], [], [], []]
    points, colours, stone, runoff, debris, faces = arrays
    scale = (.52, .39, .46)[index]
    nx, ny = (38, 9) if low else (78, 18)
    for i in range(nx+1):
        x = 94*(i/nx-.5)
        for j in range(ny+1):
            v = j/ny
            noise = joint(.087*x, v*4.4+index)
            crumb = joint(.39*x+index, 11*v)
            y = 18*v + 1.39*joint(.081*x, index) + .69*noise
            ramp = ease(.01,.66,v)
            leave = ease(1., .68,v) * ease(.0,.19,v) * ease(47.,37.,abs(x))
            coarse = cut = rise = 0.
            for source, drift, uplift, width in channels:
                t = 1-v
                d = abs(x-source-drift*t-1.47*noise)/(width*(.39+.64*t))
                cut = max(cut, ease(.48,.02,d))
                bar = ease(.07,.57,d)*ease(1.75,.52,d)
                coarse = max(coarse,bar)
                rise = max(rise, uplift*(.76*bar+.31*ease(1.57,.25,d)))
            floor_h = (.77*rise+.64)*(.15+.76*ramp)
            relief = (floor_h*(1.-.91*cut) + .71*noise+.52*crumb)*scale
            height = mix(-.63, max(.16,relief), leave)
            points.append((x,y,height))
            fraction = max(.03,min(.98,.27+.56*coarse+.41*crumb+.15*ramp))
            pigment = palette((.37,.215,.104),(.227,.103,.052),fraction)
            colours.append(tuple(c*(1+noise*.29+.21*crumb) for c in pigment))
            stone.append(.09+.21*coarse)
            runoff.append(.59*cut)
            debris.append(fraction)
            if i and j:
                a = (i-1)*(ny+1)+j-1
                faces.append((a,a+ny+1,a+ny+2,a+1))
    # Cast onto the triangulated host, including its sloping foot. The two
    # tiers use the same seed, rock scale, position, and rejection envelope.
    surface = BVHTree.FromPolygons(points,faces)
    up = Vector((0,0,1))
    rng = Random(8819 + index*137)
    occupied = []
    for source, drift, uplift, width in channels:
        for i in range(44):
            lower = rng.random()
            v = .78-.65*lower
            size = rng.uniform(1.67,3.77) if i<6 else rng.uniform(.33,1.61)
            size *= 1.14-.46*lower
            x = source+drift*(1-v)+width*rng.uniform(-1.25,1.25)
            y = v*18+rng.uniform(-1.7,1.7)
            style = rng.randrange(4,6) if size>2.1 else rng.randrange(4)
            angle, tint = rng.uniform(-3,3),rng.uniform(.46,1.02)
            if y<1.69+size*.5 or y>15 or abs(x)>41 or (low and size<1.43):
                continue
            if any((x-a)**2+(y-b)**2<(.39*(c+size))**2 for a,b,c in occupied):
                continue
            loc, n, _, _ = surface.ray_cast(Vector((x,y,12)), -up, 14)
            if loc is None or n.z<.55 or loc.z<.05:
                continue
            verts, triangles, top = forms[style]
            rotation = up.rotation_difference(n) @ Quaternion(up,angle)
            pivot = loc-n*(top*size*.54+.085)
            rocks = [pivot+rotation@(p*size) for p in verts]
            gaps = []
            for p in rocks:
                bed = surface.ray_cast(Vector((p.x,p.y,12)), -up, 14)[0]
                if bed is not None:
                    gaps.append(p.z-bed.z)
            if not gaps or max(gaps)<.12:
                continue
            drop = max(0,min(gaps)+.31)
            offset = len(points)
            for p, original in zip(rocks,verts):
                points.append((p.x,p.y,p.z-drop))
                value = tint*(.55+.58*ease(.12,.72,original.z/top))
                colours.append(tuple(value*c for c in (.271,.129,.067)))
                stone.append(1.)
                runoff.append(.05)
                debris.append(.08)
            faces.extend(tuple(offset+j for j in tri) for tri in triangles)
            occupied.append((x,y,size))
    return arrays


def build(args):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    bpy.context.scene['Source'] = 'Coastline GT / Poly Haven Namaqualand Cliff 02. CC0 1.0'
    material = bpy.data.materials.new('Gypsum, sandstone and weathered marl')
    nodes = material.node_tree.nodes
    surface = nodes.get('Principled BSDF')
    surface.inputs['Roughness'].default_value = .92
    vertex = nodes.new('ShaderNodeVertexColor')
    vertex.layer_name = 'Bedding pigment'
    material.node_tree.links.new(vertex.outputs['Color'], surface.inputs['Base Color'])
    args.out.mkdir(exist_ok=True, parents=True)
    for low in (False,True):
        tier = 'low' if low else 'high'
        collection = bpy.data.collections.new(tier)
        bpy.context.scene.collection.children.link(collection)
        packed = []
        for index,(label, profile, _) in enumerate(MEMBERS):
            span = (2*profile[-1][0], 68)
            mesh = rig['make'](label+' / '+tier,sculpt(index,low),span,0,collection,material,0)
            collection.objects[mesh.name].location = (0,index*93,0)
            packed.append(rig['pack_with_occlusion'](mesh,[mesh]))
            print(label, tier, len(mesh.vertices), len(mesh.loop_triangles))
        forms = rig['clast_forms'](low)
        for i in range(len(DRAINS)):
            name = f'Flash flood deposit {i+1} / {tier}'
            mesh = rig['make'](name,deposit(i, low, forms),(94,18),0,collection,material,0)
            collection.objects[mesh.name].location = (0,390+i*24,0)
            packed.append(rig['pack_with_occlusion'](mesh,[mesh]))
            print(name, len(mesh.vertices), len(mesh.loop_triangles))
        collection.hide_viewport = low
        output = args.out / ('strike-'+tier+'.bin.gz')
        output.write_bytes(gzip.compress(b'RTM1'+bytes([len(packed)])+b''.join(packed),mtime=0))
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(args.blend),compress=True)


if __name__ == '__main__':
    parser = ArgumentParser()
    parser.add_argument('--blend', required=True, type=Path)
    parser.add_argument('--out', type=Path, default=Path('assets/terrain/desert-survey'))
    build(parser.parse_args(sys.argv[sys.argv.index('--')+1:]))
