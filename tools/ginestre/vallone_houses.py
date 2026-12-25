"""Editable Ligurian hillside buildings. All dimensions are local metres."""
from math import cos, pi, sin


STONE, TIMBER, LIME, TILE = 1, 4, 8, 9
WALLS = (0xD9C1A7, 0xBB8A72, 0xC9B79C, 0xAD9179, 0xD5C698, 0xA98B83)
STONE_TONES = (0x9D9282, 0xAA9B85, 0xA7A18D, 0x8E8D81)
SHUTTERS = (0x465248, 0x4B5C55, 0x766758, 0x62705E, 0x526458)


def frame(x, z, bearing):
    c, s = cos(bearing), sin(bearing)
    return lambda u, y, v: (x + c*u - s*v, y, z + s*u + c*v)


def wall_section(fabric, face, u, v, bottom, top, depth, material, colour, light=None):
    if v-u < .025 or top-bottom < .025:
        return
    # Grade a full wall once, rather than restarting a dark-to-light ramp
    # at every window split. Use the same light for all coincident corners.
    corners=[face(u,bottom,depth),face(u,top,depth),face(v,top,depth),face(v,bottom,depth)]
    shade=tuple(light(*p) for p in corners) if light else (.89,1.03,1.02,.91)
    fabric.face(material,corners,colour,corner_variation=shade)


def reveal(fabric, face, a, b, y, head, thickness, colour):
    front=[face(a,y,0),face(a,head,0),face(b,head,0),face(b,y,0)]
    back=[face(a+.055,y,thickness),face(a+.055,head-.02,thickness),
          face(b-.055,head-.02,thickness),face(b-.055,y,thickness)]
    for i in range(4):
        j=(i+1)%4
        fabric.face(STONE,[front[i],front[j],back[j],back[i]],colour,.85+.05*i)


def opening(fabric,face,centre,sill,head,half,depth,colour,shutter,front,door,low,variation):
    a,b=centre-half,centre+half
    reveal(fabric,face,a,b,sill,head,depth,colour)
    wall_section(fabric,face,a+.055,b-.055,sill,head-.02,depth,TIMBER,0x544741 if door else 0x343B38)
    wall_section(fabric,face,a-.075,b+.075,sill-.09,sill+.016,-.09,STONE,colour)
    wall_section(fabric,face,a-.061,b+.061,head-.01,head+.087,-.04,STONE,colour)
    if not door and front:
        wing=.22+.12*(variation%3)
        wall_section(fabric,face,a-wing,a+.013,sill+.045,head-.05,-.10,TIMBER,shutter)
        wall_section(fabric,face,b-.012,b+wing,sill+.045,head-.05,-.073,TIMBER,shutter)
    if not low:
        for u in (a+.11,centre,b-.11):
            wall_section(fabric,face,u-.025,u+.025,sill+.10,head-.092,depth-.043,TIMBER,0x8C8274)
        wall_section(fabric,face,a+.094,b-.09,sill+.43,sill+.472,depth-.042,TIMBER,0x857E71)
        if front and not door:
            for y in (sill+.24,sill+.46,sill+.68):
                wall_section(fabric,face,a-.19,a-.011,y,y+.023,-.109,TIMBER,0x393F37)
                wall_section(fabric,face,b+.01,b+.18,y,y+.022,-.082,TIMBER,0x464138)


def radius_arch(fabric,face,a,b,spring,top,depth,material,colour,low):
    centre=(a+b)*.5; radius=(b-a)*.5; rise=radius*.64
    steps=5 if low else 9
    for step in range(steps):
        c=pi*(1-step/steps); d=pi*(1-(step+1)/steps)
        left,right=centre+radius*cos(c),centre+radius*cos(d)
        h,j=spring+rise*sin(c),spring+rise*sin(d)
        fabric.face(material,[face(left,h,0),face(left,top,0),face(right,top,0),face(right,j,0)],colour,.96)
        fabric.face(STONE,[face(left,h,.04),face(left,h+.29,-.04),face(right,j+.29,-.04),face(right,j,.04)],
                    0xACA18D,.88+.09*(step%3)/2)
        fabric.face(STONE,[face(left,h,depth),face(left,h,0),face(right,j,0),face(right,j,depth)],0x9E907E,.78)
    wall_section(fabric,face,a,b,spring-.85,spring+rise,depth+1.12,TIMBER,0x494842)


