"""Build the original Meridian exchange viaduct in metres using Blender."""
import argparse
import math
from pathlib import Path
import sys

import bpy

sys.dont_write_bytecode = True
SOURCE = Path.cwd() / 'tools' / 'port-works'
sys.path.insert(0, str(SOURCE))
import model
from docks import tube
from inner_harbour import gable
from model import beam, box, facade, mesh

BRICK = ('brick', 0xb28875)
BLUE_BRICK = ('brick', 0x756969)
STONE = ('concrete', 0xb5a89a)
CAPPING = ('concrete', 0x888377)
IRON = ('steel', 0x606963)
BRACE = ('steel', 0x747872)
OXIDE = ('steel', 0x826855)
STEEL = ('steel', 0xadb1ab)
SLEEPER = ('steel', 0x5f5549)
BALLAST = ('concrete', 0x716b61)
SHUTTER = ('sheet', 0x646967)
GLASS = ('glass', 0x788480)
VOID = ('void', 0x3b3933)
SPAN_FACE = 16.1
BED = 7.34
VAULT_WIDTH = 7.50
BAY_LENGTH = 11.8


def rolled_girder(label, a, b, z, y, web_height, width):
    box(label + ' web', IRON, ((a+b)*.5, y, z), (b-a, web_height, .075), .016)
    for side in (-1, 1):
        box(label + ' flange', BRACE, ((a+b)*.5, y+side*web_height*.5, z),
            (b-a, .113, width), .021)


def way(a, b, detail, sleeper_step=.76):
    mid = (a+b)*.5
    length = b-a
    box('Gravel ballast under both rails', BALLAST, (mid, BED+.128, 0),
        (length, .236, 3.01), .12 if detail else .06)
    for z in (-.7175, .7175):
        box('Continuous running rail pedestal', OXIDE, (mid, BED+.276, z),
            (length, .083, .12), .015)
        box('Polished rail head', STEEL, (mid, BED+.355, z),
            (length, .052, .082), .006)
    if detail:
        for index in range(round(length/sleeper_step)):
            p = a+(index+.5)*length/round(length/sleeper_step)
            box('Sleeper with exposed shoulders', SLEEPER, (p, BED+.22, 0),
                (.24, .13, 2.58), .035)


def bearing(x):
    box('Keyed masonry footing', BLUE_BRICK, (x, .05, 0), (4.51, 1.29, 9.17), .081)
    box('Cut stone basal course', STONE, (x, .78, 0), (4.43, .37, 8.79), .079)
    box('Deep blue engineering-brick pier', BLUE_BRICK, (x, 3.55, 0),
        (4.03, 5.51, VAULT_WIDTH+.76), .068)
    box('Bearing pier stone impost', STONE, (x, 6.26, 0), (4.21, .39, 8.27), .067)
    box('Weathered coping bed', CAPPING, (x, 6.56, 0), (4.25, .32, 8.71), .057)
    for z in (-3.1, 3.1):
        box('Visible cast bearing shoe', OXIDE, (x, 6.77, z), (1.72, .19, .83), .039)
        box('Articulated top bearing plate', IRON, (x, 6.87, z), (1.54, .17, .72), .027)


