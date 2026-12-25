"""Sculpt consecutive lava exposures, wooded shelves and drainage heads."""
from math import cos, exp, floor, sin
from pathlib import Path
import base64
import json
import sys

import bpy

sys.path.insert(0,str(Path(__file__).resolve().parent))
from watershed import material, scan_depth, smooth, ground_mesh
from gorge import notch
from west_ravine import make_west
from east_basin import make_east_basin
from east_ribs import bake_east_ribs
from upper_hairpin import upper_wall
from pine_valley import pine_valley
from weirs import weave_weirs

OUTPUT = Path(__file__).resolve().parents[2] / 'assets/terrain/haruna-geology'

# Station, opening width, depth, and skew away from the road. These are
# independent fall lines and meet the road only above the existing verges.
CHANNELS={
    -1:[(1689,14.2,4.0,-.46),(1732,13.0,6.1,.32),(1792,13.8,6.1,-.39),
        (1960,13.0,6.4,-.18),(2224,11.7,6.7,.40),(2283,10.2,5.9,-.43),
        (2354,15.3,8.7,-.25),(2436,13.5,6.5,.35),(2503,11.4,5.9,-.38),
        (2620,16.5,5.2,.52),(2680,14.5,5.9,-.23)],
     1:[(1849,11.3,6.8,-.35),(1945,15.4,5.4,.54),(2071,13.0,7.1,-.30),
        (2124,15.6,7.5,.42),(2174,10.0,5.8,-.43),(2298,16.0,5.9,.28),
        (2396,17.0,6.1,-.43),(2480,15.3,5.5,.38),(2563,17.5,7.1,-.48),
        (2631,9.9,6.7,.50),(2704,13.3,7.5,-.44)],
}

# Long fall lines visible over the nearer road cuts. Half-runs are along
# drainage. The paired side slopes have different widths and catchment heads.
VALLEYS=[
    (-191,-209,.61,.79,51,16,7.1),(-144,-262,.42,.91,52,17,6.1),
    (-166,-290,.84,.54,48,17,7.5),(11,-251,-.33,.94,65,19,6.8),
    (101,-303,.38,.93,59,19,8.2),(182,-316,.36,.93,52,15,6.4),
    (267,-353,.82,.57,62,18,8.8),(350,-324,.67,.74,56,16,8.4),
    (405,-274,.39,.92,52,15,7.4),(398,-188,.42,.91,56,15,8.5),
    (389,-111,.17,.99,67,18,9.3),
]
# Scoured road cuts give way to gentler depositional fans and isolated lava
# noses. The rock masses occupy overlapping reaches, on alternating banks.
BLUFFS={
    -1:[(1690,21,3.7),(1754,29,5.2),(1813,24,4.4),(1925,44,2.8),
        (2260,38,6.8),(2329,32,4.4),(2394,46,6.0),(2472,36,5.1),(2643,34,4.1)],
     1:[(1863,28,5.0),(1998,30,4.5),(2103,29,6.7),(2150,28,5.9),
        (2264,37,3.5),(2371,51,4.2),(2451,38,5.2),(2531,37,5.8),
        (2593,38,4.9),(2672,47,6.8),(2730,30,5.5)],
}


def bell(u):
    return exp(-u*u)

# Alternating bank exposures on the switchbacks below the summit.
# The relief incisions descend along a joint into the weathered apron.
UPPER_CHANNELS={
    -1:[(205,11,4.0,.37),(265,13,6.0,-.48),(332,16,6.2,.45),
        (399,14,7.2,-.24),(447,13,6.6,.43),(513,12,4.3,-.44),
        (867,13,6.1,-.40),(936,15,7.8,.35),(989,16,6.9,-.63),
        (1062,13,7.2,.40),(1120,16,6.0,-.28),(1160,10,5.6,.51),
        (1490,12,5.2,-.31)],
     1:[(342,16,4.8,-.46),(485,18,6.1,.46),(565,16,6.5,-.54),
        (630,14,7.2,.38),(691,15,7.7,-.46),(747,16,5.9,.57),
        (805,15,6.1,-.54),(850,13,4.3,.46),(1110,19,4.7,.48),
        (1208,16,6.5,-.35),(1270,14,8.2,.46),(1350,15,6.3,-.42),
        (1413,13,7.5,.41),(1473,15,5.7,-.52)],
}
UPPER_BROW={
    -1:[(231,34,4.1),(304,32,5.7),(362,37,5.8),(423,35,6.9),
        (907,36,4.6),(971,31,6.6),(1025,32,6.8),(1092,36,5.2),(1141,34,4.9)],
     1:[(531,37,4.5),(600,32,6.1),(663,38,4.8),(715,39,5.7),(780,38,6.6),
        (1238,37,5.8),(1303,35,6.5),(1381,33,5.2),(1450,38,7.0),(1514,29,5.7)],
}


