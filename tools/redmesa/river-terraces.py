"""Author the Red Mesa strike benches, gully mouths and playa rims in Blender."""
import argparse
import gzip
from math import cos, pi, sin
from pathlib import Path
from random import Random
import struct
import sys

import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from east_valley import SECTIONS, WIDTH, valley_section


OUTPUT = Path(__file__).resolve().parents[2] / 'assets/terrain/desert-survey'
BED = (.385, .199, .104)
IRON = (.346, .151, .073)
LIP = (.492, .284, .157)
POUCH = (.314, .165, .092)
SCREE = (.408, .235, .137)
SAND = (.447, .283, .163)
CALICHE = (.485, .343, .233)
SALT = (.517, .392, .288)

# Cross section rows: graded distance from the toe, height in metres,
# stone pigment, amount of sediment retained on this bench. Distances are
# dimensionless relative to half the named footprint depth. The upper lip
# often reaches forward of its root, creating a real resistant overhang.
FAMILIES = {
    'river-terrace': {
        'metres': (56, 32),
        'rows': [(-1,-.37,SAND,.32),(-.80,.30,SAND,.74),(-.65,.65,SCREE,.81),
                 (-.57,1.16,POUCH,.30),(-.56,2.18,LIP,.08),(-.59,2.53,LIP,.09),
                 (-.43,2.80,BED,.20),(-.23,3.06,SCREE,.61),(-.02,3.23,BED,.56),
                 (.08,4.29,IRON,.22),(.07,4.75,LIP,.10),(.25,5.08,LIP,.19),
                 (.51,4.91,SCREE,.67),(.73,3.21,SAND,.65),(1,-.37,SAND,.33)],
        'slots': [(-.58,.14,1.8,.74),(-.09,.175,3.7,2.30),(.38,.188,2.71,1.72),(.71,.083,1.3,.58)],
        'split': .51,
    },
    'jointed-wall': {
        'metres': (64, 36),
        'rows': [(-1,-.37,SAND,.41),(-.82,.44,SCREE,.91),(-.66,1.29,SCREE,.86),
                 (-.53,2.43,POUCH,.30),(-.51,3.43,BED,.13),(-.57,3.97,LIP,.09),
                 (-.54,4.31,LIP,.07),(-.34,4.66,IRON,.15),(-.24,5.01,POUCH,.29),
                 (-.21,5.71,IRON,.11),(-.25,6.27,LIP,.08),(-.16,6.58,LIP,.11),
                 (.02,6.96,BED,.22),(.26,6.58,BED,.39),(.60,4.07,SCREE,.61),
                 (.80,1.43,SAND,.63),(1,-.37,SAND,.29)],
        'slots': [(-.74,.066,1.5,.65),(-.40,.17,4.4,2.13),(-.06,.073,2.1,1.47),
                  (.21,.128,3.1,1.57),(.59,.126,2.5,1.49)],
        'split': .60,
    },
    'gully-mouth': {
        'metres': (64, 46),
        'rows': [(-1,-.37,SAND,.31),(-.83,.31,SAND,.51),(-.62,.65,SAND,.81),
                 (-.48,1.08,SCREE,.80),(-.34,1.74,SCREE,.66),(-.27,2.38,POUCH,.55),
                 (-.12,2.97,BED,.55),(.04,3.29,SCREE,.77),(.25,3.87,BED,.50),
                 (.23,4.08,LIP,.41),(.45,4.39,BED,.32),(.59,4.71,SCREE,.31),
                 (.81,2.35,SAND,.46),(1,-.37,SAND,.32)],
        'slots': [(-.64,.18,1.7,2.88),(-.19,.22,3.8,4.11),(.49,.20,2.8,3.05)],
        'split': .79,
    },
    'caliche-bench': {
        'metres': (52, 34),
        'rows': [(-1,-.37,SAND,.24),(-.77,.41,SAND,.72),(-.58,.91,SCREE,.81),
                 (-.48,1.33,SCREE,.61),(-.42,2.01,POUCH,.30),(-.48,2.52,CALICHE,.18),
                 (-.28,2.74,CALICHE,.34),(-.08,2.97,SCREE,.49),(.18,3.30,SAND,.59),
                 (.21,3.91,POUCH,.27),(.20,4.17,CALICHE,.22),(.44,4.40,CALICHE,.39),
                 (.70,2.99,SCREE,.51),(1,-.37,SAND,.35)],
        'slots': [(-.56,.122,2.23,1.35),(.01,.203,2.24,1.67),(.58,.139,1.86,1.05)],
        'split': .49,
    },
    'mine-spoil': {
        'metres': (48, 38),
        'rows': [(-1,-.37,SCREE,.38),(-.85,.40,SCREE,.61),(-.58,1.52,POUCH,.83),
                 (-.43,2.45,IRON,.85),(-.25,3.13,BED,.78),(-.17,3.49,LIP,.42),
                 (.04,3.60,SCREE,.54),(.24,3.78,SCREE,.39),(.35,4.77,IRON,.88),
                 (.44,5.78,BED,.69),(.64,4.58,SCREE,.70),(.79,2.27,SAND,.81),
                 (1,-.37,SAND,.31)],
        'slots': [(-.35,.204,2.63,2.53),(.29,.131,2.58,2.09),(.68,.121,1.69,1.39)],
        'split': .66,
    },
    'playa-rim': {
        'metres': (65, 40),
        'rows': [(-1,-.37,SAND,.58),(-.84,.13,SALT,.48),(-.63,.30,SALT,.51),
                 (-.55,.49,SAND,.66),(-.43,.87,SCREE,.69),(-.38,.96,CALICHE,.47),
                 (-.23,1.45,POUCH,.24),(-.24,1.78,CALICHE,.38),(-.04,1.92,CALICHE,.28),
                 (.25,2.11,SALT,.32),(.40,2.43,SALT,.44),(.68,2.11,SALT,.40),
                 (.83,.91,SAND,.52),(1,-.37,SAND,.41)],
        'slots': [(-.64,.17,1.16,1.54),(-.08,.20,2.08,2.15),(.52,.147,1.79,1.57)],
        'split': .68,
    },
}

