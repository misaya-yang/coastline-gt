"""Model and bake the six Ligurian districts, using the game's rendered datum.

blender -b -t 4 --python tools/ginestre/tour-models.py -- SITE.json ASSET_DIR EDITABLE.blend
The .blend has metre-scale editable meshes, palettes and district collections.
The runtime buffers preserve the Blender corner normals, vertex colors and UVs.
"""
from array import array
from collections import defaultdict
from bisect import bisect_right
from math import atan2, cos, exp, floor, hypot, pi, sin, sqrt
from pathlib import Path
from random import Random
from gzip import GzipFile
import json
import struct
import sys

import bpy
from mathutils import Vector
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
from vallone_houses import build_vallone_house, build_belfry, roof_planes, moulding, TILE


STYLE = ('Bedded flysch', 'Ashlar and slate', 'Lime render', 'Terracotta',
         'Painted fittings', 'Packed ground', 'Foliage and bark', 'Cistern water',
         'Photographic lime plaster', 'Scanned pan tiles')
ROUGHS = (.94, .91, .94, .88, .79, .99, .96, .37, .94, .88)
TREE_KIND = {'vine':0,'filtri-vine':0,'pine':1,'olive':2,'oak':3,'chestnut':4,'cypress':5,'maquis':6,
             'villa-pine':1,'villa-olive':2,'fonti-maquis':7}


def foce_cell(x,z):
    # The unbroken seaward street stands on the same grade in both layouts.
    # Put the Grand-only cut between the two northern hamlets, never through
    # the portico or tiled houses on the shoulder at z = -611.
    if z > -365 and x < -115:
        return 'Fishing street'
    if z < -685 and x > 237:
        return 'Poggio'
    if x > 70 and z < -403:
        return 'Vineyards'
    return 'Marina'


def vallone_cell(x,z):
    if z>=471:
        return 'Belvedere'
    if x<303:
        return 'Rio'
    return 'Cascine'


def filtri_cell(x,z):
    if x<678 and z>248:
        return 'Filtri lower street'
    if z>187:
        return 'Filtri aqueduct village'
    if x>749:
        return 'Filtri east pastures'
    return 'Filtri wine road'


def sorgenti_cell(x,z):
    if z>-373:
        return 'Fonti upper orchards'
    return 'Fonti farmhouse basin'


def cala_cell(x,z):
    return 'Cala shoreline' if x < -253 else 'Cala high town'


def pietra_cell(x,z):
    return 'Lastre upper slope' if z < 424 else 'Lastre workings and orchard'


def fonti_cell(x,z):
    return 'Poggio delle Fonti' if z > 855 else 'Case della Costa Alta'


def sella_cell(x,z):
    if x > 217:
        return 'Sella upper orchard'
    if x > 111:
        return 'Sella sheltered farms'
    return 'Sella outer cape'


def valley_cell(x,z):
    if z > 210:
        return 'Vallone wooded bed'
    return 'Vallone strata' if x < 299 else 'Vallone high spur'


def rgb(hexadecimal, multiplier=1):
    def channel(n):
        v = n / 255
        return min(1, multiplier * (v / 12.92 if v < .04045 else ((v + .055) / 1.055) ** 2.4))
    return (*[channel((hexadecimal >> k) & 255) for k in (16, 8, 0)], 1)


class Datum:
    def __init__(self, spec, road_width):
        self.x, self.z, self.spacing, self.width, self.depth = spec['grid']
        self.y, self.road = spec['y'], spec['d']
        self.classic = spec.get('classicY')
        self.road_width = road_width
        self.slope = None

    def sample(self, values, x, z):
        u = min(self.width - 1.001, max(0, (x - self.x) / self.spacing))
        v = min(self.depth - 1.001, max(0, (z - self.z) / self.spacing))
        i, j = floor(u), floor(v)
        k = i + self.width * j
        a, b = u - i, v - j
        return ((1-b)*((1-a)*values[k] + a*values[k+1]) +
                b*((1-a)*values[k+self.width] + a*values[k+self.width+1])) * .01

    def ground(self, x, z):
        if not self.slope:
            return self.sample(self.y, x, z)
        xs,zs,y=self.slope['x'],self.slope['z'],self.slope['heights']
        i=min(len(xs)-2,max(0,bisect_right(xs,x)-1))
        j=min(len(zs)-2,max(0,bisect_right(zs,z)-1))
        u=(x-xs[i])/(xs[i+1]-xs[i])
        v=(z-zs[j])/(zs[j+1]-zs[j])
        k=j*len(xs)+i
        a,b,c,d=y[k],y[k+1],y[k+len(xs)],y[k+len(xs)+1]
        if (i+j)%2:
            value=a+(b-a)*u+(c-a)*v if u+v<=1 else d+(c-d)*(1-u)+(b-d)*(1-v)
        else:
            value=a+(d-c)*u+(c-a)*v if u<=v else a+(b-a)*u+(d-b)*v
        return value*.01

    def footing(self, x, z):
        y=self.ground(x,z)
        return min(y,self.sample(self.classic,x,z)) if self.classic else y

    def clear(self, x, z, reserve):
        return self.sample(self.road, x, z) > self.road_width + reserve


class Fabric:
    def __init__(self, seed, split_foce=False, farm_cells=None):
        self.rng = Random(seed)
        self.split_foce = split_foce
        self.farm_cells = farm_cells
        self.partition = foce_cell if split_foce else farm_cells
        self.building_cell = None
        self.meshes = defaultdict(lambda: [[], [], []])
        self.instances = defaultdict(list)
        self.smooth_vertices = defaultdict(dict)

    def face(self, style, points, colour, variation=1, smooth=False, corner_variation=None, uvs=None,
             roughness=None):
        vector = Vector(points[1]) - Vector(points[0])
        normal = vector.cross(Vector(points[2]) - Vector(points[0]))
        if normal.length_squared < 1e-10:
            return
        cell=self.building_cell or ''
        if not cell and self.partition:
            centroid_x=sum(p[0] for p in points)/len(points)
            centroid_z=sum(p[2] for p in points)/len(points)
            cell=self.partition(centroid_x,centroid_z)
        key=(style,cell)
        vertices, faces, shades = self.meshes[key]
        loops=[]
        junctions=self.smooth_vertices[key]
        for x,y,z in points:
            p=(x,-z,y)
            j=junctions.get(p) if smooth else None
            if j is None:
                j=len(vertices);vertices.append(p)
                if smooth:junctions[p]=j
            loops.append(j)
        tints=[rgb(colour,q) for q in corner_variation] if corner_variation else [rgb(colour,variation)]*len(loops)
        # Tint.a in this opaque batch is the multiplier for the base
        # roughness. Both the exported scene and the game read it.
        if roughness is not None:
            assert style==4 and 0<roughness<=ROUGHS[4]
            tints=[(*rgb[:3],roughness/ROUGHS[4]) for rgb in tints]
        shades.append((tints,smooth,uvs))
        faces.append(loops)

    def solid(self, style, turn, left, bottom, near, right, top, far, colour, variation=1):
        positions = [turn(x,y,z) for y in (bottom,top) for x,z in ((left,near),(right,near),(right,far),(left,far))]
        for i, face in enumerate(((0,1,2,3),(4,7,6,5),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0))):
            self.face(style, tuple(positions[j] for j in face), colour, variation*(.96+.02*(i%3)))

    def surfaces(self, name, collection, materials):
        for (index,cell), (vertices, faces, shades) in sorted(self.meshes.items()):
            if not faces:
                continue
            mesh = bpy.data.meshes.new(f'{name} • {cell} • {STYLE[index]}' if cell else f'{name} • {STYLE[index]}')
            if cell:
                mesh['spatial_cell']=cell
            mesh.from_pydata(vertices, [], faces)
            mesh.update()
            mesh.materials.append(materials[index])
            colour = mesh.color_attributes.new(name='Tint', type='FLOAT_COLOR', domain='CORNER')
            uv = mesh.uv_layers.new(name='Metre projection')
            for polygon, (tint, smooth, supplied_uvs) in zip(mesh.polygons, shades):
                polygon.use_smooth = smooth
                axis = max(range(3), key=lambda i: abs(polygon.normal[i]))
                for i,loop in enumerate(polygon.loop_indices):
                    x, north, y = mesh.vertices[mesh.loops[loop].vertex_index].co
                    u, v = ((-north,y),(x,y),(x,-north))[axis]
                    scale = [.26,.44,.30,.38,.33,.21,.19,.26,.46,.50][index]
                    uv.data[loop].uv = supplied_uvs[i] if supplied_uvs else (u*scale, v*scale)
                    colour.data[loop].color = tint[i]
            obj = bpy.data.objects.new(mesh.name, mesh)
            collection.objects.link(obj)
            yield index, mesh


def basis(x, z, az):
    c, s = cos(az), sin(az)
    return lambda u, y, v: (x+c*u-s*v, y, z+s*u+c*v)


