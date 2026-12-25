"""Build the surveyed cut and exposed sandstone between the tower and west flats."""
import argparse
import gzip
import importlib.util
import json
from math import cos, floor, sin
from pathlib import Path
from struct import pack
import sys

import bpy
from mathutils import Vector

source = Path(__file__).with_name('sculpt-juniper-valley.py')
spec = importlib.util.spec_from_file_location('redmesa_sculpt', source)
relief = importlib.util.module_from_spec(spec)
spec.loader.exec_module(relief)
safe_guides = (
    ('Water Tower iron cap / first breached trestle slope', -1,
     ((345, -54), (378, -47), (418, -38), (451, -39), (484, -55)), 34, 11.3, .37),
    ('Two fault blocks / thick upper sandstone behind first bench', -1,
     ((411, -65), (448, -58), (476, -57), (497, -66), (546, -77)), 37, 9.2, .42),
    ('Crossbedded Gulch / east-controlled extended upper rise', -1,
     ((492, -67), (527, -53), (563, -38), (615, -43), (660, -52)), 35, 12.6, .43),
    ('Rill cut / isolated remnant merges north to gravel skirt', -1,
     ((621, -60), (661, -37), (701, -43), (738, -56), (771, -82)), 35, 9.4, .39),
    ('Outwash and willow dust / lower western abandoned bench', 1,
     ((381, 44), (428, 48), (473, 66), (523, 79), (574, 83)), 36, 4.7, .32),
    ('Low gypsum rise / leave the upper valley aperture open', 1,
     ((724, 58), (782, 58), (835, 54), (874, 68), (925, 82)), 30, 4.3, .29),
    ('Crossbedded Gulch / right gravel scarp at the foot of the valley', -1,
     ((824, -67), (854, -50), (875, -37), (904, -47), (943, -75)), 26, 7.8, .22),
)
runoffs = (
    ('Water Tower / old minor notch', ((359, -23), (372, -43), (360, -63), (352, -91)), 23, 7.4, 5.6, 3.4),
    ('Brown wash / central debris tongue', ((473, -21), (487, -41), (486, -64), (514, -105)), 28, 9.4, 8.2, 3.1),
    ('Crossbedded Gulch / short opposite flood', ((559, 21), (577, 42), (588, 66), (571, 97)), 25, 7.5, 4.9, 3.5),
    ('East feeder / scoured trough and bar', ((552, -20), (573, -38), (587, -61), (585, -100)), 24, 8.2, 6.4, 3.8),
    ('Outside slope / spreading gravel catchment', ((685, -22), (690, -34), (704, -60), (715, -100)), 29, 9.2, 7.2, 4.1),
    ('Gypsum apron / graded down to water point', ((828, 20), (830, 42), (864, 73), (885, 105)), 30, 8.2, 4.3, 3.5),
    ('Low bench / southern reentry of the dry chute', ((853, -21), (865, -36), (870, -51), (888, -84)), 26, 8.7, 6.8, 2.6),
)
fracture_sections = (
    ('Tower sandstone layers', -1, ((356,-50), (390,-41), (416,-35), (467,-48)), 39,
     ((1.6,4.1,2.5),(6.2,4.3,3.2),(14.7,5.3,3.1))),
    ('Crossbedded Gulch second block', -1, ((516,-57), (555,-46), (597,-41), (646,-53)), 41,
     ((2.9,4.8,2.8),(9.5,4.4,2.9),(16.5,6.2,4.1))),
    ('Dip changes at channel', -1, ((620,-69), (665,-51), (713,-48), (758,-66)), 38,
     ((2.3,4.8,2.5),(10.7,4.9,2.7),(16.2,5.2,3.2))),
)
conformed_scans = (
    ('Tower / continuous scarp scan', -1, ((368,-51), (398,-44), (437,-39), (469,-48)), 33, 21., -.03),
    ('Gulch cap / same formation in second exposure', -1, ((501,-60), (541,-47), (587,-39), (649,-49)), 34, 26., .06),
    ('Lower east gravel head / exposed from beneath till', -1, ((637,-54), (672,-45), (714,-49), (748,-63)), 32, 24., -.08),
)
bed_contacts = (
    ('Tower two resistant blocks', ((376,-26),(405,-27),(432,-29),(459,-40)), 3.8, 6.1, .59),
    ('Crossbedded Gulch lenticular ledge and recessed flour', ((534,-25),(554,-28),(571,-29),(600,-34)), 5.2, 8.3, .43),
    ('Folded eroded wall below the high sill', ((667,-24),(690,-29),(706,-27),(727,-37),(751,-49)), 6.0, 9.9, .53),
    ('Low gravel bank under the third sandstone bed', ((842,-35),(867,-35),(890,-32),(912,-49)), 4.0, 6.1, .67),
)