FAULTED_ESCARPMENTS = (
    {
        'metres': (78, 42),
        'rows': [(-1,-.42,SAND,.32),(-.84,.34,SAND,.70),(-.66,.76,SCREE,.90),
                 (-.55,1.62,SCREE,.85),(-.46,2.74,POUCH,.49),(-.38,3.04,BED,.16),
                 (-.39,3.62,LIP,.11),(-.30,4.15,BED,.27),(-.22,4.38,IRON,.41),
                 (-.15,5.26,BED,.18),(-.17,6.21,LIP,.11),(-.12,7.41,BED,.10),
                 (.01,8.03,LIP,.19),(.21,8.32,BED,.28),(.40,8.12,SCREE,.64),
                 (.56,6.99,SCREE,.72),(.75,4.52,SAND,.69),(1,-.42,SAND,.29)],
        'joints': [(-.67,.087,3.75,2.12,-.12),(-.24,.146,6.93,5.55,.19),
                   (.13,.070,2.12,2.40,-.08),(.52,.100,4.25,4.92,.11)],
        'slump': (.50,.33,-.87),
        'dip': -.046,
    },
    {
        'metres': (72, 46),
        'rows': [(-1,-.42,SAND,.30),(-.89,.31,SAND,.75),(-.70,.84,SCREE,.93),
                 (-.49,1.57,SCREE,.87),(-.36,2.22,POUCH,.55),(-.31,3.41,IRON,.32),
                 (-.35,4.37,BED,.14),(-.37,4.97,LIP,.09),(-.29,5.12,BED,.32),
                 (-.15,5.43,POUCH,.40),(-.08,5.75,BED,.34),(-.09,6.74,LIP,.16),
                 (.05,7.02,BED,.19),(.16,7.39,LIP,.19),(.35,7.72,SCREE,.53),
                 (.55,6.55,SCREE,.66),(.75,4.15,SAND,.71),(1,-.42,SAND,.38)],
        'joints': [(-.58,.15,5.27,4.60,-.16),(-.21,.075,2.9,1.8,.12),
                   (.24,.131,6.25,4.32,.20),(.73,.11,3.42,2.59,-.07)],
        'slump': (-.62,.39,.93),
        'dip': .071,
    },
)


def clamp(n, a=0, b=1):
    return min(b, max(a, n))