def foce_house(fabric,datum,spec,low,index):
    """Build the harbour spine and the two hillside streets on their original
    plots. Slipways and service lanes remain at their measured heights."""
    x,z,w,d,az,levels,use=spec
    port=x<0
    if use in ('marina','ballatoio'):
        family=use
    elif use=='store':
        family='cantina' if levels==1 else 'casale'
    elif use=='harbour':
        family='marina'
        levels=min(4,levels+(1 if index%3 else 0))
    elif use=='farm':
        family=('loggia','intonaco','ballatoio')[index%3]
        if port:levels+=index%2
    elif use=='mill':
        family='doppia'
    else:
        family='casale' if not port else 'intonaco'
    # Foce uses its existing 9.8 m harbour setback. The footprint, including
    # the lower catchment centre and sea ledge, clears both shoulder surveys.
    if not build_vallone_house(fabric,datum,(x,z,w,d,az,levels,family),low,index,reserve=9.8):
        paint_house(fabric,datum,spec,low,index)


def paint_house(fabric, datum, spec, low, index):
    x,z,w,d,az,floors,kind=spec
    point=basis(x,z,az)
    corners=[point(u,0,v) for u in (-w/2,w/2) for v in (-d/2,d/2)]
    if not all(datum.clear(a,b,9.8) for a,_,b in corners):
        return
    levels=[datum.ground(a,b) for a,_,b in corners]
    y=max(levels)+.12 if max(levels)-min(levels)<4 else sorted(levels)[2]+.20
    height=(2.43 if kind=='store' else 2.62)*floors+.34
    eave=y+height
    colours=(0xc2946f,0xc6aa83,0xeecea2,0xa97163,0xcabfa2,0xb49b78,0xcfb493)
    plaster=colours[(index+2*(kind=='harbour'))%len(colours)]
    stone=kind in ('stone','mill','store')
    shell=1 if stone else 8
    tint=0xa6a394 if stone else plaster
    shutter=(0x3a5240,0x4f6349,0x466458,0x74624e,0x5f6a53)[index%5]
    fabric.solid(1,point,-w*.52,min(levels)-.78,-d*.52,w*.52,y+.39,d*.52,0xa69b85)
    fronts=[(w,d,lambda u,h,wear:point(u,h,-d*.5+wear)),
            (d,w,lambda u,h,wear:point(w*.5-wear,h,u)),
            (w,d,lambda u,h,wear:point(-u,h,d*.5-wear)),
            (d,w,lambda u,h,wear:point(-w*.5+wear,h,-u))]
    for side,(length,_,wall_point) in enumerate(fronts):
        half=length*.5
        count=2 if side==0 or length>8.3 else 1
        if side==2 and kind=='store': count=1
        def panel(a,b,lo,hi,colour=tint,shade=1,style=shell,depth=0):
            if b-a>.002 and hi-lo>.002:
                fabric.face(style,[wall_point(a,lo,depth),wall_point(a,hi,depth),
                                   wall_point(b,hi,depth),wall_point(b,lo,depth)],colour,shade)
        cursor=y
        for floor_id in range(floors):
            door=side==0 and floor_id==0
            sill=cursor+(.10 if door else .86)
            head=cursor+(2.14 if door else 2.02)
            panel(-half,half,cursor,sill,tint,.87 if floor_id==0 else .97)
            before=-half
            windows=1 if door else count
            for window in range(windows):
                centre=(window-(windows-1)*.5)*length*.37
                aperture=(.65 if door and kind=='mill' else .48 if door else .40)+.06*(index%3)
                left,right=centre-aperture,centre+aperture
                panel(before,left,sill,head)
                inset=.19 if door else .13
                inside=[wall_point(left,sill,inset),wall_point(left,head,inset),
                        wall_point(right,head,inset),wall_point(right,sill,inset)]
                opening=[wall_point(left,sill,0),wall_point(left,head,0),wall_point(right,head,0),wall_point(right,sill,0)]
                for v in range(4):
                    j=(v+1)%4
                    fabric.face(1,[opening[j],opening[v],inside[v],inside[j]],0xa49b87,.89)
                panel(left,right,sill,head,0x514437 if door else 0x303b3b,.82,4,inset)
                if not door:
                    panel(left-.06,right+.06,sill-.08,sill+.02,0xb5aa96,.94,1,-.05)
                    panel(left-.21,left+.015,sill+.02,head-.025,shutter,.96,4,-.043)
                    panel(right-.015,right+.21,sill+.02,head-.025,shutter,.86,4,-.042)
                    if not low:
                        panel(centre-.017,centre+.017,sill,head,0xa39981,.84,4,inset-.023)
                        panel(left,right,sill+.41,sill+.453,0x8b8a79,.80,4,inset-.022)
                before=right
            panel(before,half,sill,head)
            next_y=y+height if floor_id==floors-1 else cursor+height/floors
            panel(-half,half,head,next_y)
            cursor=next_y
        panel(-half,half,eave-.125,eave+.09,0xb4a792,.91,1,-.081)
    roof_depth=d*.56; roof_width=w*.556
    ridge=eave+(1.03+.115*d if kind!='store' else 1.04)
    roof_colour=(0x8d5947,0xa46450,0x986859,0x8d6856)[index%4]
    roof_style=1 if stone else 3
    if stone: roof_colour=0x777765
    for sign in (-1,1):
        end=sign*roof_depth
        # Build the two gable masonry faces and the roof eaves with real depth.
        pts=[point(-w*.5,eave,sign*d*.499),point(0,ridge-.10,sign*d*.499),point(w*.5,eave,sign*d*.499)]
        fabric.face(shell,pts if sign<0 else pts[::-1],tint,.91)
        if sign==1:
            fabric.face(roof_style,[point(-roof_width,eave,end),point(0,ridge,end),
                      point(0,ridge,-end),point(-roof_width,eave,-end)],roof_colour,.96)
        else:
            fabric.face(roof_style,[point(roof_width,eave,end),point(0,ridge,end),point(0,ridge,-end),point(roof_width,eave,-end)],roof_colour,.99)
    # Longitudinal rows give the brighter coastal roofs a real stepped outline.
    for hand in (-1,1):
        sections=max(3,round(roof_depth*2/(1.6 if low else .77)))
        bands=4 if low else 7
        for i in range(bands):
            a,b=i/bands,(i+1)/bands
            u0,u1=hand*roof_width*a,hand*roof_width*b
            h0,h1=ridge+(eave-ridge)*a+.047,ridge+(eave-ridge)*b+.024
            for j in range(sections):
                v0=-roof_depth+j*roof_depth*2/sections+.025
                v1=-roof_depth+(j+1)*roof_depth*2/sections-.021
                corners=[point(u0,h0,v0),point(u0,h0,v1),point(u1,h1,v1),point(u1,h1,v0)]
                fabric.face(roof_style,corners if hand>0 else corners[::-1],roof_colour,fabric.rng.uniform(.88,1.10))
    if kind!='store' or not low:
        u=w*(.32 if index%2 else -.31);v=d*(.16 if index%3 else -.26)
        fabric.solid(shell,point,u-.27,eave+.42,v-.24,u+.29,ridge+.41,v+.27,tint)
        fabric.solid(1,point,u-.38,ridge+.40,v-.34,u+.39,ridge+.53,v+.37,0x787469)
    if kind in ('mill','harbour') and not low:
        z0=-d*.5-.64
        fabric.solid(1,point,-w*.22,y-.19,z0,w*.22,y+.11,-d*.5+.02,0x95897a)


