"""Author redcedar, Douglas-fir and alder cohorts in Blender.

Blender -b -t 4 --factory-startup --python-exit-code 1 --python tools/alder-interior/bake-canopy.py -- --editable /path/to/canopy.blend
The game scales these unit stocks by stand height/diameter, in metres.
"""
from pathlib import Path
from math import cos, sin, exp, tau, sqrt
from random import Random
import argparse
import gzip
import struct
import sys
import runpy

import bpy
from mathutils import Vector as V

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets/terrain/woodland-v98'
codec = runpy.run_path(str(ROOT / 'tools/alder-interior/bake-hemlock.py'))
up = V((0, 0, 1))
forms = ('western redcedar', 'edge Douglas-fir', 'veteran Douglas-fir', 'wet hemlock', 'open alder')
# Stem seed, living crown base, brush reach, limbs, trunk radius and apical lean
habit = [(63319,.237,.281,66,.0153,.028),(38191,.165,.272,56,.013,-.011),
         (66171,.329,.303,65,.0157,.035),(71537,.202,.277,68,.0153,-.022)]
tiers = ['near','mid','far']


def horiz(a):
    return V((cos(a),sin(a),0))


def timber(dst, path, radii, n):
    """Transport one frame along the whole piece of timber, including its tip."""
    verts, uv, faces = dst
    d = (path[1]-path[0]).normalized()
    side = d.cross(horiz(2.514)).normalized()
    for j,p in enumerate(path):
        d = (path[min(j+1,len(path)-1)]-path[max(j-1,0)]).normalized()
        side = (side-side.dot(d)*d).normalized()
        other = d.cross(side)
        index = len(verts)
        # A sub-pixel terminal ring collapses to a true conical tip.
        # Retain the parent ring and contact axis at every distance.
        if n==3 and j==len(path)-1 and radii[j]<.0008:
            verts.append(p)
            uv.append((.5,max(.001,min(1,p.z*.88+.072))))
            for k in range(n):
                faces.append((index-n-1+k,index-n+k,index))
            return
        for k in range(n+1):
            a = k*tau/n
            r = radii[j]
            if n>=6 and p.z<.14:
                r *= 1+(.15+.70*(.5+.5*cos(4*a+.73*j))**2)*max(0,1.-max(p.z+.01,0)/.13)**2
            verts.append(p+(side*cos(a)+other*sin(a))*r)
            uv.append((k/n, max(.001,min(1,p.z*.88+.072))))
            if j and k:
                b=index+k
                faces.append((b-n-2,b-n-1,b,b-1))
    base=index-(len(path)-1)*(n+1)
    if n>=6:
        faces.append(tuple(range(base+n-1,base-1,-1)))


def fan(dst, origin, delta, half, twist, arch, tile, articulated, broad=False):
    """Shoot sprays follow a cambered midrib with independently rolled tips."""
    verts, uv, faces = dst
    axis = delta.normalized()
    right = axis.cross(up).normalized()
    above = right.cross(axis)
    rows = (0.,.52,1.) if articulated else (0.,1.)
    for j,t in enumerate(rows):
        bend=twist+.78*(t-.32)*(1 if tile%2 else -1)
        across = right*cos(bend)+above*sin(bend)
        normal = across.cross(axis)
        center = origin+delta*t+above*(4*t*(1-t)*arch)
        width = half*(.81+.24*sin(3.01*t))
        for i in (-1,0,1):
            v = center+across*(width*i)+normal*(width*(-.61*abs(i)+.21*i*sin(t*4.+twist)))
            if v.z<.09:
                v.z = .09-.034*(1.-exp((v.z-.09)/.034))
            verts.append(v)
            uv.append(((tile+.50+.485*i)/(4 if broad else 2),.017+.963*t))
        if j:
            b=len(verts)-6
            faces.extend(((b,b+1,b+4,b+3),(b+1,b+2,b+5,b+4)))


