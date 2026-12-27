// Upland stands form a middle layer between roadside trunks and the divide.
// Each full-quality crown grows in depth around a bole. The low tier uses
// the smaller stand atlas baked from the roadside models.
import {canLoadCoastal,coastalTexture} from './coastal-scans.mjs';
import {alderFirLaterals,alderForestNeedles} from './alder-conifers.mjs';
import {shapeAlderCrown} from './woodland-v98/alder-needle-light.mjs';
import {standTransitions} from '../../src/world/stand-transition.mjs';
import {alderDrainageAt} from './alder-relief.mjs';
const mix=(a,b,t)=>a+(b-a)*t;
const TAU=Math.PI*2;
const smoothly=t=>t*t*(3-2*t);
const restrict=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>smoothly(restrict((x-a)/(b-a),0,1));
export const alderCreek=x=>12+.22*x+36*Math.sin(.0091*x);
export const alderWater=x=>13+3*Math.sin(.005*x);

function hash(x,z){
 let k=Math.imul(x,374761393)+Math.imul(z,668265263);
 k=Math.imul(k^(k>>>13),1274126177);
 return ((k^(k>>>16))>>>0)/4294967295;
}

function noise(x,z){
 const i=Math.floor(x),j=Math.floor(z),u=smoothly(x-i),v=smoothly(z-j);
 return mix(mix(hash(i,j),hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v);
}

// Offsets are in metres from the existing road. The long axes follow
// different parts of the valley, with cutover and retention boundaries.
const compartments=[
 [144,-227,166,157,2],[318,205,143,137,0],[488,-186,143,170,2],
 [624,161,141,117,1],[832,-251,186,158,0],[957,217,149,159,2],
 [1164,-184,199,122,0],[1310,237,152,154,1],[1474,-163,142,131,2],
 [1649,196,142,132,0],[1758,-287,165,146,2],
 [1836,-113,91,71,1],[1878,120,116,79,2],[1972,203,146,118,0],
 [2010,-235,79,76,1],[2040,-322,132,117,2],[1979,-458,185,123,0],
 [1919,-445,176,135,0],[1248,-515,212,138,2]
];
const forestGaps=[
 [81,-81,65,51],[630,154,60,52],[1020,170,53,84],
 [1538,200,57,61],[1938,132,45,41]
];
// Longer-lived stands follow the valley's outer slopes, beyond the
// compartments that got cut. These are world-space blocks since the
// ridgelines, stream and draw stay put if the paved alignment changes.
const retention=[
 [-279,509,146,200,-.49],[-113,678,211,144,-.07],[131,717,234,153,.24],
 [321,512,205,176,-.43],[511,284,213,150,.33],[646,24,195,215,.39],
 [498,-408,211,241,.36],[-483,-405,215,157,-.28],[-593,71,190,307,.17],
 [79,651,117,80,.68],[263,646,135,99,-.35],[387,434,136,92,.74],
 [484,157,206,121,.61],[611,268,182,120,.37],[583,436,137,98,-.31],
 [597,-172,142,122,-.47],[842,-345,195,121,.60]
];
const divideRetention=[
 [-641,617,195,146,.34],[-564,796,204,148,.23],[724,390,170,127,-.48],
 [874,-185,148,199,-.42],[787,-651,167,153,.41],
 [304,758,213,142,.35],[520,847,174,144,-.38],[841,696,178,123,.54],
 [942,-651,170,117,-.43],[403,-877,192,150,.26],[143,-892,160,133,-.35],
 [682,26,204,146,.59],[818,273,196,139,.28],[918,454,207,152,-.55],
 [907,-110,201,143,-.19],[1103,-376,207,146,.49],[1200,-701,204,153,.38]
];
// The North Fork cutover is intentionally broad enough to read as one
// open tract. Stands above it break the skyline, not the whole clearing.
const openCut=[74,495,180,79,.30];
const slopeBlock=([x,z,along,wide,yaw])=>({x,z,along,wide,s:Math.cos(yaw),c:-Math.sin(yaw)});

function forestCompartmentField(track){
 const place=([station,offset,along,wide,kind])=>{
  const p=track.sample(station*track.length/2088.5565),c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  return {x:p.x+c*offset,z:p.z-s*offset,c,s,along,wide,kind};
 };
 const groups=compartments.map(place),gaps=forestGaps.map(place);
 const slopes=(track.layout==='grand'?[...retention,...divideRetention]:retention).map(slopeBlock);
 const cut=slopeBlock(openCut);
 return (x,z)=>{
  const xx=x+25*(noise(x*.010+8,z*.012-17)-.5),zz=z+31*(noise(x*.009-11,z*.010+23)-.5);
  const radius=({x,z,c,s,along,wide})=>((xx-x)*s+(zz-z)*c)**2/(along*along)+
   ((xx-x)*c-(zz-z)*s)**2/(wide*wide);
  let edge=Infinity,kind=0;
  for(const stand of groups){
   const q=radius(stand);
   if(q<edge){edge=q;kind=stand.kind;}
  }
  let gap=(1-smooth(.51,1.31,radius(cut)))*.99;
  for(const opening of gaps)gap=Math.max(gap,1-smooth(.50,1.35,radius(opening)));
  let stand=Infinity;
  for(const slope of slopes)stand=Math.min(stand,radius(slope));
  return {cover:(1-smooth(.52,1.22,edge))*(1-gap*.96),
   retained:(1-smooth(.52,1.38,stand))*(1-gap),kind,gap};
 };
}

// The immediate road grid falls back to a constant outside its covered
// area. Use 36 m polyline segments for distances on the outer hills.
function ridgeRoadDistance(track){
 const count=Math.ceil(track.length/36);
 const points=Array.from({length:count+1},(_,i)=>track.sample(track.length*i/count));
 const segments=points.slice(0,-1).map(({x,z},i)=>{
  const dx=points[i+1].x-x,dz=points[i+1].z-z;
  return {x,z,dx,dz,inverse:1/(dx*dx+dz*dz)};
 });
 return (x,z,local)=>{
  if(local<100)return local;
  let closest=Infinity;
  for(const a of segments){
   const u=x-a.x,v=z-a.z,t=restrict((u*a.dx+v*a.dz)*a.inverse,0,1);
   closest=Math.min(closest,(u-a.dx*t)**2+(v-a.dz*t)**2);
  }
  return Math.sqrt(closest);
 };
}

export function alderRidgeGrove(track,ground,datum,occupied,low=false){
 const centers=Array.from({length:20},(_,i)=>track.sample(i*track.length/20));
 const anchors=centers.reduce((a,{x,z})=>[
  Math.min(a[0],x),Math.min(a[1],z),Math.max(a[2],x),Math.max(a[3],z)
 ],[Infinity,Infinity,-Infinity,-Infinity]);
 const rows=[];
 const step=10.6,grand=track.layout==='grand',margin=grand?840:730;
 const field=forestCompartmentField(track);
 const distance=ridgeRoadDistance(track);
 const drainage={},limit=grand?823:725;
 for(let j=Math.floor((anchors[1]-margin)/step);j<(anchors[3]+margin)/step;j++){
  for(let i=Math.floor((anchors[0]-margin)/step);i<(anchors[2]+margin)/step;i++){
   const x=step*(i+hash(i-18,j+64)*.95);
   const z=step*(j+hash(i+15,j-35)*.95);
   const local=datum?.near?.(x,z)?.d??Math.abs(track.project(x,z).lateral);
   const lane=distance(x,z,local);
   if(lane<=108||lane>=limit)continue;
   const stand=field(x,z);
   const retentionEdge=stand.retained*smooth(161,213,lane);
   const outer=lane>325&&stand.cover<.12;
   if(!low&&stand.cover<.12&&retentionEdge<.09&&!outer)continue;
   const y=ground(x,z);
   const y0=ground(x-4,z),y1=ground(x+4,z),y2=ground(x,z-4),y3=ground(x,z+4);
   const grade=Math.hypot(y1-y0,y3-y2)*.125;
   if(y<alderWater(x)+1.8||y>(outer||retentionEdge>.10?252:189)||grade>1.21)continue;
   const draw=(y0+y1+y2+y3)*.25-y;
   alderDrainageAt(x,z,drainage);
   const shelter=Math.max(smooth(-1.1,1.3,draw),drainage.moist*.82);
   const lowGully=smooth(19,84,Math.abs(z-alderCreek(x)));
   const retained=smooth(.23,.70,.74*noise(x*.0074+91,z*.0074-36)+.26*noise(x*.021-9,z*.021+24));
   const clearing=smooth(.34,.52,smooth(.33,.69,noise(x*.031-99,z*.031+12))*.55+retained*.45);
   const scree=1-smooth(.68,1.21,grade);
   // In established stands, adjacent crowns cross in projection and short
   // shade-tolerant trees form a stepped lower layer along the opening.
   // Upper swales carry isolated fingers of timber between logged slopes.
   // Let these patches thin toward exposed ridge crests and the far divide.
   const upland=smooth(.51,.67,noise(x*.0082+15,z*.0094-31)*.78+noise(x*.020,z*.019)*.22);
   const exposure=(.42+.58*shelter)*(1-smooth(169,240,y))*(1-smooth(491,limit,lane));
   const sweep=(.14+.86*retained)*(.29+.71*clearing)*(.70+.30*shelter)*smooth(108,227,lane);
   const managed=low?sweep*(1-.82*stand.gap):outer?upland*exposure*.65*smooth(325,437,lane):
    stand.cover*(.53+.47*retained)*smooth(107,143,lane);
   // Uneven crowns emerge in groves of similar ages, with ingress
   // fingers in draws and recurring canopy gaps from storm damage.
   const cohort=noise(x*.015+8,z*.013-9);
   const windfall=smooth(.28,.57,.61*cohort+.39*noise(x*.041+22,z*.034+12));
   const grove=retentionEdge*(.58+.42*retained)*(.47+.53*windfall)*(1-smooth(215,252,y))*(low?.90:.54);
   const wetFinger=(.13+.87*windfall)*drainage.moist*(1-.72*stand.gap)*smooth(136,191,lane)*(1-smooth(490,limit,lane));
   const thinning=(1-.68*drainage.bank)*(1-.26*drainage.toe);
   const old=grove>managed||wetFinger>.35,cover=Math.max(managed,grove,wetFinger)*scree*thinning;
   if(hash(i+86,j+37)>cover||!occupied.add(x,z,old||stand.cover>.60?6.6:8.8))continue;
   const age=hash(i+9,j-32);
   // Protected hemlock and cedar below the ridge, wind-pruned fir toward
   // the exposed shoulders, with younger trees along the edges of clearings.
   const moist=shelter*.48+lowGully*.12+.40*noise(x*.009-31,z*.009+72);
   const kind=old?(age<.13?1:moist>.51?2:0):
    stand.kind===1||age<.17?1:moist>.55||stand.kind===2?2:0;
   const height=old?Math.max(9.5,mix(kind===1?8.4:19,kind===1?19:38,Math.pow(age,.60))*(.72+.27*cohort+.16*moist)):
    !outer?(kind===1?mix(12.8,18.2,age):mix(17.6,32.6,Math.pow(age,.57)))
    *mix(.80,1,stand.cover)*mix(.92,1.05,moist):mix(10.4,27.5,Math.pow(age,.59))*mix(.88,1.07,moist);
   const width=height*(old?mix(.60,1.02,hash(i+71,j+2)):mix(.82,1.13,hash(i+71,j+2)))*(kind===2?1.11:1);
   const foot=Math.min(y,ground(x-.48,z),ground(x+.48,z),ground(x,z-.48),ground(x,z+.48));
   rows.push({x,z,y:foot-.09,height,width,kind,yaw:TAU*hash(i-54,j+65),
    ink:hash(i-30,j-13),radius:Math.hypot(height*.56,width*.68),distance:lane,
    stand:old?kind===2?2:undefined:outer?undefined:stand.kind,old,broken:age>.69&&shelter<.54});
  }
 }
 return rows;
}

function crownShape(T,kind,low){
 const positions=[],normals=[],uv=[],indices=[];
 for(let i=0;i<4;i+=low?2:1){
  const a=i*Math.PI/4,x=Math.cos(a),z=-Math.sin(a);
  const start=positions.length/3;
  const lean=[.037,.014,.085][kind];
  for(const [y,v] of [[-.05,0],[.48,.47],[1.13,1]])for(const side of [-1,1]){
   const bend=lean*v*v,fold=(v>.15&&v<.92)?.045:0;
   positions.push(x*side*.48+bend-z*fold,y,z*side*.48+fold*x);
   normals.push(-z,.04,x);
   uv.push((i+.5+side*.499)/4,(2-kind+v)/3);
  }
  for(let row=0;row<2;row++){
   const k=start+row*2;
   indices.push(k,k+1,k+2,k+2,k+1,k+3);
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setIndex(indices);
 return geometry;
}

export function alderRidgeCrown(T,kind,far=false,divide=false,form=0){
 const positions=[],normals=[],uv=[],colors=[],indices=[];
 const total=divide?9:far?12:14,branches=divide?4:far?5:6;
 const storm=form===1,broken=storm&&kind!==1;
 const start=[.24,.084,.19][kind]+(storm&&kind===0?.105:0);
 const spread=[.52,.448,.49][kind]*(divide?.79:far?.91:1);
 const phase=kind*2.41+form*1.36,lean=kind===2?.058:storm?.076:.026;
 const bent=y=>[lean*(y*y+.17*Math.sin(y*5.8)),.63*lean*Math.sin(y*6.1)];
 const crownTop=broken?.84:.973;
 function vertex(x,y,z,nx,ny,nz,u,v,r,g,b){
  // Heavy laterals bow outward, then turn back before the duff.
  // Cap only the peripheral shoots so no branch dives under the soil
  // and far-tier needle fans cannot exceed the parent crown envelope.
  if(v!==-1){
   if(y<.20)y=.20+.153*Math.tanh((y-.20)/.153);
   const radius=Math.hypot(x,z),rim=kind===1?.33:.39;
   if(radius>rim){
    const weight=(rim+.15*Math.tanh((radius-rim)/.15))/radius;
    x*=weight;z*=weight;
   }
  }
  positions.push(x,y,z);normals.push(nx,ny,nz);uv.push(u,v);colors.push(r,g,b);
 }
 const trunkSides=divide?3:5,trunkRings=divide?[[-.035,.026],[.42,.011],[.96,.0018]]:
  [[-.035,.026],[.13,.016],[.41,.011],[.70,.006],[.96,.0018]];
 for(let i=0;i<trunkRings.length;i++){
  const [y,r]=trunkRings[i];
  for(let j=0;j<trunkSides;j++){
   const a=phase+j*TAU/trunkSides,x=Math.cos(a),z=Math.sin(a);
   const [bendX,bendZ]=bent(y);
   vertex(x*r+bendX,y,z*r+bendZ,x,0,z,0,-1,.115,.077,.052);
   if(i){
    const at=i*trunkSides+j,next=i*trunkSides+(j+1)%trunkSides;
    indices.push(at-trunkSides,at,next,next,at-trunkSides,next-trunkSides);
   }
  }
 }
 for(let level=0;level<total;level++){
  // The internodes shorten towards the terminal bud. On the skyline,
  // pressure from the adjacent whorl closes gaps around the leader.
  const f=1-(1-level/(total-1))**1.23,shift=(hash(level+22,kind+3+form*98)-.5)*.054*(1-f);
  const shelter=hash(level+15,kind+23+form*13);
  const y=mix(start,crownTop,f)+shift,a0=phase+level*2.399963+.89*shelter;
  const skirt=[.87+.23*Math.sin(f*5.3),.89+.15*Math.sin(f*4.5),1.12-.26*f][kind];
  const width=spread*skirt*(1-f*.90)**[.64,.82,.76][kind]*(.87+.31*shelter);
  const n=branches-(f>.68?1:0),notch=.32+.37*Math.sin(8.1*f+kind);
  for(let j=0;j<n;j++){
   const a=a0+(j+.46*hash(j+27,level+kind*13))*TAU/n;
   const x=Math.cos(a),z=Math.sin(a),angleShade=.75+.25*hash(j+41,level+kind*9);
   const windFace=(.5+.5*Math.cos(a-phase-3.0))**3;
   const killed=!divide&&((broken&&windFace>.48&&f>.24&&f<.74)||
     (kind===0&&f<.41&&hash(j+20,level*5+form)>.92));
   const length=width*(.70+.54*hash(j+5,level+kind*19))*(1-windFace*(storm?.46:.28)*notch);
   const wide=length*(far?.62:.52)*(kind===1?.89:1);
   const crownY=y+(hash(j-11,level*5+kind)-.5)*.082*(.52+.48*(1-f));
   // Mature stands carry pendant side branches below the upturned
   // leaders. Do not repeat a stack of identical horizontal shelves.
   const pitch=hash(j+20,11*level+kind);
   const rise=length*((kind===2?-.36:kind===1?-.18:-.20)+.46*f+.49*(pitch-.45));
   const [rootX,rootZ]=bent(crownY);
   if(killed){
    const n=positions.length/3,len=length*(.31+.17*angleShade),r=.008*(1.02-.66*f),peak=.011*(1-f);
    vertex(rootX-z*r,crownY,rootZ+x*r,-z,.1,x,0,-1,.13,.084,.057);
    vertex(rootX+z*r,crownY,rootZ-x*r,z,.1,-x,0,-1,.16,.099,.063);
    vertex(rootX,crownY+r,rootZ,0,1,0,0,-1,.20,.113,.075);
    vertex(rootX+x*len,crownY-peak,rootZ+z*len,x,.3,z,0,-1,.43,.31,.20);
    indices.push(n,n+1,n+3,n+1,n+2,n+3,n+2,n,n+3);
    continue;
   }
   const tile=(level+j+kind)%2,first=positions.length/3;
   const rows=far?[[.01,divide?.81:.69,0],[1.06,divide?1.12:.97,1]]:
    [[.00,.54,0],[.54,1.15,.51],[1.06,.81,1]];
   const volumetric=divide&&j%2===0;
   for(const [dist,span,v] of rows){
    for(const edge of [-1,0,1]){
     const s=length*dist,k=wide*(span*edge+.48*dist*dist*(shelter-.5));
     const fold=length*edge*(.49*hash(j+3,level+83)-.19);
     // Each whorl contains offset pendant flanks rather than a flat row
     // of triangles viewed against the opposite side of the valley.
     const drape=length*(-.31*Math.abs(edge)*(.48+.52*dist)+.23*edge*Math.sin(level*1.17+j*4.1))
      -.086*f*f*Math.abs(edge)*(.68+.65*angleShade);
     const cx=rootX,crest=dist*rise+(edge===0?.061*length:fold)+drape-.10*length*Math.sin(dist*2.99);
     const lift=(.54+.33*f+.14*v)*angleShade*(edge?.88:1.04);
     vertex(cx+x*s-z*k,crownY+crest,rootZ+z*s+x*k,x*.61-z*edge*.16,.78,z*.61+x*edge*.16,
      (tile+.035+.93*(edge+1)*.5)*.50,.085+v*.88,lift*.91,lift,lift*.90);
    }
   }
   // The coarse crown still has four curved triangles at each whorl,
   // with axes spanning the tree's volume rather than a vertical cross.
   for(let row=1;row<rows.length;row++){
    const o=first+row*3;
    indices.push(o-3,o,o+1,o-3,o+1,o-2,o-2,o+1,o+2,o-2,o+2,o-1);
   }
   if(volumetric){
    // A few tapered needle volumes survive farther than the photographed
    // tips. They retain the broken crown in silhouette when alpha mipmaps
    // average away individual twiglets on the outer watershed.
    const q=positions.length/3;
    const spread=length*(.14+.06*angleShade),base=crownY+rise*.42;
    const tint=(.52+.25*f)*angleShade;
    for(const [d,v,y] of [[0,0,crownY],[.27,-.69,base-.049*length],[.63,.24,base+.27*rise],
           [.29,.31,base+.117*length]]){
     vertex(rootX+x*length*d-z*v*spread,y,rootZ+z*length*d+x*v*spread,
       x*.54,y>base?.92:.44,z*.54,0,-1.35,tint*.124,tint*.181,tint*.084);
    }
    indices.push(q,q+1,q+3,q+1,q+2,q+3,q+2,q,q+3);
   }
  if(f<.96&&(divide?level%3===0&&j===0:!far||(j+level)%2===0)){
    // Inner needle clusters have thickness in the direction of the shoot.
    // Their mottled sides occlude each other and leave gaps between whorls.
    const size=(.60+.35*hash(j+53,level+4))*length,foot=positions.length/3;
    const lateral=wide*(.53+.37*hash(j-22,level+1));
    const deep=length*(.13+.24*hash(j,level+6))+.058*f*f;
    const tint=(.62+.32*f)*angleShade;
    const cx=rootX;
    const parts=[[-.08,0,-.17],[.37,-.83,-.04],[.37,.83,-.02],[.46,0,.81],
     [.56,0,-.62],[1,0,.05]];
    for(const [u,v,h] of parts){
     const forward=u*size,end=v*lateral;
     const up=h>0?.90:.36;
     vertex(cx+x*forward-z*end,crownY+deep*h+rise*u,rootZ+z*forward+x*end,
      x*.61-z*v*.24,up,z*.61+x*v*.24,(tile+.12+u*.76)*.50,-.16-Math.max(0,v+.85)*.36,
      tint*.87,tint,tint*.88);
    }
    for(const i of [0,1,3,0,3,2,3,1,5,3,5,2,1,4,5,4,2,5])indices.push(foot+i);
    if(!far)for(const i of [0,4,1,0,2,4])indices.push(foot+i);
   }
  }
 }
 if(broken&&!divide){
  // A tapered, off-centre spike and two splinters mark the leader's break.
  const [x,z]=bent(.895),n=positions.length/3;
  vertex(x-.005,.883,z-.010,-.7,.2,-.4,0,-1,.20,.125,.069);
  vertex(x+.008,.870,z+.008,.6,.3,.5,0,-1,.26,.16,.086);
  vertex(x+.022,.996,z-.008,.28,.91,-.27,0,-1,.49,.37,.24);
  vertex(x-.021,.949,z+.012,-.58,.52,.23,0,-1,.39,.29,.16);
  indices.push(n,n+1,n+2,n,n+2,n+3,n+1,n+3,n+2);
 }
 const g=new T.BufferGeometry();
 for(const [name,data,size] of [['position',positions,3],['normal',normals,3],['uv',uv,2],['color',colors,3]]){
  g.setAttribute(name,new T.Float32BufferAttribute(data,size));
 }
 g.setIndex(indices);g.computeBoundingBox();g.computeBoundingSphere();return g;
}

// At the far divide a photographed spray is subpixel. Keep an irregular
// spine with branches tapering from the same whorls. Removing the UV
// triangles from a closer mesh used to maroon tips in mid-air.
export function alderDivideCrown(T,kind){
 const pos=[],tint=[],index=[];
 const low=[.16,.08,.13][kind],lean=[-.040,.037,.061][kind];
 const dark=[.031,.050,.027],bark=[.064,.051,.036];
 function vertex(y,angle,r,pigment){
  pos.push(lean*y*y+r*Math.cos(angle),y,.015*Math.sin(y*4)+r*Math.sin(angle));
  tint.push(...pigment);
 }
 for(let j=0;j<2;j++)for(let i=0;i<3;i++){
  vertex(j?low+.23:-.053,i*TAU/3,j?.013:.023,bark);
  if(j){const a=i,b=(i+1)%3;index.push(a,b,a+3,b,b+3,a+3);}
 }
 // Closed, shaded core and an offset leader through the overlapping tips.
 // Preserve a continuous dark inner crown on the distant ridge. A bare
 // pyramidal centre let the pale ground show through every gap between
 // outer branches and their tips appeared to hover above the hillside.
 const spine=[[low,.141],[.31,.235],[.54,.178],[.79,.081],[1.01,.004]];
 for(let j=0;j<spine.length;j++)for(let i=0;i<4;i++){
  const [h,r]=spine[j],a=i*TAU/4+kind+.29*j;
  const relief=r*(.84+.34*hash(i*11+j,kind+43));
  vertex(h,a,relief,dark);
  if(j){
   const n=6+(j-1)*4,a=n+i,b=n+(i+1)%4;
   index.push(a,b,a+4,a+4,b,b+4);
  }
 }
 for(let k=0;k<19;k++){
  const t=k/18,y=mix(low,.92,t),a=k*2.399963+.77*kind;
  const r=(1-.82*t**1.14)*(.38+.154*hash(k+14,kind+3));
  const c=.72+.34*hash(k-7,kind-23);
  const droop=r*(.092+.32*hash(k,kind))*(kind===2?1.14:.79);
  const offset=pos.length/3;
  vertex(y+.133-.089*t,a,.015,[.074*c,.109*c,.066*c]);
  vertex(y-droop,a-.61,r*.70,dark);
  vertex(y-droop*.82,a,r,[.072*c,.099*c,.061*c]);
  vertex(y+.031-droop*1.4,a+.76,r*.53,[.056*c,.079*c,.042*c]);
  vertex(y-.02,a,.017,dark);
  index.push(offset,offset+1,offset+2,offset,offset+2,offset+3,offset+1,offset+2,offset+4);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('color',new T.Float32BufferAttribute(tint,3));
 g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere();g.computeBoundingBox();
 return g;
}

export function mountAlderRidge(T,group,sites,low){
 const stands=standTransitions(T);
 const material=new T.MeshStandardMaterial({
  color:0xeeeeeb,roughness:1,envMapIntensity:low?.22:.32,side:T.DoubleSide,
  forceSinglePass:true,alphaTest:low?.18:.139,alphaToCoverage:!low,vertexColors:!low
 });
 material.onBeforeCompile=low?shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
   // Avoid a sharp upright edge when a section is viewed nearly edge-on.
   diffuseColor.a*=smoothstep(.08,.36,abs(dot(normalize(vNormal),normalize(vViewPosition))));
   #include <alphatest_fragment>`)
   .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    normal=normalize(normal*.18+normalize(mat3(viewMatrix)*vec3(.03,.97,.17))); `);
 }:shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   #ifdef USE_MAP
    if(vMapUv.y>=0.) {
     vec4 spray=texture2D(map,vMapUv);
     diffuseColor.rgb*=mix(vec3(.066,.112,.060),spray.rgb,.75);
     diffuseColor.a*=spray.a;
    }
    else if(vMapUv.y>-.9){
     vec4 spray=texture2D(map,vec2(vMapUv.x,-vMapUv.y),.36);
     diffuseColor.rgb*=mix(vec3(.070,.114,.057),spray.rgb,spray.a*.62);
     diffuseColor.a*=.079+.91*spray.a;
    }
   #endif`)
   .replace('#include <alphatest_fragment>',`
    #if defined(USE_ALPHATEST) && defined(ALPHA_TO_COVERAGE)
     float halfPixel=clamp(.42*fwidth(diffuseColor.a),.022,.21);
     diffuseColor.a=smoothstep(alphaTest-halfPixel,alphaTest+halfPixel,diffuseColor.a);
     if(diffuseColor.a<.085)discard;
    #else
     #include <alphatest_fragment>
    #endif`)
   .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    #ifdef USE_MAP
    if(vMapUv.y>-.9) {
     vec3 skyDirection=normalize(mat3(viewMatrix)*vec3(0.02,.999,.02));
     // Keep lateral boughs directional. A constant sky normal on
     // every tier erased the shaded side of whole hillsides.
     normal=normalize(normalize(vNormal)*.81+skyDirection*.32);
    }
    #endif`);
 };
 const divideMaterial=new T.MeshStandardMaterial({color:0xe0e7cb,roughness:1,
  vertexColors:true,side:T.DoubleSide,forceSinglePass:true,envMapIntensity:.24});
 const colors=low?[0xd3d6b8,0xe1dfba,0xb8cbb8]:[0xb9c7a8,0xd1d6aa,0xa7baaa];
 let ready=false,disposed=false;
 if(!low){
  shapeAlderCrown(T,material);
  shapeAlderCrown(T,divideMaterial);
 }
 const photo=canLoadCoastal()&&(low?coastalTexture(T,'woodland-v98/ridge-crowns.webp'):
  alderFirLaterals(T).then(atlas=>atlas??alderForestNeedles(T)));
 const loaded=photo?photo.then(atlas=>{
  if(disposed||!atlas){if(low)atlas?.dispose();return;}
  if(!low){
   // Coarsest mip averages ~.29 coverage. A smaller cut threshold makes
   // every distant triangle opaque, even outside the projected needles.
   material.alphaTest=atlas.name==='woodland-v98/fir-laterals.webp'?.412:.244;
   material.color.setRGB(.82,.73,.91);
  }
  material.map=atlas;
  material.needsUpdate=true;
  ready=true;
  previous.set(Infinity,0,Infinity);
 }).catch(error=>console.warn('Alder upland crowns unavailable',error)):Promise.resolve();
 const bins=[];
 const temp=new T.Object3D(),tint=new T.Color(),cellSphere=new T.Sphere(),clip=new T.Frustum(),matrix=new T.Matrix4();
 const previous=new T.Vector3(Infinity,0,Infinity),view=new T.Quaternion();
 for(let kind=0;kind<3;kind++){
  const inventory=sites.filter(site=>site.kind===kind&&(!low||site.divideForest||site.ink<(site.old?.85:.74)));
  const geometries=low?[crownShape(T,kind,true)]:
   [alderRidgeCrown(T,kind),alderRidgeCrown(T,kind,true),alderRidgeCrown(T,kind,true,true),
    alderRidgeCrown(T,kind,false,false,1),alderRidgeCrown(T,kind,true,false,1)];
  const divideCount=inventory.filter(row=>row.divideForest).length;
  const divideTier=geometries.length;
  if(divideCount)geometries.push(alderDivideCrown(T,kind));
  const meshes=geometries.map((geometry,tier)=>{
   const divide=tier===divideTier;
   const mesh=new T.InstancedMesh(geometry,divide?divideMaterial:material,divide?divideCount:inventory.length);
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.visible=false;mesh.count=0;mesh.frustumCulled=false;
   mesh.name=['Alder uplands / mature fir','Alder uplands / regeneration','Alder uplands / hemlock'][kind]+
    (divide?' / distant watershed':tier>=3?' with broken leader':tier?' distant':'');
   group.add(mesh);return mesh;
  });
  const cells=new Map(),size=81;
  for(const site of inventory){
   const {x,y,z,height,width,yaw}=site;
   const oval=low?.88+site.ink*.23:.77+site.ink*.50;
   // Keep neighbouring trees related through the stand, with different
   // ages stepping the retained crown layer along the distant contour.
   const cohort=noise(x*.018+13.6,z*.021-9.4);
   const crownAge=low?1:mix(.88,1.11,.56*cohort+.44*site.ink);
   const crownWidth=low?width:width*mix(.92,1.08,cohort);
   temp.position.set(x,y,z);temp.scale.set(crownWidth*oval,height*crownAge,crownWidth/oval);
   temp.rotation.set(.045*(site.ink-.5),yaw,(site.broken?.034:.012)*(site.ink-.42),'YXZ');temp.updateMatrix();
   site.pose=temp.matrix.clone();
   site.center=new T.Vector3(x,y+height*crownAge*.48,z);
   site.drawRadius=site.radius*Math.max(crownWidth/width,crownAge);
   site.color=tint.setHex(colors[kind]).multiplyScalar(low?.71+.38*site.ink:.65+.47*site.ink).clone();
   const key=Math.floor(x/size)+4096*Math.floor(z/size);
   if(!cells.has(key))cells.set(key,{bounds:new T.Sphere().makeEmpty(),rows:[],divide:false});
   const cell=cells.get(key);
   cell.rows.push(site);cell.divide||=!!site.divideForest;cell.bounds.union(cellSphere.set(site.center,site.drawRadius));
  }
  const layers=meshes.map(mesh=>{
   mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(3*mesh.instanceMatrix.count),3).setUsage(T.DynamicDrawUsage);
   const band=stands.bind([mesh]);
   return {mesh,band,rows:[],attributes:[mesh.instanceMatrix,mesh.instanceColor,band],count:0};
  });
  bins.push({meshes,layers,cells:[...cells.values()],divideTier});
 }
 function add(layer,row,start,finish,fade,end){
  const slot=layer.count++;
  if(layer.rows[slot]===row)return;
  layer.rows[slot]=row;
  layer.mesh.setMatrixAt(slot,row.pose);
  layer.mesh.setColorAt(slot,row.color);
  layer.band.setXYZW(slot,start,finish,fade,end);
  layer.changed=true;
 }
 function update(camera,pose){
  if(!ready||disposed)return;
  stands.prepare(camera,pose);
  const p=camera.position,q=camera.quaternion;
  if(previous.distanceToSquared(p)<24&&(!q||1-Math.abs(view.dot(q))<.00014))return;
  previous.copy(p);if(q)view.copy(q);
  if(camera.isCamera){
   camera.updateMatrixWorld();
   clip.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  }
  const reach=low?605:830;
  const divideReach=low?2370:2780,divideSwitch=low?465:681;
  for(const {layers,cells,divideTier} of bins){
   for(const layer of layers)layer.count=0;
   for(const {bounds,rows,divide} of cells){
    const d2=(p.x-bounds.center.x)**2+(p.z-bounds.center.z)**2;
    if(d2>((divide?divideReach:reach)+bounds.radius+6)**2||
      camera.isCamera&&!clip.intersectsSphere(cellSphere.set(bounds.center,bounds.radius+5+.035*Math.sqrt(d2))))continue;
    for(const row of rows){
     const distance=Math.sqrt((p.x-row.x)**2+(p.z-row.z)**2);
     const maximum=row.divideForest?divideReach:reach;
     if(distance>maximum+6||camera.isCamera&&
       !clip.intersectsSphere(cellSphere.set(row.center,row.drawRadius+5+.035*distance)))continue;
     const guard=Math.max(5,stands.ahead(row.x,row.z));
     const change=row.old?274:328;
     const a=low?0:change-26,b=low?0:change;
     const c=row.divideForest?divideSwitch-47:.88*reach;
     const e=row.divideForest?divideSwitch:reach;
     if(!low){
      const offset=row.broken?3:0;
      if(distance<238+guard)add(layers[offset],row,0,0,218,238);
      if(distance>213&&distance<b+guard)add(layers[offset+1],row,218,238,a,b);
     }
     if(distance>a-5&&distance<e+guard)add(layers[low?0:2],row,a,b,c,e);
     if(row.divideForest&&distance>c-5)add(layers[divideTier],row,c,e,.91*divideReach,divideReach);
    }
   }
   for(const layer of layers){
    const {mesh,count,attributes}=layer;
    mesh.visible=count>0;mesh.count=count;
    if(!count||!layer.changed)continue;
    layer.changed=false;
    for(const attribute of attributes){
     attribute.clearUpdateRanges();
     attribute.addUpdateRange(0,count*attribute.itemSize);
     attribute.needsUpdate=true;
    }
   }
  }
 }
 return {update,ready:loaded,dispose(){
  disposed=true;
  if(low)material.map?.dispose();
  for(const {meshes} of bins)for(const mesh of meshes){mesh.geometry.dispose();mesh.dispose();group.remove(mesh);}
  material.dispose();divideMaterial.dispose();
 }};
}
