"""Incise the connected lower Haruna catchments into the surveyed mesh."""
from math import cos,exp,sin,sqrt


def notch(grid,scan):
    bounds=[]
    for path in grid['gorgeChannels']:
        margin=3.0*max(p[2] for p in path)
        box=(min(p[0] for p in path)-margin,max(p[0] for p in path)+margin,
             min(p[1] for p in path)-margin,max(p[1] for p in path)+margin)
        sections=[]
        for a,b in zip(path,path[1:]):
            dx,dz=b[0]-a[0],b[1]-a[1]
            sections.append((a,b,dx,dz,sqrt(dx*dx+dz*dz)))
        bounds.append((box,sections))

    def smooth(a,b,value):
        t=max(0,min(1,(value-a)/(b-a)))
        return t*t*(3-2*t)

    def slope(x,z,s,lateral,relief,reserve):
        d=abs(lateral)
        if s<1572 or s>=2795 or d<=16 or d>=165:
            return 0.
        lane=smooth(16,23,d)*(1-smooth(103,167,d))
        early=smooth(1602,1652,s)*(1-smooth(1780,1840,s))
        clearance=smooth(61-26*early,87-18*early,reserve)
        envelope=smooth(1572,1622,s)*(1-smooth(2754,2795,s))*clearance
        # Retain the inlet, reinforced slope and lookout on the original
        # grade. Continue the catchments behind their built foundations.
        structures=smooth(1872,1901,s)*(1-smooth(2028,2062,s))
        structures=max(structures,smooth(2164,2191,s)*(1-smooth(2240,2272,s)))
        envelope*=1.-.985*structures*(1-smooth(31,52,d))
        if envelope==0:
            return 0.
        cutting=0.
        shoulder=0.
        for i,((left,right,front,back),sections) in enumerate(bounds):
            if x<left or x>right or z<front or z>back:
                continue
            close=float('inf')
            depth=lateral_u=throat=0.
            for j,(a,b,dx,dz,length) in enumerate(sections):
                ox,oz=x-a[0],z-a[1]
                t=max(0.,min(1.,(ox*dx+oz*dz)/(length*length)))
                w=a[2]+(b[2]-a[2])*t
                u=(ox-t*dx)/w
                v=(oz-t*dz)/w
                radius=u*u+v*v
                if radius<close:
                    close=radius
                    depth=a[3]+(b[3]-a[3])*t
                    lateral_u=(ox*dz-oz*dx)/(length*w)
                    throat=j+t
            if close>6.4:
                continue
            scour=depth*exp(-1.37*close)
            bank=depth*smooth(.43,1.31,sqrt(close))*(1-smooth(1.51,2.33,sqrt(close)))
            bank*=.21+.26*(.5+.5*sin(1.07*i+.77*throat+1.4*lateral_u))
            cutting=max(cutting,scour)
            shoulder=max(shoulder,bank)
        turn=smooth(1645,1699,s)*(1-smooth(1798,1844,s)) if lateral<0 else 0.
        ribs=0.
        if turn:
            az=s+.52*(d-27)+3.2*sin(d*.127)
            for index,(head,width,run,height) in enumerate([(1669,13,27,3.3),(1697,14,25.5,3.5),(1734,15,27,4.1),
                                            (1771,13,31,3.65),(1815,16,28,3.9)]):
                exposure=exp(-((az-head)/width)**2)
                toe=exp(-((d-run-2.1*cos(s*.054))/8.2)**2)
                crest=exp(-((d-run-13.3)/14.4)**2)
                seam=exp(-((d-run-4.9-index)/4.7)**2)
                ribs+=exposure*height*(.82*toe+.61*crest-.43*seam)
        chipped=scan(.5+.42*sin(x*.095-z*.082),.50+.40*cos(x*.061+z*.082))
        texture=chipped*(min(5.2,cutting+.75*shoulder))
        dry=smooth(-1.8,4.3,relief)
        return max(-10.3,min(8.7,envelope*lane*((shoulder-cutting+.85*turn*ribs+texture)*(.80+.20*dry))))
    return slope
