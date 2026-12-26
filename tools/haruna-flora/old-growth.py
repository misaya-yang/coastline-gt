"""Create the upper Haruna woodland and rock-foot models in Blender."""
from math import cos,pi,sin,tau
from pathlib import Path
import gzip
import random
import struct
import sys

import bpy
from mathutils import Vector

sys.path.insert(0,str(Path(__file__).resolve().parent))
from bake import Model, make_material, polar
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'haruna-geology'))
from watershed import scan_depth

ROOT=Path(__file__).resolve().parents[2]/'assets'/'terrain'


def tree(kind,light):
    rng=random.Random(32708+kind*671)
    wood,leaves=Model(),Model()
    radius=[.016,.017,.021,.019][kind]
    soils=[.18,.32,.31,.23][kind]
    lean=[.029,.083,.137,.245][kind]
    base_angle=rng.uniform(0,tau)
    needles=kind<2
    def stem(h):
        return polar(base_angle+h*.74,lean*max(0,h)**1.9+.010*sin(h*12),h)
    rings=[-.071,.022,.083,.18,.34,.53,.72,.88,1.02]
    wood.tube([stem(h) for h in rings],
        [radius*x for x in [1.46,1.32,.92,.81,.695,.523,.388,.242,.044]],5 if light else 13,base_angle)
    for i in range(4 if light else 7):
        az=base_angle+i*2.39996
        run=rng.uniform(.073,.14)*(1.0+kind*.065)
        fork=[stem(.049),polar(az-.10,run*.32,.022),polar(az,run*.62,-.019),polar(az+.23,run,-.142)]
        wood.tube(fork,[radius*.54,radius*.43,radius*.22,.004],3 if light else 6,az)
    if kind==1:
        # Older self-pruned sugi retains broken pegs and an exposed bole.
        for i in range(6):
            h=.13+i*.064
            a=base_angle+i*2.39996
            start=stem(h)
            wood.tube([start,start+polar(a,.041,.014),start+polar(a-.21,.073,-.016)],
                     [.014,.012,.006],4 if light else 7,a)
    # Close up the empty tiers on the two conifers. Divide the same
    # branchlet budget between more primary whorls and shorter forks.
    count=[29,24,13,12][kind]
    for i in range(count):
        branch=random.Random(6907+391*kind+713*i)
        progress=i/(count-1)
        h=soils+(.983-soils)*progress+branch.uniform(-.018,.018)
        angle=base_angle+i*2.39996+branch.uniform(-.26,.26)
        # Deciduous lower limbs curve towards the nearest skylight. Unlike
        # the older, open sugi bole, an oak carries several crown lobes.
        lobe=.94+.22*cos(angle*2.7+base_angle)
        profile=(1-.89*progress)**.55 if needles else (.54+.46*sin(pi*(.075+.91*progress)))**.77
        diameter=[.29,.32,.45,.50][kind]*profile*branch.uniform(.78,1.20)
        if not needles:
            diameter*=lobe
        else:
            diameter*=.88+.14*sin(angle*2+base_angle)+.13*cos(9*progress-angle)
        # An asymmetric mature canopy follows the prevailing opening.
        diameter*=1-([.19,.32,.24,.33][kind])*(.5+.5*cos(angle-base_angle-.8))**2
        lower,upper=next((a,b) for a,b in zip(rings,rings[1:]) if a<=h<=b)
        start=stem(lower).lerp(stem(upper),(h-lower)/(upper-lower))
        opening=branch.uniform(-.34,.37)
        arch=branch.uniform(.15,.53)
        elbow=start+polar(angle-.16,diameter*.36,diameter*(-.23 if needles else .24+opening*.49))
        bend=start+polar(angle+.06,diameter*.71,diameter*(-.24+opening*.38 if needles else arch+.035))
        tip=start+polar(angle+.23+opening,diameter,diameter*(opening*.53-.18 if needles else arch+.20)+.031)
        taper=radius*(.58-.38*progress)*(1 if needles else 1.42)
        radii=[taper,taper*.67,taper*.32,.002]
        if light:
            radii=[max(r,.00265) for r in radii]
        wood.tube([start,elbow,bend,tip],radii,4 if light else 7,angle)
        forks=4 if needles else 6
        for twig in range(forks):
            if light and (twig in (1,3) if needles else twig in (1,4)):
                continue
            shoot=random.Random(693+5221*kind+937*i+121*twig)
            a=(twig+.51)/forks
            socket=elbow.lerp(bend,2*a) if a<.5 else bend.lerp(tip,2*a-1)
            side=angle+(-1 if twig%2 else 1)*shoot.uniform(.43,1.31)
            span=min(.141 if needles else .16,diameter*(1.04 if needles else .81))*shoot.uniform(.78,1.26)
            rise=span*(shoot.uniform(-.81,.49)+.48*progress) if needles else span*shoot.uniform(-.64,1.08)
            end=socket+polar(side,span,rise)
            # Every surviving shoot needs its own woody support. Reduced
            # crowns omit twigs 1 and 4 as a unit, never just the stem.
            # Keep the terminal at pixel scale on the distant silhouette.
            base,tip_radius=(.0042,.0024) if light else (.002,.0011)
            wood.tube([socket,end],[max(base,taper*.28),tip_radius],3 if light else 4,side)
            for blade in range(5):
                a=(blade+.58)/5
                foot=socket.lerp(end,a)
                twist=side+(-1 if blade%2 else 1)*shoot.uniform(.39,1.59)
                length=span*shoot.uniform(.67,1.25)*(1.26 if light else 1)
                lift=length*(shoot.uniform(-.96,.57)+.48*progress+(.31 if blade==4 else 0.))
                roll=shoot.uniform(-1.14,1.16) if needles else shoot.uniform(-1.21,1.21)
                if light and blade%2:
                    continue
                if needles:
                    leaves.shoot(foot,foot+polar(twist,length,lift),length*.74,roll,(i+blade)%2,2,light)
                else:
                    leaves.shoot(foot,foot+polar(twist,length*1.14,lift),length*.71,roll,(i+twig+blade)%4,4,light)
            # Extend the terminal spray over its twig to cover the alpha margin.
            if light:
                leaves.shoot(end.lerp(socket,.23),end+polar(side,span*.77,span*.30),span*.48,.28,i%(2 if needles else 4),2 if needles else 4,True)
    if needles:
        # Living terminal growth on the upper stem between the last whorls.
        # Both tiers use identical forks and the same uphill/downhill reach.
        for k in range(21):
            h=.748+.248*k/21
            lower,upper=next((a,b) for a,b in zip(rings,rings[1:]) if a<=h<=b)
            root=stem(lower).lerp(stem(upper),(h-lower)/(upper-lower))
            angle=base_angle+2.39996*k+.27*cos(k*1.7)
            length=(.128-.0044*k)*(.87+.16*sin(k*.91))
            bud=root+polar(angle,length,.48*length+.018)
            leaves.shoot(root,bud,.81*length,.88*cos(k*1.43),k%2,2,light)
    return wood,leaves


