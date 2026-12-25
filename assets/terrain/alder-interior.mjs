import {alderCreek,alderWater} from './alder-ridge.mjs';
import {forestStemIndex} from './forest-habitat.mjs';

const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const interiorBounds=[-145,965,-148,522],entranceBounds=[-921,-147,130,942];
const contains=([minX,maxX,minZ,maxZ],x,z)=>x>minX&&x<maxX&&z>minZ&&z<maxZ;
const inEntrance=(x,z)=>contains(entranceBounds,x,z);
function hash(i,j){
 const n=Math.imul(i,374761393)+Math.imul(j,668265263);
 return (Math.imul(n^(n>>>13),1274126177)>>>0)/4294967295;
}
const bridgeDistance=(x,z)=>Math.hypot((x-675)*.89,z-155);
const onBridge=(x,z)=>bridgeDistance(x,z)<99;
const interiorFade=(x,z)=>smooth(101,137,bridgeDistance(x,z))*(1-smooth(248,279,z)*(1-smooth(160,310,x)));
const entranceFade=(x,z)=>smooth(130,181,z)*smooth(147,176,-x)*(1-smooth(893,941,z));

// The tributary slopes meet the road on different aspects. Build the low
// benches along the drainage direction, rather than tracking its centreline.
const shapeDraws=rows=>rows.map(([x,z,length,width,yaw,down,up,wetness=1])=>
 ({x,z,length,width,c:Math.cos(yaw),s:Math.sin(yaw),down,up,wetness}));
const draws=shapeDraws([
 [-69,180,100,27,.38,1.78,1.40], [57,226,90,27,.48,1.58,1.98],
 [143,212,82,31,.09,1.60,2.20],[248,192,101,36,-.33,1.95,1.88],
 [297,137,78,28,-.29,1.40,1.10],[353,270,93,29,.49,1.98,2.01],
 [422,317,115,36,.23,2.26,2.04],[501,331,97,34,-.45,2.10,1.72],
 [540,441,110,41,-.22,1.66,1.87],[621,365,84,28,-.49,1.42,1.45],
 [755,70,114,35,-.55,1.61,1.80],[827,-14,84,32,-1.01,1.44,1.68]
]);
const entranceDraws=shapeDraws([
 [-191,246,64,30,.56,1.81,2.53,.85],[-240,229,88,36,.47,2.56,2.28,1],
 [-286,246,80,35,.39,2.75,2.65,1],[-333,322,76,33,-.47,2.43,2.63,.90],
 [-401,236,102,41,-.14,2.87,2.71,1],[-430,318,94,37,.55,2.42,2.66,1],
 [-482,392,96,38,.84,2.72,2.33,.87],[-485,465,94,35,1.12,2.07,2.63,.81],
 [-549,600,109,45,.29,2.96,2.64,.91],[-618,587,97,38,-.22,2.47,2.57,.83],
 [-663,741,111,39,-.41,2.68,2.77,.91],[-558,782,96,32,.27,2.30,2.49,.75],
 [-540,725,103,28,.08,2.54,3.28,.94],[-496,776,104,33,-.04,2.03,2.97,.83],
 [-493,719,122,37,.02,2.62,2.79,.98],[-394,750,93,42,-.49,2.41,2.28,.73],
 [-304,656,82,32,-.53,1.91,2.11,.81],[-348,579,64,25,-.56,1.82,2.28,.91]
]);

