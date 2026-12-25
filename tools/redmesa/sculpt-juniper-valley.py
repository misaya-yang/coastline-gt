"""Build the Juniper and Ferry Creek tributaries over the 3DEP-based game terrain."""
import argparse
import gzip
import json
from math import cos, sin
from pathlib import Path
import runpy
import sys

import bpy
from mathutils import Vector


ROOT=Path(__file__).resolve().parents[2]
BASIN=runpy.run_path(str(Path(__file__).with_name('sculpt-mid-basin.py')))
SCANS=runpy.run_path(str(Path(__file__).with_name('salt_return.py')))
axis_point=BASIN['axis_point']
smooth=BASIN['smooth']

# Local strike, outward side, width of the talus body and resistant-cliff height
# in metres, followed by the height of the eroded secondary course as a fraction.
ESCARPMENTS=(
 ('Juniper gate / lower washboard',-1,((1238,-46),(1285,-54),(1322,-52),(1368,-44),(1406,-42)),26,4.6,.38),
 ('Juniper gate / west folded shoulder',1,((1355,36),(1391,35),(1443,42),(1496,57),(1541,65)),33,8.2,.46),
 ('Ferry bend / undermined west table',1,((1532,30),(1568,34),(1614,38),(1652,49),(1694,63)),30,7.7,.46),
 ('Ferry bend / east runout from the earlier cap',-1,((1538,-36),(1593,-40),(1642,-43),(1696,-52),(1730,-69)),31,6.1,.30),
 ('Ferry narrows / iron-cemented west cliff',1,((1682,37),(1725,38),(1761,41),(1802,47),(1844,48),(1880,58)),38,14.8,.36),
 ('Ferry narrows / west shelf beyond the confluence',1,((1822,49),(1868,48),(1904,37),(1942,36),(1978,53)),28,8.6,.38),
 ('Ferry narrows / opposing sandstone remnants',-1,((1723,-38),(1758,-45),(1801,-48),(1847,-48),(1901,-45),(1941,-58)),31,10.2,.33),
 ('Dry Crossing / resistant nose',-1,((1923,-36),(1959,-41),(1991,-53),(2025,-73),(2063,-96)),32,8.7,.47),
 ('Dry Crossing / low outside gravel scarp',-1,((2068,-78),(2122,-81),(2173,-80),(2221,-87),(2266,-105)),33,5.2,.29),
 ('Low plateau / sloping toe below the old mesa',-1,((2229,-73),(2278,-62),(2312,-38),(2355,-37),(2399,-46),(2431,-52)),25,6.2,.35),
 ('Juniper sandstone break / three linked courses',-1,((1445,-33),(1476,-34),(1512,-29),(1546,-33),(1586,-44)),35,11.9,.57),
 ('Ferry exit / fractured walls of the dry confluence',1,((1878,30),(1910,31),(1942,30),(1976,33),(2010,41),(2035,65)),35,13.4,.52),
 ('Dry Crossing / eastern blunt strata',-1,((1897,-30),(1932,-31),(1964,-29),(1993,-33),(2021,-48)),33,10.1,.52),
 ('Dry Crossing / opposite ridge of the lower ravine',-1,((2050,-109),(2096,-110),(2143,-129),(2199,-116),(2241,-110)),47,12.4,.56),
 ('Three Sisters / split basal rim',-1,((2297,-43),(2331,-40),(2356,-30),(2393,-37),(2437,-64)),28,9.3,.59),

)

