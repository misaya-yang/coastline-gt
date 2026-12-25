"""Incise both flanks of the weathered spine between the first two road levels."""
from math import exp, hypot, sin


def pine_valley(grid, scan):
    def smooth(a, b, x):
        t = min(1., max(0., (x-a)/(b-a)))
        return t*t*(3.-2.*t)

    falls = []
    for path in grid['pineValleyRuns']:
        padding = 2.5*max(item[2] for item in path)
        xmin, xmax = min(p[0] for p in path)-padding, max(p[0] for p in path)+padding
        zmin, zmax = min(p[1] for p in path)-padding, max(p[1] for p in path)+padding
        pieces = []
        for lower, upper in zip(path, path[1:]):
            dx, dz = upper[0]-lower[0], upper[1]-lower[1]
            pieces.append((lower, upper, dx, dz, dx*dx+dz*dz))
        falls.append((xmin, xmax, zmin, zmax, pieces))

    def runoff(x, z):
        chisel = levee = 0.
        for k, (xmin, xmax, zmin, zmax, pieces) in enumerate(falls):
            if not (xmin <= x <= xmax and zmin <= z <= zmax):
                continue
            closest = 64.
            depth = side = height = 0.
            for j, (lower, upper, dx, dz, length2) in enumerate(pieces):
                sx, sz = x-lower[0], z-lower[1]
                t = min(1., max(0., (sx*dx+sz*dz)/length2))
                r = lower[2]+(upper[2]-lower[2])*t
                distance = ((sx-t*dx)**2+(sz-t*dz)**2)/(r*r)
                if distance < closest:
                    closest, height = distance, j+t
                    depth = lower[3]+(upper[3]-lower[3])*t
                    side = dx*sz-dz*sx
            chisel = max(chisel, depth*exp(-1.83*closest))
            raised = smooth(.35, 1.46, closest)*(1.-smooth(2.18, 5.60, closest))
            levee = max(levee, raised*depth*(.30+.12*sin(height*.89+k)+(.25 if side<0. else .10)))
        return chisel, levee

    def strike_gain(u):
        return .54+.29*sin(u*.115)+.17*sin(.271*u+.71)

    def sculpt(x, z, s, lateral, base, road, reserve):
        d = abs(lateral)
        if d < 15.5 or d > 102.:
            return 0.
        # A single continuous crest between the descending and ascending
        # lanes. In this narrow gap nearest-leg chainage changes abruptly.
        # A cross-valley datum avoids a second cliff on the watershed divide.
        shared = smooth(-139., -100., x)*(1.-smooth(3., 25., x))
        shared *= smooth(145., 155., z)*(1.-smooth(174., 187., z))
        cut, fan = runoff(x,z)
        detail = scan(.50+.44*sin(-.087*x+.131*z),.50+.44*sin(.115*x+.084*z))
        if shared:
            toe = 152.8-.026*x+1.8*sin(.079*x+.7)+.7*sin(.167*x)
            run = max(0., z-toe)
            strike = x+.39*run
            spur = exp(-((strike+64.)/11.)**2)+.78*exp(-((strike+24.)/7.)**2)
            neck = 7.6+1.7*sin(.056*x)-2.4*spur
            shoulder = (.26+.13*spur)*run+(11.4+4.7*spur)*smooth(neck,neck+8.1,run)
            bench = 73.9-.025*x+shoulder
            basin = min(base,bench+fan-.89*cut+detail*2.5)
            return max(-19.5,(basin-base)*shared*smooth(15.5,19.0,d))
        # Two lower traverses share this watershed. Rock noses align with
        # descending joints. The open saddle carries a shallower apron with
        # room for deciduous regeneration before the next steep break.
        if 1208. < s < 1373. and lateral > 0. and z < 118.:
            gain = smooth(1208.,1238.,s)*(1.-smooth(1330.,1373.,s))
            run = max(0.,d-14.3)
            shear = x-.53*(z-92.)
            seam = sum(exp(-((shear-anchor)/span)**2)
                       for anchor,span in [(-42.,10.),(-11.,13.),(31.,12.),(63.,9.)])
            apron = road+.28*run+(.72+.38*strike_gain(shear))*max(0.,run-7.)
            profile = apron - seam*min(7.,.51*run)+detail*2.9
            return max(-17.4,min(0.,profile-base)*gain*smooth(16.,23.,d))
        if 1686. < s < 1845. and lateral < 0. and z < 46.:
            gain = smooth(1686.,1724.,s)*(1.-smooth(1797.,1845.,s))
            run = max(0.,d-15.)
            skew = x+.66*z
            bowl = exp(-((skew-88.)/16.)**2)+.72*exp(-((skew-127.)/10.)**2)
            bench = road+run*(.39+.68*strike_gain(skew))+.8*fan
            settled = bench - bowl*min(7.,.59*run) - .45*cut + detail*2.3
            return max(-16.6,min(0.,settled-base)*gain*smooth(16.,23.,d))
        if not (891. < s < 1257.) or lateral > -17. or reserve < 22. or base < road-1.0:
            return 0.
        gain = smooth(891., 916., s)*(1.-smooth(1222., 1257., s))*smooth(22., 34., reserve)
        bank = smooth(17.0, 24.4, d)*(1.-smooth(76., 101., d))
        relief = base-road
        dip = relief+.077*x-.09*(z-159.)
        ledge = 5.6*exp(-((dip-14.3)/5.8)**2)+3.8*exp(-((dip-32.1)/9.7)**2)
        weather = 3.7*exp(-((dip-22.5)/4.7)**2)+2.0*exp(-((dip-43.2)/9.2)**2)
        strike = .20+.80*(.5+.5*sin(x*.177-z*.052+.79*sin(z*.15)))**.67
        weathered_toe = 2.65*exp(-((d-26.5)/10.2)**2)*smooth(.5, 13., relief)
        shift = strike*(ledge-weather)+fan-cut-weathered_toe
        shift += detail*min(3.0, .47*abs(shift)+.29*fan)
        clear = (smooth(8.9,16.0,hypot(x-36.4,z-157.1))
                 *smooth(8.6,15.1,hypot(x-68.6,z-151.1)))
        return max(-10.3,min(10.3, gain*bank*shift*clear))
    return sculpt