def laid_wall(fabric, datum, point, start, end, width, tier, low, breaks=()):
    span=end-start
    n=max(1,round(span/(2.25 if low else 1.32)))
    for j in range(n):
        u0=start+j*span/n;u1=start+(j+1)*span/n;middle=(u0+u1)*.5
        if any(abs(middle-v)<w for v,w in breaks):
            continue
        a=point(u0,.00);b=point(u1,.00);c=point(u1,width);d=point(u0,width)
        if not all(datum.clear(x,z,7.3) for x,z in (a,b,c,d)):
            continue
        ya,yb,yc,yd=(datum.ground(x,z) for x,z in (a,b,c,d))
        height=.74+.39*tier+.39*sin(.18*middle+tier*1.81)**2
        if fabric.farm_cells in (sorgenti_cell,cala_cell,pietra_cell,fonti_cell,sella_cell):
            height=.45+.17*tier+.22*sin(.16*middle+tier*1.47)**2
        top_a=ya+min(2.73,max(.53,yd-ya+height))
        top_b=yb+min(2.73,max(.51,yc-yb+height))
        if fabric.farm_cells in (sorgenti_cell,cala_cell,pietra_cell,fonti_cell,sella_cell):
            top_a=min(top_a,ya+1.10)
            top_b=min(top_b,yb+1.10)
        if fabric.farm_cells in (filtri_cell,sorgenti_cell,cala_cell,pietra_cell,fonti_cell,sella_cell):
            def reveal(u):
                blend=max(0,min(1,min(u-start,end-u)/6.2))
                for gate,gap in breaks:
                    blend=min(blend,max(0,min(1,(abs(u-gate)-gap)/4.5)))
                return .18+.82*blend*blend*(3-2*blend)
            top_a=ya+(top_a-ya)*reveal(u0)
            top_b=yb+(top_b-yb)*reveal(u1)
        footing=[(a[0],ya-.45,a[1]),(b[0],yb-.45,b[1])]
        cap_a=(a[0],top_a,a[1]);cap_b=(b[0],top_b,b[1]);cap_c=(c[0],max(yc-.18,top_b-.24),c[1]);cap_d=(d[0],max(yd-.18,top_a-.24),d[1]);
        fabric.face(1,[footing[0],cap_a,cap_b,footing[1]],0x867d6c,.92)
        fabric.face(1,[cap_a,cap_d,cap_c,cap_b],0xada491,1.01)
        if fabric.split_foce or fabric.farm_cells in (filtri_cell,sorgenti_cell,cala_cell,pietra_cell,fonti_cell,sella_cell):
            # Close the lower back in places where an irregular terrace turns
            # away from its slope. Individual bay caps stay below the crown.
            fabric.face(1,[(c[0],yc-.44,c[1]),cap_c,cap_d,(d[0],yd-.44,d[1])],0x8a806f,.94)
        else:
            fabric.face(1,[cap_b,cap_c,(c[0],yc-.44,c[1]),footing[1]],0x807362,.86)
        rows=1 if low else 3
        for row in range(rows):
            bottom=row/rows;top=(row+.89)/rows
            inset=.03+(row%2)*.07;rough=fabric.rng.uniform(.02,.15)
            u=min(u1-inset,u0+inset+.035);v=max(u+.05,u1-inset)
            begin=point(u,-rough);finish=point(v,-rough*.81)
            ab=datum.ground(*begin)-.24;bb=datum.ground(*finish)-.24
            tone=(0x9b9281,0xa6a08d,0x817b6b,0xa49480,0x908674)[(j+row+tier)%5]
            fabric.face(1,[(begin[0],ab+(top_a-ab)*bottom,begin[1]),(begin[0],ab+(top_a-ab)*top,begin[1]),
                           (finish[0],bb+(top_b-bb)*top,finish[1]),(finish[0],bb+(top_b-bb)*bottom,finish[1])],tone)


def plots(fabric,datum,region,low):
    for a,b,az,span,step,tiers,_,_,crop in region.get('plots',[]):
        to=basis(a,b,az)
        for k in range(tiers):
            def location(u,v):
                x,_,z=to(u,0,v+k*step+1.3*sin(u*.052)+.6*cos(u*.111+.55*k))
                return x,z
            start=-span*.50+4.2*k+3.6*sin(k*1.87);end=span*.49-3.12*k-5.9*sin(k*.93)
            if end-start<4: continue
            laid_wall(fabric,datum,location,start,end,.95,k,low,((-10+3.8*k,2.2),(16-2.8*k,1.78)))
            gap=6.4 if low else 5.0
            if crop=='orchard':gap*=1.4
            count=max(2,round((end-start)/gap))
            for i in range(count):
                u=start+(i+.48)*gap
                if fabric.split_foce or fabric.farm_cells in (filtri_cell,sorgenti_cell,cala_cell,pietra_cell,fonti_cell,sella_cell):
                    u+=gap*(.12*sin(i*1.24+k*.73)+.10*sin(i*.51-k*.9))
                    if sin(i*.82-k*1.25)>.92 and abs(cos(i*.63+k))>.45:
                        continue
                for across in (2.8,5.4) if crop=='vine' else (4.0,):
                    x,z=location(u+.22*fabric.rng.random(),across)
                    if not datum.clear(x,z,9) or blocked_house(region,x,z,2.25):continue
                    if crop=='orchard':
                        place_tree(fabric,datum,x,z,3.3+1.3*fabric.rng.random(),'villa-olive' if fabric.farm_cells else 'olive')
                    else:
                        variety=(i+2*k)%3
                        shade=.89+.10*fabric.rng.random()
                        y=datum.ground(x,z)
                        prototype=('filtri-vine',0,False) if fabric.farm_cells in (filtri_cell,sorgenti_cell,cala_cell,pietra_cell,fonti_cell,sella_cell) else ('vine',variety,datum.clear(x,z,58))
                        fabric.instances[prototype].append((x,y,z,-az,1,shade,1,shade))


def wine_benches(fabric,datum,region,low):
    """Dry stone risers and the retained soil wedge. Run contiguous vines
    along the bench, with gaps through the rows for the field stair."""
    for index,(a,b,angle,span,step,tiers) in enumerate(region.get('vineyards',[])):
        point=basis(a,b,angle)
        for level in range(tiers):
            width=span*(1-.088*level)
            count=max(4,round(width/(3.05 if low else 2.46)))
            gate=.11*width*cos(index*1.7+.31*level)
            def bench(u,v=0):
                w=level*step+.93*sin(.093*u+.61*level)+.43*cos(.18*u+index)
                x,_,z=point(u,0,w+v)
                return x,datum.ground(x,z),z
            def section(u):
                x,y,z=bench(u)
                _,c,_=bench(u,2.84)
                end=min(1,max(0,(width/2-abs(u))/4.8))
                rise=min(1.73,max(.56,.42+(c-y)*.67))*(.3+.7*end)
                bx,_,bz=bench(u,.58)
                tx,ty,tz=bench(u,2.96)
                return [(x,datum.footing(x,z)-.66,z),(x,y+rise,z),(bx,y+rise+.08,bz),(tx,datum.footing(tx,tz)-.10,tz)]
            for j in range(count):
                u=(j/count-.5)*width
                m=u+.5*width/count
                if abs(m-gate)<1.67:continue
                left,right=section(u),section(u+width/count)
                if not all(datum.clear(x,z,6.8) and not blocked_house(region,x,z,.44)
                           for x,y,z in left+right):continue
                for k,style,tone in ((0,1,0xAC9D86),(1,1,0xB6A894),(2,5,0x9D915C)):
                    fabric.face(style,[left[k],left[k+1],right[k+1],right[k]],tone,.93+.06*sin(1.75*j))
                for edge,reverse in ((left,False),(right,True)):
                    # Close the exposed wedge by stair and access gaps.
                    fabric.face(1,edge[::-1] if reverse else edge,0x968774)
                for band in (3.21,4.98) if not low else (3.58,):
                    x,y,z=bench(m+.21*sin(j*4.31),band)
                    if not datum.clear(x,z,7.2) or blocked_house(region,x,z,1.4):continue
                    shade=.90+.12*cos(m*.28+level)
                    # Cordon length lies along the contour. The shader and
                    # existing 3D shoot mesh are shared by both layouts.
                    fabric.instances[('filtri-vine',0,False)].append(
                        (x,y-.05,z,-angle,width/count*.86,shade*1.38,1.61,shade))


def paths(fabric,datum,region,low):
    for p in region.get('trails',[]):
        for (ax,az),(bx,bz) in zip(p,p[1:]):
            dvx,dvz=bx-ax,bz-az;length=hypot(dvx,dvz)
            n=max(1,round(length/(2.4 if low else 1.28)))
            for j in range(n):
                result=[]
                for t,side in [(j/n,-.88),(j/n,.88),((j+1)/n,.88),((j+1)/n,-.88)]:
                    x,z=ax+dvx*t-dvz/length*side,az+dvz*t+dvx/length*side
                    result.append((x,datum.ground(x,z)+.13,z))
                if all(datum.clear(x,z,6.8) for x,_,z in result):
                    fabric.face(5,result,0xa39578,fabric.rng.uniform(.85,1.10))


def foce_shelves(fabric,datum,region,low):
    """Broken flysch on the Foce slopes. Each joint dies into graded earth.
    Follow centimetre-sampled terrain triangles even along a skew bedding dip.
    A local longitudinal section prevents long facets spanning a hollow."""
    profile=[(-1.6,-.42),(-.52,.21),(-.29,.70),(-.15,.61),(.12,1.0),
             (.43,.88),(.89,.38),(1.71,-.53)]
    if low:
        profile=[profile[i] for i in (0,1,2,4,6,7)]
    for site,section in enumerate(region['stone']):
        # Keep the slope grade in the site plan. The photographed headland
        # meshes in ginestre-cuttings supply the exposed vineyard face.
        if section[-1]=='survey':
            continue
        a,b,az,span,depth,layers=section
        rng=Random(7543+site*617)
        frame=basis(a,b,az)
        for row in range(layers):
            phase=rng.uniform(0,2*pi)
            extent=span*rng.uniform(.38,.52)
            offset=depth*((row+.5)/layers-.5)
            thickness=rng.uniform(.81,1.68)
            scale=rng.uniform(.84,1.18)
            # Successive inclined beds lose material at differently spaced
            # cross joints. Keep the same fracture positions on the low tier.
            joints=[]
            along=-extent
            while along<extent:
                along+=rng.uniform(4.3,12.7)
                joints.append((along,rng.uniform(.50,1.82),rng.uniform(.44,.99)))
            n=max(6,round(2*extent/(2.32 if low else 1.27)))
            previous=[]
            for step in range(n+1):
                u=extent*(2*step/n-1)
                centre=offset+1.57*sin(.092*u+phase)+.53*sin(.26*u+row*.81)
                envelope=min(1,(extent-abs(u))/3.7)
                crest=thickness*(.85+.19*cos(.46*u+phase)+.11*sin(.73*u+.32*row))
                now=[]
                for k,(side,lift) in enumerate(profile):
                    strike=u+.18*sin(1.46*side+u*.62+phase)+.21*side
                    cross=centre+side*scale*(1+.11*sin(.82*u+phase))
                    joint=min((1-drop*exp(-((strike-at)/width)**2) for at,width,drop in joints
                               if abs(strike-at)<width*3.5),default=1.)
                    x,_,z=frame(strike,0,cross)
                    base=datum.ground(x,z)
                    safe=max(0,min(1,(datum.sample(datum.road,x,z)-datum.road_width-9.8)*.40))
                    # Both ends, both flanks and all road keepouts are buried.
                    reveal=lift*crest*joint*envelope*safe
                    y=base+reveal-.43-.12*cos(.38*u+side+phase)
                    now.append((x,y,z))
                if previous:
                    for k,(p,q,r,t) in enumerate(zip(previous,previous[1:],now[1:],now)):
                        quad=[p,q,r,t]
                        if not all(datum.clear(x,z,7.9) and y>-21 for x,y,z in quad):continue
                        tint=(0x928977,0xADA391,0x8F887B,0x988D7E)[(row+site)%4]
                        grade=.78+.21*max(0.,profile[k][1])+.08*sin(u*1.75+k)
                        fabric.face(0,quad,tint,grade,smooth=True)
                previous=now