def upper_cut(x,z,s,lateral,relief,scan,return_clearance):
    d=abs(lateral)
    if s<178 or s>=1540 or d<19 or d>148:
        return 0
    side=-1 if lateral<0 else 1
    along=smooth(178,213,s)*(1-smooth(1507,1540,s))*smooth(65,88,return_clearance)
    toe=smooth(19,25,d)*(1-smooth(106,148,d))
    exposed=smooth(2.4,12.6,relief)
    nose=0
    for station,width,height in UPPER_BROW[side]:
        shift=(d-29)*(.24+.21*sin(station*.15))
        nose=max(nose,height*bell((s-station-shift)/width))
    runoff=0
    for outlet,width,depth,skew in UPPER_CHANNELS[side]:
        bend=skew*(d-26)+3.5*sin((d-26)*.101+outlet*.11)
        run=bell((s-outlet-bend)/(width*(.68+.46*smooth(25,75,d))))
        runoff=max(runoff,run*depth)
    apron=bell((d-29-4.7*sin(s*.024))/10.8)
    bench=bell((d-47-6.3*sin(s*.016+d*.022))/14.1)
    scarp=bell((d-71-7.6*cos(s*.018))/23.5)
    ridge=bell((d-102-10.4*sin(s*.011))/30.2)
    ledge=(.68*apron-.20*bench+.34*scarp+.38*ridge)*nose
    chute=runoff*(.52*apron+.90*bench+.68*scarp+.34*ridge)
    weathering=(2.9*apron+4.9*bench+3.7*scarp)*scan(
        .50+.39*sin(.113*x-.019*z),.50+.43*cos(.078*z+.098*x))
    lee=1.35*ridge*sin(s*.042+.41*d)
    cleft=bell((d-26-1.85*sin(s*.040))/7.4)
    ravine_toe=cleft*(.29*nose-.49*runoff)
    change=along*toe*(exposed*(ledge+weathering-chute+ravine_toe)+lee)
    # At the outside of the first hairpin and the uphill tread on its
    # return, compound andesite shoulders expose oblique fractures at
    # driver height. The foot is a softer deposit, widening below each joint.
    outside=side<0 and 437<s<509
    uphill=side>0 and 716<s<817
    if outside or uphill:
        centers=(451,475,494) if outside else (735,764,788)
        widths=(10.8,9.2,12.4) if outside else (12.8,10.2,11.6)
        contact=s+.57*(d-23)+3.0*sin(.192*d-.044*s)
        rock=0
        joints=0
        for i,(center,width) in enumerate(zip(centers,widths)):
            rock+=bell((contact-center)/width)*(1.0-.21*(i%2))
            joints+=bell((contact-center-11-1.7*i)/(width*.65))
        band=bell((d-24.1-2.4*cos(s*.041))/8.)
        talus=bell((d-20.3+1.7*sin(s*.029))/5.1)
        window=smooth(17.5,21.5,d)*(1-smooth(45,58,d))*smooth(1.4,9.5,relief)
        change+=window*(band*(3.76*rock-4.35*joints)+1.31*talus*rock)
    # Indent between the ribs while keeping every triangular verge outside
    # the authored profile. Existing concrete channels use their own grade.
    return max(-8.8,min(7.8,change))


