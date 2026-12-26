"""Editable Ligurian hillside buildings. All dimensions are local metres."""
from math import cos, pi, sin


STONE, TIMBER, LIME, TILE = 1, 4, 8, 9
WALLS = (0xD3BFA5, 0xB77D64, 0xC49055, 0xB58472, 0xDBC17C, 0xB36E62,
         0xE1CCB4, 0xA9AC93, 0xC38C67, 0xC7AC85, 0xB7BCB1)
SEA_WASH = (0xCE835D, 0xE0BD83, 0xAD6058, 0xCFB997, 0xC78E50, 0xCAA094, 0xAA725A)
STONE_TONES = (0x9D9282, 0xAA9B85, 0xA7A18D, 0x8E8D81)
SHUTTERS = (0x31584D, 0x426250, 0x7B5A47, 0x4F614E, 0x365955, 0x31524F)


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


def moulding(fabric,face,a,b,y,thickness,projection,colour,low):
    """A sloped cap, lower bevel and shaded soffit on a horizontal ledge."""
    outer=-projection
    top=y+thickness
    profile=[(0,y),(outer,y+.03),(outer,top-.024),(0,top)]
    for i,((d,h),(dd,hh)) in enumerate(zip(profile,profile[1:])):
        fabric.face(LIME,[face(a,h,d),face(a,hh,dd),face(b,hh,dd),face(b,h,d)],colour,(.54,.99,1.11)[i])
    if not low:
        for edge in [a,b]:
            side=[face(edge,h,d) for d,h in profile]
            fabric.face(LIME,side if edge==b else side[::-1],colour,.78)


def persiana(fabric,face,a,b,sill,head,colour,variation,low):
    """Independently hinged pairs with a projecting stile and louvres."""
    for left in [True,False]:
        side=-1 if left else 1
        hinge=(a if left else b)+side*.018
        turn=(.12,.47,2.92,.08,.65,.19,1.0,.17,3.05,2.64,.27,.11)[(variation+4*side)%12]
        width=(b-a)*.49
        def at(t,h,offset=0):
            return face(hinge+side*t*cos(turn),h,-.085-t*sin(turn)-offset)
        def panel(points,tint,exposure):
            fabric.face(TIMBER,points[::-1] if left else points,tint,exposure)
        y0,y1=sill+.028,head-.03
        panel([at(0,y0),at(0,y1),at(width,y1),at(width,y0)],colour,.88)
        # Even the reduced tier can see the back of a closed shutter.
        if turn>1.57:
            panel([at(width,y0,-.04),at(width,y1,-.04),at(0,y1,-.04),at(0,y0,-.04)],colour,.73)
        panel([at(width,y0),at(width,y1),at(width,y1,-.04),at(width,y0,-.04)],colour,.62)
        if low:continue
        if turn<=1.57:
            panel([at(0,y0,.014),at(0,y1,.014),at(.055,y1,.014),at(.055,y0,.014)],colour,1.22)
            for i in range(1,8):
                y=y0+(y1-y0)*i/8
                panel([at(.045,y,.032),at(.045,y+.06),at(width-.036,y+.06),at(width-.036,y,.032)],colour,.66)