# Cliff toes follow the dip, with a different setback, height and fault
# position at each exposure. Upslope caps merge into the same surveyed body.
exposure_sites = (
    ('Water Tower / scarp pierced by the first chute', 410,
     ((379,-24),(391,-23),(407,-25),(425,-28),(451,-36)), 23., 7.5, .58, .17),
    ('Crossbedded Gulch / eroded buttress', 578,
     ((536,-25),(551,-23),(567,-23.5),(590,-30),(626,-45)), 26., 10.4, .32, .16),
    ('Crossbedded Gulch / thick iron-cemented bed', 704,
     ((669,-25),(690,-23),(707,-24),(721,-29),(753,-38)), 26., 11.7, .63, .18),
    ('West flats / low cap atop coarse outwash', 872,
     ((827,-39),(852,-33),(876,-30),(901,-37),(919,-47)), 25., 6.9, .44, .14),
)

# Lateral shape of the vertical section in proportion to the site's width.
# The recessed contact at .24 is behind the rock overhanging it at .20.
section = (
    (0.,-.13),(.038,-.02),(.082,.17),(.13,.23),(.166,.30),(.24,.37),
    (.20,.54),(.257,.63),(.316,.67),(.397,.71),(.49,.86),(.59,.94),
    (.79,.98),(1.,1.),
)

def cut_exposed_contacts(datum, signed, spill, gravel, guides):
    cliff = relief.SCANS['source_cliff']()
    down = Vector((0, 0, -1))
    for n, (name, route, lower, upper, joint) in enumerate(bed_contacts):
        points, edges, length = relief.align(datum, route)
        guides.append((name, points))
        for i, x, z in relief.cells(datum, points, 29.):
            cross, t = relief.BASIN['nearest_course'](edges, length, x, z)
            x_section = cross + 1.4*sin(14.8*t+n) + 1.2*cos(22.0*t-.5*n)
            if x_section < -10. or x_section > 28.:
                continue
            length_mask = relief.smooth(.015,.14,t)*(1.-relief.smooth(.76,.985,t))
            loss = .22 + .78*relief.smooth(.02,.16,abs(t-joint-.003*x_section))
            cover = length_mask * loss * (1.-.49*spill[i])
            hit, *_ = cliff.ray_cast(Vector(((t-.53)*.86,.026*cos(n)+x_section*.009,1)), down, 1.1)
            surface_shape = 0. if hit is None else max(-1.05,min(1.16,(hit.z-.16)*7.8))
            station = route[0][0] + t*(route[-1][0]-route[0][0])
            ground = datum['heights'][i] + signed[i]
            grade = relief.grade_at(datum, station)
            tilt = 1.2*sin(4.1*t+n*.51) + .45*cos(15.9*t)
            ledges = relief.smooth(-3.1,2.6,x_section)
            one = (1.-relief.smooth(4.0,11.5,x_section))*ledges
            two = relief.smooth(5.5,9.3,x_section)*(1.-relief.smooth(16.4,27.,x_section))
            first = max(-7.8,min(2.8,grade+lower+tilt+.32*x_section+surface_shape-ground))
            second = max(-7.9,min(4.2,grade+upper+tilt+.24*x_section+surface_shape-ground))
            signed[i] += cover*(first*one+second*two)
            foot = relief.smooth(-12.,-6.,x_section)*(1.-relief.smooth(-3.,2.5,x_section))
            gravel[i] = max(gravel[i], cover*(.82*foot+.38*one+.22*two))