def rock_shelves(fabric,datum,region,low):
    for index,(a,b,az,span,depth,layers) in enumerate(region.get('stone',[])):
        frame=basis(a,b,az)
        for row in range(layers):
            n=max(3,round(span/(8.0 if low else 4.6)))
            ends=span*(.45+.065*sin(1.49*row))
            toe=-depth*.48+depth*.89*row/max(1,layers-1)
            for k in range(n):
                u0=-ends+2*ends*k/n;u1=-ends+2*ends*(k+1)/n
                def rock(u,depth_factor,crest):
                    v=toe+depth_factor+2.0*sin(.093*u+.62*row)+1.3*sin(.18*u+row*.83)
                    x,_,z=frame(u+crest*.24,0,v)
                    return (x,datum.ground(x,z)+crest,z)
                def section(u):
                    taper=min(1,max(.0,(ends-abs(u))/(ends*.19)))
                    fissure=sin(.13*u+.88*row+1.2*index)
                    relief=(.65+1.38*sin(.09*u+row*.83+.6)**2)*taper*(.51+.49*fissure**2)
                    return [rock(u,-.52,-.59),rock(u,.15,relief*.52-.15),
                            rock(u,.93,relief-.12),rock(u,3.3,-.21)]
                begin,end=section(u0),section(u1)
                if not all(datum.clear(x,z,8.2) and y>-21 for x,y,z in begin+end):continue
                tone=(0x9d9683,0xa6a092,0x888577,0x8b8171,0xaaa293,0x908a7e)[(k+index+row)%6]
                for face_light,(a,b) in zip((.81,1.02,1.06),((0,1),(1,2),(2,3))):
                    fabric.face(0,[begin[a],begin[b],end[b],end[a]],tone,face_light)


def valley_scarps(fabric,datum,region,low):
    """Oblique fractures crossing a steep gully. Vary the strike across
    each bed in true metres, so it cannot read as a strip up the slope."""
    for ax,az,bx,bz,width,relief,seed in region['quarry']:
        length=hypot(bx-ax,bz-az)
        turn=basis(ax,az,atan2(bz-az,bx-ax))
        count=max(8,round(length/(2.5 if low else 1.22)))
        columns=8 if low else 15
        prev=[]
        for i in range(count+1):
            t=i/count
            along=length*t
            bend=2.8*sin(.124*along+seed)+.54*cos(.32*along+seed)
            row=[]
            for j in range(columns+1):
                v=j/columns
                x,_,z=turn(along+.33*sin(j*1.42+seed+along*.67),0,
                           (v-.50)*width+bend+.43*cos(.68*along+.32*j))
                base=datum.ground(x,z)
                course=.23*base+.043*x-.06*z+.19*sin(x*.21+seed)
                seam=course-floor(course)
                lip=max(0,1-abs(seam-.67)*1.64)**.77
                split=abs(sin(x*.64+z*.21+seed)*cos(.18*x-.42*z))
                ledge=.39+.43*lip+.19*split+.16*sin(.23*along+v*7+seed)
                taper=(sin(t*pi)*sin(v*pi))**.61
                # The upper edge crosses the backs of the measured cliff
                # scans. Let them supply the abrupt breaks. The intervening
                # sandstone rises in a lower and more continuous shoulder.
                edge=1-.37*exp(-((x-311)**2+(z-138)**2)/711)
                row.append((x,base+taper*relief*ledge*edge-1.40,z))
            if i:
                for a,b,c,d in zip(prev,prev[1:],row[1:],row):
                    if not all(datum.clear(x,z,9.6) for x,_,z in (a,b,c,d)):
                        continue
                    x,y,z=b
                    colour=0xa09683 if sin(.63*y+.22*x+.37*z+seed)>.25 else 0x968f7f
                    fabric.face(0,[a,b,c,d],colour,.82+.11*sin(.77*y-.22*x)**2,smooth=True)
            prev=row


def cut_slate_sections(fabric,datum,region,low):
    offset=[(-.60,-.38),(-.37,.20),(-.23,.47),(-.12,.42),(-.07,.67),(.02,.62),
            (.07,.92),(.14,.99),(.21,.63),(.30,.51),(.38,.25),(.61,-.34)]
    palette=(0x807e75,0x989187,0x77776d,0xa49e92,0x858277,0x6f6d63,0x9a9381)
    for ax,az,bx,bz,width,relief,seed in region.get('quarry',[]):
        length=hypot(bx-ax,bz-az)
        turn=basis(ax,az,atan2(bz-az,bx-ax))
        count=max(6,round(length/(2.65 if low else 1.28)))
        prior=[]
        for j in range(count+1):
            u=j*length/count
            taper=max(0,sin(pi*j/count))**.53
            seam=.60+.40*sin(.29*u+seed)**2
            warp=1.28*sin(.18*u+seed)+.53*sin(.67*u+seed)
            row=[]
            for k,(across,height) in enumerate(offset):
                x,_,z=turn(u+.17*sin(k*1.19+u*.39),0,width*across+warp+.48*sin(.39*u+.74*k))
                y=datum.ground(x,z)+max(0,height)*relief*taper*seam-.52
                row.append((x,y,z))
            if j:
                for k in range(len(row)-1):
                    section=[prior[k],prior[k+1],row[k+1],row[k]]
                    if all(datum.clear(x,z,9.6) for x,_,z in section):
                        tone=palette[(k+int(seed))%len(palette)]
                        fabric.face(0,section,tone,.86+.17*sin(u*.17+k*1.18+seed)**2)
            prior=row


def dome(fabric, origin, rx, ry, rz, colour, twist, sides):
    x,y,z=origin
    levels=((-1,.15),(-.60,.77),(.03,1),(.56,.86),(.87,.43),(1,.10)) if sides>7 else ((-.82,.37),(.05,1),(.68,.64),(.99,.13))
    rings=[]
    for j,(h,w) in enumerate(levels):
        ring=[]
        for k in range(sides):
            a=k*2*pi/sides+twist+.08*j
            r=.96+.13*sin(k*2.73+twist)+.09*cos(j+3.09*k)
            ring.append((x+rx*w*r*cos(a),y+ry*(h+.11*cos(k*2.39+twist+j)),z+rz*w*r*sin(a)))
        rings.append(ring)
    for i,(before,after) in enumerate(zip(rings,rings[1:])):
        for j in range(sides):
            k=(j+1)%sides
            corners=[before[j], after[j], after[k], before[k]]
            light=lambda ring,n: (.72+.33*ring/(len(rings)-1))*(.92+.16*sin(n*3.7+twist)**2)
            fabric.face(6,corners,colour,smooth=True,corner_variation=[light(i,j),light(i+1,j),light(i+1,k),light(i,k)])
    fabric.face(6,rings[-1][::-1],colour,1.0,smooth=True)
    fabric.face(6,rings[0],colour,.72,smooth=True)


def branch(fabric,a,b,r0,r1,shade,sides=5):
    axis=(Vector(b)-Vector(a)).normalized()
    right=axis.cross(Vector((0,0,1))).normalized()
    if right.length_squared<.1: right=Vector((1,0,0))
    up=axis.cross(right)
    rings=[]
    for p,r in ((Vector(a),r0),(Vector(b),r1)):
        rings.append([tuple(p+r*cos(k*2*pi/sides)*right+r*sin(k*2*pi/sides)*up) for k in range(sides)])
    for j in range(sides):
        k=(j+1)%sides
        fabric.face(6,[rings[0][j],rings[0][k],rings[1][k],rings[1][j]],shade,.84+.13*sin(j*1.78)**2)