def conifer(kind,tier,wood,leaf):
    seed,base,radius,count,gauge,lean = habit[kind]
    cedar, young, old, hemlock = [kind==i for i in range(4)]
    near, far = tier=='near',tier=='far'
    r = Random(seed)
    phase=r.uniform(0,tau)
    def axis(y):
        f=max(0,y)
        return up*y+horiz(phase)*(lean*f*f+.013*sin(5.2*f)*f)+horiz(phase+1.5)*(
            (.036 if hemlock else .013)*max(0,f-.85)**2/.0225+.007*sin(8*f)*f)
    ys=[-.074,-.008,.024,.057,.12,.21,.34,.49,.61,.75,.86,.94,1.]
    if far: ys=[ys[j] for j in (0,1,3,5,7,9,10,12)]
    timber(wood,[axis(y) for y in ys],[gauge*(1.-.98*max(0,y))**.78 for y in ys],14 if near else 8 if not far else 6)
    if not far:
        for i in range(11 if old else 6):
            y=base*(.30+.69*i/(10 if old else 5))
            tip=axis(y)+horiz(i*2.4+phase)*(.027+.061*((i*3)%7)/6)-up*(.013+.026*sin(i*17)**2)
            timber(wood,[axis(y),tip],[.0033,.00071],3)
    for k in range(count):
        t=k/(count-1)
        y=base+(.982-base)*t+r.uniform(-.013,.013)
        a=2.399963*k+phase+r.uniform(-.45,.45)+.47*sin(t*13+phase)
        side=horiz(a+tau*.25)
        out=horiz(a)
        aperture=.5+.5*cos(a-phase-.54*sin(t*13))
        age=1.-t
        edge=.95-.45*exp(-((t-.38)/.14)**2)*aperture**2
        edge*=1.+.084*sin(8.*a+3.*t)+.110*sin(t*22.+phase)
        shoulder=(1.-t**(2.1 if old else 1.47 if hemlock else 1.21))**(.58 if old else .61 if cedar else .79)
        reach=radius*(.081+.92*shoulder)*edge*r.uniform(.81,1.15)
        if old:
            reach*=.71+.28*sin(3.47*t)+.08*aperture
        if k>count-5:
            reach=max(.022,reach*(.86 if old else .69))
        turn=r.uniform(-.25,.31)
        droop=(.31 if cedar else .235 if hemlock else .125)*age*r.uniform(.78,1.21)
        kick=(.21 if old else .09 if cedar else .14)*r.uniform(.5,1.43)
        def branch(u):
            rise=u*(-droop+.24*t*t)+u*u*u*kick-.46*age*u*(1-u)
            return axis(y)+reach*(out*u+side*(turn*u*u)+up*rise)
        d=.00045+reach*(.023 if old else .018)
        if far:
            timber(wood,[axis(y),branch(.94)],[d,.00046],3)
        elif near:
            timber(wood,[axis(y),branch(.36),branch(.76),branch(.98)],[d,d*.74,d*.35,.00045],3)
        else:
            timber(wood,[axis(y),branch(.47),branch(.93)],[d,d*.55,.0005],3)
        tint=k%2
        if far:
            # The lateral profile is still folded on the compact mesh.
            fan(leaf,branch(.12),branch(1.04)-branch(.12),.45*reach,1.03*cos(k*5.3),.026*reach,tint,False)
        else:
            fan(leaf,branch(.53),branch(1.06)-branch(.53),reach*.23,.83*sin(k*2.1),.044*reach,tint,near)
            fan(leaf,branch(.075),branch(.64)-branch(.075),reach*.27,-1.14*cos(k*2.1),.112*reach,1-tint,False)
        # Inclined leading twigs and pendulous laterals are separate groups.
        # Each joint is identical on all LODs, irrespective of skipped shoots.
        for j in range(9):
            flip=1 if (k+j)%2 else -1
            u=(.36,.48,.69,.19,.77,.32,.57,.82,.13)[j]+r.uniform(-.04,.04)
            angle=r.uniform(.63,1.24)
            s=reach*r.uniform(.43,.69)*(1.-.4*u)
            weight=r.uniform(.36,1.11)
            tip=(.12+.51*weight if j%4==2 else -(1.26 if cedar else 1.0 if hemlock else .74)*weight)
            delta=s*(out*cos(angle)+side*(flip*sin(angle))+up*(tip+.32*t))
            joint=branch(u)
            roll=flip*(.41+weight*.72)
            if far and (j>=1 or k%4==0) or tier=='mid' and j>=3:continue
            fan(leaf,joint,delta,s*(.90 if far else .70 if not near else .52),roll,.121*s,(k+j)%2,near and j<4)
            if near:
                if j<2:
                    timber(wood,[joint,joint+delta*.77],[.42*d,.00041],3)
                if j<4:
                    v=out*.78-side*(flip*.51)+up*((-.96 if (cedar or hemlock) else -.62)+.78*t)
                    fan(leaf,joint+delta*.41,s*.73*v,s*.32,-.62*roll,.077*s,(k+j+1)%2,False)
    # Pockets of secondary leaders start where a mature upper limb turns up.
    for i in range(19 if old else 14):
        y=.698+.267*i/(18 if old else 13)
        out=horiz(phase+i*2.4)
        spread=(1.-y)*.30+.028
        shoot=axis(y)+out*spread+up*.016
        if not far:timber(wood,[axis(y),shoot],[.002,.0007],3)
        fan(leaf,axis(y),shoot-axis(y)+up*.032,spread*.68,.56*sin(i),.014,i%2,near)
        if not far:
            fan(leaf,shoot,horiz(phase+i*2.4-.39)*spread*.53+up*.054,spread*.54,-.77,.01,(i+1)%2,near)
    for i in range(11):
        y=.842+i*.014
        h=.078-i*.0044
        fan(leaf,axis(y),h*(horiz(phase+i*2.4)+up*.85),.55*h,.81*sin(i*4.17),h*.13,i%2,near)


