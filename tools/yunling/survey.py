"""Yunling DEM and engineering cut. Python 3, NumPy, SciPy, Pillow and Node.
The source mosaic stays outside the game. Only the edited terrain reaches Blender.
"""
from pathlib import Path
from hashlib import sha256
import argparse
import json
import subprocess
from urllib.request import urlopen

from PIL import Image
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
from scipy.spatial import cKDTree, Delaunay
from scipy.interpolate import RBFInterpolator, PchipInterpolator

HERE = Path(__file__).resolve().parent
TILES = json.loads((HERE / 'tiles.json').read_text())
CHANNEL = np.array([
    [-1510,-849],[-1137,-877],[-986,-784],[-840,-756],[-670,-690],[-575,-673],
    [-415,-649],[-330,-688],[-265,-770],[-200,-844],[-120,-838],[-35,-825],
    [50,-747],[130,-661],[224,-679],[305,-722],[392,-717],[462,-669],
    [590,-548],[670,-528],[870,-607],[1100,-588],[1340,-785],[1720,-920]
])
river_x = PchipInterpolator(*CHANNEL.T)
river_y = lambda z: 17.1 + .0092 * (z+660) + .00045 * np.maximum(0,z-752)**2 + .00026 * np.maximum(0,-z-864)**2
river_width = lambda z: 29 + 5*np.cos(z*.02) + 3*np.cos(z*.037)
flow = lambda z: river_x(z) + 4.1*np.sin(z*.043) + 2.5*np.sin(z*.097)

def read_tiles(folder, fetch):
    grid = {}
    for x,y,url,digest in TILES:
        f=folder/f'{x}-{y}.png'
        if not f.exists() and fetch:
            data=urlopen(url, timeout=60).read()
            if sha256(data).hexdigest()!=digest: raise ValueError(url)
            f.write_bytes(data)
        if sha256(f.read_bytes()).hexdigest()!=digest: raise ValueError(f)
        rgb=np.array(Image.open(f), float)
        grid[x,y]=256*rgb[:,:,0]+rgb[:,:,1]+rgb[:,:,2]/256-32768
    return np.block([[grid[x,y] for x in range(3170,3175)] for y in range(1708,1713)])

def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)

def mix(a,b,t):
    return a+(b-a)*t

def noise(x,z,scale,seed):
    rng=np.random.default_rng(seed)
    return map_coordinates(rng.standard_normal((384,384)),[x/scale,z/scale],mode='grid-wrap',order=3)

def survey(h,x,z):
    # One contiguous drainage basin. Rotate the Lancang transverse valley
    # into the drive north from the river and compress ~34m to 4.34m.
    u=654-z/4.34
    v=639+x/4.36
    return map_coordinates(h,[v,u],order=1,mode='nearest')

