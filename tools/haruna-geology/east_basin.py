"""Cut the eastern forest's separated lava flows into the original Haruna survey."""
from math import cos,exp,hypot,sin,sqrt


def make_east_basin(grid,scan):
    def taper(a,b,x):
        u=max(0.,min(1.,(x-a)/(b-a)))
        return u*u*(3.-2.*u)

    def bell(u):
        return exp(-u*u)

    tributaries=[]
    for path in grid['eastChannels']:
        reach=2.63*max(p[2] for p in path)
        bounds=(min(p[0] for p in path)-reach,max(p[0] for p in path)+reach,
                min(p[1] for p in path)-reach,max(p[1] for p in path)+reach)
        segments=[]
        for a,b in zip(path,path[1:]):
            dx,dz=b[0]-a[0],b[1]-a[1]
            segments.append((a,b,dx,dz,dx*dx+dz*dz))
        tributaries.append((bounds,segments))

    vents=[
        (301,-83,15,24,-.29,4.8),(297,-40,15,22,.22,6.3),(302,-13,19,22,-.28,6.0),
        (330,44,24,16,.36,5.7),(430,106,17,23,-.23,4.5),
        (424,155,19,31,-.41,7.3),(436,175,21,27,.19,8.7),(452,208,28,20,-.39,6.4),
        (329,160,14,24,-.54,6.4),(315,202,18,28,.24,7.5),(306,248,17,29,-.47,6.1),
        (325,296,15,22,.30,7.4),(304,325,23,19,-.37,5.8),(385,382,22,27,.41,8.0),
        (366,404,25,17,.30,7.7),
    ]
    frames=[(x,z,wide,tall,cos(a),sin(a),rise) for x,z,wide,tall,a,rise in vents]

    def sculpt(x,z,s,lateral,base,road,reserve):
        d=abs(lateral)
        if s<2804 or s>3393 or d<16.8 or d>151 or reserve<23:
            return 0.
        limit=taper(2804,2840,s)*(1-taper(3351,3393,s))
        road_toe=taper(16.8,24.4,d)*(1-taper(108,149,d))*taper(23,49,reserve)
        runoff=0.
        ridge=0.
        for i,((left,right,front,back),segments) in enumerate(tributaries):
            if not left<=x<=right or not front<=z<=back:
                continue
            distance=float('inf')
            depth=level=0.
            for j,(a,b,ux,uz,length_sq) in enumerate(segments):
                dx,dz=x-a[0],z-a[1]
                t=max(0.,min(1.,(dx*ux+dz*uz)/length_sq))
                w=a[2]+(b[2]-a[2])*t
                r=((dx-t*ux)**2+(dz-t*uz)**2)/(w*w)
                if r<distance:
                    distance=r
                    depth=a[3]+t*(b[3]-a[3])
                    level=j+t
            if distance>6.4:
                continue
            runoff=max(runoff,depth*exp(-1.72*distance))
            radius=sqrt(distance)
            outer=taper(.43,1.22,radius)*(1.-taper(1.45,2.36,radius))
            ridge=max(ridge,depth*outer*(.23+.29*(.5+.5*cos(.88*i+.74*level))))
        shoulder=0.
        for i,(cx,cz,wide,tall,c,t,rise) in enumerate(frames):
            dx,dz=x-cx,z-cz
            across=(dx*c+dz*t)/wide
            upslope=(dz*c-dx*t)/tall
            if abs(across)>2.3 or abs(upslope)>2.2:
                continue
            strike=upslope+.28*across+.11*sin(4.1*across+i)
            envelope=bell(.78*across)*(1-taper(.87,1.72,abs(strike)))
            upper=bell((strike-.45)/.27)*.74
            lower=bell((strike+.37)/.36)*.83
            fissure=bell((strike-.04)/.22)*.51
            shoulder+=rise*envelope*(upper+lower-fissure)*(.77+.23*cos(9.2*across+strike*3.7))
        # The headwall ahead of the turning road exposes opposing ash beds.
        # Recess the gullies and spread the load into the existing fan.
        head=taper(367,382,x)*(1-taper(429,452,x))*taper(148,164,z)*(1-taper(219,244,z))
        height=base-road
        far_layer=height+.23*(z-190)-.17*(x-394)
        wash=bell((x-388-.33*(z-192))/9.2)
        joint=bell((x-409+.29*(z-206))/9.5)
        cutback=5.7*wash+6.8*joint
        bed=5.7*bell((far_layer-17)/4.8)+6.9*bell((far_layer-36)/6.2)
        exposed=head*(bed*(1.-.76*max(wash,joint))-cutback-3.6*bell((far_layer-24)/4.7))
        nose=taper(367,380,x)*(1-taper(397,413,x))*taper(176,190,z)*(1-taper(224,248,z))
        head_cleft=bell((x-389-.37*(z-205))/8.8)
        lower_shale=bell((far_layer-30)/6.5)
        exposed+=nose*(6.2*bell((far_layer-44)/8.8)-5.7*head_cleft-3.1*lower_shale)
        ash=scan(.48+.42*sin(.143*x-.049*z),.51+.42*cos(.076*z+.092*x))
        erosion=(ridge+shoulder+exposed)*(1-.47*taper(2.5,7.4,runoff))-runoff
        raw=erosion+ash*min(5.25,abs(erosion)*.73+ridge)
        # Keep the existing reinforcement frame and its drain seats intact.
        support=taper(3190,3209,s)*(1-taper(3309,3323,s)) if lateral<0 else 0.
        stays=1-support*(1-taper(32,48,d))
        # These inspected mouths already connect to the existing stone and
        # concrete drains. Bring the new banks up to their surveyed rims.
        old_mouth=max(1-taper(17.,23.,hypot(x-286.6,z+36.9)),
                      1-taper(17.,24.,hypot(x-299.3,z-9.5)),
                      1-taper(17.,27.,hypot(x-405.3,z-192.3)))
        stays*=1-old_mouth
        return max(-10.3,min(10.3,limit*road_toe*stays*raw*(.66+.34*taper(-2.5,6,height))))
    return sculpt
