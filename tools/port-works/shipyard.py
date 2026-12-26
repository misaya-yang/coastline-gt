"""Meridian marine repair cranes. Native units for a nominal 50 m rail gauge.

Runtime scales the paired crane and its runway to each slip's civil survey.
The box-girder crane has one pinned shear leg and one rigid leg carrying the
stairs. The shell of the launch under construction is lofted from stations.
"""
from pathlib import Path
import sys
import math

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from docks import bake_contact, tube
from inner_harbour import author_model
from model import box, beam, mesh, pack

YELLOW = ("steel", 0xe6ae44)
FADED = ("steel", 0xeec164)
RUST = ("steel", 0x9a603b)
RED = ("steel", 0xa94f36)
DARK = ("steel", 0x464e4d)
RAIL = ("steel", 0x89908c)
WHITE = ("steel", 0xd2cab3)
GLASS = ("glass", 0x60837c)
RUBBER = ("void", 0x252e30)
RED_OXIDE = ("steel", 0x934734)
HULL = ("steel", 0x465d60)


def tapered(label, material, base, head, foot, cap):
    p = [(cx+sx*w*.5,cy,cz+sz*d*.5)
         for (cx,cy,cz),(w,d) in ((base,foot),(head,cap))
         for sx,sz in ((-1,-1),(1,-1),(1,1),(-1,1))]
    faces = [(0,1,2,3),(4,7,6,5)]
    faces += [(i,i+4,(i+1)%4+4,(i+1)%4) for i in range(4)]
    mesh(label,material,p,faces,.032)


def service_stair(detail):
    """A bridge-access stair carried by the rigid leg, on the landward face."""
    for i in range(7):
        y=5.64+i*2.88
        x=-24.99+i*.104
        sign=1 if i%2 else -1
        box("Channel-frame landing",DARK,(x,y,2.84),(4.59,.19,1.93),.017)
        for dx in (-1.84,1.84):
            beam("Landing corbel",RUST,(x+dx*.55,y-1.26,1.42),(x+dx,y,3.55),.164,.18)
            beam("Service stair post",RAIL,(x+dx,y,3.72),(x+dx,y+1.03,3.72),.073)
        beam("Safety rail",RAIL,(x-2.22,y+1.03,3.72),(x+2.22,y+1.03,3.72),.069)
        if i==6: continue
        a,b=x-1.76*sign,x+1.76*sign+.104
        for z in (2.47,3.58):
            beam("Access stringer",DARK,(a,y,z),(b,y+2.88,z),.162,.168)
            beam("Stair handrail",FADED,(a,y+1.05,z),(b,y+3.93,z),.082)
        if detail:
            for j in range(1,14):
                t=j/14
                box("Grip tread",RAIL,(a+(b-a)*t,y+2.88*t,3.04),(.31,.073,1.19))


def festoon(detail):
    """Cable-carrier trolleys and the gravity returns feeding the two winches."""
    box("Carrier channel",DARK,(-5.3,23.53,2.58),(36.2,.17,.16))
    for i in range(11):
        a=-23.27+3.25*i
        box("Festoon carriage",RUST,(a,23.44,2.58),(.33,.29,.34))
        steps=8 if detail else 4
        def point(j):
            t=j/steps
            return (a+3.25*t,23.47-(1.94+.42*math.cos(.81*i))*4*t*(1-t),2.59)
        for j in range(steps):
            beam("Motor cable loop",RUBBER,point(j),point(j+1),.076,.092)
    for x in (-20,-14,-8,-2,4,10):
        beam("Cable tray support",DARK,(x,24.07,2.18),(x,23.54,2.6),.14)