def seed_sites(roads,low):
    rng=np.random.default_rng(27468)
    axis=np.concatenate(roads)
    tree=cKDTree(axis[:,:2])
    points=[]
    def patch(scale,limit,dmin,dmax,inner=0):
        for z0 in np.arange(-limit,limit,scale*64):
            ticks=np.arange(-limit,limit,scale)
            x,z=np.meshgrid(ticks,z0+scale*np.arange(64))
            r=np.hypot(x,z)
            p=np.stack([x,z],-1)[(r>=inner)&(r<limit)]
            p=p+rng.uniform(-.31,.31,p.shape)*scale
            d=tree.query(p,distance_upper_bound=dmax+1)[0]
            points.append(p[(d>=dmin)&(d<dmax)])
    # The main and the open roads keep identical batter supports on both tiers.
    for line in roads:
        q=line[::4]
        tangent=np.gradient(q[:,:2],axis=0)
        across=tangent[:,::-1]*[1,-1]/np.linalg.norm(tangent,axis=1)[:,None]
        points.append(q[:,:2])
        for side in [-1,1]:
            for offset in [0,2.35,4.1,7.7]:
                points.append(q[:,:2]+across*side*(q[:,3:4]+offset))
    # Extra samples along the north return, the exposed east ridge and
    # the steep side of the south exit. Keep the meadow open and low-poly.
    for left,right,bottom,top in [(462,977,-640,307),(-330,290,633,991),
                                  (55,470,-868,-398),(-613,-276,-986,-756)]:
        step=3.8 if low else 2.08
        x,z=np.meshgrid(np.arange(left,right,step),np.arange(bottom,top,step))
        p=np.stack([x.ravel(),z.ravel()],-1)
        p+=rng.uniform(-.34,.34,p.shape)*step
        d=tree.query(p,distance_upper_bound=79)[0]
        points.append(p[(d>13)&(d<77)])
    patch(4.75 if low else 3.25,1080,11,39)
    patch(8 if low else 5.2,1190,39,118)
    patch(13 if low else 8.9,1470,118,10000)
    patch(19.8 if low else 11.7,2630,118,10000,1470)
    patch(29 if low else 18.6,2770,118,10000,2630)
    # Catch the bank lip and the split shingle bars on both sides of the river.
    z=np.arange(-1300,1420,5 if low else 3.2)
    for width in [-1.8,-1.21,-1,-.80,-.5,-.19,.15,.54,.77,1,1.24,1.78]:
        points.append(np.stack([flow(z)+width*river_width(z),z],-1))
    q=np.concatenate(points)
    q=np.unique(np.round(q*8).astype('i4'),axis=0)/8
    # Morton order constrains index deltas within a tile.
    def dilate(t):
        t=(t|(t<<8))&0xff00ff
        t=(t|(t<<4))&0x0f0f0f0f
        t=(t|(t<<2))&0x33333333
        return (t|(t<<1))&0x55555555
    a,b=dilate(np.rint(q*8+32768).astype(np.uint32)).T
    q=q[np.argsort(a+2*b)]
    return q

