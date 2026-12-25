"""Sculpt the shaded hairpin's rock shoulder and feed the retained culvert."""
from math import exp,hypot,sin


def upper_wall(grid,scan):
    def smooth(a,b,x):
        q=min(1.,max(0.,(x-a)/(b-a)))
        return q*q*(3.-2.*q)

    def bell(x):
        return exp(-x*x)

    catchments=[]
    for line in grid['hairpinChannels']:
        pad=2.45*max(row[2] for row in line)
        box=(min(row[0] for row in line)-pad,max(row[0] for row in line)+pad,
             min(row[1] for row in line)-pad,max(row[1] for row in line)+pad)
        pieces=[]
        for a,b in zip(line,line[1:]):
            dx,dz=b[0]-a[0],b[1]-a[1]
            pieces.append((a,b,dx,dz,dx*dx+dz*dz))
        catchments.append((box,pieces))

    toe_x,toe_z=-144.75,66.46
    invert_x,invert_z=-152.75-toe_x,75.15-toe_z
    invert_len=invert_x**2+invert_z**2

    def sculpt(x,z,s,d,base,road,reserve):
        if not 1254<s<1543 or d<16.8 or d>144 or reserve<23.:
            return 0.
        gain=smooth(1254,1287,s)*(1.-smooth(1503,1543,s))*smooth(23.,52.,reserve)
        verge=smooth(16.8,25.2,d)*(1-smooth(107,141,d))
        if gain*verge<.001:return 0.
        channel=flank=0.
        for i,((left,right,front,back),passes) in enumerate(catchments):
            if not left<=x<=right or not front<=z<=back:
                continue
            dist=float('inf')
            depth=along=0.
            for j,(a,b,wx,wz,l2) in enumerate(passes):
                rx,rz=x-a[0],z-a[1]
                t=max(0.,min(1.,(rx*wx+rz*wz)/l2))
                span=a[2]+t*(b[2]-a[2])
                ground=((rx-t*wx)**2+(rz-t*wz)**2)/(span*span)
                if ground<dist:
                    dist=ground
                    depth=a[3]+t*(b[3]-a[3])
                    along=j+t
            if dist>7.0:continue
            channel=max(channel,depth*exp(-1.58*dist))
            bank=smooth(.39,1.33,dist)*(1-smooth(2.33,5.95,dist))
            flank=max(flank,bank*depth*(.31+.16*sin(.72*i+.82*along)))
        relief=base-road
        level=relief+.15*(z-74)-.084*(x+116)
        fracture=4.2*bell((level-21.3)/4.6)+3.2*bell((level-38.)/4.3)
        bed=7.2*bell((level-12.3)/5.7)+8.4*bell((level-30.5)/6.7)
        strike=.29+.71*(.5+.5*sin(.110*x+.067*z+.72*sin(z*.178)))**.66
        breath=4.9*bell((d-38.4)/15.2)+2.3*bell((d-59.7)/22.4)
        gleam=scan(.51+.43*sin(.096*x-.138*z),.52+.42*sin(.081*x+.093*z))
        difference=strike*(bed-fracture)-breath-channel+flank
        difference+=gleam*min(5.3,abs(difference)*.77+flank)
        softness=.68+.32*smooth(-1.5,7.3,relief)
        dx,dz=x-toe_x,z-toe_z
        t=min(1.,max(0.,(dx*invert_x+dz*invert_z)/invert_len))
        drain_saddle=smooth(8.6,15.0,hypot(dx-t*invert_x,dz-t*invert_z))
        crest_saddle=smooth(9.5,17.0,hypot(x+137.334,z-94.743))
        clear=min(drain_saddle,crest_saddle)
        return max(-10.3,min(10.3,gain*verge*difference*softness*clear))
    return sculpt