export function alderInteriorAt(x,z,out={}){
 out.relief=out.wet=out.duff=0;
 const banks=inEntrance(x,z)?entranceDraws:contains(interiorBounds,x,z)&&!onBridge(x,z)?draws:null;
 if(!banks)return out;
 for(const b of banks){
  const dx=x-b.x,dz=z-b.z;
  if(Math.abs(dx)>b.length*1.17||Math.abs(dz)>b.length*1.17)continue;
  const u=(dx*b.c+dz*b.s)/b.length,v=(-dx*b.s+dz*b.c)/b.width;
  if(Math.abs(u)>=1||Math.abs(v)>1.28)continue;
  const flow=1-smooth(.68,1,Math.abs(u));
  const cut=v-.18*Math.sin(u*4.5+.72)-.105*Math.sin(u*9.1+.40);
  const dip=1-smooth(.08,.51,Math.abs(cut));
  const crest=smooth(.24,.61,Math.abs(cut))*(1-smooth(.71,1.23,Math.abs(cut)));
  const feather=crest*(.63+.25*Math.sin(u*16.4+v*3.1)**2);
  out.relief+=flow*(b.up*feather-b.down*dip);
  out.wet=Math.max(out.wet,flow*(dip*.74+crest*.29)*b.wetness);
  out.duff=Math.max(out.duff,flow*crest*(.56+.18*Math.sin(u*9.1+v*2.3)**2));
 }
 return out;
}

export function alderInteriorHeight(x,z,d,field){
 if(d<19)return 0;
 const {relief}=alderInteriorAt(x,z,field);
 if(!relief)return 0;
 const creekClear=smooth(10,24,Math.abs(z-alderCreek(x)));
 const entrance=inEntrance(x,z);
 const blend=entrance?entranceFade(x,z):interiorFade(x,z);
 // The low approach bench needs a full terrain cell of unshaped verge
 // between the draw and the formation. Let the setback taper into the upper stand.
 const verge=entrance&&z<320?mix(smooth(24,30,d),1,smooth(258,320,z)):1;
 return Math.max(-2.9,Math.min(2.6,relief))*blend*creekClear*smooth(19,37,d)*verge;
}

export function stampAlderInterior(data,n,minX,minZ,kx,kz){
 const field={};
 for(const [bounds,fade] of [[interiorBounds,interiorFade],[entranceBounds,entranceFade]]){
  const [a,b,c,d]=bounds;
  const x0=Math.max(0,Math.floor((a-minX)*kx)),x1=Math.min(n,Math.ceil((b-minX)*kx));
  const z0=Math.max(0,Math.floor((c-minZ)*kz)),z1=Math.min(n,Math.ceil((d-minZ)*kz));
  for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++){
   const x=minX+(i+.5)/kx,z=minZ+(j+.5)/kz,{wet,duff}=alderInteriorAt(x,z,field);
   if(!wet&&!duff)continue;
   const blend=fade(x,z),k=4*(j*n+i);
   data[k+2]=Math.max(data[k+2],Math.round(238*wet*blend));
   data[k+3]=Math.max(data[k+3],Math.round(211*duff*blend));
  }
 }
}

const shapeIslands=rows=>rows.map(([x,z,length,width,angle,lo,hi,form])=>
 ({x,z,length,width,lo,hi,form,c:Math.cos(angle),s:Math.sin(angle)}));