def alder(tier,wood,leaf):
    """Re-sprouting red alder. Three ascending stems break into sunward fans."""
    r=Random(53268)
    near,far=tier=='near',tier=='far'
    timber(wood,[up*y for y in [-.081,.021,.163,.25]],[.027,.023,.018,.012],9)
    for i in range(3):
        a=i*2.399+.33
        def trunk(t):
            return up*(.145+(.762-.074*i)*t)+horiz(a)*(.21*t**.74)+horiz(a+.91)*(.071*t*sin(5.9*t+.81*i))
        timber(wood,[trunk(t) for t in [0,.19,.47,.66,.86,1]],[.015,.013,.011,.008,.005,.001],6 if near else 4)
        for k in range(14):
            t=.09+.90*k/13
            az=a+(-1)**k*r.uniform(.51,1.92)
            reach=r.uniform(.17,.26)*(1.-.56*t**3)
            start=trunk(t)
            bend=start+reach*(horiz(az)*.62+up*.52)
            tip=bend+reach*(horiz(az+.15)*.32+up*.67)
            timber(wood,[start,bend,tip] if not far else [start,tip],[.0055,.003,.00053] if not far else [.0055,.00063],4 if near else 3)
            for j in range(8):
                flip=1 if (k+j)%2 else -1
                p=bend.lerp(tip,j*.11)
                ang=az+flip*r.uniform(.55,1.65)
                span=r.uniform(.115,.18)*(.75+.28*sin(k*2.13)**2)
                direction=horiz(ang)+up*r.uniform(.18,1.07)
                if far and j>=3 or tier=='mid' and j>=5:continue
                if near and j<3:timber(wood,[p,p+direction*span*.54],[.0022,.00037],3)
                fan(leaf,p,direction*span,span*(.90 if far else .63 if near else .84),.82*flip,span*.22,(k+j+i)%4,near,True)


def material(name,image,roughness,alpha):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    nt=m.node_tree
    bs=nt.nodes.get('Principled BSDF')
    node=nt.nodes.new('ShaderNodeTexImage')
    node.image=bpy.data.images.load(str(image),check_existing=True)
    if not node.image.packed_file: node.image.pack()
    nt.links.new(node.outputs['Color'],bs.inputs['Base Color'])
    if alpha:nt.links.new(node.outputs['Alpha'],bs.inputs['Alpha'])
    bs.inputs['Roughness'].default_value=roughness
    return m


def bake():
    parser=argparse.ArgumentParser()
    parser.add_argument('--editable',type=Path)
    parser.add_argument('--output',type=Path,default=OUT)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats=[material(label,img,rough,coverage) for label,img,rough,coverage in [
       ('Pine bark',OUT.parent/'pine-bark.webp',.94,False),
       ('Fir laterals',OUT/'fir-laterals.webp',.85,True),
       ('Alder bark',OUT.parent/'port-industrial/street-tree-bark.webp',.92,False),
       ('Alder sprays',OUT/'alder-boughs.webp',.81,True)]]
    for tier in tiers:
        stream=[]
        for i,name in enumerate(forms):
            wood,leaf=([],[],[]),([],[],[])
            if i==4: alder(tier,wood,leaf)
            else: conifer(i,tier,wood,leaf)
            for part,data in enumerate([wood,leaf]):
                label='needles' if part else 'wood'
                obj=codec['make_mesh'](name+' / '+tier+' / '+label,data,(.29,.39,.22,1.))
                obj.data.materials[0]=mats[part+(2 if i==4 else 0)]
                obj.location=(1.58*i,tiers.index(tier)*1.9,0)
                stream.append(codec['encode'](obj))
        header=struct.pack('<4sII',b'ALPN',len(stream),sum(map(len,stream)))
        data=header+struct.pack('<'+'I'*len(stream),*map(len,stream))+b''.join(stream)
        dest=args.output/('canopy-'+tier+'.bin.gz')
        dest.write_bytes(gzip.compress(data,compresslevel=9,mtime=0))
        print(dest.name,len(data),'bytes',dest.stat().st_size,'compressed')
    if args.editable:
        args.editable.parent.mkdir(parents=True,exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(args.editable.resolve()),compress=True)


if __name__=='__main__':
    bake()