def opening(fabric,face,centre,sill,head,half,depth,colour,shutter,front,door,low,variation):
    a,b=centre-half,centre+half
    reveal(fabric,face,a,b,sill,head,depth,colour)
    if door:
        wall_section(fabric,face,a+.055,b-.055,sill,head-.02,depth,TIMBER,0x604E3F)
    else:
        shade=(0x5D7375,0x444F51,0x756F62,0x586866,0x465961)[variation%5]
        fabric.face(TIMBER,[face(a+.055,sill,depth),face(a+.055,head-.02,depth),
                            face(b-.055,head-.02,depth),face(b-.055,sill,depth)],shade,
                    corner_variation=(.89,.52,.55,.91),roughness=.14+.03*(variation%3))
    trim=(0xD9C9AD,0xCDBB9D,0xCFBEA9,0xBFAA91)[variation%4]
    moulding(fabric,face,a-.117,b+.117,sill-.12,.135,.182,trim,low)
    if front:
        moulding(fabric,face,a-.13,b+.13,head-.009,.15,.118,trim,low)
    else:
        wall_section(fabric,face,a-.061,b+.061,head-.01,head+.087,-.04,LIME,trim)
    if not door and front:
        persiana(fabric,face,a,b,sill,head,shutter,variation,low)
    if not door:
        wall_section(fabric,face,centre-.03,centre+.03,sill+.015,head-.015,depth-.043,TIMBER,0xC8BBA1)
    if not low:
        for u in (a+.092,b-.092):
            wall_section(fabric,face,u-.037,u+.037,sill,head-.017,depth-.043,TIMBER,0xAF9D85)
        y=sill+(head-sill)*.64
        wall_section(fabric,face,a+.094,b-.09,y,y+.058,depth-.046,TIMBER,0xB7AB96)
        if front or door:
            for l,r in [(a-.088,a+.008),(b-.008,b+.088)]:
                wall_section(fabric,face,l,r,sill,head,-.027,LIME,trim)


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
    # Recessed timber leaves and stone jambs complete the actual opening.
    for edge,hand in ((a,1),(b,-1)):
        fabric.face(STONE,[face(edge,spring-1.45,0),face(edge,spring,0),
                           face(edge,spring,depth),face(edge,spring-1.45,depth)][::hand],0x968776,.74)
    wall_section(fabric,face,a,b,spring-1.45,spring+rise,depth,TIMBER,0x464539)
    for k in range(1,4 if low else 10):
        u=a+(b-a)*k/(4 if low else 10)
        wall_section(fabric,face,u-.026,u+.026,spring-1.45,spring+rise,depth-.024,TIMBER,0x635746)
    wall_section(fabric,face,a,b,spring-.02,spring+.11,depth-.047,TIMBER,0x564C41)


def roof_planes(fabric, point, width, depth, floor, height, peak, hip, material, tone, low, index):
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
        # Match both adjacent roof planes exactly at the hip and corners.
        tri=[point(end,h0 if side>0 else h1,half_d),
             point(pivot,y1 if side>0 else y0,surge),
             point(end,h1 if side>0 else h0,-half_d)]
        if side>0:tri.reverse()
        tile_face(tri,[(-half_d*.5,0), (surge*.5, (hip*hip+peak*peak)**.5*.5),(half_d*.5,0)])
        # Deep projecting eaves show timber fascia under each plane.
        a,b=(h1,h0) if side>0 else (h0,h1)
        fascia=[point(end,a-.22,-half_d),point(end,a,-half_d),point(end,b,half_d),point(end,b-.22,half_d)]
        fabric.face(TIMBER,fascia if side>0 else fascia[::-1],0x716056,.92)

    for side in (-1,1):
        v=side*half_d
        left,right=(h1,h0) if side>0 else (h0,h1)
        fascia=[point(-half_w,left-.23,v),point(-half_w,left,v),point(half_w,right,v),point(half_w,right-.23,v)]
        fabric.face(TIMBER,fascia if side<0 else fascia[::-1],0x70574B)
        pipe=width*.5-.14
        for segment in range(4):
            a=pi*segment/4;b=pi*(segment+1)/4
            za=v+side*(.12+.12*cos(a));zb=v+side*(.12+.12*cos(b))
            y=height-.27-.13*sin(a); yy=height-.27-.13*sin(b)
            part=[point(-half_w,y,za),point(half_w,y+.03,za),point(half_w,yy+.03,zb),point(-half_w,yy,zb)]
            fabric.face(TIMBER,part if side<0 else part[::-1],0x787471,.92)
        if not low:
            # Offset from the gutter back to the wall, down to the stone
            # plinth. Keep the offset continuous at both junctions.
            near=side*(depth*.5+.065)
            far=v+side*.14
            fabric.solid(TIMBER,point,pipe-.051,height-.43,min(near,far),pipe+.051,height-.32,max(near,far),0x77736C)
            fabric.solid(TIMBER,point,pipe-.050,floor+.16,near-.066,pipe+.050,height-.33,near+.066,0x77736C)
    caps=max(3,round((ridge_right-ridge_left)/(.79 if low else .43)))
    for i in range(caps):
        a=ridge_left+(ridge_right-ridge_left)*i/caps
        b=ridge_left+(ridge_right-ridge_left)*(i+1)/caps
        h=y0+(y1-y0)*(i+.5)/caps-.046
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
            bearing=getattr(datum,'footing',datum.ground)
            ya=min(floor-.15,bearing(sa,za)-.45)
            yb=min(floor-.15,bearing(sb,zb)-.45)
            crest=floor+.25
            skin=[face(a,ya,0),face(a,crest,0),face(b,crest,0),face(b,yb,0)]
            fabric.face(STONE,skin,stone,.87+.035*(i%4))
            if crest-min(ya,yb)>1.85:
                foot_a=ya+(crest-ya)*.48;foot_b=yb+(crest-yb)*.48
                toe=[face(a,ya,-.35),face(a,foot_a,-.35),face(b,foot_b,-.35),face(b,yb,-.35)]
                cap=[face(a,foot_a,-.35),face(a,foot_a,0),face(b,foot_b,0),face(b,foot_b,-.35)]
                fabric.face(STONE,toe,stone,.81+.035*(i%3))
                fabric.face(STONE,cap,stone,1.03)