def smooth(a, b, x):
    t = clamp((x-a)/(b-a))
    return t*t*(3-2*t)


def mix(a, b, t):
    return a+(b-a)*t


def sections(family, economy, seed):
    width, depth = family['metres']
    profile = family['rows']
    slots = family['slots']
    rand = Random(seed)
    phase, dip = rand.uniform(-pi, pi), rand.uniform(-.055, .075)
    seed_column = 34 if economy else 64
    columns = {-1+2*i/seed_column for i in range(seed_column+1)}
    for x, span, _, _ in slots:
        columns.update(x+span*side for side in (-1, -.38, 0, .44, 1))
    columns = sorted(clamp(u, -1, 1) for u in columns)
    rows = []
    for i, a in enumerate(profile):
        rows.append(a)
        if not economy and i+1 < len(profile):
            b = profile[i+1]
            rows.append(tuple(mix(q, r, .39) if k != 2 else tuple(mix(c, d, .39) for c, d in zip(q, r))
                              for k, (q, r) in enumerate(zip(a, b))))
    points, colors, seats, gullies, sediments, faces = [], [], [], [], [], []
    for i, u in enumerate(columns):
        taper = 1-smooth(.66, 1, abs(u))
        bulge = .48*sin(5.43*u+phase)+.29*sin(9.16*u-phase)+.19*sin(17.54*u+phase*.37)
        for j, (v, height, pigment, debris) in enumerate(rows):
            crown = smooth(.43, 4.1, height)
            border = smooth(0, .20, 1-abs(v))
            inset, incision, water = 0, 0, 0
            for x, span, relief, lower in slots:
                wandering = x + span*(.44*v+.20*sin(v*3.5+x*6.8))
                channel_width = span*mix(1.32, .70, smooth(-.75, .86, v))
                fault = 1-smooth(.05, 1, abs((u-wandering)/channel_width))
                inset += relief * fault**1.42 * smooth(-.84, -.22, v) * (1-.63*smooth(.33, .69, v))
                incision += lower * fault**1.63 * mix(.65, 1.0, crown)
                water = max(water, fault)
            scallops = (.27*sin(20.4*u+v*6.2+phase)+.11*cos(39*u-v*7.8))*(1-.5*water)*border
            strike = width*.5*u+scallops*taper
            # Thick resistant shelves form little dry floored bays. The mud
            # slopes between them slope back to the outer and rear perimeter.
            outward = depth*.5*(v+.046*bulge*border) + inset*taper + .23*bulge*border
            thickness = mix(.92, 1.07, .5+.5*sin(u*5.3+phase*1.6))
            height_tilt = dip*strike * border * mix(.22, .97, crown)
            loss = mix(.33, 1.00, family['split'])*incision
            y = mix(-.37, height*thickness-loss+height_tilt+scallops*(.68+.28*debris), taper)
            y = mix(-.37, y, border)
            retain = taper*border
            points.append((strike, outward, y))
            stain = .90+.087*sin(5*v+4*u)+.088*sin(15*u+2.9*v+phase) - .21*water*crown
            colors.append(tuple(clamp(ch*stain, 0, 1) for ch in pigment))
            seats.append(retain*mix(.32, .96, crown)*(1-.67*debris))
            gullies.append(retain*water)
            sediments.append(retain*debris)
            if i and j:
                k = (i-1)*len(rows)+j-1
                n = k+len(rows)
                faces.append((k,n,n+1,k+1))
    add_bed_fragments(points, colors, seats, gullies, sediments, faces, (width, depth), slots,
                      (profile[3][2], profile[5][2]), economy, rand)
    return points, colors, seats, gullies, sediments, faces