def landform(q,h,roads):
    x,z=q.T
    dist=np.full(len(x),np.inf)
    grade=np.zeros(len(x))
    apron=np.full(len(x),np.inf)
    for line in roads:
        # At a splay protect BOTH running surfaces, including the widened
        # turning head. A cut measured only from the nearest centre is wrong.
        d,i=cKDTree(line[:,:2]).query(q,distance_upper_bound=310)
        use=d<310
        j=i[use]
        margin=d[use]-line[j,3]
        use_ix=np.flatnonzero(use)
        apron[use_ix]=np.minimum(apron[use_ix],line[j,2]-.44+.72*np.maximum(0,margin-4.45))
        same=np.abs(margin-dist[use])<6
        chosen=margin<dist[use]
        k=use_ix[chosen]
        lip=grade[use_ix[same]].copy()
        grade[k]=line[j[chosen],2]
        dist[k]=margin[chosen]
        if same.any():
            k=use_ix[same]
            grade[k]=np.minimum(lip,line[j[same],2])
    dist=np.minimum(dist,309)
    # The pass sits above a lower hanging lake. Ridges follow the surrounding
    # watershed; spurs between the switchbacks leave a view through each col.
    controls=np.array([
      [-980,-840,134],[-923,-285,96],[-978,29,164],[-809,460,108],[-753,855,221],
      [-561,-966,134],[-451,-642,39],[-414,-408,38],[-371,-224,54],[-426,153,47],
      [-359,380,142],[-365,697,75],[-427,944,137],[-275,978,169],[-119,992,245],
      [-122,423,158],[-40,707,103],[122,798,154],[368,807,234],[715,866,247],
      [238,475,180],[427,476,168],[514,539,161],[624,681,162],[682,343,287],
      [899,550,350],[920,45,462],[793,139,346],[736,-90,269],[548,-35,150],
      [385,100,112],[254,260,172],[206,353,192],[709,-321,224],[928,-300,304],
      [945,-499,237],[579,-518,130],[874,-676,223],[517,-809,252],[333,-841,211],
      [294,-531,149],[202,-410,112],[315,-230,98],[97,-348,89],[78,-469,142],
      [79,-956,161],[-219,-829,94],[-110,-568,58],[-245,-504,67],[-281,-391,81],
      [-323,48,80],[-98,177,74],[34,70,52],[100,-102,42],[190,-183,46]
    ])
    # The coordinates are deliberately sparse: solve the natural floor first,
    # then carve shoulders. Fitting the entire road mesh produces a ribbon wall.
    controls=np.vstack([controls]+[line[::177,:3] for line in roads])
    inner=RBFInterpolator(controls[:,:2],controls[:,2],kernel='linear',smoothing=4.0)
    base=np.zeros_like(x)
    ix=np.where(np.hypot(x,z)<1490)[0]
    for k in np.array_split(ix,32):
        base[k]=inner(q[k])
    n42=noise(x,z,42,76)
    n16=noise(x,z,16,77)
    n7=noise(x,z,7,91)
    coarse=noise(x,z,116,4)
    # Warp a high-pass copy of real catchments into the exposed inner wall.
    rough=survey(h-gaussian_filter(h,11),x*1.18-560,z*1.23+166)
    weight=smooth(31,156,base)*(.69+.31*smooth(-1.1,1.5,coarse))
    open_field=(1-smooth(34,85,base))*(1-smooth(-421,-184,x))
    terrain=base+(rough*.081+coarse*9+n42*6+n16*2.4+n7*1.3)*weight
    terrain+=(1-weight)*(2.36*coarse+1.18*n42+.46*n16+.13*n7)
    # Incised rock fins / slate bedding. Vary dip with the fold. A common
    # drainage field breaks both the axis and amplitude of the exposed edge.
    strike=x*.67+z*.56+coarse*21+n42*4
    wall=smooth(119,241,base)*smooth(.5,6,dist)
    joint=(np.abs(noise(strike,z*.64,13,62))-.6)*3.8
    terrain+=wall*(joint+np.clip(rough*.027,-4,6)+n7*.82)
    relief=survey(h,x,z)
    datum=20+np.maximum(0,relief-1940)*.171
    datum+=(n16*2.3+n7*1.6+np.abs(n42)*4.8)*smooth(75,270,datum)
    radius=np.hypot(x,z)
    terrain=mix(terrain,datum,smooth(918,1481,radius))
    lake=np.hypot((x-116+18*n42+5*n16)/277,(z+61+21*coarse+18*n42)/199)
    terrain=mix(terrain,37+10*lake**2+n16*.54,smooth(1.52,.8,lake))
    # West-flowing ice water runs between a steep outer gorge and a braided
    # inside terrace. The mesh meets at the actual waterline, including bars.
    cross=(x-flow(z))/river_width(z)
    flood=river_y(z)
    bar=np.exp(-((cross-.23-.16*coarse)**2*29))*smooth(-.5,1.42,noise(x,z,89,6))
    waterbed=flood-1.6+1.73*np.abs(cross)**2.25+3.1*bar+.41*n16+.21*n7
    # Feather the tributary into the headwall. A fixed-width fill along
    # the upper stream would stamp a near-vertical slot in the real DEM.
    shelf=np.maximum(0,np.abs(x-flow(z))-river_width(z)-4)
    grade_out=.46+.13*coarse+.074*n42+.023*n16
    bank=flood+1.8+shelf*grade_out.clip(.26,.85)+.00061*shelf**2
    bank+=smooth(15,145,shelf)*(.058*rough+2*n16+1.3*n7)
    terrain=mix(terrain,np.minimum(terrain,bank),smooth(1650,1240,np.abs(z))*smooth(-275,-570,x))
    shore=smooth(2.6,1.03,np.abs(cross))*smooth(1540,1240,np.abs(z))
    terrace=np.minimum(terrain,waterbed+.4)
    terrain=mix(terrain,mix(terrace,waterbed,smooth(1.9,1.23,np.abs(cross))),shore)
    # The outer heights include the irregular branching drainage of the
    # measured massif. Carry the finer foothill folds into the meadow side.
    fold=smooth(14,121,dist)*smooth(1.7,3.9,np.abs(cross))*(1-smooth(840,1240,radius))
    terrain+=fold*(.042*rough+3.86*n42+1.70*n16+.54*n7)*(.28+.72*weight)*smooth(1.2,1.6,lake)
    # Open air beyond the road entrenchment. Where two roads flank the same
    # saddle, cap the correction rather than extruding a continuous road wall.
    blend=smooth(2.45,26+15*open_field+8*coarse.clip(-1,1),dist)
    cap=(.63+.61*weight+.27*wall)*np.maximum(dist-2.4,0)
    correction=np.clip(terrain-grade+.44,-cap,cap)
    y=mix(grade-.44,grade-.44+correction,blend)
    y=mix(y,terrain,smooth(56,157,dist))
    y+=.16*smooth(2.7,8,dist)*(1-smooth(9,25,dist))*n7
    # Restore erosion to the engineering cut only after the safety envelope.
    # Otherwise the grade limiter erases the ravines on the steepest toes.
    exposed=smooth(.19,.94,np.divide(np.maximum(0,y-grade),np.maximum(3.0,dist)))
    exposed*=smooth(4.7,16,dist)*(1-smooth(85,141,dist))
    fault=noise(x+.18*z,z-.114*y,10.2,17)
    ribs=np.sin(.39*y+.15*x-.06*z+.36*n7)
    runnel=np.exp(-2.9*fault*fault)*(3.4+1.6*n42.clip(-1,1))
    y+=exposed*(2.28*n16+1.11*n7+1.32*ribs+.51*noise(x,z,3.15,95)-runnel)
    # Turning apron end, beyond the edge of its cap beam.
    y=mix(y,157.53+np.minimum(0,x-610)*.023,smooth(20,13.5,np.hypot(x-610,z-703)))
    y=mix(y,np.minimum(y,apron),smooth(5,2.5,dist))
    # Habitat indices are not final colour. The runtime rock fraction is also
    # evaluated from the actual topological slope, then mixed with the scans.
    aridity=np.clip(.49+.173*coarse+.145*n42+.071*n16+.061*n7,0,1)
    stone=np.maximum(smooth(5.3,1.9,dist),smooth(2.1,1.25,np.abs(cross))*smooth(1500,1220,np.abs(z)))
    ice=smooth(364,593,y+24*coarse-rough*.1+15*n16)
    shade=np.clip(.70+.36*(relief-survey(gaussian_filter(h,6),x,z))/253+.14*n16,.19,1)
    return y,np.stack([aridity,stone,ice,shade],-1)

