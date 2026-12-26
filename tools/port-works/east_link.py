"""Port Meridian. Two match-cast halves of the East Cut freight crossing.

From repository root, run Blender --background --factory-startup --python
tools/port-works/east_link.py -- /path/to/editable-outputs
The editable metric halves join at x=843, y=16, z=158 in game coordinates.
"""
import math
from pathlib import Path
import sys

import bpy
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from docks import tube, bake_contact
from model import beam, box, pack

RED = ('steel', 0xb85b3b)
RED_EDGE = ('steel', 0xe18a55)
RUST = ('steel', 0x874934)
DARK = ('steel', 0x454b4b)
TIE = ('steel', 0x777d75)
LIGHT = ('steel', 0xb1afa2)
BASE = ('concrete', 0x9f9785)


def crossing(end, detail):
    # Skew the springings along the canal. The highway follows a curved
    # alignment *within* the chord. Neither main rib follows the bend.
    def at(side, dist, height, offset=0):
        z = end * dist
        return (side*(20.45+offset)+.22*(z-end*20), height, z-end*20)

    def rib_y(d):
        return -.80+21.6*(1-(d/40)**2)

    segments = 24 if detail else 12
    for side in (-1, 1):
        def axis(d, h=0):
            return at(side, d, rib_y(d)+h)
        for i in range(segments):
            a, b = 40*i/segments, 40*(i+1)/segments
            beam('Welded box rib', RED, axis(a), axis(b), 1.09, 1.43, .027 if detail else 0)
            if detail:
                for h in (-.717,.717):
                    beam('Outer flange', RED_EDGE if h>0 else RUST,
                         axis(a,h), axis(b,h), 1.28, .106, .013)
        for h in (-.78, -1.98):
            beam('Tension chord flange', RED, at(side,0,h), at(side,40,h), 1.28, .16)
        beam('Tie girder', RUST, at(side,0,-1.36), at(side,40,-1.36), .72, 1.19)
        for d in (4, 10, 16, 22, 28, 34):
            for x in (-.22,.22) if detail else (0,):
                tube('Hanger', LIGHT, at(side,d,-.68,x), at(side,d,rib_y(d)-.44,x), .070 if detail else .114, 8)
                if detail:
                    for y in (-.15,rib_y(d)-1.18):
                        tube('Socket', DARK, at(side,d,y-.56,x), at(side,d,y+.56,x), .137, 10)
            box('Crossbeam seat', RED, at(side,d,-.74), (1.56,.61,.73), .025 if detail else 0)
            if detail:
                box('Rib splice plate', RUST, axis(d), (1.17,1.53,.27), .02)
        box('Fixed shoe', DARK, at(side,40,-2.26), (2.15,.59,2.12), .07)
        box('Corbel', BASE, at(side,40,-2.92), (3.65,.79,3.49), .08)
        box('Hammerhead pier', BASE, at(side,40,-10.56), (2.61,14.86,2.85), .14)
        box('Footing', BASE, at(side,40,-18.22), (6.2,3.25,6.78), .12)
    for d in (4,10,16,22,28,34,40):
        beam('Cantilever crosshead', TIE, at(-1,d,-1.37), at(1,d,-1.37), .93, .61)
    for d in (4,16,28):
        beam('Portal girder', RED, at(-1,d,rib_y(d)), at(1,d,rib_y(d)), .72, .78, .021 if detail else 0)
        if detail:
            for side in (-1,1):
                beam('Portal knee', RUST, at(side,d,rib_y(d)-.4),
                     at(side,d,rib_y(d)-1.90,-3.2),.34)
                beam('Portal lower chord', RED, at(side,d,rib_y(d)-1.9,-3.1),
                     at(side,d,rib_y(d)-1.9,-20.5),.186)
                for n in range(5):
                    for k in range(2):
                        x = -3.1-3.47*n-1.735*k
                        y = rib_y(d)
                        beam('Portal diagonal', RED_EDGE, at(side,d,y-(.20 if k else 1.9),x),
                             at(side,d,y-(1.9 if k else .20),x-1.735),.132)
        # The crossing ties meet at the centre of the span.
        if d<28:
            for side in (-1,1):
                beam('Wind tie', TIE, at(side,d,rib_y(d)), at(-side,d+12,rib_y(d+12)), .21)
    for s in (-1,1):
        beam('Crown bracing', TIE, at(s,4,rib_y(4)), at(s,0,rib_y(0),-20.45), .216)


if __name__ == '__main__':
    editable = Path(sys.argv[sys.argv.index('--')+1]) if '--' in sys.argv else None
    for direction, part in ((-1,'south'),(1,'north')):
        for detail in (False, True):
            name = 'east-link-'+part+('-near' if detail else '-far')
            pack(name, lambda: crossing(direction,detail), prepare=bake_contact)
            if editable and detail:
                bpy.context.scene.unit_settings.system='METRIC'
                bpy.context.preferences.filepaths.save_version=0
                editable.mkdir(parents=True, exist_ok=True)
                bpy.ops.wm.save_as_mainfile(filepath=str(editable/(part+'.blend')),compress=True)