def ground_at(datum, signed, x, z, setback):
    x0,z0 = datum['origin']
    step,nx = datum['step'],datum['nx']
    u,v = (x-x0)/step,(z-z0)/step
    i,j = floor(u),floor(v)
    p,q = u-i,v-j
    base = datum['heights']
    blend = relief.smooth(18.5,27.5,setback)
    k = i+j*nx
    a,b,c,d = (base[k]+signed[k]*blend for k in (k,k+1,k+nx,k+nx+1))
    return (a*(1-p)+b*p)*(1-q)+(c*(1-p)+d*p)*q


def fault_shape(u, fault, gap, section_height):
    separation = abs(u-fault+.036*sin(section_height*6.3))/gap
    return .26+.74*relief.smooth(.2,1.,separation)


def cut_cliff_seats(datum, signed, gravel, guides):
    for name,centre,route,width,rise,fault,gap in exposure_sites:
        points,edges,length = relief.align(datum, route)
        guides.append((name,points))
        for i,x,z in relief.cells(datum, points, width):
            cross,u = relief.BASIN['nearest_course'](edges,length,x,z)
            v = cross/width
            if not .042 < v < .69:
                continue
            extent = relief.smooth(.015,.20,u)*(1.-relief.smooth(.77,.98,u))
            intact = fault_shape(u,fault,gap,v)
            trace = relief.smooth(.042,.19,v)*(1.-relief.smooth(.44,.68,v))
            signed[i] -= rise*.70*extent*trace*intact
            gravel[i] = max(gravel[i], .57*extent*(1.-relief.smooth(.19,.49,v)))


def plan_profile(route, u):
    station = route[0][0]+u*(route[-1][0]-route[0][0])
    for (a,left),(b,right) in zip(route,route[1:]):
        if station<=b:
            t = relief.smooth(a,b,station)
            return station,left+(right-left)*t
    return station,route[-1][1]


def face_geometry(datum, signed, site, cliff, low):
    name,centre,route,width,rise,fault,gap = site
    cx,cz = relief.axis_point(datum,centre,0)
    segments = int((route[-1][0]-route[0][0])/(3.3 if low else 1.35))
    down = Vector((0,0,-1))
    vertices, colours, facies, triangles = [], [], [], []
    for i in range(segments+1):
        u = i/segments
        station,offset = plan_profile(route,u)
        toe_x,toe_z = relief.axis_point(datum,station,offset)
        toe = ground_at(datum,signed,toe_x,toe_z,-offset)
        intact = fault_shape(u,fault,gap,.44)
        taper = relief.smooth(.018,.19,u)*(1.-relief.smooth(.78,.986,u))
        thick = (.84+.24*sin(7.2*u+.3)+.11*cos(19.2*u))*intact
        for j,(v,y) in enumerate(section):
            # Sample the reduced cliff's scanned relief in face coordinates.
            hit,*_ = cliff.ray_cast(Vector(((.92*u-.49),.307*v-.13,1)),down,1.1)
            depth = 0. if hit is None else max(-.62,min(1.18,(hit.z-.144)*6.2))
            joint = 1.-fault_shape(u,fault,gap,y)
            rill = 0.
            if centre==704:
                cut = 1.-relief.smooth(.011,.085,abs(u-.283-.124*y))
                feeder = 1.-relief.smooth(.015,.069,abs(u-.548+.066*y))
                rill = max(.82*cut,.52*feeder)
                joint = max(joint,rill)
            projecting = sin(9.1*u+2.5*v)*1.02 + depth + 2.65*joint*(1.-v)
            setback = -offset + width*v + taper*projecting
            x,z = relief.axis_point(datum,station,-setback)
            soil = ground_at(datum,signed,x,z,setback)
            cap_blend = relief.smooth(.66,1.,v)
            failure = rill*relief.smooth(.08,.26,v)*(1.-relief.smooth(.55,.78,v))
            rock = toe + rise*y*thick + taper*(.50*depth-3.8*failure)
            rock = rock*(1.-cap_blend)+(soil-.60)*cap_blend
            fold = taper*relief.smooth(0.,.135,v)
            elevation = (soil-1.08)*(1.-fold)+rock*fold
            cover = taper*relief.smooth(.0,1.9,elevation-soil)
            stone = relief.smooth(.25,.64,y)*(1.-.34*relief.smooth(.68,.98,y))
            colours.append((.453-.15*stone,.254-.114*stone,.128-.058*stone))
            facies.append((cover,.12+.31*joint,.27+.56*(1.-relief.smooth(.04,.44,v))))
            vertices.append((x-cx,elevation,z-cz))
        if i==segments:
            continue
        n = len(section)
        for j in range(n-1):
            a = i*n+j
            triangles.extend(((a,a+1,a+n),(a+1,a+n+1,a+n)))
    return name,(cx,cz),vertices,colours,facies,triangles