const islands=shapeIslands([
 [-57,186,54,28,.24,5,12,0],[38,206,66,35,.22,16,27,1],
 [134,218,79,34,.05,21,32,1],[202,188,64,27,-.25,11,19,0],
 [237,216,73,40,-.44,22,33,1],[272,147,56,21,-.39,6.4,14,0],
 [342,260,64,34,.65,17,29,1],[397,330,62,30,.58,17,28,1],
 [439,300,71,35,.24,6.3,15,0],[466,341,61,29,.24,12,22,0],
 [510,432,76,31,.12,21,32,1],[572,369,68,33,-.47,18,30,1],
 [639,410,78,38,-.55,21,32,1],[621,333,52,20,.07,7,16,0],
 [753,63,73,30,-.39,10,19,0],[754,-13,60,28,-.31,5.8,12.2,0],
 [812,16,58,28,-.47,6.2,13.6,0],[821,56,66,35,-.55,20,28,1],
 [805,-32,77,34,-.47,15,23,1],[879,-62,91,40,-.76,21,32,1]
]);
// River alder gathers below the first shelf, high timber retreats onto the
// crest, and the two harvest openings retain open foreground middles.
const entranceIslands=shapeIslands([
 [-236,159,56,24,.23,15,24,1],[-228,244,49,25,.40,5,11,0],
 [-160,248,70,38,.41,20,31,1],[-158,325,89,41,1.06,19,30,1],
 [-267,217,59,29,.60,8,16,0],[-340,203,89,45,.44,21,31,1],
 [-262,327,68,24,.38,5.8,12.8,0],[-289,402,91,45,1.11,20,32,1],
 [-373,221,76,35,-.13,20,29,1],[-388,306,65,28,-.55,7.5,14,0],
 [-443,240,73,35,.75,19,28,1],[-486,342,72,32,.62,17,27,1],
 [-374,389,81,40,.46,20,31,1],[-430,404,70,31,.39,5.1,13,0],
 [-520,426,83,36,.89,19,29,1],[-459,490,71,27,.88,6.6,13,0],
 [-430,573,92,44,.81,19,30,1],[-537,543,84,36,.41,16,27,1],
 [-601,532,84,47,-.37,19,30,1],[-580,624,97,34,.37,5.8,13,0],
 [-609,679,85,41,-.14,22,32,1],[-679,653,84,38,-.97,17,30,1],
 [-737,740,75,38,.31,20,33,1],[-628,779,79,39,-.04,22,34,1],
 [-585,726,59,26,.18,7.0,14.1,0],[-545,689,78,34,-.16,6.0,12.5,0],
 [-548,826,84,34,.29,18,28,1],[-526,723,69,23,.13,4.8,10.7,0],
 [-478,687,69,29,.27,16.8,25.9,1],[-471,767,65,28,-.15,6.2,12.5,0],
 [-433,823,89,37,-.04,21,31,1],[-466,789,68,27,-.02,5.1,11.8,0],[-438,685,87,34,-.15,6.1,12,0],
 [-387,674,73,32,-.39,18,30,1],[-356,747,84,34,-.38,16,27,1],
 [-319,634,66,27,-.57,5.6,12.2,0],[-349,585,53,24,-.28,5.2,11,0],[-267,669,85,40,-.21,17,28,1]
]);
function tract(b,x,z){
 const u=((x-b.x)*b.c+(z-b.z)*b.s)/b.length,v=(-(x-b.x)*b.s+(z-b.z)*b.c)/b.width;
 return u*u+(v+.24*Math.sin(u*4.8))**2;
}