# The gullies are authored from spreading mouths to the headcuts. Their ends
# meet the native fan surface, and the road-side flats leave room for the wash.
FANS=(
 ('Juniper gate / ephemeral west feeder',((1250,21),(1281,28),(1297,49),(1286,73)),19,6.2,5.2,3.5),
 ('Juniper bend / toe notch below the dark cap',((1374,-21),(1382,-36),(1405,-54),(1397,-74)),22,6.9,7.1,3.1),
 ('Juniper bend / first west deposit',((1390,21),(1409,34),(1413,57),(1389,89)),22,7.3,4.7,3.7),
 ('Ferry bend / mouth of the long western rill',((1495,22),(1508,29),(1507,46),(1517,62),(1532,82)),24,7.3,5.4,3.6),
 ('Ferry bend / twin incisions under the east crust',((1510,-21),(1520,-28),(1513,-49),(1539,-87)),21,6.4,6.6,3.4),
 ('Ferry bend / low floodplain bench',((1617,22),(1628,28),(1650,40),(1671,58),(1692,93)),24,8.2,4.1,3.4),
 ('Ferry narrows / west confluence',((1734,22),(1750,29),(1760,44),(1758,67),(1765,92)),25,7.8,7.0,3.1),
 ('Ferry narrows / eastern short fan',((1763,-20),(1770,-28),(1778,-43),(1800,-64),(1817,-88)),24,8.3,6.8,3.8),
 ('Ferry narrows / long north-facing chute',((1825,21),(1843,30),(1838,48),(1825,70),(1836,91)),25,8.5,8.8,3.6),
 ('Ferry narrows / exit behind the east apron',((1885,-20),(1889,-32),(1901,-43),(1914,-67),(1904,-96)),24,7.4,6.2,3.0),
 ('Dry Crossing / western late split',((1911,20),(1924,27),(1938,48),(1951,70),(1969,94)),24,8.5,6.6,3.6),
 ('Dry Crossing / upstream rust gullies',((1969,-21),(1981,-30),(1993,-49),(2023,-91)),22,7.0,6.4,3.2),
 ('Dry Crossing / widening braided gravel fan',((2026,21),(2038,35),(2018,60),(2040,92),(2057,131)),25,8.1,5.0,3.3),
 ('Lower gravel plain / outer erosion',((2167,-37),(2182,-57),(2207,-79),(2184,-117)),30,8.7,5.1,3.5),
 ('Plateau bend / outwash below the existing cliff',((2310,-20),(2324,-35),(2337,-51),(2357,-89)),24,7.2,6.1,2.7),
 ('Juniper / road approach split in the thick lower bed',((1495,-21),(1502,-29),(1516,-50),(1509,-75)),20,6.2,6.8,3.6),
 ('Ferry exit / weathered outlet through the west bed',((1943,20),(1954,26),(1961,36),(1965,64),(1977,88)),22,7.3,7.1,3.2),
 ('Ferry exit / short dry fork along old eastern bed',((1955,-20),(1962,-26),(1974,-41),(1962,-77)),21,6.7,5.7,3.6),
 ('Dry Crossing / major break on the far ridge',((2095,-52),(2092,-71),(2105,-100),(2126,-136),(2174,-161)),28,9.1,9.2,3.9),
 ('Three Sisters / fan worn through the thick foot',((2345,-21),(2357,-32),(2368,-54),(2383,-73)),23,7.8,6.7,3.4),

)

# Short pockets face the road. Two ends lose different amounts of rock while
# the main cap stays continuous through the ravine.
JOINTS=(
 (.287,.063,.66),(.488,.103,.61),(.556,.102,.74),(.684,.09,.66),
 (.417,.074,.77),(.411,.091,.79),(.572,.098,.83),(.621,.14,.88),
 (.571,.082,.77),(.593,.097,.69),
 (.50,.103,.68),(.519,.121,.78),(.462,.096,.74),(.591,.14,.87),(.503,.086,.76),
)


# Geological courses are measured against the road's elevation at each end.
# Different heights and widths keep each scarp's fracture pattern distinct.
BED_PLANES=(
 ('Juniper corner cross section',-1,((1448,-39),(1491,-40),(1528,-45),(1580,-60)),38,
  ((8.0,4.8,3.1),(16.7,5.8,3.9),(24.9,4.6,2.3))),
 ('Ferry / weathered terraces above the west fan',1,((1570,34),(1605,38),(1654,47),(1693,60)),31,
  ((5.3,4.6,2.3),(12.7,6.1,3.5),(18.4,4.2,2.0))),
 ('Ferry / high resistant west bench',1,((1684,36),(1742,44),(1801,51),(1884,55)),37,
  ((6.0,4.7,2.7),(13.2,5.5,3.2),(22.2,5.8,3.8))),
 ('Lower Ferry / scoured western dome',1,((1880,32),(1910,34),(1950,38),(2019,49)),32,
  ((4.0,4.2,2.4),(10.3,5.2,3.4),(15.8,3.9,2.6))),
 ('Lower Ferry / opposite flank below the shoulder',-1,((1902,-34),(1940,-36),(1982,-40),(2026,-48)),34,
  ((5.1,3.9,3.4),(11.7,5.0,3.9),(16.3,4.2,2.6))),
 ('Dry Crossing / the higher seam across the basin',-1,((2058,-113),(2114,-120),(2180,-141),(2235,-126)),44,
  ((-6.6,6.3,3.4),(1.6,5.8,4.6),(8.7,4.8,2.6))),
 ('Three Sisters / basal rock courses',-1,((2299,-41),(2333,-39),(2381,-45),(2429,-61)),32,
  ((5.5,4.3,2.2),(11.6,6.8,3.3),(19.0,5.4,2.9))),
)