def faulted_escarpment(family, economy, seed):
    width, depth = family['metres']
    joints = family['joints']
    profile = family['rows']
    slump_centre, slump_width, asymmetry = family['slump']
    columns = 38 if economy else 73
    traces = {-1 + 2*i/columns for i in range(columns+1)}
    for u, aperture, _, _, lean in joints:
        traces.update(u + lean*.25 + aperture*i for i in (-1, -.5, 0, .46, 1))
    traces = sorted(x for x in traces if -1 <= x <= 1)
    rows = []
    for i, row in enumerate(profile):
        rows.append(row)
        if not economy and i+1 < len(profile):
            v,h,colour,debris = row
            next_v,next_h,next_colour,next_debris = profile[i+1]
            rows.append((mix(v,next_v,.54),mix(h,next_h,.54),
                         tuple(mix(a,b,.54) for a,b in zip(colour,next_colour)),mix(debris,next_debris,.54)))

    points, colors, seats, gullies, sediments, faces = [], [], [], [], [], []
    for i,u in enumerate(traces):
        # A removal wedge thins the crest and spreads the missing rock downhill.
        # All layers share the fault traces, but their thick faces pinch out at
        # different strike positions. The broad rubble foot occupies the slump.
        end = 1-smooth(.62+.11*asymmetry*u, 1, abs(u))
        slump = 1-smooth(.10, 1, abs((u-slump_centre)/slump_width))
        previous_cross = -depth
        for j,(v,h,pigment,debris) in enumerate(rows):
            border = smooth(0,.23,1-abs(v))
            upper = smooth(3.1,7,h)
            face = smooth(-.85,-.30,v)*(1-.57*smooth(.18,.80,v))
            front = (1-smooth(-.37,.26,v))*smooth(-.97,-.64,v)
            retreat, down, cut = 0,0,0
            for root, aperture, setback, throw, lean in joints:
                strike = root + lean*(h/8-.26) + .037*sin(v*3.2+root*7.2)
                cleft = 1-smooth(.10,1,abs((u-strike)/(aperture*mix(1.32,.74,upper))))
                retreat += setback*cleft*face
                down += throw*cleft*mix(.42,1,upper)
                cut = max(cut,cleft)

            toe_fingers = .86 + .35*sin(6.4*u+2.7*v+asymmetry) + .19*cos(15.8*u-3.1*v)
            boulder_bank = slump*front*(1.10+.82*smooth(.02,.45,abs(u-slump_centre)))*toe_fingers
            fullness = .57 + .33*sin(u*3.1+asymmetry) + .23*cos(u*6.7-v*3.6)
            thickness = 1 + .32*fullness*(1-.76*debris) - .39*slump*upper
            undercut = .59*fullness*face*(1-.72*debris)
            surface_break = .31*sin(19*u+4.7*v)+.22*cos(31*u-6.2*v)
            displacement = family['dip']*u*width*.5*upper + surface_break*face
            raised = h*thickness - down*.76 - 1.82*slump*upper + boulder_bank + displacement
            strike = width*.5*u + end*border*(.51*sin(v*4.3+5.61*u)+.22*cut)
            cross = depth*.5*v + end*border*(.68*retreat+undercut-1.58*boulder_bank)
            # Fissures can make a wall nearly vertical. Beyond that their
            # retreat widens the notch, avoiding folded razor-thin surfaces.
            cross = max(previous_cross+.11,cross)
            previous_cross = cross
            points.append((strike,cross,mix(-.42,raised,end*border)))
            fallen = clamp(max(debris,.94*slump*front)+.15*cut*front)
            tone = .96 + .115*fullness - .142*cut*face
            tint = mix(slump*front,.03,.27)
            colors.append(tuple(clamp(tone*mix(a,b,tint)) for a,b in zip(pigment,SCREE)))
            seats.append(end*border*face*(1-.82*fallen))
            gullies.append(end*border*cut*front)
            sediments.append(end*border*fallen)
            if i and j:
                k = (i-1)*len(rows)+j-1
                n = k+len(rows)
                faces.append((k,n,n+1,k+1))

    sources = [(u,aperture,setback,throw) for u,aperture,setback,throw,_ in joints]
    sources.append((slump_centre,slump_width*.36,6.7,3.6))
    add_bed_fragments(points,colors,seats,gullies,sediments,faces,(width,depth),sources,
                      (SCREE,BED),economy,Random(seed))
    return points, colors, seats, gullies, sediments, faces