export function growAlderInterior(track,sites,ground,low){
 const occupied=forestStemIndex(),field={};
 for(const [type,layer] of Object.entries(sites))for(const p of layer){
  const entrance=inEntrance(p.x,p.z);
  if(!entrance&&!contains(interiorBounds,p.x,p.z))continue;
  occupied.add(p.x,p.z,type==='riparian'?2.6:Math.max(3.5,Math.min(8.8,p.height*.29)));
  if(type!=='conifers'||onBridge(p.x,p.z))continue;
  const hit=p.s===undefined?track.project(p.x,p.z):p;
  if(hit.s<(entrance?426:3310)||hit.s>(entrance?1855:4680)||Math.abs(hit.lateral)>135||Math.abs(hit.lateral)<16)continue;
  const key=hash(Math.round(p.x),Math.round(p.z));
  const tractHere=(entrance?entranceIslands:islands).find(b=>tract(b,p.x,p.z)<.84);
  if(entrance&&hit.s>1415&&hit.s<1692&&tractHere?.form===0&&key<.61&&p.height>14){
   // Advance growth forms scalloped margins into the old grove. Keep the
   // taller individuals between them and use their established root seats.
   const ratio=mix(6.7,12.7,key/.61)/p.height;
   p.height*=ratio;p.width*=ratio;p.young=true;p.type=1;p.community=2;
   p.interiorHemlock=0;p.color=0xb4c2a0;
  }else if(key>.38&&tractHere){
   p.interiorHemlock=Number(p.height>=16);
   p.color=p.height>=16?0xb2bda1:0xbbc7a0;
  }
 }
 for(const [k,b] of [...islands,...entranceIslands].entries()){
  const entrance=k>=islands.length;
  const pitch=b.form?(low?19:16):(low?16:12);
  for(let j=-Math.floor(b.width/pitch);j<=b.width/pitch;j++)for(let i=-Math.floor(b.length/pitch);i<=b.length/pitch;i++){
   const a=(i+.97*(hash(i+k*9,j)-.5))*pitch,v=(j+.85*(hash(i,j-39*k)-.5))*pitch;
   const x=b.x+b.c*a-b.s*v,z=b.z+b.s*a+b.c*v,edge=tract(b,x,z);
   const shade=hash(i-28,j+13*k),age=hash(j+14,k*17+i);
   if(edge>1||shade<.23+.40*edge||onBridge(x,z))continue;
   const hit=track.project(x,z),d=Math.abs(hit.lateral);
   if(hit.s<(entrance?418:3310)||hit.s>(entrance?1865:4695)||d<(b.form?25:18.0)||d>(entrance?214:160))continue;
   const {wet}=alderInteriorAt(x,z,field);
   const y=ground(x,z),dx=ground(x+1.5,z)-ground(x-1.5,z),dz=ground(x,z+1.5)-ground(x,z-1.5);
   if(Math.hypot(dx,dz)>3.05||wet>.74||Math.abs(z-alderCreek(x))<14&&y<alderWater(x)+.8)continue;
   const crest=entrance&&hit.s>1415&&hit.s<1692;
   const height=mix(b.lo,b.hi,.08+.88*age),maple=!b.form&&d<(crest?116:79)&&wet>(crest?.23:.26)&&shade<(crest?.65:.58);
   if(!occupied.add(x,z,Math.max(3.5,height*(maple?.33:.31))))continue;
   const root=Math.min(y,ground(x-.64,z),ground(x+.64,z),ground(x,z-.64),ground(x,z+.64))-.14;
   const p={x,z,y:root,s:hit.s,lateral:hit.lateral,yaw:hash(i+289,j-k*7)*Math.PI*2,height};
   if(maple)sites.riparian.push({...p,height:Math.min(8.9,height),aspect:1.09+.23*shade,species:'river',
    color:age>.50?0xb7c49e:0xa2b48f,variant:k%3,watershed:true,vineMaple:age<.55});
   else{
    const width=height*mix(.73,.93,shade),young=!b.form&&height<14;
    const row={...p,width,interiorHemlock:b.form,young,type:young?1:0,community:young?2:1,
     color:b.form?0xa5b59a:0xb5c59d,radius:Math.hypot(height*.54,width*.49)};
    if(entrance&&d>162)sites.ridge.push({...row,distance:d,ink:shade,old:b.form===1,stand:young?2:1,kind:young?1:2});
    else sites.conifers.push(row);
   }
  }
 }
}

// Each understory bank is a linked sequence of fern colonies under dense
// crowns, low salal on its shoulders, and dry grass in the brighter seams.
const banks=[
 [3365,3477,-1,12,30,.67],[3484,3582,1,13.5,28,.43],
 [3590,3705,-1,11.2,28,.75],[3619,3748,1,11.3,34,.54],
 [3812,3973,-1,11.7,29,.84],[3855,3986,1,12.8,27,.77],
 [3995,4152,1,11.8,30,.84],[4055,4264,-1,12.9,29,.71],
 [4170,4287,1,12.8,29,.49],[4434,4529,-1,13,25,.76],
 [4451,4603,1,11.3,34,.73],[4556,4667,-1,13.1,34,.50],
 [455,563,-1,10.7,31,.76],[466,588,1,11,31,.80],
 [593,708,1,10.4,32,.77],[621,734,-1,11.4,33,.63],
 [742,879,1,10.9,33,.67],[830,964,-1,10.6,33,.72],
 [944,1098,1,11.3,36,.75],[987,1133,-1,10.7,34,.65],
 [1136,1278,1,10.8,40,.62],[1219,1368,-1,12,31,.71],
 [1287,1425,1,10.7,35,.52],[1413,1543,-1,10.5,35,.65],
 [1472,1636,1,10.9,37,.83],[1576,1731,-1,11.1,37,.69],
 [1670,1802,1,10.9,33,.78],[1738,1846,-1,11.3,32,.57],[1794,1863,1,10.9,32,.82],
 [1442,1610,1,7.9,20,.77],[1470,1651,-1,8.6,21,.66]
];