def open_loggia(fabric,point,width,depth,bottom,top,plaster,stone,index,low):
    """Carve out an entire upper storey. Recess the inner wall to form a
    real covered terrace. The arch intrados and piers meet at the spring."""
    inset=1.34+.14*(index%3)
    finish=(0xE0D4B5,0xD9BC93,0xD0BBA4)[index%3]
    lintel=index%4==0
    bays=2 if width<7.55 or lintel else 3
    v=-depth*.5
    edge=width*.5
    pier=.33+.06*(index%3)
    margin=max(.44,.072*width)
    span=(width-2*margin+pier)/bays
    spring=bottom+(2.11 if lintel else 1.51)
    rise=0 if lintel else min(.71,(span-pier)*.27)
    back=v+inset
    face=lambda u,y,p:point(u,y,v+p)
    # The floor, shade ceiling, deep side returns and sill inside the porch.
    fabric.solid(STONE,point,-edge,bottom-.19,v-.032,edge,bottom,back+.1,stone)
    fabric.solid(LIME,point,-edge,top-.14,v+.05,edge,top,back+.1,finish,.58)
    wall_section(fabric,face,-edge,edge,bottom,top,inset,LIME,plaster,lambda x,y,z:.42-.091*(y-bottom))
    for side in (-1,1):
        a,b=sorted((side*edge,side*(edge-margin)))
        fabric.solid(LIME,point,a,bottom,v,b,top,back,plaster,.91)
    for bay in range(bays):
        a=-edge+margin+span*bay
        b=a+span-pier
        if bay:
            fabric.solid(LIME,point,a-pier,bottom,v,a,top,v+.37,plaster)
            fabric.solid(STONE,point,a-pier-.045,spring-.094,v-.055,a+.045,spring,v+.43,finish)
        opening_steps=1 if lintel else 5 if low else 10
        for step in range(opening_steps):
            l=pi*(1-step/opening_steps);r=pi*(1-(step+1)/opening_steps)
            u=.5*(a+b+(b-a)*cos(l));w=.5*(a+b+(b-a)*cos(r))
            h=spring+rise*sin(l);j=spring+rise*sin(r)
            fabric.face(LIME,[face(u,h,0),face(u,top,0),face(w,top,0),face(w,j,0)],plaster)
            fabric.face(LIME,[face(u,h,.37),face(u,h,0),face(w,j,0),face(w,j,.37)],finish,.49)
            if not low:
                fabric.face(LIME,[face(u,h,-.025),face(u,h+.103,-.025),
                                  face(w,j+.103,-.025),face(w,j,-.025)],finish)
        # A shaded French door at the back, visible past the stone rail.
        centre=(a+b)*.5
        wall_section(fabric,face,centre-.52,centre+.52,bottom,bottom+1.95,inset-.04,TIMBER,0x383F40)
        wall_section(fabric,face,centre-.038,centre+.038,bottom,bottom+1.95,inset-.07,TIMBER,0x998D77)
        fabric.solid(LIME,point,a,bottom,v+.021,b,bottom+.44,v+.26,finish,.79)
        fabric.solid(STONE,point,a,bottom+.40,v-.055,b,bottom+.50,v+.29,stone)
        fabric.solid(TIMBER,point,a,bottom+.86,v+.04,b,bottom+.91,v+.092,0x3B3D39)
        if not low:
            for i in range(1,7):
                u=a+(b-a)*i/7
                wall_section(fabric,face,u-.015,u+.015,bottom+.5,bottom+.87,.054,TIMBER,0x434137)