# Metric slices from the scan. Their differences are merged into the same
# triangulated ground that carries the adjoining sandstone and alluvium.
SCAN_OUTCROPS=(
 ('Juniper / broad road-facing cap',-1,((1446,-42),(1494,-40),(1525,-39),(1569,-52)),31,29.,.00),
 ('Ferry / continuation of the west ridge',1,((1695,36),(1737,42),(1783,45),(1843,52)),36,27.,.08),
 ('Ferry / right defile close to the floodplain',-1,((1760,-37),(1823,-41),(1867,-42),(1908,-45)),41,23.,-.06),
 ('Crossing / far eroded table',-1,((2064,-121),(2126,-137),(2180,-125),(2257,-121)),49,28.,.00),
 ('Three Sisters / runout linked to the old bed',-1,((2287,-45),(2324,-44),(2362,-43),(2413,-64)),32,22.,.11),
)

# These two beds are visible obliquely from the approach. The lower one ends
# in the active wash, while the thicker shelf passes behind it and slumps.
JUNIPER_EAST_RIBS=(
 ('Juniper / lower fractured toe',((1472,-22),(1491,-23),(1511,-25),(1530,-33)),2.1,.67,.13),
 ('Juniper / thick eroded sandstone rib',((1488,-33),(1504,-30),(1530,-35),(1557,-49)),3.8,.47,.16),
)


def align(datum, route):
    points=[axis_point(datum,station,offset) for station,offset in route]
    along=BASIN['route_lengths'](points)
    edges=[(a[0],a[1],b[0]-a[0],b[1]-a[1],(along[i+1]-along[i])**2,along[i])
           for i,(a,b) in enumerate(zip(points,points[1:]))]
    return points,edges,along[-1]