def ledge(variant,light,sample):
    rock=Model()
    # Layer thickness, rim recession and a broken top. Coordinates are
    # restrained by the field survey; the bases are below the terrain.
    rims=([-0.21,0.09,.43,.66,.98] if variant==0 else [-.24,-.04,.19,.44,.76])
    for bed,(base,top) in enumerate(zip(rims,rims[1:])):
        if light and bed==1:
            continue
        depth=.44+.058*sin(bed*1.86+.79*variant)-.021*bed
        shift=.19*sin(1.54*bed+variant*.84)-.11*bed
        count=8 if light else 14
        for row,profile in enumerate([.88,1.0,.78]):
            for i in range(count):
                a=tau*i/count
                relief=sample((i+.5)/count,(bed+.43)/4)*.64
                chips=.94+.127*sin(a*3+.39*bed)+.061*cos(a*5-.31*variant)
                near=cos(a)*(.87-.06*bed)*profile*chips+shift
                across=sin(a)*depth*profile*chips
                h=base+(top-base)*[0,.24,.94][row]+.089*sin(a*2.2+bed*.65)+relief
                point=Vector((near,across,h))
                normal=Vector((cos(a)*.56,sin(a),[-.10,.08,.56][row])).normalized()
                rock.vertex(point,normal,(i/count,(bed+row*.35)/5+.01))
        o=len(rock.points)-3*count
        for k in range(2):
            for i in range(count):
                a=o+k*count+i
                b=o+k*count+(i+1)%count
                rock.tris.extend([(a,b,b+count),(a,b+count,a+count)])
        middle=len(rock.points)
        rock.vertex(Vector((shift,-.034,top+.035)),Vector((0,0,1)),(.49,(bed+.79)/5))
        for i in range(count):
            rock.tris.append((o+2*count+i,o+2*count+(i+1)%count,middle))
    return rock