def place_tree(fabric,datum,x,z,h,kind):
    rng=fabric.rng
    variant=rng.randrange(3)
    threshold=36 if fabric.split_foce and z < -609 else 41 if fabric.farm_cells else 61
    spreading=fabric.farm_cells==pietra_cell and kind in ('oak','chestnut')
    if spreading:threshold=55
    distant=datum.clear(x,z,threshold)
    fabric.instances[(kind,variant,distant)].append((x,datum.ground(x,z)-.16,z,rng.uniform(-pi,pi),
                                                     h*rng.uniform(.85,1.17)*(1.16 if spreading else 1),h,
                                                     h*rng.uniform(.83,1.14)*(1.13 if spreading else 1),rng.uniform(.85,1)))


def tree(fabric,h,kind,low):
    rng=fabric.rng; x=y=z=0
    if kind=='vine':
        t=basis(0,0,0)
        fabric.solid(6,t,-1.25,-.15,-.036,-1.16,1.21,.045,0x786755)
        fabric.solid(6,t,1.18,-.16,-.045,1.24,1.21,.042,0x786755)
        fabric.solid(6,t,-1.19,.86,-.024,1.21,.885,.025,0x786d57)
        for v in (-.88,0,.88) if not low else (-.56,.56):
            shade=(0x54613a,0x667347,0x576343)[rng.randrange(3)]
            dome(fabric,(v,.96+rng.uniform(-.04,.07),.032*sin(v)),.59,.28,.27,shade,rng.random(),6 if low else 8)
        return
    a=rng.uniform(0,2*pi); move=(cos(a)*h*.073,sin(a)*h*.073)
    trunk=0x706452 if kind!='olive' else 0x7b6c54
    if kind=='maquis':
        for k in range(3 if low else 4):
            b=a+k*2.4; r=h*.28
            dome(fabric,(x+r*cos(b),y+h*.43,z+r*sin(b)),h*.58,h*.46,h*.51,0x687453,b,6 if low else 7)
        return
    top=(x+move[0],y+h*.89,z+move[1]);foot=(x,y-h*.039,z); mid=(x+move[0]*.52,y+h*.47,z+move[1]*.61)
    branch(fabric,foot,mid,h*.040,h*.026,trunk);branch(fabric,mid,top,h*.026,h*.009,trunk)
    choices={'pine':(0x465a43,.24,.13,.38),'cypress':(0x485c43,.15,.33,.13),
             'olive':(0x697454,.31,.17,.39),'chestnut':(0x536343,.28,.24,.31),'oak':(0x4a6046,.32,.21,.34)}
    tint,wide,up,spread=choices[kind]
    n=3 if low else (5 if kind in ('chestnut','oak','olive') else 4)
    for k in range(n):
        turn=a+k*2.39996;offset=spread*h*(.68+.34*sin(k*2.39+a)**2)
        cy=y+h*(.69+.16*sin(a+k*1.34)**2)+(h*.12 if kind=='pine' else 0)
        cx=x+move[0]+offset*cos(turn);cz=z+move[1]+offset*sin(turn)
        branch(fabric,mid,(cx,cy-h*.07,cz),h*.013,h*.006,trunk,4)
        dome(fabric,(cx,cy,cz),h*wide*(.87+.26*rng.random()),h*up,h*wide*.87,tint,turn,6 if low else 10)
        if not low and kind!='cypress' and k%2==0:
            tip=(cx+h*wide*.56*cos(turn+.61),cy+h*up*.42,cz+h*wide*.54*sin(turn+.61))
            dome(fabric,tip,h*wide*.54,h*up*.66,h*wide*.54,tint,turn*.91,7)
    if kind=='cypress':
        dome(fabric,(top[0],y+h*.86,top[2]),h*.16,h*.29,h*.17,tint,a,6 if low else 8)


def blocked_house(region,x,z,padding):
    return any(abs(x-a)<w*.64+padding and abs(z-b)<d*.72+padding for a,b,w,d,*_ in region.get('clearHouses',region['houses']))


def plant_belts(fabric,datum,region,low):
    rng=fabric.rng
    points=[]
    compact='vineyards' in region
    for cx,cz,w,d,count,kind in region.get('woods',[]):
        shrub=kind.endswith('maquis')
        heading=rng.uniform(-pi,pi); co,si=cos(heading),sin(heading)
        for i in range(count):
            offset=(i+.6)/count
            a=i*2.39996+heading
            u=w*sqrt(offset)*cos(a)+rng.uniform(-3.1,3.1)
            v=d*sqrt(offset)*sin(a)+rng.uniform(-3.1,3.1)
            x,z=cx+co*u-si*v,cz+si*u+co*v
            age=rng.random()
            if low and i%3==2 or not datum.clear(x,z,12) or blocked_house(region,x,z,5.0):continue
            separation=(2.08 if shrub else 4.15) if compact else (3.55 if shrub else 5.0)
            if any(hypot(px-x,pz-z)<separation for px,pz in points):continue
            if compact and any(abs((x-a)*cos(az)+(z-b)*sin(az))<span*.51 and
                -1.2<-(x-a)*sin(az)+(z-b)*cos(az)<step*n+1
                for a,b,az,span,step,n in region['vineyards']):continue
            y=datum.ground(x,z)
            if y<-8 or hypot(y-datum.ground(x+2,z),y-datum.ground(x,z+2))>(2.65 if compact else 1.75):continue
            if abs(cos(a+row_phase(x,z)))<(.16 if compact else .34) and not shrub and kind!='cypress':continue
            if any(abs(x-q)<span*.28 and abs(z-r)<step*1.45 for q,r,_,span,step,*_ in region.get('plots',[])):continue
            h=(.75+1.25*age if shrub else 3.9+2.7*age if kind=='villa-olive' else 4.7+5.3*age)
            if compact:
                h*=1.40 if shrub else 1.13
            place_tree(fabric,datum,x,z,h,kind);points.append((x,z))


def row_phase(x,z):
    return sin(.16*x)*.9+sin(.095*z)*.74


def terraced_streets(fabric, datum, region, low):
    for wall in region.get('walls', []):
        for (ax, az), (bx, bz) in zip(wall, wall[1:]):
            span = hypot(bx - ax, bz - az)
            segments = max(1, round(span / (2.9 if low else 1.95)))
            heading = atan2(bz - az, bx - ax)
            for i in range(segments):
                along = (i + .5) / segments
                x, z = ax + along * (bx - ax), az + along * (bz - az)
                point = basis(x, z, heading)
                half = span / (segments * 2)
                sites = [point(u,0,v) for u in (-half,half) for v in (-.6,.6)]
                if not all(datum.clear(a,b,8.9) for a,_,b in sites):
                    continue
                ys = [datum.ground(a,b) for a,_,b in sites]
                bank = max(ys[1]-ys[0], ys[3]-ys[2], ys[0]-ys[1], ys[2]-ys[3])
                crest = min(1.78, .67 + bank*.72)
                if fabric.farm_cells in (filtri_cell,sorgenti_cell,cala_cell,pietra_cell,fonti_cell,sella_cell):
                    crest=min(1.02,.44+bank*.60)
                # At Ponente the two road cuts meet under the same blocks.
                # Follow the lower contact along each side, including the
                # end of a wall where the approach opens onto the forecourt.
                roots=[datum.footing(a,b) for a,_,b in sites]
                base_a,base_b = min(roots[:2]),min(roots[2:])
                top_a,top_b = max(ys[:2])+crest,max(ys[2:])+crest
                if datum.classic:
                    top_a=min(top_a,base_a+1.39)
                    top_b=min(top_b,base_b+1.39)
                    for side,base,top in ((-1,base_a,top_a),(1,base_b,top_b)):
                        u=side*half
                        end=[point(u,base-.55,-.39),point(u,top,-.39),point(u,top,.39),point(u,base-.55,.39)]
                        fabric.face(1,end if side>0 else end[::-1],0x938A79)
                tone = (0x9b907a,0x938a79,0xa39883,0x8b816e)[i%4]
                fabric.face(1,[point(-half,top_a,-.46),point(-half,top_a,.50),
                               point(half,top_b,.50),point(half,top_b,-.46)],0xaea493)
                for side in (-1,1):
                    face = [point(-half,base_a-.36,side*.39),point(-half,top_a,side*.39),
                            point(half,top_b,side*.39),point(half,base_b-.36,side*.39)]
                    fabric.face(1,face if side<0 else face[::-1],tone,.92)
                    if not low:
                        foot_a,foot_b=base_a+.15,base_b+.15
                        for row in range(2):
                            l=(row+.23)*.43; r=(row+1.10)*.43
                            u=-half+.05+.075*(row%2);v=half-.08
                            course=[point(u,foot_a+(top_a-foot_a)*l,side*.425),point(u,foot_a+(top_a-foot_a)*r,side*.425),
                                    point(v,foot_b+(top_b-foot_b)*r,side*.425),point(v,foot_b+(top_b-foot_b)*l,side*.425)]
                            fabric.face(1,course if side<0 else course[::-1],tone,.80+.08*((i+row)%3))
    for x,z,direction,length,width in region.get('courts', []):
        point=basis(x,z,direction)
        sites=[point(u,0,v) for u in (-length*.5,length*.5) for v in (-width*.5,width*.5)]
        if not all(datum.clear(a,b,9.5) for a,_,b in sites):
            continue
        levels=sorted(datum.ground(a,b) for a,_,b in sites)
        deck=(levels[1]+levels[2])*.5+.23
        if fabric.farm_cells in (filtri_cell,sorgenti_cell,cala_cell,pietra_cell,fonti_cell,sella_cell):
            deck=min(deck,levels[0]+1.56)
        fabric.solid(1,point,-length*.5,levels[0]-.72,-width*.5,length*.5,deck,width*.5,0x9a8e7d)
        fabric.face(5,[point(-length*.5,deck+.018,-width*.5),point(-length*.5,deck+.018,width*.5),
                       point(length*.5,deck+.018,width*.5),point(length*.5,deck+.018,-width*.5)],0x9d9079)