def roof_planes(fabric, point, width, depth, height, peak, hip, material, tone, low, index):
    half_w=width*.5+.33; half_d=depth*.5+.35
    surge=.27*sin(index*1.71)
    h0=height-.065; h1=height+.056
    y0=height+peak; y1=y0+.082*cos(index*.76)
    ridge_left=-half_w+hip;ridge_right=half_w-hip
    south=[point(-half_w,h0,-half_d),point(ridge_left,y0,surge),point(ridge_right,y1,surge),point(half_w,h1,-half_d)]
    north=[point(half_w,h0,half_d),point(ridge_right,y1,surge),point(ridge_left,y0,surge),point(-half_w,h1,half_d)]
    def tile_face(verts, uv):
        fabric.face(material,verts,tone,uvs=uv)
    length=half_w*.5; run=(half_d**2+peak**2)**.5*.5
    tile_face(south,[(-length,0),((ridge_left)*.5,run),((ridge_right)*.5,run),(length,0)])
    tile_face(north,[(length,0),((ridge_right)*.5,run),((ridge_left)*.5,run),(-length,0)])
    for side,pivot in ((-1,ridge_left),(1,ridge_right)):
        end=side*half_w
        tri=[point(end,h0,half_d),point(pivot,y0,surge),point(end,h1,-half_d)]
        if side>0:tri.reverse()
        tile_face(tri,[(-half_d*.5,0), (surge*.5, (hip*hip+peak*peak)**.5*.5),(half_d*.5,0)])
        # Deep projecting eaves show timber fascia under each plane.
        fascia=[point(end,h0-.22,-half_d),point(end,h0,-half_d),point(end,h1,half_d),point(end,h1-.22,half_d)]
        fabric.face(TIMBER,fascia if side>0 else fascia[::-1],0x716056,.92)

    for side in (-1,1):
        v=side*half_d
        fascia=[point(-half_w,h0-.23,v),point(-half_w,h0,v),point(half_w,h1,v),point(half_w,h1-.23,v)]
        fabric.face(TIMBER,fascia if side<0 else fascia[::-1],0x70574B)
        pipe=half_w-.26
        for segment in range(4):
            a=pi*segment/4;b=pi*(segment+1)/4
            za=v+side*(.12+.12*cos(a));zb=v+side*(.12+.12*cos(b))
            y=height-.27-.13*sin(a); yy=height-.27-.13*sin(b)
            part=[point(-half_w,y,za),point(half_w,y+.03,za),point(half_w,yy+.03,zb),point(-half_w,yy,zb)]
            fabric.face(TIMBER,part if side<0 else part[::-1],0x787471,.92)
        if not low:
            fabric.solid(TIMBER,point,pipe-.054,height-2.95,v+side*.03,pipe+.064,height-.21,v+side*.12,0x77736C)
    caps=max(3,round((ridge_right-ridge_left)/(.79 if low else .43)))
    for i in range(caps):
        a=ridge_left+(ridge_right-ridge_left)*i/caps
        b=ridge_left+(ridge_right-ridge_left)*(i+1)/caps
        h=y0+(y1-y0)*(i+.5)/caps
        for j in range(3):
            c=pi*j/3;d=pi*(j+1)/3
            pts=[point(a,h+.12*sin(c),surge+.155*cos(c)),point(b-.012,h+.12*sin(c),surge+.155*cos(c)),
                 point(b-.012,h+.12*sin(d),surge+.155*cos(d)),point(a,h+.12*sin(d),surge+.155*cos(d))]
            fabric.face(TILE if material==TILE else STONE,pts,0xB48776 if material==TILE else 0x999183,
                        uvs=[(a*.5,0),(b*.5,0),(b*.5,.12),(a*.5,.12)])