def crossing(detail):
    for x in (-13.7, 13.7):
        bearing(x)
    box('Deep railway floor and ballast retainers', IRON, (0, BED-.13, 0),
        (2*SPAN_FACE, .24, VAULT_WIDTH), .031)
    low, high = 7.13, 9.86
    for z in (-3.42, 3.42):
        rolled_girder('Lower built-up plate chord', -14.25, 14.25, z, low, .53, .39)
        rolled_girder('Upper box chord', -14.25, 14.25, z, high, .29, .39)
        nodes = (-14.25, -9.53, -4.74, 0, 4.74, 9.53, 14.25)
        for left,right in zip(nodes,nodes[1:]):
            beam('Diagonal riveted channel brace', IRON, (left, low+.13, z),
                 (right, high-.09, z), .19, .27, .024)
            beam('Counter brace on interior face', BRACE, (left, high-.09, z*.967),
                 (right, low+.14, z*.967), .113, .22, .013)
        for x in nodes:
            beam('Built-up upright', IRON, (x, low, z), (x, high, z), .21, .26, .025)
            if detail:
                for y in (low+.25, high-.19):
                    box('Riveted gusset plate', OXIDE, (x, y, z*1.047), (.70, .44, .094), .043)
                    for dx in (-.227,.227):
                        for dy in (-.136,.136):
                            tube('Hot-riveted head', BRACE, (x+dx, y+dy, z*1.057),
                                 (x+dx, y+dy, z*1.067), .034, 8)
    for x in (-13.6, -9.53, -4.74, 0, 4.74, 9.53, 13.6):
        beam('Transverse floor beam', IRON, (x, 6.95, -3.66), (x, 6.95, 3.66), .28, .53, .031)
    if detail:
        for x in (-12.25,-6.24,6.24,12.25):
            beam('Under-deck lateral stiffener', BRACE, (x,7.03,-3.45), (x+1.8,7.03,3.45), .139, .23, .018)
    way(-SPAN_FACE, SPAN_FACE, detail)


def arch_form(x, detail):
    # Interlocking courses follow the ellipse with a true barrel behind the face.
    half_inner, spring, rise = 4.76, 2.67, 2.88
    outer_half, outer_rise = 5.66, 3.56
    count = 21 if detail else 12
    points = [(math.cos(math.pi*i/count), math.sin(math.pi*i/count)) for i in range(count+1)]
    shell = []
    strips = []
    for cos,sin in points:
        q = x+outer_half*cos
        intrados = (x+half_inner*cos, spring+rise*sin)
        extrados = (q, spring+outer_rise*sin)
        shell.extend([(intrados[0], intrados[1], -3.75), (intrados[0], intrados[1], 3.75)])
        strips.extend([(q, BED-.36, -3.75), (extrados[0], extrados[1], -3.75),
                       (q, BED-.36, 3.75), (extrados[0], extrados[1], 3.75)])
    mesh('Full depth brick barrel', BLUE_BRICK, shell,
         [(2*i+1,2*i+3,2*i+2,2*i) for i in range(count)])
    for side in (-1,1):
        index = 0 if side==-1 else 2
        quads = [(4*i+index,4*i+index+1,4*i+index+5,4*i+index+4) for i in range(count)]
        if side==1:
            quads = [f[::-1] for f in quads]
        mesh('Brick spandrel behind arch blocks', BRICK, strips, quads)
        for i,(c,s) in enumerate(points[:-1]):
            d,t = points[i+1]
            # The face steps out of the wall and turns into the depth of the barrel.
            z = side*3.75
            outer = [(x+outer_half*c,spring+outer_rise*s),(x+outer_half*d,spring+outer_rise*t)]
            inner = [(x+half_inner*c,spring+rise*s),(x+half_inner*d,spring+rise*t)]
            ring = [inner[0],outer[0],outer[1],inner[1]]
            finish = STONE if i in (count//2,count//2-1) else (("brick",0x9f7765) if i%4 else BLUE_BRICK)
            front = [(a,b,z+.118*side) for a,b in ring]
            back = [(a,b,z-.28*side) for a,b in ring]
            faces = [(0,1,2,3),(4,7,6,5),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)]
            if side==-1:
                faces=[f[::-1] for f in faces]
            mesh('Set-back brick voussoir', finish, front+back, faces, .012 if detail else 0)
    for end in (-1, 1):
        edge = x+end*BAY_LENGTH*.5
        for label,finish,width,y,height,depth in (
            ('Squared lower arch pier', BLUE_BRICK, .97, 1.04, 3.30, VAULT_WIDTH+.16),
            ('Gritstone impost band', STONE, .96, spring-.044, .248, VAULT_WIDTH+.38),
            ('Keyed pier foot into pavement', CAPPING, 1.09, .053, .58, VAULT_WIDTH+.40),
        ):
            # Each module supplies one half of the shared masonry support.
            box(label,finish,(edge-end*width*.5,y,0),(width,height,depth),.030)