def add_bed_fragments(points, colors, seats, gullies, sediments, faces, span, slots, pigments, economy, rand):
    width, depth = span
    surface = BVHTree.FromPolygons([Vector(p) for p in points], faces)
    down = Vector((0, 0, -1))
    gravel, ledge = pigments
    for edge, slot_width, depth_of_cut, _ in slots:
        # Fragments accumulate by the fall line below the cleft, with open
        # floodways between the coarser debris tongues.
        for pile in range(5 if economy else 8):
            sign = -1 if pile%2 else 1
            u = edge+sign*slot_width*rand.uniform(.52, 1.42)
            x = u*width*.5
            y = depth*.5*rand.uniform(-.78, -.38)
            position, normal, _, _ = surface.ray_cast(Vector((x, y, 25)), down, 40)
            if position is None or abs(u)>.83 or position.z<.06 or normal.z<.5:
                continue
            scale = mix(.33, min(2.23, .79+.28*depth_of_cut), rand.random()**1.35)
            theta = rand.uniform(-.62, .76)
            aspect = rand.uniform(.53, .79)
            peak = scale*rand.uniform(.28, .54)
            base_z = position.z-.28*scale
            n = 5 if economy else 7
            corners = [(cos(2*pi*i/n)*rand.uniform(.67,.98), sin(2*pi*i/n)*rand.uniform(.71,1.08)) for i in range(n)]
            start = len(points)
            tint = rand.uniform(.81, 1.13)
            bed = tuple(mix(a,b,.32+.48*rand.random())*tint for a,b in zip(gravel,ledge))
            for height, ring_radius, shift in ((-.19,.79,-.17),(.19,1.0,-.06),(.83,.73,.11),(1.03,.59,.17)):
                for a,b in corners:
                    local_x = scale*(a*ring_radius+shift)
                    local_y = scale*aspect*b*ring_radius
                    points.append((x+cos(theta)*local_x-sin(theta)*local_y,
                                   y+sin(theta)*local_x+cos(theta)*local_y,
                                   base_z+peak*height+.11*a*scale))
                    colors.append(tuple(clamp(c*(.93+.10*a+.08*height)) for c in bed))
                    seats.append(.21)
                    gullies.append(.06)
                    sediments.append(.64)
            faces.append(tuple(range(start+n-1,start-1,-1)))
            for ring in range(3):
                for i in range(n):
                    j = (i+1)%n
                    a, b = start+ring*n+i, start+ring*n+j
                    faces.append((a,b,b+n,a+n))
            faces.append(tuple(range(start+3*n,start+4*n)))


def south_rim_channel(economy):
    # The authored strip runs upstream in X. The narrow ground-level stream
    # thread occasionally divides around gravel bars. Subsequent branches
    # arrive from the outer slope (+Y) below limestone and sandstone shelves.
    span = (620, 46)
    stations = 72 if economy else 146
    transects = 13 if economy else 25
    forks = [(.13,.098,.88),(.29,.127,.70),(.46,.206,.84),
             (.63,.169,.73),(.81,.20,.79),(.93,.11,.61)]
    points, colors, seats, gullies, sediments, faces = [], [], [], [], [], []
    for i in range(stations+1):
        t = i/stations
        width = mix(.77,1.11, .5+.28*sin(t*14.7)+.21*cos(t*24.6))
        taper = smooth(0,.075,t)*(1-smooth(.928,1,t))
        meander = .073*sin(t*29.6)+.044*sin(t*52.4-.37)
        for j in range(transects+1):
            u = 2*j/transects-1
            edge = 1-smooth(.83,1,abs(u))
            river_width = .13+.09*(.5+.5*cos(t*29.9-.48))
            thread = 1-smooth(.14,.91,abs(u-meander)/river_width)
            brook = 0
            for mouth,length,direction in forks:
                node = mouth+u*length*direction
                reach = .013+.023*max(0,u)
                other = (1-smooth(.04,1,abs((t-node)/reach)))*smooth(.02,.37,u)
                brook = max(brook,other)
            bar = smooth(.15,.36,abs(u-meander))*(1-smooth(.53,.96,abs(u)))
            rising = smooth(.53,.79,u)
            rough = .21*sin(t*34.6+u*5.1)+.095*cos(t*76.9-u*8.4)
            washed = max(thread,brook*.96)
            split = mix(.55,1.12,.5+.47*cos(t*13.2+u*3.0))
            lip = smooth(.25,.35,-u+.075*sin(t*39.4))*(1-smooth(.48,.69,-u))
            scour = smooth(.19,.79,.48+.32*sin(t*21.5)+.21*cos(t*38.1+u*4.0))
            fill = (1.38*bar+2.16*rising+.98*lip*scour+rough+.35)*split*(1-.90*washed)
            y = mix(-.37,fill,taper*edge)
            points.append(((t-.5)*span[0],u*span[1]*.5*width,y))
            tone = .90+.077*sin(t*42.1+u*7.6)+.067*cos(t*84.9-u*24.6)
            colors.append(tuple(tone*mix(a,b, min(.78,.25+.49*bar)) for a,b in zip(SAND,SCREE)))
            seats.append(0)
            gullies.append(taper*edge*washed)
            sediments.append(taper*edge*mix(.37,.95,bar)*(1-.78*washed))
            if i and j:
                k = (i-1)*(transects+1)+j-1
                n = k+transects+1
                faces.append((k,n,n+1,k+1))
    # Large splinters have the same local support as the runoff strip. The
    # narrow confluences and the fine distal bars remain largely clear.
    gravel_sources = [(2*centre-1,.024,2+.8*branch,.8) for centre,branch,_ in forks]
    add_bed_fragments(points, colors, seats, gullies, sediments, faces, span, gravel_sources,
                      (SCREE,BED), economy, Random(30757))
    return points, colors, seats, gullies, sediments, faces