def build(folder,h,roads,low):
    q=seed_sites(roads,low)
    y,hab=landform(q,h,roads)
    xyz=np.column_stack([q[:,0],-q[:,1],y])
    assert np.isfinite(xyz).all() and y.min()>-100 and y.max()<900, (y.min(),y.max())
    # SciPy's CCW order in X,-Z is outward in Blender Z-up.
    faces=Delaunay(xyz[:,:2]).simplices
    mask=np.abs(np.diff(xyz[faces,:2],axis=1)).max(axis=(1,2))<80
    faces=faces[mask]
    depth=-q[faces,1].mean(axis=1)
    ix=np.argsort(np.floor(depth/288)*32+np.floor(q[faces,0].mean(axis=1)/288),kind='stable')
    name='basin-low' if low else 'basin'
    np.savez(folder/f'{name}.npz',xyz=xyz.astype('f4'),hab=hab.astype('f4'),faces=faces[ix].astype('i4'))
    print(name, len(xyz),len(faces),y.min(),y.max(),flush=True)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('work',type=Path)
    parser.add_argument('--fetch',action='store_true')
    args=parser.parse_args()
    args.work.mkdir(parents=True,exist_ok=True)
    h=read_tiles(args.work,args.fetch)
    roads=[np.array(q) for q in json.loads(subprocess.check_output(['node',HERE/'roads.mjs']))]
    for low in [True,False]:
        build(args.work,h,roads,low)
    z=np.arange(-1440,1471,3)
    p=np.column_stack((flow(z),z,river_width(z),river_y(z)))
    (args.work/'river.json').write_text(json.dumps(np.round(p,3).tolist()))

if __name__=='__main__':
    main()