def approach(detail, workshop=False):
    arch_form(0, detail)
    for side in (-1, 1):
        z = side*3.49
        box('Projecting stone parapet band', STONE, (0, BED-.42, z),
            (BAY_LENGTH,.26,.58), .040)
        box('Solid coping of retained rail deck', BLUE_BRICK, (0, BED+.01, z),
            (BAY_LENGTH,.72,.52), .056)
        box('Weathered coping top', CAPPING, (0, BED+.40, z),
            (BAY_LENGTH,.18,.67), .031)
        if detail:
            for x in (-4.2,4.2):
                tube('Iron rainwater leader to grated outlet', OXIDE, (x, BED-.36, z+side*.25),
                     (x, 4.71, z+side*.36), .084, 9)
    box('Track bearing slab', CAPPING, (0, BED-.23, 0), (BAY_LENGTH,.49,VAULT_WIDTH-.40), .061)
    if workshop:
        box('Settled workshop floor', CAPPING, (0, .10, 0), (8.89, .28, 7.72), .046)
        box('Retrofitted darkened brick back wall', BLUE_BRICK, (0, 1.75, -2.95),
            (9.11, 3.55, .51), .030)
        for x in (-2.16, 2.29):
            box('Repair room shutter', SHUTTER, (x,1.42,3.05), (3.36,2.57,.14), .043)
            box('Protected lintel above the adapted bay', IRON, (x,2.77,3.18), (4.00,.228,.39), .028)
        for x in (-4.07,0,4.14):
            box('Adapted stone shop door jamb', STONE, (x,1.4,3.1), (.49,2.84,.49), .050)
        for x in (-1.08,1.08):
            box('Depth-set repaired fanlight', GLASS, (x,3.48,2.87), (1.82,1.17,.099), .031)
    way(-BAY_LENGTH*.5, BAY_LENGTH*.5, detail)



def goods_head(detail):
    """Two stacked floors. The elevated line enters the covered freight stage."""
    roof = 11.68
    box('Keyed goods-house plinth', BLUE_BRICK, (0,.16,0), (19.4,.67,11.7), .085)
    box('Raised deck, continuous with the arches', STONE, (0,BED-.27,0), (18.6,.55,10.9), .043)
    west = [(0,.55,3.24,3.46,'open',0),(0,BED+.27,10.85,4.67,'open',0)]
    east = [(0,.57,3.30,3.78,'shut',0x68726d),(0,8.6,10.88,3.39,'window',0)]
    facade('x',-1,9.4,5.66,roof,west,BRICK,.37,bay_depth=4.59)
    facade('x',1,9.4,5.66,roof,east,BRICK,.37)
    for side in (-1,1):
        bays=[(x,1.58,3.80,2.29,'window',0) for x in (-6.26,-2.53,2.18,6.23)]
        bays += [(x,8.90,10.72,2.03,'window',0) for x in (-6.8,-3.42,.08,3.50,6.94)]
        facade('z',side,5.66,9.4,roof,bays,BRICK,.37)
        box('Projecting limestone string course', STONE,(0,7.37,5.66*side),(19.19,.28,.32),.040)
        box('Stone cornice and flashing', CAPPING,(0,11.51,5.67*side),(19.30,.31,.47),.044)
        for x in (-8.99,-4.48,.02,4.66,9.01):
            box('Bonded pilaster', BLUE_BRICK,(x,5.93,5.67*side),(.40,11.19,.38),.031)
    box('Felt roof hidden behind the parapet', SHUTTER,(0,11.57,0),(18.72,.27,11.17),.052)
    box('Ventilating ridge monitor', SHUTTER,(.70,12.15,.24),(12.1,1.19,3.28),.087)
    for side in (-1,1):
        box('Monitor glazing', GLASS,(.71,12.31,.24+1.63*side),(11.33,.60,.155),.024)
    box('Raised roof monitor coping', IRON,(.70,12.73,.24),(12.44,.16,3.56),.040)
    for z in (-2.64,2.64):
        beam('Flat loading canopy bracket', IRON,(-9.51,10.18,z),(-11.28,10.97,z),.12,.23,.028)
    box('Covered transfer threshold roof', SHUTTER,(-10.08,11.07,0),(1.91,.19,6.20),.057)
    way(-9.4,-3.5,detail)
    box('Rail buffer wall inside the loading hall', BLUE_BRICK,(-3.5,8.06,0),(.48,1.38,3.33),.038)