def hillside_portico(fabric, datum, x, z, direction, length, width, coastal, low):
    point = basis(x,z,direction)
    u,v = length*.5,width*.5
    sites=[point(a,0,b) for a in (-u,u) for b in (-v,v)]
    if not all(datum.clear(a,b,10) for a,_,b in sites):
        return
    levels=sorted(datum.ground(a,b) for a,_,b in sites)
    floor=levels[1]+.41
    eaves=floor+(4.99 if coastal else 5.55)
    spring=floor+2.06
    bays=3 if length<16 else 4
    span=length/bays
    radius=span*.34
    fabric.solid(1,point,-u-.24,levels[0]-.7,-v-.3,u+.24,floor,v+.18,0xa49982)
    fabric.solid(1,point,-u,floor,v-.35,u,eaves,v,0x908677,.91)
    for a,b in ((-u,-u+.45),(u-.45,u)):
        fabric.solid(1,point,a,floor,-v,b,eaves,v,0xab9f87)
    for bay in range(bays):
        left=-u+bay*span
        centre=left+span*.5
        fabric.solid(1,point,left,floor,-v,centre-radius,eaves,-v+.52,0xa8a08d)
        fabric.solid(1,point,centre+radius,floor,-v,left+span,eaves,-v+.52,0xa8a08d)
        steps=5 if low else 9
        for k in range(steps):
            a,b=pi*(1-k/steps),pi*(1-(k+1)/steps)
            p,q=centre+radius*cos(a),centre+radius*cos(b)
            m,n=spring+.61*radius*sin(a),spring+.61*radius*sin(b)
            fabric.face(8,[point(p,m,-v),point(p,eaves,-v),point(q,eaves,-v),point(q,n,-v)],0xbbac95)
            fabric.face(1,[point(p,m,-v+.51),point(p,m,-v),point(q,n,-v),point(q,n,-v+.51)],0x958875)
            fabric.face(1,[point(p,m,-v-.04),point(p,m+.24,-v-.04),point(q,n+.24,-v-.04),point(q,n,-v-.04)],0x9a8e7c,.92+.04*(k%3))
        if bay%2==0:
            fabric.solid(4,point,centre-radius+.14,floor,-v+1.58,centre+radius-.13,spring+.29,-v+1.66,0x5d6453)
    # The upper wall of a working loggia is thinner than the piers.
    # Keep a stone string course and sunken vents below a hipped tile roof.
    facing=lambda a,y,d:point(a,y,-v+d)
    moulding(fabric,facing,-u-.12,u+.12,eaves-.37,.24,.18,0xD2BA96,low)
    moulding(fabric,facing,-u-.08,u+.08,eaves-1.61,.13,.13,0xB7A384,low)
    for k in range(bays):
        centre=-u+span*(k+.5)
        dy=eaves-1.36
        fabric.solid(4,point,centre-.51,dy,-v-.035,centre+.51,dy+.56,-v,0x424742,.82)
        for a in (-.52,0,.52):
            fabric.solid(4,point,centre+a-.035,dy,-v-.07,centre+a+.035,dy+.56,-v-.035,0x8D806C)
        moulding(fabric,facing,centre-.60,centre+.60,dy-.056,.08,.14,0xAF9B82,low)
    roof_planes(fabric,point,length,width,floor,eaves,1.40,1.87,TILE,0xC4A18D,low,bays)


def tidal_yard(fabric, datum, sea, x, z, direction, length, width, low):
    point = basis(x, z, direction)
    end = length / 2
    front, back = -width / 2, width / 2
    pads = [point(u, 0, v) for u in (-end, end) for v in (front - 2.6, back)]
    if not all(datum.clear(a, b, 10) for a, _, b in pads):
        return
    footing = min(datum.ground(a, b) for a, _, b in pads) - .85
    quay = sea + 1.8
    floor = quay + .38
    spring = floor + 2.13
    eave = floor + 5.15
    ridge = eave + 1.47
    fabric.solid(0, point, -end - .8, min(footing, sea - 4.7), front - 2.65, end + .8, quay, back, 0x797568)
    fabric.solid(1, point, -end - 1.02, quay - .18, front - 2.88, end + 1.02, floor, back + .11, 0xa29c8c)
    fabric.solid(1, point, -end, floor, back - .42, end, eave, back, 0x9c9685, .87)
    for a, b in ((-end, -end + .48), (end - .48, end)):
        fabric.solid(1, point, a, floor, front, b, eave, back, 0xa39b88)
    bays = max(3, round(length / 4.7))
    span = length / bays
    radius = span * .342
    steps = 5 if low else 9
    for bay in range(bays):
        left = -end + span * bay
        centre = left + span * .5
        fabric.solid(1, point, left, floor, front - .07, centre - radius, eave, front + .53, 0xa39b8c)
        fabric.solid(1, point, centre + radius, floor, front - .07, left + span, eave, front + .53, 0xa59d8e)
        for k in range(steps):
            a, b = pi * (1 - k / steps), pi * (1 - (k + 1) / steps)
            u, v = centre + radius * cos(a), centre + radius * cos(b)
            h, j = spring + radius * .61 * sin(a), spring + radius * .61 * sin(b)
            fabric.face(1, [point(u,h,front), point(u,eave,front), point(v,eave,front), point(v,j,front)], 0xa49f91, .94)
            fabric.face(1, [point(u,h,front + .54), point(u,h,front), point(v,j,front), point(v,j,front + .54)], 0x9a917d, .88)
            fabric.face(1, [point(u,h,front-.047), point(u,h+.29,front-.047), point(v,j+.29,front-.047), point(v,j,front-.047)], 0xb1a894, .89+.035*(k%3))
        if bay % 3 == 1:
            fabric.solid(4, point, centre - radius + .07, floor, front + 1.15, centre + radius - .08, spring + .3, front + 1.23, 0x596153, .76)
        if not low:
            fabric.solid(4, point, centre - .73, eave - .82, front - .035, centre + .62, eave - .44, front -.014, 0x484d4d)
    for u in (-end, end):
        vertices=[point(u,eave,front-.27),point(u,eave,back+.3),point(u,ridge,0)]
        fabric.face(1, vertices if u > 0 else vertices[::-1], 0xa39b87)
    for side in (-1, 1):
        edge = front - .31 if side < 0 else back + .35
        for panel in range(bays):
            a = -end - .3 + panel * (length+.6)/bays
            b = a + (length+.6)/bays
            vertices = [point(a,eave,edge),point(a,ridge,0),point(b,ridge,0),point(b,eave,edge)]
            fabric.face(9, vertices if side < 0 else vertices[::-1], 0xB89D8A, .90+.035*(panel%3))
    for k in range(7):
        h = floor - (k+1)*.28
        v = front - 2.81 - k*.43
        fabric.solid(1, point, end-4.4, min(footing,sea-2), v-.45, end-.95, h, v, 0xa39a88, .95)


def works(fabric,datum,region,sea,low):
    alignments=[(line,False) for line in region.get('coast',[])]
    alignments += [(line,True) for line in region.get('outerCoast',[])]
    for alignment, exposed in alignments:
        nodes=list(zip(alignment[::2],alignment[1::2]))
        for (ax,az),(bx,bz) in zip(nodes,nodes[1:]):
            direction=atan2(bz-az,bx-ax)
            length=hypot(bx-ax,bz-az)
            n=max(1,round(length/(2.55 if low else 1.38)))
            for j in range(n):
                ursa=(j+.5)/n
                x,z=ax+(bx-ax)*ursa,az+(bz-az)*ursa
                t=basis(x,z,direction)
                bottom=min(datum.ground(x,z)-.6,sea-4.6)
                top=sea+(3.4 if exposed else 1.89)+.09*sin(j*.51)
                reach=length/(2*n)
                w=1.53 if exposed else 1
                fabric.solid(0,t,-reach-.035,bottom,-2.8*w,reach+.035,sea+.51,2.8*w,0x746e61)
                fabric.solid(1,t,-reach+.015,sea-.08,-1.76*w,reach-.014,top,2.01*w,0x9c9483)
                fabric.solid(1,t,-reach+.022,top-.11,-1.97*w,reach-.021,top+.18,2.14*w,0xa7a293)
                if exposed:
                    fabric.solid(1,t,-reach-.015,top-.09,-1.97*w,reach+.012,top+1.04,-1.47*w,0x929089)
                    if j%3!=1:
                        shift=.14*sin(j*1.7)
                        fabric.solid(0,t,-reach*.94,bottom,-3.46*w-shift,reach*.86,sea+.2+.55*sin(j*1.21),-2.45*w,0x827969,.87+.08*cos(j))
                if j%4==1:
                    fabric.solid(4,t,-.12,top,1.15,.13,top+.67,1.41,0x464745)
                    fabric.solid(4,t,-.24,top+.59,1.12,.28,top+.70,1.43,0x5c5950)
    for yard in region.get('yards', []):
        tidal_yard(fabric, datum, sea, *yard, low)
    for i,(x,y,z,az,length) in enumerate(region.get('boats',[])):
        if datum.ground(x,z)>sea-.24:
            continue
        gozzo(fabric,x,y,z,az,length,i,low)
    for path in (region.get('water',[]),):
        for (ax,az),(bx,bz) in zip(path,path[1:]):
            direction=atan2(bz-az,bx-ax)
            length=hypot(bx-ax,bz-az)
            n=max(1,round(length/(3.7 if low else 2.4)))
            for j in range(n):
                t=(j+.5)/n;x,z=ax+(bx-ax)*t,az+(bz-az)*t
                if not datum.clear(x,z,11):continue
                local=basis(x,z,direction); y=datum.ground(x,z); w=length/(2*n)
                for side in (-1,1):
                    a,b=sorted((side*.71,side*1.08))
                    fabric.solid(1,local,-w-.075,y-.33,a,w+.075,y+.34,b,0x878774)
                fabric.face(7,[local(-w,y+.10,-.71),local(-w,y+.10,.71),local(w,y+.10,.71),local(w,y+.10,-.71)],0x506962,.83)