COLLUVIAL_SECTIONS = (
    ((152, 46), ((.19,.19,-.13,2.75),(.47,.12,.12,3.7),(.73,.18,.22,2.85))),
    ((426, 50), ((.13,.10,.10,3.55),(.32,.17,-.13,3.10),(.57,.12,.13,4.30),(.78,.18,-.06,3.42),(.92,.10,.11,2.50))),
)


def colluvial_apron(section, economy, seed):
    span, sources = section
    stations, transects = (62,21) if economy else (115,31)
    points, colors, seats, gullies, sediments, faces = [], [], [], [], [], []
    for i in range(stations+1):
        t = i/stations
        start = smooth(0,.10,t)*(1-smooth(.91,1,t))
        for j in range(transects+1):
            v = 2*j/transects-1
            apron = smooth(-1,-.55,v)*(1-smooth(.74,1,v))
            upstream = smooth(-.72,.72,v)
            height, erosion, block_cover = 0,0,0
            for u, breadth, fall, relief in sources:
                axis = u + fall*(1-upstream) + .035*sin(v*2+u*7.2)
                width = breadth*mix(1.22,.55,upstream)
                across = (t-axis)/width
                fan = 1-smooth(.22,1,abs(across))
                chute = 1-smooth(.07,.22,abs(across-.13-.09*cos(4*v+3*u)))
                levee = 1-smooth(.05,.45,abs(across-.38))
                eroded = chute*smooth(-.69,-.07,v)*(1-smooth(.60,.95,v))
                height = max(height,relief*fan*(.89+.21*levee-.64*eroded))
                erosion = max(erosion,eroded)
                block_cover = max(block_cover,fan*(.31+.69*upstream)*(1-.87*eroded))
            exposed = start*apron
            roughness = (.31*sin(t*61.5+v*10.2) + .18*cos(t*117+v*22.51))*block_cover
            local_cross = v*span[1]*.5 + exposed*(1.26*sin(t*22.5+3*v)+.47*sin(t*53.6-6.1*v))
            z = mix(-.43,height+roughness,exposed)
            points.append(((t-.5)*span[0],local_cross,z))
            sediment_pigment = tuple(mix(a,b,.15+.69*block_cover) for a,b in zip(SAND,SCREE))
            colors.append(tuple(c*(.99-.12*erosion+.15*roughness) for c in sediment_pigment))
            seats.append(0)
            gullies.append(exposed*erosion)
            sediments.append(exposed*(.36+.57*block_cover))
            if i and j:
                k = (i-1)*(transects+1)+j-1
                n = k+transects+1
                faces.append((k,n,n+1,k+1))
    rock_banks = [(2*(u+fall*.63)-1, breadth*.47, relief*1.42, relief) for u,breadth,fall,relief in sources]
    add_bed_fragments(points,colors,seats,gullies,sediments,faces,span,rock_banks,(SCREE,IRON),economy,Random(seed))
    return points, colors, seats, gullies, sediments, faces