def altana(fabric,point,width,depth,top,plaster,stone,index,low):
    """Walkable roof, mixed slate coping and offset stair enclosure. The
    upper floor occupies one end of the roof instead of another full hip."""
    half=width*.5
    reach=depth*.5
    fabric.solid(STONE,point,-half-.13,top-.15,-reach-.13,half+.13,top+.10,reach+.13,0xBBB099)
    for side in (-1,1):
        edge=side*(reach-.089)
        fabric.solid(LIME,point,-half,top+.09,edge-.089,half,top+.91,edge+.089,plaster)
        fabric.solid(STONE,point,-half-.06,top+.91,edge-.15,half+.06,top+.99,edge+.15,0xC3B7A2)
        u=side*(half-.09)
        fabric.solid(LIME,point,u-.09,top+.09,-reach+.18,u+.09,top+.91,reach-.18,plaster)
        fabric.solid(STONE,point,u-.14,top+.91,-reach+.07,u+.14,top+.99,reach-.07,0xC3B7A2)
    offset=(1 if index%2 else -1)*.17*width
    cabin=lambda x,y,z:point(x+offset,y,z+.18*depth)
    w,d=.47*width,.49*depth
    fabric.solid(LIME,cabin,-w*.5,top,-d*.5,w*.5,top+2.52,d*.5,plaster,.9)
    wall_section(fabric,cabin,-.53,.53,top+.10,top+2.06,-d*.5-.026,TIMBER,0x545447)
    for side in (-1,1):
        end=lambda x,y,z: cabin(side*(w*.5-z),y,side*x)
        wall_section(fabric,end,-.51,.51,top+1.07,top+2.08,-.024,TIMBER,0x374241)
        moulding(fabric,end,-.56,.56,top+.95,.12,.15,stone,low)
    roof_planes(fabric,cabin,w,d,top,top+2.49,.63,.28,TILE,0xBCA798,low,index)


def stepped_entry(fabric,datum,point,width,depth,sill,low,stone):
    """Take the threshold to the slope, including a side stair where a
    direct flight would require a long projection past the street front."""
    v=-.5*depth
    bearing=getattr(datum,'footing',datum.ground)
    def ground(u,t):
        x,_,z=point(u,0,v-t)
        return bearing(x,z)
    toe=ground(0,1.14)
    if toe>sill-.08:
        return
    direction=min((-1,1),key=lambda s:abs(sill-1.12-ground(s*width*.45,1)))
    lower=ground(direction*width*.45,1.05)
    lateral=toe<sill-.78 and lower<sill-.20
    h=lower if lateral else toe
    count=max(2,min(9 if lateral else 4,round((sill-h)/.178)))
    if lateral:
        base=min(ground(-.88,1.25),ground(.88,1.25),ground(0,0))-.47
        fabric.solid(STONE,point,-.89,base,v-1.39,.89,sill,v+.02,stone,.88)
    for i in range(count):
        if lateral:
            p=.89+(width*.46-.89)*i/count
            q=.89+(width*.46-.89)*(i+1)/count
            a,b=sorted((direction*p,direction*q));near,far=1.38,.21
        else:
            a,b=-.88,.88;near,far=1.35*(i+1)/count,1.35*i/count
        y=sill-(sill-h)*i/count
        bottom=min(ground(a,near),ground(b,near),ground(a,far),ground(b,far))-.44
        if bottom>=y:continue
        fabric.solid(STONE,point,a,bottom,v-near,b,y,v-far+.006,stone,.92)
        if not low:
            fabric.solid(STONE,point,a-.032,y-.069,v-near-.046,b+.032,y+.007,v-far,0xC5B290)