def masonry_base(fabric,datum,point,width,depth,floor,stone,low):
    for length,face in (
        (width,lambda u,y,p:point(u,y,-depth*.502+p)),
        (depth,lambda u,y,p:point(width*.502-p,y,u)),
        (width,lambda u,y,p:point(-u,y,depth*.502-p)),
        (depth,lambda u,y,p:point(-width*.502+p,y,-u)),
    ):
        count=max(2,round(length/(2.1 if low else 1.34)))
        for i in range(count):
            a=-length*.5+i*length/count;b=a+length/count
            sa,_,za=face(a,0,0);sb,_,zb=face(b,0,0)
            ya=min(floor-.15,datum.ground(sa,za)-.45)
            yb=min(floor-.15,datum.ground(sb,zb)-.45)
            crest=floor+.25
            skin=[face(a,ya,0),face(a,crest,0),face(b,crest,0),face(b,yb,0)]
            fabric.face(STONE,skin,stone,.87+.035*(i%4))
            if crest-min(ya,yb)>1.85:
                foot_a=ya+(crest-ya)*.48;foot_b=yb+(crest-yb)*.48
                toe=[face(a,ya,-.35),face(a,foot_a,-.35),face(b,foot_b,-.35),face(b,yb,-.35)]
                cap=[face(a,foot_a,-.35),face(a,foot_a,0),face(b,foot_b,0),face(b,foot_b,-.35)]
                fabric.face(STONE,toe,stone,.81+.035*(i%3))
                fabric.face(STONE,cap,stone,1.03)