def duff(light):
    rng=random.Random(7373)
    bulk=Model()
    n=11 if light else 23
    rough=[rng.uniform(.77,1.18) for _ in range(n)]
    for j,(radius,h) in enumerate([(.26,.125),(.64,.087),(1,-.069)]):
        for i in range(n):
            a=i*tau/n
            x=radius*cos(a)*rough[i]
            y=radius*sin(a)*rough[i]*.54
            lift=h+.053*sin(4*a+.6*j)
            bulk.vertex(Vector((x,y,lift)),Vector((.28*cos(a),.28*sin(a),1)).normalized(),(.5+.47*x,.5+.70*y))
    for j in range(2):
        for i in range(n):
            a=j*n+i
            b=j*n+(i+1)%n
            bulk.tris.extend([(a,a+n,b+n),(a,b+n,b)])
    center=len(bulk.points)
    bulk.vertex(Vector((.02,-.031,.15)),Vector((0,0,1)),(.5,.5))
    for i in range(n):
        bulk.tris.append((center,i,(i+1)%n))
    return bulk


def main():
    out,assets=(Path(v).resolve() for v in sys.argv[sys.argv.index('--')+1:])
    out.mkdir(parents=True,exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    mats=[make_material('Cedar bark / CC0 bark proxy',ROOT/'pine-bark.webp',False),
          make_material('Cedar branchlets / CC0 twig photograph',ROOT/'woodland-v98/fir-sprays.webp',True),
          make_material('Broadleaf bark / CC0 atlas',ROOT/'port-industrial/street-tree-bark.webp',False),
          make_material('Oak and shrubby leaves / CC0 atlas',ROOT/'haruna-flora/hardwood-shoots.webp',True),
          make_material('Fractured andesite / CC0 Rock Face',ROOT/'regions/bedrock-albedo.webp',False),
          make_material('Damp forest litter / CC0 Forest Leaves 02',ROOT/'woodland-v98/leaf-litter-color.webp',False)]
    scan=scan_depth()
    crowns=[]
    for light in [False,True]:
        items=[]
        for kind,name in enumerate(['Closed juvenile sugi','Self-pruned older sugi','Open-grown mizunara oak','Forked shade maple']):
            stem,sprigs=tree(kind,light)
            # Scale both meshes against the same living tip. An oak was
            # previously up to 43% taller than its prescribed planting height.
            if not light:
                crowns.append((sprigs,1.018/max(p[2] for p in sprigs.points)))
            canopy,height_scale=crowns[kind]
            stem.height_scale(height_scale)
            sprigs.height_scale(height_scale)
            sprigs.crown_exposure(canopy)
            items.extend([(name+' / bole and buttresses',stem,mats[2*(kind>=2)],(kind*2,0,0)),
                          (name+' / branchlets and foliage',sprigs,mats[1+2*(kind>=2)],(kind*2,0,0))])
        for kind in range(2):
            items.append((f'Andesite contact {kind+1}',ledge(kind,light,scan),mats[4],(2+kind*2,2.3,0)))
        items.append(('Scalloped wet litter apron',duff(light),mats[5],(0,2.3,0)))
        packed=bytearray()
        for label,form,mat,location in items:
            data=form.pack()
            packed.extend(struct.pack('<I',len(data)))
            packed.extend(data)
            if not light:
                ob=form.mesh(label,mat)
                ob.location=location
                for p in ob.data.polygons:
                    p.use_smooth=True
        (assets/('old-growth-low.bin.gz' if light else 'old-growth-high.bin.gz')).write_bytes(gzip.compress(packed,compresslevel=9,mtime=0))
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'haruna-woodland-closes.blend'))


if __name__=='__main__':
    main()