def crane(detail):
    service_stair(detail)
    festoon(detail)
    for side in (-1,1):
        x = 25 * side
        for direction in (-1,1):
            a = direction * 4.3
            box("Bogie equalizer",DARK,(x,.67,a),(1.39,.83,4.88),.075)
            box("Travelling chassis",RED,(x,1.18,a),(1.53,.42,5.52),.058)
            for j in (-1.7,-.59,.59,1.7) if detail else (-1.47,1.47):
                tube("Flanged wheel",RUBBER,(x-.68,.47,a+j),(x+.68,.47,a+j),.47,12 if detail else 8)
            for j in (-2.3,2.3):
                box("End buffer",FADED,(x,.95,a+j),(1.34,.51,.18),.045)
            for dx in (-.72,.72):
                box("Travelling gearbox",RUST,(x+dx,.73,a),(.54,.73,1.55),.074)
                tube("Drive motor",DARK,(x+dx,.84,a-.58),(x+dx,.84,a+1.06),.282,14 if detail else 8)
            box("Bogie yoke stiffener",RUST,(x,1.42,a),(2.05,.21,3.42),.033)
            tube("Levelling pin",DARK,(x-1.12,1.55,a),(x+1.12,1.55,a),.32,12)
            if side == 1:
                tapered("Pin jointed shear leg",YELLOW,(x,1.29,a),(x,22.15,direction*.54),
                        (1.42,1.41),(.83,.76))
            else:
                tapered("Splayed box foot",YELLOW,(x,1.29,a),(x,6.3,direction*.63),
                        (2.08,1.59),(2.77,1.57))
        if side == 1:
            tube("Articulated crosshead",DARK,(x-1.25,22.36,0),(x+1.25,22.36,0),.735,14 if detail else 8)
            box("Hinge saddle",YELLOW,(x,22.90,0),(2.21,.58,2.94),.05)
            beam("Tie between the shear feet",RUST,(x,2.72,-4.59),(x,2.72,4.59),.28,.43)
        else:
            tapered("Shaft containing service lift",YELLOW,(x,5.4,0),(-24.32,23.75,0),
                    (2.72,3.35),(3.58,4.16))
            for j in range(4):
                h=6.17+4.1*j
                box("Landing on access shaft",DARK,(x+1.56,h,0),(2.13,.15,3.01),.027)
                box("Machinery room door",RUST,(x+1.62,h+1.16,0),(.33,2.14,1.14),.017)
                if detail:
                    for u in (-1.33,0,1.33):
                        beam("Landing standard",RAIL,(x+2.52,h,u),(x+2.52,h+1.03,u),.044)
                    for v in (.54,1.03):
                        beam("Landing rail",RAIL,(x+2.52,h+v,-1.38),(x+2.52,h+v,1.38),.045)
    # Paired stressed-skin girders leave a full-length hoist slot.
    for sign in (-1,1):
        z=sign*1.43
        box("Welded shear web",YELLOW,(0,24.78,z),(54.28,3.53,1.69),.066)
        for h,tint in [(23.02,RUST),(26.56,FADED)]:
            box("Flange plate",tint,(0,h,z),(54.56,.14,1.98),.029)
        box("Trolley guide rail",DARK,(0,26.70,z),(53.27,.16,.20))
        # Retain the shadow of a narrow service catwalk in the long view.
        box("Inspection ledge",DARK,(0,26.51,sign*2.36),(54.04,.13,.74))
        beam("Upper safety rail",DARK,(-26.81,27.49,sign*2.67),(26.81,27.49,sign*2.67),.077)
        for j in range(-9,10):
            beam("Access barrier",DARK,(j*2.96,26.5,sign*2.67),(j*2.96,27.5,sign*2.67),.069)
        for i in range(-6,7):
            x=i*4.36
            box("Web transverse stiffener",YELLOW,(x,24.79,z+sign*.92),(.154,3.43,.23),.016)
            box("Stiffener face plate",FADED,(x,24.79,z+sign*1.06),(.30,3.43,.064),.012)
            if i<6:
                beam("Under-walkway haunch",RUST,(x,25.88,z+sign*.89),(x,26.45,z+sign*1.29),.114)
        if detail:
            for i in range(-11,12):
                beam("Walkway stanchion",DARK,(i*2.38,26.56,sign*2.30),(i*2.38,27.51,sign*2.30),.048)
            for h in (27.1,27.52):
                beam("Bridge handrail",RAIL,(-26.2,h,sign*2.30),(26.2,h,sign*2.30),.054)
    for j in (-1,1):
        box("Pinned mounting cheeks",RUST,(25,22.29,j*1.17),(2.2,1.53,.27),.034)
    for x in (-26.73,26.73):
        box("End beam tying both bridge members",DARK,(x,24.73,0),(.65,3.45,4.42),.048)
    for x,z in ((-24.88,0),(-8.2,0),(13.9,0)):
        control=x<-20
        box("Lifting carriage base",DARK,(x,26.98,z),(5.22,.48,5.69),.051)
        if control:
            box("Drive and rectifier cabinet",RED,(x,27.82,z),(3.66,1.32,4.68),.065)
            box("Upper service room glazing",GLASS,(x,28.81,z),(3.61,.82,4.67))
            box("Lift motor room roof",WHITE,(x,29.29,z),(3.89,.21,5.04))
            beam("Radio mast",RAIL,(x,29.4,z),(x,31.02,z),.09)
            continue
        box("Winding house",RED,(x,27.93,z-.92),(4.68,1.51,3.02),.073)
        tube("Lowering drum",RUST,(x-1.51,27.68,z+1.18),(x+1.51,27.68,z+1.18),.54,16 if detail else 8)
        drop=15.83 if x<0 else 19.63
        for s in (-1,1):
            for d in (-.38,.38) if detail else (0,):
                beam("Hoist line",RUBBER,(x+1.51*s,26.9,d),(x+1.13*s,drop,d),.054 if detail else .097)
        box("Hook block",DARK,(x,drop-.16,0),(2.78,.62,1.07),.069)
        for dx in (-.95,.95):
            tube("Lower reeving sheave",FADED,(x+dx,drop-.12,-.63),(x+dx,drop-.12,.63),.36,12)
        box("Lower swivel",RED,(x,drop-.72,0),(.61,.64,.51),.068)
        for j in range(8):
            def edge(n):
                t=n*math.pi*.195
                return (x-.57*math.sin(t),drop-1.49+.57*math.cos(t),0)
            beam("Forged lifting hook",DARK,edge(j),edge(j+1),.228,.255)
    box("Enclosed driver cradle",YELLOW,(-7.67,22.57,2.41),(2.62,.90,2.29),.06)
    box("Angled view cab",GLASS,(-7.67,21.88,2.48),(2.27,1.25,2.15),.054)
    box("Cab floor",DARK,(-7.67,21.12,2.48),(2.48,.33,2.47),.039)


