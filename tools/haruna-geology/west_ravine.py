"""Sculpt tributary incision before extracting the same main terrain grid."""
from math import cos, exp, pi, sin, sqrt


def make_west(grid, scan):
    def smooth(a,b,x):
        q=max(0.,min(1.,(x-a)/(b-a)))
        return q*q*(3.-2.*q)

    def bell(q):
        return exp(-q*q)

    channels=[]
    for path in grid['westChannels']:
        wmax=2.8*max(p[2] for p in path)
        limits=[min(p[0] for p in path)-wmax,max(p[0] for p in path)+wmax,
                min(p[1] for p in path)-wmax,max(p[1] for p in path)+wmax]
        segments=[]
        for a,b in zip(path,path[1:]):
            vx,vz=b[0]-a[0],b[1]-a[1]
            segments.append((a,b,vx,vz,sqrt(vx*vx+vz*vz)))
        channels.append((limits,segments))

    # The resistant dark interfluves narrow to the cliff edge. Along strike,
    # the fossil ash beds keep the low wooded benches below them distinct.
    crags=[
        (224,349,18,14,.25,5.8),(179,341,24,14,-.18,4.5),(123,348,20,17,-.42,4.2),
        (73,357,20,12,.51,6.2),(32,349,22,14,-.27,4.5),(-31,349,24,14,.21,5.2),
        (-71,361,16,12,-.32,5.1),(-117,345,20,15,-.39,4.7),(-169,345,22,16,.44,5.0),
        (-224,429,23,13,-.35,4.3),(-275,431,26,15,.59,5.1),(-317,445,30,20,.46,6.7),
        (-363,395,27,17,-.38,7.3),(-379,353,25,20,-.42,9.2),(-361,301,18,13,.22,5.9),
        (-352,275,17,18,-.38,8.2),(-324,267,20,17,-.55,7.4),
    ]
    frames=[(x,z,wx,wz,cos(a),sin(a),depth) for (x,z,wx,wz,a,depth) in crags]

    def sculpt(x,z,s,lateral,base,road,reserve):
        d=abs(lateral)
        bend=smooth(-391,-369,x)*(1-smooth(-297,-272,x))*smooth(218,246,z)*(1-smooth(298,315,z))
        if (s<3395 and (s>70 or bend<=0)) or d<16.4 or d>161:
            return 0.
        edge=max(bend,smooth(3395,3468,s)*(1-.98*smooth(4118,4126.3,s)))
        weir=smooth(-107,-98,x)*(1-smooth(-82,-70,x))*smooth(413,426,z)*(1-smooth(447,461,z))
        fan_zone=smooth(-378,-368,x)*(1-smooth(-350,-342,x))*smooth(292,301,z)*(1-smooth(320,328,z))
        lane=smooth(17.5-1.1*max(bend,fan_zone),25-5.6*max(weir,bend,fan_zone),d)*(1-smooth(111,160,d))
        earlier=max(.96*bend,smooth(29,53,reserve))
        if min(edge,lane,earlier)<.001:
            return 0.
        cut=bank=0.
        for i,((left,right,front,back),segments) in enumerate(channels):
            if not left<=x<=right or not front<=z<=back:
                continue
            closest=float('inf')
            head=along=0.
            for j,(a,b,vx,vz,length) in enumerate(segments):
                dx,dz=x-a[0],z-a[1]
                t=max(0.,min(1.,(dx*vx+dz*vz)/(length*length)))
                w=a[2]+(b[2]-a[2])*t
                r=((dx-vx*t)**2+(dz-vz*t)**2)/(w*w)
                if r<closest:
                    closest=r
                    head=a[3]+(b[3]-a[3])*t
                    along=j+t
            if closest>7.4:
                continue
            cut=max(cut,head*exp(-1.69*closest))
            a=sqrt(closest)
            bank=max(bank,head*smooth(.47,1.23,a)*(1-smooth(1.46,2.4,a))
                     *(.31+.16*cos(i*.78+along*.73)))
        ridge=0.
        for i,(cx,cz,wx,wz,c,t,depth) in enumerate(frames):
            dx,dz=x-cx,z-cz
            u=(dx*c+dz*t)/wx
            v=(dz*c-dx*t)/wz
            if abs(u)>2.6 or abs(v)>2.4:
                continue
            trace=v+.29*u+.15*sin(3.3*u+i*.41)
            rib=bell(u*.92)*(1-smooth(1.1,1.75,abs(trace)))
            bed=bell((trace+.25)/.39)*.79+bell((trace-.52)/.34)*.56
            fracture=bell((trace-.04)/.27)*.50
            edge_break=.81+.19*sin(11.2*u+5.7*v)
            ridge+=rib*depth*((bed-fracture)*edge_break+.12)
        # The same west spur runs past the lap line. Shape its forward face
        # in world space so the opposing track projections cannot split it.
        fault_a=bell((x+.37*(z-274)+348)/10.3)
        fault_b=bell((x-.42*(z-269)+327)/8.9)
        strata=.24*(x+343)-.29*(z-270)+base-130.0
        massive_bed=bell((strata-8.0)/5.7)*5.1+bell((strata-24.5)/8.4)*7.1
        broken_bed=bell((strata-14.0)/3.9)*3.6
        cut=max(cut,bend*(7.9*fault_a+7.1*fault_b+broken_bed))
        ridge+=bend*massive_bed*(1-.66*max(fault_a,fault_b))
        wash=bell((x+88+.26*(z-425))/(5.9+.15*max(0,z-426)))
        cut=max(cut,weir*wash*max(0,base-(128.5+.48*(z-419)))*.86)
        relief=smooth(-3.2,6.7,base-road)
        # The loose fan widens below the seam and arrests against a broken
        # lower bed. A taper on both flanks leaves the shoulder edge clear.
        lobe=bell((z-309+.28*(x+361))/(7.2+5.1*smooth(-373,-350,x)))
        skirt=fan_zone*(3.95*lobe*bell((d-21.8)/7.6)+2.2*bell((d-29)/5.5)*bell((z-318)/7.2))
        shape=(bank+ridge)*(1-.48*smooth(2.4,7.2,cut))-cut*(1-.34*fan_zone*lobe)+skirt
        grain=scan(.48+.44*sin(.134*x+.057*z),.51+.44*cos(.095*z-.041*x))
        broken=grain*min(5.1,abs(shape)*.62+bank)
        # Leave the current deck foundations intact at the lookout and
        # carry the wooded channel along the bluff immediately behind it.
        lookout=smooth(3828,3842,s)*(1-smooth(3884,3904,s)) if lateral>0 else 0.
        placement=1-lookout*(1-smooth(27,43,d))
        return max(-10.3,min(10.3,edge*lane*earlier*placement*(shape+broken)*(.69+.31*relief)))
    return sculpt