def cells(datum,points,pad):
    x0,z0=datum['origin']
    nx,nz,step=datum['nx'],datum['nz'],datum['step']
    i0=max(0,int((min(x for x,z in points)-pad-x0)//step))
    i1=min(nx-1,int((max(x for x,z in points)+pad-x0)//step)+1)
    j0=max(0,int((min(z for x,z in points)-pad-z0)//step))
    j1=min(nz-1,int((max(z for x,z in points)+pad-z0)//step)+1)
    for j in range(j0,j1+1):
        for i in range(i0,i1+1):
            yield i+j*nx,x0+i*step,z0+j*step


def bed_relief(t,cross,width,rise,upper,phase,weathered):
    a,b,depth=JOINTS[phase]
    longitudinal=smooth(.006,.145,t)*(1-smooth(.795,.993,t))
    x=cross+2.43*sin(12.0*t+phase*1.10)+1.40*cos(33.9*t+.74*phase)
    coarse_foot=smooth(-19.,-5.,x)*(1-smooth(3.0,18.,x))
    lower=smooth(-4.3,-.4,x)
    main=.60+2.2*sin(18.2*t+phase)
    middle=smooth(5.+main,8.8+main,x)
    crown=smooth(13.0,17.0,x+3.8*sin(8.51*t-.55*phase))
    shoulder=(1-smooth(width*.67,width*1.40,x))
    notch=(1-smooth(.12,.90,abs((t-a-(x*.0008))/b)))*smooth(1.2,9.3,x)
    shoulder_slide=(1-smooth(.16,1.,abs(t-(.57+.04*sin(phase)))/.108))*.27
    resistant=shoulder*(.43*lower+(.39-shoulder_slide)*middle+upper*crown)*(1-depth*notch)
    taper=longitudinal*(1-.81*weathered)
    body=taper*(resistant+.21*coarse_foot)
    face=taper*smooth(.30,.61,resistant)*(1-smooth(12.,26.,x))
    fine=taper*coarse_foot
    shear=depth*notch*longitudinal*smooth(12.,23.,x)*(1-smooth(34.,52.,x))
    return body*rise,face,fine,shear


def grade_at(datum,station):
    profiles=datum['profiles']
    i=int((station-profiles[0][0])//10)
    a,b=profiles[i:i+2]
    return a[2]+(b[2]-a[2])*(station-a[0])/10


def fracture_courses(datum,height,runoff,gravel,courses):
    source=datum['heights']
    for n,(_,side,route,width,beds) in enumerate(courses):
        points,edges,length=align(datum,route)
        begin,end=route[0][0],route[-1][0]
        for i,x,z in cells(datum,points,width*1.48):
            across,t=BASIN['nearest_course'](edges,length,x,z)
            local=-side*across
            mask=(1-smooth(width*.74,width*1.19,abs(across)))
            mask*=smooth(.003,.14,t)*(1-smooth(.82,.996,t))
            if not mask:
                continue
            road=grade_at(datum,begin+(end-begin)*t)
            dip=.072*local + 1.26*sin(6.7*t+n*.8)+.73*cos(15.0*t+n*1.35)
            at=source[i]+height[i]-road-dip
            incisions=0.
            shelf=0.
            for j,(elevation,band,depth) in enumerate(beds):
                separation=at-elevation-.53*sin(t*(17.2+2*j)+j+n)
                seam=1-smooth(.14,band,abs(separation))
                fault=1-.79*(1-smooth(.026,.15,abs(t-(.34+.17*j+.046*sin(n)))))
                taper=mask*seam*fault*(1-.65*runoff[i])
                incisions=max(incisions,depth*taper)
                shelf=max(shelf,taper)
            height[i]-=incisions
            gravel[i]=max(gravel[i],.51*shelf*(1-smooth(4.,15.,at)))



def blend_conformant_scans(datum,height,gravel,cliff,outcrops):
    down=Vector((0,0,-1))
    for n,(_,side,route,width,rise,shift) in enumerate(outcrops):
        points,edges,length=align(datum,route)
        for i,x,z in cells(datum,points,width):
            across,t=BASIN['nearest_course'](edges,length,x,z)
            transverse=(-side*across)/width
            mask=(1-smooth(.36,.99,abs(transverse)))*smooth(.03,.18,t)*(1-smooth(.83,.988,t))
            if not mask:
                continue
            u=(t-.5)*.97+shift
            u*=1 if n%2 else -1
            v=transverse*.143+.014*cos(7.1*t+n)
            hit,*_=cliff.ray_cast(Vector((u,v,1)),down,1.1)
            if hit is None:
                continue
            scanned=(hit.z-.158)*rise
            height[i]+=mask*max(-3.5,min(5.15,scanned))
            gravel[i]=max(gravel[i],.29*mask*(1-smooth(1.25,3.8,scanned)))


def cut_east_ribs(datum,height,runoff,gravel,cliff,guides):
    down=Vector((0,0,-1))
    for n,(name,route,rise,break_t,break_width) in enumerate(JUNIPER_EAST_RIBS):
        points,edges,length=align(datum,route)
        guides.append((name,points))
        for i,x,z in cells(datum,points,16.):
            cross,t=BASIN['nearest_course'](edges,length,x,z)
            if abs(cross)>15.:
                continue
            face_position=cross+1.4*sin(t*20.2+n)+.65*cos(t*37.2-n)
            feather=smooth(.04,.21,t)*(1-smooth(.76,.98,t))
            notch=smooth(.018,break_width,abs(t-break_t+.015*face_position))
            strength=feather*(.24+.76*notch)*(1-.64*runoff[i])
            lip=smooth(-2.8,.80,face_position)*(1-smooth(4.+.9*n,11.7,face_position))
            foot=smooth(-14.,-5.,face_position)*(1-smooth(-2.8,2.0,face_position))
            lower_cut=smooth(-6.,-2.2,face_position)*(1-smooth(-2.0,.85,face_position))
            hit,*_=cliff.ray_cast(Vector(((t-.53)*.96,-.036*n+cross*.011,1)),down,1.1)
            grain=0. if hit is None else max(-.72,min(.81,(hit.z-.16)*4.4))
            height[i]+=strength*((rise+grain)*lip+.68*foot-1.30*lower_cut)
            gravel[i]=max(gravel[i],strength*(.69*foot+.31*lip))



def sculpt(datum,*,escarpments=ESCARPMENTS,fans=FANS,courses=BED_PLANES,outcrops=SCAN_OUTCROPS,east_ribs=True):
    count=len(datum['heights'])
    added=[0.]*count
    removed=added.copy()
    runoff=added.copy()
    gravel=added.copy()
    guides=[]
    cliff=SCANS['source_cliff']()
    for n,(name,route,width,throat,cut,fan) in enumerate(fans):
        points,edges,length=align(datum,route)
        guides.append((name,points))
        for i,x,z in cells(datum,points,width*1.57):
            incised,deposited,coarse=BASIN['wash_profile'](edges,length,x,z,width,throat,cut,fan,n*1.39)
            # Wider mouths retain toe material over dry sand but keep a shallow
            # thread in the centre. Headcuts remain recessed above them.
            runoff[i]=max(runoff[i],min(1.,1.26*incised/cut))
            gravel[i]=max(gravel[i],min(1.,1.31*coarse))
            added[i]=max(added[i],deposited)
            removed[i]=max(removed[i],incised)

    for n,(name,side,route,width,rise,upper) in enumerate(escarpments):
        points,edges,length=align(datum,route)
        guides.append((name,points))
        for i,x,z in cells(datum,points,width*1.62):
            cross,t=BASIN['nearest_course'](edges,length,x,z)
            inward=-side*cross
            if inward< -19.:
                continue
            body,face,foot,shear=bed_relief(t,inward,width,rise,upper,n,runoff[i])
            if body<=.001:
                continue
            # The profile is actual scan depth blended into the connected rock,
            # so the fracture continues into the apron without a perched mesh.
            measured=BASIN['cliff_texture'](cliff,t,inward/width,face,n)
            if n>=10:
                measured+=.83*BASIN['cliff_texture'](cliff,1-t,inward/width-.19,face,n+1)
            added[i]=max(added[i],body+1.23*measured)
            gravel[i]=max(gravel[i],min(1.,.83*foot+.43*face))
            removed[i]=max(removed[i],2.2*shear)

    height=[a-b for a,b in zip(added,removed)]
    fracture_courses(datum,height,runoff,gravel,courses)
    blend_conformant_scans(datum,height,gravel,cliff,outcrops)
    if east_ribs:
        cut_east_ribs(datum,height,runoff,gravel,cliff,guides)
    return height,runoff,gravel,guides


def main():
    p=argparse.ArgumentParser()
    p.add_argument('--datum',type=Path)
    p.add_argument('--blend',type=Path,required=True)
    p.add_argument('--output',type=Path,default=ROOT/'assets/terrain/desert-survey/early-basin/juniper-valley.bin.gz')
    args=p.parse_args(sys.argv[sys.argv.index('--')+1:])
    if args.datum:
        read=gzip.open if args.datum.suffix=='.gz' else open
        with read(args.datum,'rt',encoding='utf-8') as source:
            datum=json.load(source)
        terrain=BASIN['make_surface'](datum,*sculpt(datum))
        bpy.context.scene['Work']='Coastline GT Juniper and Ferry catchments | CC0 1.0'
        terrain.name='Juniper and Ferry catchments / survey metres'
        terrain.data.name=terrain.name
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend),compress=True)
    else:
        bpy.ops.wm.open_mainfile(filepath=str(args.blend))
        terrain=bpy.data.objects['Juniper and Ferry catchments / survey metres']
    BASIN['export_field'](terrain,args.output)


if __name__=='__main__':
    main()