def build_cliff_object(geometry):
    name,(cx,cz),vertices,colours,facies,triangles = geometry
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(cx+x,-cz-z,y) for x,y,z in vertices],[],triangles)
    mesh.update()
    for face in mesh.polygons:
        face.use_smooth = True
    tint = mesh.color_attributes.new(name='Sandstone facies', type='FLOAT_COLOR', domain='POINT')
    for slot,rgb in zip(tint.data,colours):
        slot.color = (*rgb,1.)
    visibility = mesh.attributes.new(name='Exposure',type='FLOAT',domain='POINT')
    visibility.data.foreach_set('value',[r[0] for r in facies])
    body = bpy.data.objects.new(name,mesh)
    bpy.context.scene.collection.objects.link(body)


def write_cliff_archive(path, sites):
    data = bytearray(pack('<4sB',b'RTM1',len(sites)))
    for _,_,vertices,colours,facies,triangles in sites:
        data.extend(pack('<HH',len(vertices),len(triangles)*3))
        for xyz,rgb,sediment in zip(vertices,colours,facies):
            data.extend(pack('<3h6B',*(round(100*v) for v in xyz),
                *(round(255*v) for v in (*rgb,*sediment))))
        for triangle in triangles:
            data.extend(pack('<3H',*triangle))
    path.write_bytes(gzip.compress(data,compresslevel=9,mtime=0))


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--datum',type=Path,default=source.with_name('water-tower-datum.json.gz'))
    p.add_argument('--blend',type=Path,required=True)
    p.add_argument('--out',type=Path,default=relief.ROOT/'assets/terrain/desert-survey/water-tower')
    args = p.parse_args(sys.argv[sys.argv.index('--') + 1:])
    with gzip.open(args.datum,'rt') as data:
        datum = json.load(data)
    signed,spill,gravel,guides = relief.sculpt(
        datum,escarpments=safe_guides,fans=runoffs,courses=fracture_sections,
        outcrops=conformed_scans,east_ribs=False)
    cut_exposed_contacts(datum,signed,spill,gravel,guides)
    cut_cliff_seats(datum,signed,gravel,guides)
    body = relief.BASIN['make_surface'](datum,signed,spill,gravel,guides)
    body.name = 'Water Tower and Crossbedded Gulch / survey metres'
    body.data.name = body.name
    bpy.context.scene['Work'] = 'Red Mesa Water Tower–Crossbedded Gulch relief | CC0 1.0'
    bpy.context.preferences.filepaths.save_version = 0
    args.out.mkdir(parents=True,exist_ok=True)
    relief.BASIN['export_field'](body,args.out/'relief.bin.gz')
    cliff = relief.SCANS['source_cliff']()
    for low in (False,True):
        surfaces = [face_geometry(datum,signed,site,cliff,low) for site in exposure_sites]
        write_cliff_archive(args.out/('cliffs-low.bin.gz' if low else 'cliffs.bin.gz'),surfaces)
        if not low:
            for surface in surfaces:
                build_cliff_object(surface)
    bpy.ops.wm.save_as_mainfile(filepath=str(args.blend),compress=True)


if __name__=='__main__':
    main()