def clast_forms(low):
    """Simplify each closed stone once, retaining its measured aspect ratio."""
    forms = []
    for name in ("rocks-01-a", "rocks-01-b", "rocks-01-c", "rocks-01-d", "boulder-02", "boulder-05"):
        path = Path.cwd() / f"assets/terrain/mesa-outcrops/{name}-far.geo.gz"
        raw = gzip.decompress(path.read_bytes())
        magic, n, ni, width, extent = struct.unpack_from("<4sIIIf", raw)
        assert magic == b"MSO1" and width == 2
        coords = []
        for i in range(n):
            x, y, z = struct.unpack_from("<hhh", raw, 20 + 13 * i)
            coords.append((x * extent / 32767, -z * extent / 32767, y * extent / 32767))
        index = struct.unpack_from(f"<{ni}H", raw, 20 + 13 * n)
        faces = [index[i : i + 3] for i in range(0, ni, 3)]
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(coords, [], faces)
        edit = bmesh.new()
        edit.from_mesh(mesh)
        bmesh.ops.remove_doubles(edit, verts=list(edit.verts), dist=0.0002)
        edit.to_mesh(mesh)
        edit.free()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        reduce = obj.modifiers.new("Far silhouette", "DECIMATE")
        reduce.ratio = (49 if low else (198 if name.startswith("boulder") else 87)) / len(mesh.polygons)
        reduce.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=reduce.name)
        mesh.validate()
        mesh.update()
        mesh.calc_loop_triangles()
        points = [v.co.copy() for v in mesh.vertices]
        faces = [tuple(f.vertices) for f in mesh.loop_triangles]
        forms.append((points, faces, max(p.z for p in points)))
        bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.meshes.remove(mesh)
    return forms


def make(name, geometry, span, tier, collection, material, variant):
    points, colors, seats, gullies, sediments, faces = geometry
    data = bpy.data.meshes.new(name)
    data.from_pydata(points, [], faces)
    assert not data.validate(), f'{name} has invalid faces'
    data.update()
    data.materials.append(material)
    for face in data.polygons:
        face.use_smooth = True
    for name, values in (('datum seating', seats), ('flash drains', gullies), ('weathered debris', sediments)):
        attribute = data.attributes.new(name, 'FLOAT', 'POINT')
        attribute.data.foreach_set('value', values)
    surface = data.color_attributes.new(name='Bedding pigment', type='FLOAT_COLOR', domain='POINT')
    surface.data.foreach_set('color', [c for color in colors for c in (*color,1)])
    obj = bpy.data.objects.new(data.name, data)
    obj['metres'] = span
    collection.objects.link(obj)
    obj.location = (variant*78, tier*250, 0)
    return data


def pack(data):
    data.calc_loop_triangles()
    count = len(data.vertices)
    index = [i for tri in data.loop_triangles for i in tri.vertices]
    if count > 65535 or len(index) > 65535:
        raise ValueError(f'16-bit atlas limit exceeded for {data.name}')
    bound = struct.pack('<HH', count, len(index))
    pigment = data.color_attributes['Bedding pigment'].data
    lanes = [data.attributes[name].data for name in ('datum seating', 'flash drains', 'weathered debris')]
    rows = []
    for i, point in enumerate(data.vertices):
        x, y, z = point.co
        color = [round(255*c) for c in pigment[i].color[:3]]
        masks = [round(255*lane[i].value) for lane in lanes]
        rows.append(struct.pack('<hhhBBBBBB', round(x*100), round(z*100), round(y*100), *color, *masks))
    return bound+b''.join(rows)+struct.pack('<'+'H'*len(index), *index)