def court_wing(detail):
    """The lower transfer rooms face the access court that continues from the viaduct."""
    width,half,eaves=5.4,14.80,6.08
    box('Keyed floor slab and retaining edge',BLUE_BRICK,(0,.12,0),(11.3,.67,30.0),.072)
    bays=[(-9.4,.37,3.98,3.65,'open',0),(-3.40,.38,3.98,3.48,'open',0),
        (2.55,.39,3.98,3.87,'shut',0x71776e),(9.12,1.98,4.58,3.35,'window',0)]
    facade('x',-1,width,half,eaves,bays,BRICK,.36,bay_depth=5.8)
    facade('x',1,width,half,eaves,[(p,2.37,4.89,2.77,'window',0) for p in (-10.8,-5.0,.82,6.4,11.5)],BRICK,.36)
    for side in (-1,1):
        facade('z',side,half,width,eaves,[(-1.82,.54,3.74,3.33,'shut',0x65706b),
              (2.18,2.46,4.72,2.12,'window',0)],BLUE_BRICK,.36)
    gable(width*2,half*2,eaves,1.76,detail=detail,tint=SHUTTER,wall=BRICK)
    for z in (-8.20,.28,8.71):
        box('Glazed clerestory upstand',GLASS,(0,7.57,z),(.94,.64,4.23),.043)
        box('Weathered zinc clerestory cap',IRON,(0,7.91,z),(1.38,.17,4.55),.045)
    for z in (-12.21,-6.47,-.55,5.11):
        beam('Riveted canopy mounting bracket',IRON,(-5.4,3.77,z),(-6.45,4.53,z),.116,.22,.023)
        box('Canopy wall plate',OXIDE,(-5.51,4.35,z),(.18,.76,.43),.041)
    box('Shallow staff and trolley canopy',SHUTTER,(-6.19,4.59,-3.74),(1.70,.18,19.22),.045)
    box('Raised apron under the loading canopy',STONE,(-6.56,.36,-3.33),(2.68,.64,20.02),.047)
    for z in (-10.4,-6.6,-3.3):
        box('Heavy timber bumper beneath the bay',SLEEPER,(-7.86,.64,z),(.22,.35,1.29),.029)
    for z in (-8.8,-3.42):
        box('Pallet stock behind the open doorway',SLEEPER,(-2.48,.90,z),(1.28,1.09,1.72),.023)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--editable', type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    model.OUT = args.output
    model.OUT.mkdir(parents=True, exist_ok=True)
    for name,factory in [('classic-iron-span',crossing),('classic-brick-vault',approach),
                         ('classic-fitted-vault',lambda detail: approach(detail,workshop=True)),
                         ('classic-goods-head',goods_head),('classic-transfer-wing',court_wing)]:
        for detail in (False,True):
            lod = 'near' if detail else 'far'
            model.pack(f'{name}-{lod}',lambda: factory(detail))
            if detail and args.editable:
                args.editable.mkdir(parents=True,exist_ok=True)
                bpy.context.scene.unit_settings.system='METRIC'
                bpy.context.preferences.filepaths.save_version=0
                bpy.ops.wm.save_as_mainfile(filepath=str(args.editable/f'{name}.blend'),compress=True)


if __name__ == '__main__':
    main()