def habitable(fabric, datum, point, width, depth, floor, levels, family, low, index, secondary=False):
    patina=WALLS[index%len(WALLS)]
    wash=family in ('intonaco','doppia','ballatoio') and not secondary
    brick=STONE_TONES[index%len(STONE_TONES)]
    store=family=='cantina'
    story=(2.74 if wash else 2.46)+.09*cos(index*1.52)
    walls=LIME if wash else STONE
    face_tint=patina if wash else brick
    top=floor+story*levels+(.22 if store else .31)
    def wall_light(x,y,z):
        skirt=max(0.,1-(y-floor)/1.72)
        eave=max(0.,1-(top-y)/.92)
        wet=sin(x*1.46+z*.63+index)*sin(z*.84-x*.39)
        return .955-.28*skirt-.22*eave+.035*wet

    masonry_base(fabric,datum,point,width,depth,floor,brick,low)
    faces=(
        (width,lambda u,y,p:point(u,y,-depth*.5+p)),
        (depth,lambda u,y,p:point(width*.5-p,y,u)),
        (width,lambda u,y,p:point(-u,y,depth*.5-p)),
        (depth,lambda u,y,p:point(-width*.5+p,y,-u))
    )
    for side,(length,face) in enumerate(faces):
        edge=length*.5
        layered=.41+.06*(index%3)
        wall_section(fabric,face,-edge,edge,floor,floor+layered,0,STONE,brick)
        for level in range(levels):
            lo=floor+story*level+(.18 if level else layered)
            hi=min(top,lo+story-(.14 if level else .18))
            sill=lo+.58
            head=hi-.40
            if side==0 and level==0 and store:
                half=min(1.63,edge*.53)
                wall_section(fabric,face,-edge,-half,lo,top,0,walls,face_tint,wall_light)
                wall_section(fabric,face,half,edge,lo,top,0,walls,face_tint,wall_light)
                radius_arch(fabric,face,-half,half,floor+1.42,top,.69,walls,face_tint,low)
                continue
            door=side==0 and level==0
            stair=family=='ballatoio' and side==0 and level==levels-1
            if door or stair:sill=lo-.17
            columns=1 if door or (side==2 and store) or length<6.7 else 2
            half=.55 if door or stair else .405+.037*((index+level)%3)
            wall_section(fabric,face,-edge,edge,lo,sill,0,walls,face_tint,wall_light)
            cursor=-edge
            for column in range(columns):
                centre=(column-(columns-1)*.5)*length*(.39 if side<2 else .36)+.16*sin(index*.9+side)
                a,b=centre-half,centre+half
                wall_section(fabric,face,cursor,a,max(sill,lo),head,0,walls,face_tint,wall_light)
                opening(fabric,face,centre,sill,head,half,.48 if door or stair else .32,brick,
                        SHUTTERS[(index+side)%len(SHUTTERS)],side<2,door or stair,low,index+column)
                cursor=b
            wall_section(fabric,face,cursor,edge,max(sill,lo),head,0,walls,face_tint,wall_light)
            wall_section(fabric,face,-edge,edge,head,floor+story*(level+1)+(.27 if level+1==levels else .18),0,walls,face_tint,wall_light)
        lip=top-.14 if wash else top-.065
        wall_section(fabric,face,-edge,edge,lip,top+.04,-.085,STONE,brick)
    peak=depth*(.25 if family in ('doppia','intonaco') else .195)+.24
    hip=width*(.33 if wash and not secondary else .115)
    roof_planes(fabric,point,width,depth,top,peak,hip,TILE if family!='casale' or index%3==0 else STONE,
                0xDAB6A7 if family!='casale' or index%3==0 else 0x928A7B,low,index)
    chimney=-width*.32+.10*cos(index)
    if not secondary:
        fabric.solid(STONE,point,chimney-.30,top+.12,-.63,chimney+.32,top+peak+.52,.11,brick)
        fabric.solid(STONE,point,chimney-.40,top+peak+.46,-.74,chimney+.39,top+peak+.60,.18,0x8E8577)
    if family=='ballatoio' and levels>1:
        y=floor+story*(levels-1)+.01
        landing=-depth*.50
        fabric.solid(STONE,point,-width*.39,y-.22,landing-1.24,width*.39,y,landing,brick)
        for u in (-width*.34,width*.34):
            fabric.solid(STONE,point,u-.21,floor-.18,landing-1.07,u+.21,y-.21,landing-.62,brick)
        count=6 if low else 11
        pitch=(width*.7)/count
        for i in range(count):
            t=i/count;a=-width*.36+i*pitch
            fabric.solid(STONE,point,a,floor-.28,landing-2.22,a+pitch+.009,floor+(y-floor)*(1-t),landing-1.20,
                         brick,.92+.06*(i%2))
        for i in range(6):
            x=-width*.35+i*width*.14
            fabric.solid(TIMBER,point,x-.022,y,landing-1.2,x+.022,y+.88,landing-1.14,0x514942)
        fabric.solid(TIMBER,point,-width*.35,y+.86,landing-1.21,width*.35,y+.93,landing-1.135,0x5B4D42)


def build_vallone_house(fabric,datum,spec,low,index):
    x,z,w,d,az,levels,family=spec
    local=frame(x,z,az)
    def fit(point,width,depth):
        sites=[point(u,0,v) for u in (-width*.55,width*.55) for v in (-depth*.56,depth*.55)]
        if not all(datum.clear(a,b,10.6) for a,_,b in sites):
            return
        return sorted(datum.ground(a,b) for a,_,b in sites)
    ground=fit(local,w,d)
    if not ground or ground[-1]-ground[0]>9:
        return
    floor=(ground[1]+ground[2])*.5+.26
    habitable(fabric,datum,local,w,d,floor,levels,family,low,index)
    if family in ('doppia','casale'):
        sign=-1 if index%2 else 1
        ax,_,az2=local(sign*w*.66,floor,d*.19)
        wing=frame(ax,az2,az+.07*sign)
        w2,d2=w*.43,d*.69
        next_ground=fit(wing,w2,d2)
        if next_ground and next_ground[-1]-next_ground[0]<7.1:
            wing_floor=min(floor+.37,(next_ground[1]+next_ground[2])*.5+.23)
            habitable(fabric,datum,wing,w2,d2,wing_floor,1,'cantina',low,index+1,True)