def launch(detail):
    # A vessel in frame. Cradle and keel share the apron datum. A painted
    # shell rises towards a raked bow with a narrower, lower transom aft.
    stations=[(-17,.75,.01),(-15,.91,.02),(-12,.99,.03),(-8,1,0),(4,1,0),
              (8,.94,.14),(11.5,.8,.38),(14.6,.53,.85),(16.1,.29,1.34),(17,.07,1.69)]
    for side in (-1,1):
        def shell(i,l):
            z,w,s=stations[i]
            radius,h,rake=[(.0,.60,-.97),(1.91,.68,-.74),(3.02,1.29,-.58),
                           (3.59,2.08,-.45),(3.84,2.81,-.28),(4.12,4.4,0.)][l]
            return (side*radius*w,h+s,z+rake*s)
        for i in range(len(stations)-1):
            for j in range(5):
                corners=[shell(i,j),shell(i+1,j),shell(i+1,j+1),shell(i,j+1)]
                if side>0:corners.reverse()
                material=HULL if j==4 else RED_OXIDE
                mesh("Fair shell plating",material,corners,[(0,1,2,3),(3,2,1,0)])
            beam("Bulwark cap",WHITE,shell(i,5),shell(i+1,5),.113,.135)
            for j in range(1,6):
                beam("Open transverse frame web",RUST,shell(i,j-1),shell(i,j),.105,.164)
            if detail:
                beam("Waterline rubbing strake",RED,shell(i,4),shell(i+1,4),.08,.079)
        for i in (0,len(stations)-1):
            p=[shell(i,j) for j in range(6)]+[(.0,shell(i,5)[1],shell(i,5)[2])]
            mesh("End bulkhead",HULL,p,[tuple(range(7)),tuple(reversed(range(7)))])
    for i in range(-3,4):
        z=i*3.67
        box("Cradle",DARK,(0,.27,z),(8.58,.54,.61),.028)
        box("Keel block",RUST,(0,.565,z),(1.73,.133,.58))
        for sign in (-1,1):
            beam("Adjustable shore",RUST,(sign*4.06,.47,z),(sign*2.84,1.51,z),.24,.32)
            if detail:
                beam("Side walkway",DARK,(sign*4.63,3.28,z-1.86),(sign*4.63,3.28,z+1.86),1.13,.11)
                beam("Shoreside staging",RAIL,(sign*5.10,.11,z),(sign*5.10,4.26,z),.076)
                beam("Rail",RAIL,(sign*5.10,4.26,z-1.84),(sign*5.10,4.26,z+1.84),.068)
    for z in (-13.22,-4.57,4.6,9.33):
        beam("Top tie",DARK,(-3.93,4.39,z),(3.93,4.39,z),.18,.21)


if __name__ == "__main__":
    for name,builder in (("traveller",crane),("launch",launch)):
        for detail in (False,True):
            tier = "near" if detail else "far"
            pack(f"slip-{name}-{tier}", lambda: author_model(builder,detail), prepare=bake_contact)