def arcade(fabric, point, width, depth, floor, story, finish, brick, index, low):
    """Recessed covered walk with a real vault thickness, a floor projecting
    beyond the piers and individual glazed doorways cut into the inner wall."""
    lip=-depth*.5
    face=lambda u,y,d:point(u,y,lip+d)
    count=3 if width>7.7 else 2
    edge=width*.5
    pier=.45 if count==2 else .34
    span=(width-pier)/count
    inset=1.39+.12*(index%3)
    lintel=floor+story+.18
    base=floor+.46
    cornice=0xC5AF92
    wall_section(fabric,face,-edge,edge,base,lintel,inset,LIME,finish,lambda x,y,z:.40-.065*(y-base))
    fabric.solid(STONE,point,-edge,base-.20,lip-.12,edge,base,inset+lip,brick)
    fabric.solid(LIME,point,-edge,lintel-.17,lip,edge,lintel,inset+lip,finish,.64)
    for k in range(count+1):
        a=-edge+k*span
        fabric.solid(STONE,point,a,base,lip,a+pier,base+.3,lip+.56,brick)
        fabric.solid(LIME,point,a,base+.29,lip,a+pier,lintel,lip+.48,finish,.94)
        fabric.solid(STONE,point,a-.044,base+1.59,lip-.048,a+pier+.044,base+1.73,lip+.55,cornice)
        if k==count:continue
        left,right=a+pier,a+span
        spring=base+1.73
        centre=.5*(left+right)
        radius=(right-left)*.5
        rise=min(.66,radius*.55)
        steps=5 if low else 10
        for j in range(steps):
            p,q=pi*j/steps,pi*(j+1)/steps
            l,r=centre-radius*cos(p),centre-radius*cos(q)
            y,z=spring+rise*sin(p),spring+rise*sin(q)
            fabric.face(LIME,[face(l,y,0),face(l,lintel,0),face(r,lintel,0),face(r,z,0)],finish)
            fabric.face(STONE,[face(l,y,.48),face(l,y,0),face(r,z,0),face(r,z,.48)],brick,.65)
            fabric.face(LIME,[face(l,y,-.032),face(l,y+.16,-.032),face(r,z+.16,-.032),
                              face(r,z,-.032)],cornice,.90+.032*(j%3))
        glass=lambda u,y:face(centre+u,y,inset-.024)
        fabric.face(TIMBER,[glass(-.64,base),glass(-.64,base+1.96),glass(.64,base+1.96),
                            glass(.64,base)],0x323A38,.58,roughness=.22)
        for u in (-.64,0,.64):
            wall_section(fabric,face,centre+u-.044,centre+u+.044,base,base+1.99,inset-.078,TIMBER,0x796451)
    moulding(fabric,face,-edge-.06,edge+.06,lintel-.12,.21,.16,cornice,low)


def pergola(fabric,datum,point,width,depth,threshold,index,low):
    """Open timber verandas cast slatted shade on downhill farmhouse entries."""
    front=-depth*.5
    outer=front-1.84
    edge=.41*width
    colour=(0x64554A,0x786250,0x766556)[index%3]
    bearing=getattr(datum,'footing',datum.ground)
    corners=[point(end,0,outer) for end in (-edge,edge)]
    if not all(datum.clear(x,z,8.2) and abs(bearing(x,z)-threshold)<2.1 for x,_,z in corners):return
    h=threshold+2.30
    for i,u in enumerate((-edge,edge)):
        x,_,z=corners[i]
        base=min(threshold+.12,bearing(x,z)-.42)
        fabric.solid(STONE,point,u-.21,base,outer-.21,u+.21,threshold+.39,outer+.21,0x938371)
        fabric.solid(TIMBER,point,u-.097,threshold+.38,outer-.097,u+.097,h,outer+.097,colour)
    fabric.solid(TIMBER,point,-edge-.27,h-.20,outer-.092,edge+.27,h,outer+.09,colour)
    fabric.solid(TIMBER,point,-edge-.19,h-.17,front-.114,edge+.19,h,front,colour)
    count=5 if low else 9
    for k in range(count):
        a=-edge+2*edge*k/(count-1)
        fabric.solid(TIMBER,point,a-.073,h,outer-.32,a+.073,h+.122,front+.05,colour,.93+.07*(k%2))
    # Roll the cloth in over the open end of the old harvest frame.
    if index%3==1:return
    cloth=(0xD6BC8D,0xBA8157,0xA99D7D,0xC3B399)[index%4]
    for i in range(count-1):
        a=-edge+2*edge*i/(count-1)
        b=-edge+2*edge*(i+1)/(count-1)
        e=outer+.08 if i!=count-2 else outer+.37
        for v,w in ((a,(a+b)*.5),((a+b)*.5,b)):
            y=h+(.14 if v==a else .035)
            r=h+(.14 if w==b else .035)
            shade=[point(v,y,e),point(v,y,front-.04),point(w,r,front-.04),point(w,r,e)]
            fabric.face(LIME,shade,cloth,.92)
            fabric.face(LIME,shade[::-1],cloth,.57)