def pack_with_occlusion(mesh, neighbours):
    """Pack loose fraction and short-range sky loss into two half-byte fields."""
    vertices, triangles = [], []
    for obj in neighbours:
        offset = len(vertices)
        vertices.extend(v.co[:] for v in obj.vertices)
        obj.calc_loop_triangles()
        triangles.extend(tuple(offset + i for i in tri.vertices) for tri in obj.loop_triangles)
    solid = BVHTree.FromPolygons(vertices, triangles, all_triangles=True)
    up = Vector((0.0, 0.0, 1.0))
    rays = []
    for i in range(18):
        r = ((i + 0.5) / 18) ** 0.5
        rays.append(Vector((r * cos(i * 2.399963), r * sin(i * 2.399963), (1 - r * r) ** 0.5)))
    archive = bytearray(pack(mesh))
    ambient = []
    for point in mesh.vertices:
        frame = up.rotation_difference(point.normal)
        origin = point.co + point.normal * 0.046
        penalty = 0.0
        for ray in rays:
            _, _, _, distance = solid.ray_cast(origin, frame @ ray, 3.7)
            if distance is not None:
                penalty += smooth(3.7, 0.29, distance)
        amount = penalty / len(rays)
        ambient.append(amount)
        j = 4 + point.index * 12 + 11
        archive[j] = (round(amount * 15) << 4) | round(archive[j] / 17)
    field = mesh.attributes.new("Short range occlusion", "FLOAT", "POINT")
    field.data.foreach_set("value", ambient)
    return bytes(archive)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--blend', type=Path, required=True)
    parser.add_argument('--output', type=Path, default=OUTPUT)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    bpy.context.scene['Assets'] = 'Coastline GT Red Mesa strata | CC0 1.0 | metre units'
    material = bpy.data.materials.new('Dry sandstone and colluvial silt')
    shader = material.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = .93
    texture = material.node_tree.nodes.new('ShaderNodeVertexColor')
    texture.layer_name = 'Bedding pigment'
    material.node_tree.links.new(texture.outputs['Color'], shader.inputs['Base Color'])
    args.output.mkdir(parents=True, exist_ok=True)
    args.blend.parent.mkdir(parents=True, exist_ok=True)
    for tier, term in enumerate(('Close', 'Distance')):
        coll = bpy.data.collections.new(term)
        bpy.context.scene.collection.children.link(coll)
        geoms = []
        for i, (name, family) in enumerate(FAMILIES.items()):
            for revision in (0,1):
                variant = i*2+revision
                geo = sections(family, tier==1, 14053+variant*337)
                obj = make(f'{name} {revision+1} | {term}', geo, family['metres'], tier, coll, material, variant)
                geoms.append(pack(obj))
                print(f'{obj.name}: {len(obj.vertices)} vertices / {len(obj.loop_triangles)} tris')
        for j,family in enumerate(FAULTED_ESCARPMENTS):
            geometry = faulted_escarpment(family,tier==1,34807+311*j)
            name = f'faulted escarpment {j+1} | {term}'
            obj = make(name,geometry,family['metres'],tier,coll,material,12+j)
            geoms.append(pack(obj))
            print(f'{obj.name}: {len(obj.vertices)} vertices / {len(obj.loop_triangles)} tris')
        for j,section in enumerate(COLLUVIAL_SECTIONS):
            geometry = colluvial_apron(section,tier==1,48863+j*685)
            obj = make(f'colluvial apron {j+1} | {term}',geometry,section[0],tier,coll,material,14+j)
            geoms.append(pack(obj))
            print(f'{obj.name}: {len(obj.vertices)} vertices / {len(obj.loop_triangles)} tris')
        forms=clast_forms(tier==1)
        for i,(begin,end) in enumerate(SECTIONS):
            for bank,face in enumerate(('right','left')):
                geometry = valley_section(begin,end,bank,tier==1,forms)
                obj = make(f'East valley {begin}–{end} m {face} bank | {term}',geometry,
                           (end-begin,WIDTH),tier,coll,material,16+2*i+bank)
                bpy.data.objects[obj.name].location = (begin-2768+(end-begin)*.5, 650+bank*152+tier*420, 0)
                geoms.append(pack_with_occlusion(obj, [obj]))
                print(f'{obj.name}: {len(obj.vertices)} vertices / {len(obj.loop_triangles)} tris')
        channel = make(f'South Rim gravel collector | {term}', south_rim_channel(tier==1),
                       (620,46), tier, coll, material, 26)
        geoms.append(pack(channel))
        print(f'{channel.name}: {len(channel.vertices)} vertices / {len(channel.loop_triangles)} tris')
        name = 'river-terraces-low.bin.gz' if tier else 'river-terraces.bin.gz'
        args.output.joinpath(name).write_bytes(gzip.compress(b'RTM1'+bytes([len(geoms)])+b''.join(geoms), compresslevel=9, mtime=0))
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(args.blend),compress=True)


if __name__ == '__main__':
    main()