def cut(x,z,s,lateral,relief,scan):
    if s<1640 or s>2765 or abs(lateral)<16 or abs(lateral)>169:
        return 0
    side=-1 if lateral<0 else 1
    d=abs(lateral)
    working=smooth(1640,1685,s)*(1-smooth(2730,2765,s))*smooth(16,23,d)*(1-smooth(99,137,d))
    # Keep the working earthworks and drains in the centre of the pass.
    saddle=smooth(1860,1901,s)*(1-smooth(2026,2074,s))
    working*=1-.93*saddle*(1-smooth(27,56,d))
    station=s+.15*d*sin(s*.045+d*.08)
    nose=0
    for apex,span,rise in BLUFFS[side]:
        sway=(d-30)*(.18+.19*sin(apex))
        nose=max(nose,rise*bell((station-apex-sway)/span))
    runoff=0
    for outlet,width,depth,skew in CHANNELS[side]:
        bank=width*(.69+.44*smooth(21,47,d))
        bend=skew*(d-21)+2.1*sin((d-21)*.14+outlet*.17)
        incision=depth*bell((s-outlet-bend)/bank)
        runoff=max(runoff,incision)
    mid=26+5.6*sin(s*.012)+2.25*sin(s*.037+d*.016)
    upper=50+9.8*cos(s*.016)+3.3*sin(s*.041)
    ashbank=bell((d-mid)/10.4)
    headwall=bell((d-upper)/16.9)
    ridge=bell((d-73-9*cos(s*.012))/29.)
    relief_gate=smooth(3.2,19.,relief)
    crumble=(.72*scan(.5+.41*sin(.047*x+.096*z),.51+.41*cos(.083*z-.091*x))
              +.37*scan(.5+.37*cos(.163*x-.082*z),.50+.43*sin(.085*x+.143*z)))
    undercut=-(.39*ashbank+.86*headwall+.42*ridge)*runoff
    face=nose*(.62*ashbank-.44*headwall+.35*ridge)*(1-.74*smooth(2,5.5,runoff))
    scan_relief=crumble*(5.2*ashbank+8.6*headwall)*relief_gate
    # Broader rounding of the old uniform face, strongest off the existing
    # high exposed ground. Lower forested flanks can retain a fuller shoulder.
    exposed=1.15*relief_gate*(.44+.56*sin(s*.021+1.7)**2)
    soften=-exposed*(1.68*ashbank+.53*headwall)
    long_rise=smooth(34,54,d)*(1-smooth(119,167,d))
    long_change=0
    for cx,cz,c,u,length,width,height in VALLEYS:
        dx,dz=x-cx,z-cz
        if abs(dx)>length*1.6 or abs(dz)>length*1.6:
            continue
        strike=(c*dx+u*dz)/length
        bank=(c*dz-u*dx)/width
        curve=.37*sin(2.9*strike+cx*.05)+.19*strike
        bottom=bell((bank-curve)*1.03)*(.65+.35*smooth(-.77,.49,strike))
        bank_relief=bell((bank-curve-.91)*1.34)*.46+bell((bank-curve+1.30)*1.09)*.31
        long_change+=(bank_relief-bottom)*height*bell(strike*1.14)
    result=working*(undercut+face+scan_relief+soften)+long_change*long_rise
    if side<0 and 1650<s<1815:
        # Two broad solid noses advance toward the lower lane, and the soft
        # seam between them follows their shared fall line into the toe.
        strike=s+.42*(d-26)+3.2*sin(d*.21)
        a=.93*bell((strike-1692)/10.2)
        b=.81*bell((strike-1733)/14.1)
        wash=bell((strike-1712)/10.5)
        lip_run=29+2.9*sin((s-1651)*.053)
        apron=bell((d-lip_run)/12.5)
        slope=apron*(4.10*(a+b)-2.86*wash)
        result+=working*slope
    if 28<x<104 and 20<z<44:
        # Break the visible rim into oblique projections instead of isolated
        # blocks on the face. Their contact runs down into the lower scree.
        fall=z-23
        form=x-.57*fall
        rock=.92*bell((form-46)/6.9)+.76*bell((form-76)/9.1)
        fissure=bell((form-61)/8.3)
        mask=smooth(28,43,x)*(1-smooth(83,104,x))*smooth(20,25,z)*(1-smooth(36,44,z))
        result+=mask*(2.95*rock-3.13*fissure)*(1-.32*smooth(28,38,z))
    # Soft aprons start above the edge even at the exit of the first cut,
    # where the native toe must keep a continuous rise into the mountain.
    limit=smooth(19,34,d)
    return max(-1.25-6.7*limit,min(1.0+5.4*limit,result))