def habitable(fabric, datum, point, width, depth, floor, levels, family, low, index, secondary=False):
    patina=WALLS[index%len(WALLS)]
    gallery=family=='loggia'
    if gallery:
        patina=(0xBD785B,0xC6965A,0xBE826C,0xAE756A,0xC8AB83)[index%5]
    wash=(family in ('intonaco','doppia','ballatoio') or gallery) and not secondary
    harbour=family=='marina'
    if harbour:
        patina=SEA_WASH[index%len(SEA_WASH)]
        wash=True
    brick=STONE_TONES[index%len(STONE_TONES)]
    store=family=='cantina'
    story=(2.83 if wash else 2.59)+.14*cos(index*1.52)
    covered=levels>1 and ((gallery and index%5!=4) or (family in ('intonaco','doppia','marina') and index%4==1))
    terrace_roof=not secondary and levels>1 and ((gallery and index%3==1) or (wash and index%5==2) or
        (harbour and index%4==1))
    portico=levels>1 and (harbour or family=='doppia' and index%2==0 or gallery and index%3==2)
    walls=LIME if wash else STONE
    face_tint=patina if wash else brick
    top=floor+story*levels+(.22 if store else .31)
    def wall_light(x,y,z):
        skirt=max(0.,1-(y-floor)/1.72)
        eave=max(0.,1-(top-y)/.92)
        wet=sin(x*1.46+z*.63+index)*sin(z*.84-x*.39)
        return .955-.28*skirt-.22*eave+.035*wet

    masonry_base(fabric,datum,point,width,depth,floor,brick,low)
    threshold=floor+(.46 if portico else .41+.06*(index%3))
    if not store:
        stepped_entry(fabric,datum,point,width,depth,threshold,low,brick)
        if family in ('casale','intonaco','doppia') and not portico and (index%3!=0 or family=='casale'):
            pergola(fabric,datum,point,width,depth,threshold,index,low)
    faces=(
        (width,lambda u,y,p:point(u,y,-depth*.5+p)),
        (depth,lambda u,y,p:point(width*.5-p,y,u)),
        (width,lambda u,y,p:point(-u,y,depth*.5-p)),
        (depth,lambda u,y,p:point(-width*.5+p,y,-u))
    )
    for side,(length,face) in enumerate(faces):
        edge=length*.5
        layered=threshold-floor
        wall_section(fabric,face,-edge,edge,floor,floor+layered,0,STONE,brick)
        for level in range(levels):
            lo=floor+story*level+(.18 if level else layered)
            hi=min(top,lo+story-(.14 if level else .18))
            sill=lo+.58
            head=hi-.40
            if side==0 and level==0 and portico:
                arcade(fabric,point,width,depth,floor,story,patina,brick,index,low)
                continue
            if side==0 and covered and level==levels-1:
                open_loggia(fabric,point,width,depth,lo,top,patina,brick,index,low)
                continue
            if side==0 and level==0 and store:
                half=min(1.63,edge*.53)
                wall_section(fabric,face,-edge,-half,lo,top,0,walls,face_tint,wall_light)
                wall_section(fabric,face,half,edge,lo,top,0,walls,face_tint,wall_light)
                radius_arch(fabric,face,-half,half,floor+1.42,top,.69,walls,face_tint,low)
                continue
            door=side==0 and level==0
            stair=family=='ballatoio' and side==0 and level==1
            terrace=side==0 and level>0 and (gallery or harbour or family=='intonaco' and index%3==0) and (level%2==1 or levels==3)
            if door or stair or terrace:sill=lo
            if terrace:
                wine_balcony(fabric,point,width,depth,sill,low)
            columns=1 if door or (side==2 and store) or length<5.9 else 2
            if (gallery or harbour or (wash and index%4==2)) and not door and length>7.5:
                columns=3
            half=.57 if door or stair else .40+.052*((index+side)%4)
            wall_section(fabric,face,-edge,edge,lo,sill,0,walls,face_tint,wall_light)
            cursor=-edge
            for column in range(columns):
                centre=(column-(columns-1)*.5)*length*(.292 if columns==3 else .39 if side<2 else .36)+.16*sin(index*.9+side)
                a,b=centre-half,centre+half
                wall_section(fabric,face,cursor,a,max(sill,lo),head,0,walls,face_tint,wall_light)
                opening(fabric,face,centre,sill,head,half,.48 if door or stair else .32,brick,
                        SHUTTERS[index%len(SHUTTERS)],side!=2 or gallery or wash,door or stair,low,
                        index*11+column*5+level*3+side)
                cursor=b
            wall_section(fabric,face,cursor,edge,max(sill,lo),head,0,walls,face_tint,wall_light)
            wall_section(fabric,face,-edge,edge,head,floor+story*(level+1)+(.27 if level+1==levels else .18),0,walls,face_tint,wall_light)
        if wash:
            cornice=(0xD0BF9C,0xDBCBB5,0xC4AB8F)[index%3]
            moulding(fabric,face,-edge-.14,edge+.14,top-.29,.26,.16,cornice,low)
            if levels>1 and (gallery or index%3==0):
                moulding(fabric,face,-edge-.06,edge+.06,floor+story-.13,.15,.064,cornice,low)
            for direction in [-1,1]:
                x0=direction*edge
                x1=x0-direction*(.26+.065*(index%3))
                wall_section(fabric,face,min(x0,x1),max(x0,x1),floor+.42,top-.26,-.024,LIME,cornice,wall_light)
        else:
            wall_section(fabric,face,-edge,edge,top-.065,top+.04,-.085,STONE,brick)
    peak=depth*(.111+.092*(.5+.5*cos(index*.85)))+.19
    hip=width*(.34 if wash and index%3==2 else .14 if index%4==1 else .032)
    if gallery or harbour:
        hip=width*(.064+.051*(index%3))
        peak=depth*(.14+.02*(index%3))
    if terrace_roof:
        altana(fabric,point,width,depth,top,patina,brick,index,low)
    else:
        roof_planes(fabric,point,width,depth,floor,top,peak,hip,TILE if family!='casale' or index%3==0 else STONE,
                    (0xD7B69C,0xAF968E,0xBA9B85,0xC8B3A8,0xABAFAF)[index%5] if family!='casale' or index%3==0 else 0x928A7B,low,index)
        chimney=width*(.27 if index%2 else -.28)+.10*cos(index)
        if not secondary and index%5:
            h=top+peak+.36+.19*(index%3)
            fabric.solid(STONE,point,chimney-.26,top-.04,-.55,chimney+.29,h,.11,brick)
            fabric.solid(STONE,point,chimney-.36,h-.01,-.64,chimney+.36,h+.11,.19,0x8E8577)
    if not terrace_roof:
        # The continuous underside of the cantilever meets the wall below
        # the hip. Return the projecting sill under each end of the cornice.
        fabric.solid(TIMBER,point,-width*.5-.30,top-.19,-depth*.5-.30,
                     width*.5+.30,top-.14,depth*.5+.30,0x6B5345)
    if family=='ballatoio' and levels>1:
        y=floor+story+.18
        landing=-depth*.50
        fabric.solid(STONE,point,-width*.39,y-.22,landing-1.24,width*.39,y,landing,brick)
        for u in (-width*.34,width*.34):
            x,_,z=point(u,0,landing-.86)
            bearing=getattr(datum,'footing',datum.ground)
            foot=min(floor-.22,bearing(x,z)-.31)
            fabric.solid(STONE,point,u-.21,foot,landing-1.07,u+.21,y-.21,landing-.62,brick)
        count=9 if low else 16
        pitch=(width*.7)/count
        for i in range(count):
            t=i/count;a=-width*.36+i*pitch
            x,_,z=point(a,0,landing-2.23)
            foot=min(floor-.28,bearing(x,z)-.35)
            fabric.solid(STONE,point,a,foot,landing-2.22,a+pitch+.009,floor+(y-floor)*(1-t),landing-1.20,
                         brick,.92+.06*(i%2))
        # The stair ascends one storey. An opening in the upper rail
        # joins its first tread to the landing.
        for i in range(6):
            x=-width*.35+1.03+i*(width*.7-1.03)/5
            fabric.solid(TIMBER,point,x-.022,y,landing-1.2,x+.022,y+.88,landing-1.14,0x514942)
        fabric.solid(TIMBER,point,-width*.35+1.03,y+.86,landing-1.21,width*.35,y+.93,landing-1.135,0x5B4D42)