def shore_access(fabric,datum,sea,run,low):
    for (ax,az),(bx,bz) in zip(run,run[1:]):
        length=hypot(bx-ax,bz-az)
        steps=max(2,round(length/(1.1 if low else .65)))
        turn=basis(ax,az,atan2(bz-az,bx-ax))
        for i in range(steps):
            u0,u1=length*i/steps,length*(i+1)/steps
            a,_,b=turn((u0+u1)*.5,0,0)
            if not datum.clear(a,b,9.5):continue
            corners=[turn(u,0,v) for u in (u0,u1) for v in (-.82,.82)]
            levels=sorted(datum.ground(x,z) for x,_,z in corners)
            deck=max(sea+1.55,(levels[1]+levels[2])*.5+.12)
            foot=max(sea-.8,levels[0]-.20)
            fabric.solid(1,turn,u0,foot,-.82,u1,deck,.82,0x99907e,.94)


def gozzo(fabric,x,y,z,az,length,index,low):
    # The Ligurian fishing boat narrows at both ends, with a turned stem, an
    # open well, a timber rubbing strake, benches and a short engine cover.
    boat=basis(x,z,az)
    breadth=length*.176
    profiles=[(-.52,.06,.71),(-.37,.78,.39),(-.13,1,.31),(.16,.95,.34),(.39,.64,.47),(.51,.055,.98)]
    color=(0x697e76,0xc3b58f,0xa3765d)[index%3]
    rim=[boat(length*u,y+h,breadth*r) for u,r,h in profiles]
    keel=[boat(length*u,y-.39+max(0,abs(u)-.18)*1.37,0) for u,_,_ in profiles]
    port=[boat(length*u,y+h,-breadth*r) for u,r,h in profiles]
    for k in range(len(rim)-1):
        j=k+1
        fabric.face(4,[keel[k],rim[k],rim[j],keel[j]],color)
        fabric.face(4,[keel[j],port[j],port[k],keel[k]],color,.86)
        if not low:
            for rail in (rim,port):
                a,b=rail[k],rail[j]
                fabric.face(4,[a,b,(b[0],b[1]+.065,b[2]),(a[0],a[1]+.065,a[2])],0x695842,.93)
    fabric.solid(4,boat,-length*.39,y-.032,-breadth*.63,length*.36,y+.024,breadth*.63,0x736451)
    for where in (-.27,.19):
        fabric.solid(4,boat,length*where-.21,y+.092,-breadth*.72,length*where+.21,y+.146,breadth*.72,0x9a886e)
    fabric.solid(4,boat,-length*.05,y+.03,-breadth*.30,length*.04,y+.29,breadth*.30,0xb19b80)


def build_batches(spec,quality,materials):
    low=quality==1
    result={k:([],[]) for k in ('shore','inland','cala','foce-grand','foce-classic')}
    prototypes={}
    sites=[(i,site,False) for i,site in enumerate(spec['regions'])]
    sites.extend((i,site,True) for i,site in enumerate(spec['regions']) if site['id']=='foce')
    for index,region,classic in sites:
        sample=spec['quality'][quality][index]
        datum=Datum(sample,spec['width'])
        name=region['name']+(' • LOW' if low else ' • HIGH')
        if region['id']=='foce':
            name+=' • Classic' if classic else ' • Grand'
            datum.slope=sample['slopes']['classic' if classic else 'grand']
            if classic:
                datum.y=sample['classicY']
            # Cell-specific house bases may only sample their own layout.
            # Only the common fishing street needs the lower of both beds.
            datum.classic=None
        collection=bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(collection)
        collection.hide_render=low or classic
        collection.hide_viewport=low or classic
        layout={'vallone':vallone_cell,'canale':filtri_cell,'sorgenti':sorgenti_cell,'cala':cala_cell,'pietra':pietra_cell,'fonti':fonti_cell,'sella':sella_cell,'fondovalle':valley_cell}.get(region['id'])
        fabric=Fabric(47122+index*7919,split_foce=region['id']=='foce',farm_cells=layout)
        if fabric.split_foce:
            foce_shelves(fabric,datum,region,low)
        else:
            rock_shelves(fabric,datum,region,low)
        if layout==valley_cell:
            valley_scarps(fabric,datum,region,low)
        else:
            cut_slate_sections(fabric,datum,region,low)
        paths(fabric,datum,region,low)
        plots(fabric,datum,region,low)
        wine_benches(fabric,datum,region,low)
        if region.get('belfry'):
            build_belfry(fabric,datum,region['belfry'],low)
        works(fabric,datum,region,spec['sea'],low)
        for run in region.get('stairs',[]):
            shore_access(fabric,datum,spec['sea'],run,low)
        terraced_streets(fabric,datum,region,low)
        for portico in region.get('porticos', []):
            if fabric.split_foce:
                fabric.building_cell=foce_cell(*portico[:2])
            hillside_portico(fabric,datum,*portico,low)
        for i,house in enumerate(region['houses']):
            if fabric.split_foce:
                # Keep every face of a structure in the same stream as its
                # roof and footing, even at the edge of a spatial cell.
                fabric.building_cell=foce_cell(*house[:2])
                datum.classic=sample['classicY'] if fabric.building_cell=='Fishing street' else None
                foce_house(fabric,datum,house,low,i)
            elif house[-1] in ('casale','intonaco','ballatoio','cantina','doppia','loggia'):
                build_vallone_house(fabric,datum,house,low,i)
            else:
                paint_house(fabric,datum,house,low,i)
        fabric.building_cell=None
        # The architecture and woodland streams use independent seeds. A
        # change to the tiled roofs must not rearrange the grove boundaries.
        if fabric.split_foce:
            fabric.rng=Random(681737)
        plant_belts(fabric,datum,region,low)
        for x,z,height,kind in region.get('plantedEdges',[]):
            if datum.clear(x,z,8.5) and not blocked_house(region,x,z,3.3):
                place_tree(fabric,datum,x,z,height,kind)
        key=region.get('bundle','shore' if region['shared'] else 'inland')
        def destination(cell):
            if not fabric.split_foce:
                return key
            if cell=='Poggio':
                return None if classic else 'inland'
            if cell=='Fishing street':
                return None if classic else 'shore'
            return 'foce-classic' if classic else 'foce-grand'
        for style,mesh in fabric.surfaces(name,collection,materials):
            target=destination(mesh.get('spatial_cell'))
            if target:
                result[target][0].append((index,style,mesh))
        for kind,forms in sorted(fabric.instances.items()):
            if kind not in prototypes:
                author=Fabric(5821+(sum(map(ord,kind[0]))+598*kind[1])*271)
                tree(author,1,kind[0].removeprefix('villa-').removeprefix('filtri-').removeprefix('fonti-'),low or kind[2])
                library=bpy.data.collections.get(f'Tree sources {quality}')
                if library is None:
                    library=bpy.data.collections.new(f'Tree sources {quality}')
                    bpy.context.scene.collection.children.link(library)
                    library.hide_viewport=library.hide_render=True
                prototypes[kind]=next(author.surfaces(' / '.join(map(str,kind)),library,materials))[1]
                shaped=kind[0].startswith(('villa-','filtri-'))
                prototypes[kind]['runtime_crown']=TREE_KIND[kind[0]]|(kind[1]<<3)|(int(kind[2])<<5)|(64 if shaped else 0)
            tree_mesh=prototypes[kind]
            split=fabric.farm_cells==vallone_cell and len(forms)>12
            if fabric.farm_cells in (filtri_cell,sorgenti_cell,cala_cell,pietra_cell,fonti_cell,sella_cell):
                near_orchard=kind[0]=='villa-olive' and not kind[2]
                split=near_orchard or kind[0]=='filtri-vine' or len(forms)>108
            if fabric.split_foce or split:
                cells=defaultdict(list)
                for form in forms:
                    cells[fabric.partition(form[0],form[2])].append(form)
                for cell,plants in cells.items():
                    target=destination(cell)
                    if target:
                        result[target][1].append((index,tree_mesh,plants))
            else:
                result[key][1].append((index,tree_mesh,forms))
            for i,(x,y,z,turn,dx,dy,dz,_) in enumerate(forms):
                plant=bpy.data.objects.new(f'{kind[0]} {kind[1]} / {i+1}',tree_mesh)
                plant.location=(x,-z,y);plant.rotation_euler.z=turn;plant.scale=(dx,dz,dy)
                collection.objects.link(plant)
    return result