function indexCover(points){
 const cells=new Map(),size=2.0;
 const key=(i,j)=>i+4096*j;
 function add(p){
  const id=key(Math.floor(p.x/size),Math.floor(p.z/size)),bin=cells.get(id)??[];
  bin.push(p);
  cells.set(id,bin);
 }
 for(const p of points)add(p);
 return {add,overlaps(x,z,radius){
  const i=Math.floor(x/size),j=Math.floor(z/size),r2=radius*radius;
  for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)
   for(const p of cells.get(key(a,b))??[]){if((p.x-x)**2+(p.z-z)**2<r2)return true;}
  return false;
 }};
}

export function plantAlderInterior(track,surface,floor,shrubs,low){
 const field={};
 const filled={fern:indexCover(floor.fern),stone:indexCover(floor.stone),grass:indexCover(floor.grass),shrub:indexCover(shrubs)};
 for(const [k,[start,end,side,edge,width,wetness]] of banks.entries()){
  const entrance=start<1900;
  const gap=low?15:12;
  for(let s=start;s<end;s+=gap){
   const roll=hash(k,Math.floor(s)),p=track.sample(s),c=Math.cos(p.yaw),n=Math.sin(p.yaw);
   const seam=.70+.26*Math.sin(s*.063+k)+.17*Math.sin(s*.111+k*.80);
   if(seam<.54&&roll<.54)continue;
   const d=side*(edge+1+seam*(width-edge)*(entrance?.54:.66));
   const count=low?7:15;
   for(let j=0;j<count;j++){
    const ang=j*2.399963+roll*1.77,rad=1.35+5.8*hash(j+k*43,Math.round(s));
    const along=Math.cos(ang)*rad*1.45,lateral=d+Math.sin(ang)*rad*.80;
    const x=p.x+c*lateral+n*along,z=p.z-n*lateral+c*along,hit=track.project(x,z);
    if(Math.abs(hit.lateral)<track.width+4.9||onBridge(x,z))continue;
    const {wet}=alderInteriorAt(x,z,field);
    const y=surface(x,z),dx=(surface(x+.45,z)-surface(x-.45,z))/.9,dz=(surface(x,z+.45)-surface(x,z-.45))/.9;
    if(Math.hypot(dx,dz)>.77||Math.abs(z-alderCreek(x))<10&&y<alderWater(x)+.20)continue;
    const moist=mix(wetness,wet,.53),r=hash(j+911,k+Math.floor(s)*17),tintShift=hash(j+39,k+s*53);
    const candidate={x,z,y:y-.064,dx,dz,s:hit.s,d:Math.abs(hit.lateral),yaw:ang,shade:moist,low:true};
    if((j===2||j===7&&wetness>.61)&&roll>.33&&moist>.29){
     const height=mix(.76,1.83,r);
     if(!filled.shrub.overlaps(x,z,height*.60+.43)){
      const shrub={...candidate,height,variant:Number(r<.60),kind:'shade',tint:r>.44?0xb2c3a0:0xa2b997};
      shrubs.push(shrub);filled.shrub.add(shrub);
     }
    }
    const kind=r<.12?'stone':moist<.38&&r>.53?'grass':'fern';
    if(low&&kind==='grass'||filled[kind].overlaps(x,z,kind==='stone'?1.06:.77))continue;
    const scale=kind==='stone'?mix(.37,1.20,tintShift):kind==='fern'?mix(.53,1.22,tintShift):mix(.41,.79,tintShift);
    const plant={...candidate,y:y-(kind==='stone'?.19:.061)*scale,scale,type:j%3,
     tint:kind==='stone'?0x918b80:kind==='fern'?(r>.50?0xa3b791:0x8da681):0xb9b889};
    floor[kind].push(plant);filled[kind].add(plant);
   }
  }
 }
}