def build_vallone_house(fabric,datum,spec,low,index,*,reserve=10.6):
    x,z,w,d,az,levels,family=spec
    local=frame(x,z,az)
    def fit(point,width,depth):
        sites=[point(u,0,v) for u in (-width*.55,width*.55) for v in (-depth*.56,depth*.55)]
        if not all(datum.clear(a,b,reserve) for a,_,b in sites):
            return
        return sorted(datum.ground(a,b) for a,_,b in sites)
    ground=fit(local,w,d)
    if not ground or ground[-1]-ground[0]>9:
        return False
    # A whole plot carries its local joinery, irrespective of how often
    # the same indexed plot appears in another district.
    sign=-1 if index%2 else 1
    index+=abs(round(x*3+z*7))
    floor=(ground[1]+ground[2])*.5+.26
    foot_x,_,foot_z=local(0,0,-d*.5-1.15)
    entrance=datum.ground(foot_x,foot_z)
    floor+=min(.74,max(-.78,entrance+.40-floor))
    habitable(fabric,datum,local,w,d,floor,levels,family,low,index)
    if family in ('doppia','casale'):
        ax,_,az2=local(sign*w*.66,floor,d*.19)
        wing=frame(ax,az2,az+.07*sign)
        w2,d2=w*.43,d*.69
        next_ground=fit(wing,w2,d2)
        if next_ground and next_ground[-1]-next_ground[0]<7.1:
            wing_floor=min(floor+.37,(next_ground[1]+next_ground[2])*.5+.23)
            habitable(fabric,datum,wing,w2,d2,wing_floor,1,'cantina',low,index+1,True)
    return True