def encode(values,grid):
    left,front,step,nx,nz=(grid[k] for k in ('left','front','step','nx','nz'))
    scale=6 if grid.get('reach')=='pines' else 12
    units=f',scale:{scale}' if scale!=12 else ''
    data=bytes(max(0,min(255,128+round(value*scale))) for value in values)
    # Compact runs of unchanged elevation. Both tiers share the controls.
    compact=bytearray()
    cursor=0
    while cursor<len(data):
        start=cursor
        empty=data[cursor]==128
        while cursor<len(data) and cursor-start<128 and (data[cursor]==128)==empty:
            cursor+=1
        compact.append((cursor-start-1)+(128 if empty else 0))
        if not empty:
            compact.extend(data[start:cursor])
    encoded=base64.b64encode(compact).decode('ascii')
    lines='\n'.join(f" '{encoded[i:i+100]}'" for i in range(0,len(encoded),100))
    out=('// Generated by tools/haruna-geology/ravines.py.\n'
         f'export const ravineGrid={{left:{left},front:{front},step:{step},nx:{nx},nz:{nz}{units}}};\n'
         f"export const ravineData=atob([\n{lines.replace(chr(10),','+chr(10))}\n].join(''));\n")
    name={'upper':'upper-ravine-field.mjs','gorge':'gorge-field.mjs','west':'west-ravine-field.mjs','east':'east-basin-field.mjs','hairpin':'upper-hairpin-field.mjs','pines':'pine-valley-field.mjs'}.get(grid.get('reach'),'ravine-field.mjs')
    (OUTPUT/name).write_text(out)


def main():
    source,destination=sys.argv[sys.argv.index('--')+1:]
    grid=json.loads(Path(source).read_text())
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    scan=scan_depth()
    reach=grid.get('reach')
    gorge=notch(grid,scan) if reach=='gorge' else None
    west=make_west(grid,scan) if reach=='west' else None
    east=make_east_basin(grid,scan) if reach=='east' else None
    hairpin=upper_wall(grid,scan) if reach=='hairpin' else None
    pines=pine_valley(grid,scan) if reach=='pines' else None
    left,front,step,nx,nz=(grid[k] for k in ('left','front','step','nx','nz'))
    base=[]
    for i,(height,s,d,road,*reserve) in enumerate(grid['samples']):
        x=left+step*(i%nx)
        z=front+step*(i//nx)
        if west:
            rise=west(x,z,s,d,height,road,reserve[0])
        elif east:
            rise=east(x,z,s,d,height,road,reserve[0])
        elif hairpin:
            rise=hairpin(x,z,s,d,height,road,reserve[0])
        elif pines:
            rise=pines(x,z,s,d,height,road,reserve[0])
        elif gorge:
            rise=gorge(x,z,s,d,height-road,reserve[0])
        elif reach=='upper':
            rise=upper_cut(x,z,s,d,height-road,scan,reserve[0])
        else:
            rise=cut(x,z,s,d,height-road,scan)
        base.append(rise)
    def height(x,z,shaped):
        i=round((x-left)/step)+round((z-front)/step)*nx
        return grid['samples'][i][0]+(base[i] if shaped else 0)
    extent=dict(left=left,front=front,right=left+step*(nx-1),back=front+step*(nz-1))
    ground_mesh('Haruna / lava shoulders, cedar valley and incised fans',extent,
                lambda x,z:height(x,z,True),material(),step=step)
    original=ground_mesh('Haruna / uncut surveyed ground reference',extent,
                         lambda x,z:height(x,z,False),step=step)
    original.hide_set(True)
    original.hide_render=True
    if west or east or hairpin or pines:
        def surface(x,z):
            u,v=(x-left)/step,(z-front)/step
            i,j=floor(u),floor(v)
            a,b=u-i,v-j
            y=[height(left+(i+di)*step,front+(j+dj)*step,True)
               for dj in (0,1) for di in (0,1)]
            return (1-b)*((1-a)*y[0]+a*y[1])+b*((1-a)*y[2]+a*y[3])
        if west:
            weave_weirs(grid,surface,OUTPUT)
        elif hairpin:
            bake_east_ribs(grid,surface,OUTPUT,stem='upper-hairpin-ribs',label='Upper hairpin lava cuts')
        elif pines:
            bake_east_ribs(grid,surface,OUTPUT,stem='pine-valley-ribs',label='Pine valley lava ledges')
        else:
            bake_east_ribs(grid,surface,OUTPUT)
    encode(base,grid)
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(destination).resolve()))


if __name__=='__main__':
    main()