def packed(output, dataset):
    geometry,instances=dataset
    sources=list(dict.fromkeys(mesh for _,mesh,_ in instances))
    batches=geometry+[(65535,6,mesh) for mesh in sources]
    if len(batches)>128 or len(instances)>192:
        raise ValueError(f'{output.name} exceeds its runtime batch budget: {len(batches)} geometry, {len(instances)} plants')
    with output.open('wb') as file, GzipFile(fileobj=file, filename='', mode='wb', compresslevel=6, mtime=0) as handle:
        handle.write(b'GTM2'+struct.pack('<I',len(batches)))
        for site,style,mesh in batches:
            mesh.calc_loop_triangles()
            uv=mesh.uv_layers.active.data
            tint=mesh.color_attributes.get('Tint').data
            points=array('f'); uvs=array('f'); normals=array('b'); colors=bytearray(); indices=array('I')
            table={}
            for tri in mesh.loop_triangles:
                for loop in tri.loops:
                    vx=mesh.loops[loop].vertex_index
                    x,z,y=mesh.vertices[vx].co
                    xx,zz,yy=mesh.corner_normals[loop].vector
                    normal=(round(127*xx),round(127*yy),round(-127*zz))
                    uv_at=tuple(uv[loop].uv)
                    colour=bytes(round(max(0,min(1,v))*255) for v in tint[loop].color)
                    key=(x,y,z,normal,uv_at,colour)
                    ii=table.get(key)
                    if ii is None:
                        ii=len(table);table[key]=ii
                        points.extend((x,y,-z));uvs.extend(uv_at);colors.extend(colour);normals.extend(normal)
                    indices.append(ii)
            flags=mesh['runtime_crown'] if site==65535 else (3 if style in (1,2,3,6,8,9) else 2)
            handle.write(struct.pack('<HBBII',site,style,flags,len(table),len(indices)))
            handle.write(points.tobytes());handle.write(uvs.tobytes());handle.write(colors)
            handle.write(normals.tobytes());handle.write(bytes((-len(normals))%4));handle.write(indices.tobytes())
        handle.write(struct.pack('<I',len(instances)))
        for site,mesh,plants in instances:
            handle.write(struct.pack('<HHI',site,sources.index(mesh),len(plants)))
            handle.write(array('f',(v for row in plants for v in row)).tobytes())


def palette(assets):
    maps={0:('regions/bedrock-albedo.webp','regions/bedrock-normal.webp'),
          1:('grand/liguria-diff.webp','grand/liguria-nor_gl.webp'),5:('path-color.webp',None),
          8:('regions/coast2-albedo.webp','regions/coast2-relief.webp'),
          9:('ginestre-vallone/roof-albedo.webp','ginestre-vallone/roof-normal.webp')}
    materials=[]
    for i,name in enumerate(STYLE):
        m=bpy.data.materials.new(name);m.use_nodes=True
        nodes,links=m.node_tree.nodes,m.node_tree.links
        dx=nodes.get('Principled BSDF');dx.inputs['Roughness'].default_value=ROUGHS[i]
        co=nodes.new('ShaderNodeVertexColor');co.layer_name='Tint'
        colour=co.outputs['Color']
        if i==4:
            finish=nodes.new('ShaderNodeMath');finish.operation='MULTIPLY'
            finish.inputs[1].default_value=ROUGHS[i]
            links.new(co.outputs['Alpha'],finish.inputs[0])
            links.new(finish.outputs[0],dx.inputs['Roughness'])
        for texture,is_normal in zip(maps.get(i,()),(False,True)):
            if not texture:continue
            image=bpy.data.images.load(str(assets/texture),check_existing=True)
            if is_normal:image.colorspace_settings.name='Non-Color'
            image.pack()
            node=nodes.new('ShaderNodeTexImage');node.image=image
            if is_normal:
                normal=nodes.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=.50
                links.new(node.outputs['Color'],normal.inputs['Color']);links.new(normal.outputs['Normal'],dx.inputs['Normal'])
            else:
                tint=nodes.new('ShaderNodeMixRGB');tint.blend_type='MULTIPLY';tint.inputs[0].default_value=1
                links.new(colour,tint.inputs[1]);links.new(node.outputs['Color'],tint.inputs[2]);colour=tint.outputs[0]
        if i==9:
            image=bpy.data.images.load(str(assets/'ginestre-vallone/roof-rough.webp'),check_existing=True)
            image.colorspace_settings.name='Non-Color';image.pack()
            node=nodes.new('ShaderNodeTexImage');node.image=image
            links.new(node.outputs['Color'],dx.inputs['Roughness'])
        if i in (8,9):
            balance=nodes.new('ShaderNodeVectorMath');balance.operation='MULTIPLY'
            balance.inputs[1].default_value=(1.88,2.05,2.42) if i==8 else (1.46,1.46,1.46)
            links.new(colour,balance.inputs[0]);colour=balance.outputs['Vector']
        links.new(colour,dx.inputs['Base Color']);materials.append(m)
    return materials


def reference_terrain(spec):
    context=bpy.data.collections.new('Existing rendered ground • editing reference')
    bpy.context.scene.collection.children.link(context)
    material=bpy.data.materials.new('Existing road datum / display only')
    material.diffuse_color=rgb(0x726c54)
    for site, heights in zip(spec['regions'],spec['quality'][0]):
        x,z,step,w,h=heights['grid']
        # Keep the full Foce survey spacing where water meets the foundations.
        stride=1 if site['id']=='foce' else 3
        columns=list(range(0,w,stride));rows=list(range(0,h,stride));width=len(columns)
        vertices=[(x+i*step,-z-j*step,heights['y'][i+j*w]*.01) for j in rows for i in columns]
        faces=[(k,k+width,k+width+1,k+1) for j in range(len(rows)-1) for i in range(width-1) for k in [j*width+i]]
        mesh=bpy.data.meshes.new(site['name']+' / existing ground');mesh.from_pydata(vertices,[],faces);mesh.update()
        mesh.materials.append(material)
        obj=bpy.data.objects.new(mesh.name,mesh);obj.hide_select=True
        context.objects.link(obj)
    tide=bpy.data.meshes.new('Foce / low-water editing plane')
    level=spec['sea']
    tide.from_pydata([(-388,405,level),(-65,405,level),(-65,550,level),(-388,550,level)],[],[(0,1,2,3)])
    tide.update()
    water=bpy.data.materials.new('Foce tide datum')
    water.diffuse_color=rgb(0x527c80)
    tide.materials.append(water)
    plane=bpy.data.objects.new(tide.name,tide)
    plane.hide_select=True
    context.objects.link(plane)


def reference_house_families(materials):
    library=bpy.data.collections.new('Vallone building prototypes • CC0')
    bpy.context.scene.collection.children.link(library)
    library.hide_viewport=library.hide_render=True

    class LevelSite:
        def ground(self, x, z):
            return 0

        def clear(self, x, z, reserve):
            return True

    for i,(name,width,depth,floors) in enumerate((
        ('casale',9.3,10.2,2),('intonaco',6.9,8.3,3),('ballatoio',7.3,9.7,3),
        ('cantina',8.7,7.8,1),('doppia',9.1,10.5,2),('loggia',7.6,8.3,4),
    )):
        item=bpy.data.collections.new(name.title())
        library.children.link(item)
        fabric=Fabric(3081+i*91)
        build_vallone_house(fabric,LevelSite(),(i*31,0,width,depth,0,floors,name),False,i)
        list(fabric.surfaces(name.title(),item,materials))


def main():
    args=sys.argv[sys.argv.index('--')+1:]
    source,destination,blend=(Path(arg).resolve() for arg in args)
    spec=json.loads(source.read_text())
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system='METRIC'
    destination.mkdir(exist_ok=True,parents=True)
    materials=palette(destination)
    for quality in (0,1):
        batches=build_batches(spec,quality,materials)
        for district,objects in batches.items():
            path=destination/f'ginestre-tour-{district}{"-low" if quality else ""}.bin.gz'
            packed(path,objects)
            print(path.name,path.stat().st_size,sum(len(m.loop_triangles) for _,_,m in objects[0]),
                  'triangles, plus',sum(len(rows) for _,_,rows in objects[1]),'plants',flush=True)
    blend.parent.mkdir(exist_ok=True,parents=True)
    reference_terrain(spec)
    reference_house_families(materials)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)


if __name__=='__main__':
    main()