def wine_balcony(fabric,point,width,depth,sill,low):
    """Cantilevered stone ledge with ironwork and two limestone corbels."""
    end=width*.32
    lip=-depth*.5-1.06
    fabric.solid(STONE,point,-end,sill-.15,lip,end,sill,-depth*.5+.015,0xC1B49E)
    for side in (-1,1):
        a=.78*side*end
        fabric.solid(STONE,point,a-.11,sill-.38,lip+.30,a+.11,sill-.15,lip+1.1,0xAEA08A)
        fabric.solid(TIMBER,point,side*end-.026,sill+.87,lip,side*end+.026,sill+.93,lip+1.08,0x3E4646)
    fabric.solid(TIMBER,point,-end,sill+.87,lip,end,sill+.93,lip+.06,0x3E4646)
    count=4 if low else 14
    for k in range(count+1):
        a=-end+2*end*k/count
        fabric.solid(TIMBER,point,a-.019,sill,lip+.01,a+.019,sill+.88,lip+.052,0x3E4646)


def build_belfry(fabric,datum,spec,low):
    """Open, four-sided bell chamber with a slate octagonal lantern."""
    x,z,yaw=spec
    point=frame(x,z,yaw)
    base=datum.ground(x,z)
    b=base+11.3
    fabric.solid(STONE,point,-2.56,base-3.1,-2.56,2.56,base+.85,2.56,0x9E9181)
    fabric.solid(LIME,point,-2.32,base+.81,-2.32,2.32,b,2.32,0xD9C2A2)
    for y in (base+5.3,b,b+4.45):
        fabric.solid(STONE,point,-2.61,y-.25,-2.61,2.61,y+.06,2.61,0xB8AA93)
    for i in range(4):
        q=frame(x,z,yaw+i*pi*.5)
        fabric.solid(LIME,q,-2.35,b,-2.35,-1.52,b+4.25,-1.51,0xD4C5B2)
        fabric.solid(LIME,q,-2.33,base+.7,-2.36,-2.0,b,-2.30,0xC3B7AB)
        n=8 if low else 16
        for k in range(n):
            a,c=k*pi/n,(k+1)*pi/n
            l,r=-1.53*cos(a),-1.53*cos(c)
            h,j=b+2.25+1.5*sin(a),b+2.25+1.5*sin(c)
            fabric.face(LIME,[q(l,h,-2.32),q(l,b+4.31,-2.32),q(r,b+4.31,-2.32),q(r,j,-2.32)],0xE1CAB7)
            fabric.face(STONE,[q(l,h,-1.59),q(l,h,-2.32),q(r,j,-2.32),q(r,j,-1.59)],0x988D83)
            fabric.face(STONE,[q(l,h,-2.35),q(l,h+.20,-2.35),q(r,j+.20,-2.35),q(r,j,-2.35)],0xB2A491)
        fabric.solid(TIMBER,q,-.23,base+7.5,-2.33,.23,base+9.45,-2.307,0x443D32)
    # The bell itself is a hollow flared bronze casting, suspended on the axle.
    fabric.solid(TIMBER,point,-1.66,b+2.26,-.10,1.66,b+2.58,.10,0x635750)
    for n,r0,y0,r1,y1,style,tone in ((12,1.10,1.01,.82,1.26,TIMBER,0x887453),
            (12,.82,1.26,.49,2.30,TIMBER,0x81704F),(8,2.51,4.48,2.22,5.52,LIME,0xD4C6AB),
            (8,2.53,5.47,.13,10.68,STONE,0x747373)):
        def ring(k,r,y):
            a=pi*.125+k*2*pi/n
            return point(r*cos(a),b+y,r*sin(a))
        for k in range(n):
            fabric.face(style,[ring(k,r0,y0),ring(k,r1,y1),ring(k+1,r1,y1),ring(k+1,r0,y0)],tone)
    fabric.solid(TIMBER,point,-.06,b+10.56,-.06,.06,b+11.62,.06,0x594831)
