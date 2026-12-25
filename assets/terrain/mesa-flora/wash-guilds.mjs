// Perennial scrub and bunchgrass occupy sediment lenses below the Fruita cuts.
// Use the rendered triangle field for both drainage and attachment. The road
// station selects a habitat, never the spacing or direction of its plants.
import {mesaRunoff} from '../../../src/world/mesa/drainage.mjs';

const habitats=[
 {start:720,end:866,groups:14,max:36,age:.34},
 {start:866,end:1042,groups:19,max:49,age:.68},
 {start:1042,end:1240,groups:19,max:54,age:.80},
 {start:1400,end:1550,groups:17,max:53,age:.57},
 {start:1550,end:1720,groups:17,max:61,age:.89},
 {start:1720,end:1910,groups:17,max:52,age:.77},
 {start:1910,end:2130,groups:19,max:58,age:.67}
];
// Distinct sediment lobes on the in-game DEM. A new terrain pass may shift
// the local root position inside each lobe. Geometry still decides if soil
// is gentle enough for a plant there.
const soilLobes=[
 [62,210,5.8],[54,198,7.4],[46,185,5.0],[27,159,8.6],[31,215,5.8],
 [65,145,6.5],[80,120,6.7],[94,166,7.2],[115,171,8.2],
 [325,17,6.3],[334,1,8.4],[328,-19,6.0],[336,-49,8.6],
 [120,-215,5.7],[107,-225,9.8],[87,-259,8.0],[161,-237,6.4],
 [-41,-376,6.2],[-73,-382,7.6],[-94,-382,8.2],[-52,-347,6.4]
];
const colors={
 grass:[0xc8b18a,0xccb279,0xdec695,0xc6be9e,0xc0af85],
 scrub:[0xc6c5a9,0xc1c2a7,0xd1c6a5,0xb6bda5,0xb4b6a2],
 tea:[0xbcc59f,0xb1bd8d,0xc1c098,0xc6bd99,0xbabb9e],
 juniper:[0xb3b6a0,0xaeb49b,0xb6b9a2]
};
const tau=Math.PI*2;
const mix=(lo,hi,t)=>lo+(hi-lo)*t;
const areaStep=2;
const radials=[[1,0],[0,1],[.7071,.7071],[.7071,-.7071]];

export function washGuilds({track,ground,near,low=false},occupied){
 const visited=new Map(),key=(x,z)=>x+65536*z;
 const tally=new Map(),cells=habitats.map(()=>[]);
 const anchors=[];
 for(const {start,end} of habitats){
  for(let s=start-48;s<end+54;s+=24)anchors.push(track.sample(s));
 }
 const left=Math.floor((Math.min(...anchors.map(p=>p.x))-115)/areaStep)*areaStep;
 const top=Math.floor((Math.min(...anchors.map(p=>p.z))-115)/areaStep)*areaStep;
 const width=Math.ceil((Math.max(...anchors.map(p=>p.x))+115-left)/areaStep);
 const height=Math.ceil((Math.max(...anchors.map(p=>p.z))+115-top)/areaStep);
 const surf=new Float32Array(width*height);
 for(let j=0;j<height;j++)for(let i=0;i<width;i++)surf[i+j*width]=ground(left+i*areaStep,top+j*areaStep);
 const {area,grade}=mesaRunoff(width,height,areaStep,surf);
 let seed=71647819;
 const rd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);

 function reserve(row,radius,force=false){
  const x=Math.floor(row.x/4),z=Math.floor(row.z/4);
  if(!force)for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
   for(const q of visited.get(key(x+i,z+j))??[]){
    if((q.x-row.x)**2+(q.z-row.z)**2<Math.max(radius,q.r)**2)return false;
   }
  }
  const k=key(x,z),list=visited.get(k)??[];
  list.push({x:row.x,z:row.z,r:radius});
  visited.set(k,list);
  return true;
 }
 for(const row of occupied)reserve(row,row.species==='juniper'?2.7:row.species==='grass'?.27:.74,true);

 function footing(x,z){
  const h=near(x,z);
  if(!h||h.d<11.45||h.d>97)return null;
  const y=ground(x,z),dx=ground(x+.62,z)-ground(x-.62,z),dz=ground(x,z+.62)-ground(x,z-.62);
  const slope=Math.hypot(dx,dz)/1.24;
  if(!Number.isFinite(y)||slope>.85||y<h.y-27||y>h.y+27)return null;
  return {x,y,z,dx:dx/1.24,dz:dz/1.24,grade:slope,s:h.s,d:h.d,relative:y-h.y};
 }

 for(let j=5;j<height-5;j++)for(let i=5;i<width-5;i++){
  const k=i+j*width,runoff=area[k]*areaStep**2;
  // Evaluate both banks of a contributing channel. The active gravel thalweg
  // is scoured after storms and remains open.
  const beside=Math.max(area[k-1],area[k+1],area[k-width],area[k+width])*areaStep**2;
  const runoffEdge=beside>65&&runoff<beside*.64;
  if(!runoffEdge&&(i%2||j%2))continue;
  if(grade[k]>.96||runoff>630&&grade[k]>.35)continue;
  const x=left+i*areaStep+mix(-.52,.52,rd()),z=top+j*areaStep+mix(-.52,.52,rd());
  const g=footing(x,z);
  if(!g)continue;
  const id=habitats.findIndex(h=>g.s>=h.start&&g.s<h.end&&g.d<h.max);
  if(id<0)continue;
  let fan=-Infinity,bench=-Infinity;
  for(const [dx,dz] of radials){
   const a=ground(x+dx*2.5,z+dz*2.5),b=ground(x-dx*2.5,z-dz*2.5);
   const outerA=ground(x+dx*5.8,z+dz*5.8),outerB=ground(x-dx*5.8,z-dz*5.8);
   fan=Math.max(fan,(a+b)*.5-g.y);
   bench=Math.max(bench,(outerA+outerB-a-b)*.5);
  }
  const toe=bench>.46&&g.grade<.54;
  const ditch=g.d<18&&g.relative>.35&&g.grade<.56;
  const seam=g.relative>1.30&&g.d>16&&g.grade<.66&&bench>.24&&fan>-.08;
  let lobe=0;
  if(g.grade<.72&&g.d>13.8&&g.relative>-.74){
   for(const [a,b,r] of soilLobes)lobe=Math.max(lobe,1.-Math.hypot(x-a,z-b)/r);
  }
  if(!(toe||seam||runoffEdge&&fan>.09||fan>.22||ditch&&fan>.06||lobe>.21&&fan>.05))continue;
  // Bedding ledges with up-slope shelter accumulate fine material. Leave
  // convex shoulders and flat scoured holes between these patches.
  const zonal=.54*Math.sin(x*.124+z*.075)*Math.cos(z*.047-x*.069);
  const outOfDitch=g.relative>.92&&g.d>15.6?.49:g.relative<0&&g.d<15.5?-.27:0;
  const score=Math.min(1.34,fan)*.52+Math.min(1.7,bench)*.34-g.grade*.39+outOfDitch+1.34*lobe+
    (runoffEdge?Math.min(.7,Math.log2(beside/58)*.19):0)+zonal+rd()*.58;
  if(score>.49)cells[id].push({...g,score,toe,runoffEdge,lobe});
 }
 const rows=[],clusters=[];
 for(const [i,candidates] of cells.entries()){
  const habitat=habitats[i];
  candidates.sort((a,b)=>b.score-a.score);
  let families=0;
  for(const c of candidates){
   if(families>=habitat.groups)break;
   if(clusters.some(q=>(q.x-c.x)**2+(q.z-c.z)**2<q.spacing**2))continue;
   const dry=rd()>.43+habitat.age*.3||c.grade>.55;
   const wetPocket=c.toe&&c.runoffEdge&&c.grade<.43;
   const hillside=c.relative>1&&c.d>16.2||c.lobe>.35;
   const contour=Math.atan2(c.dz,c.dx)+Math.PI*.5;
   const heading=(c.grade>.11?contour:rd()*tau)+mix(-.60,.60,rd());
   const ax=Math.cos(heading),az=Math.sin(heading);
   const width=mix(1.28,3.50,rd()),length=mix(3.2,9.2,rd());
   const density=(dry?23:36)+(wetPocket?8:0)+(c.lobe>.35?13:0);
   let placed=0;
   const age=tally.get(i)??0;
   // Old, small drought-stunted trees only establish on a broad bench.
   if(habitat.age>.62&&wetPocket&&c.d>17&&c.grade<.36&&age<3&&rd()<.43&&reserve(c,2.30)){
    const height=mix(1.36,2.68,rd()**1.24);
    rows.push({...c,species:'juniper',height,y:c.y-.091-c.grade*.105,variant:(3*rd())|0,
     yaw:rd()*tau,aspect:mix(.82,1.19,rd()),color:colors.juniper[(rd()*colors.juniper.length)|0]});
    tally.set(i,age+1);
    placed++;
   }
   for(let n=0;n<density;n++){
    const r=Math.sqrt(rd()),theta=rd()*tau;
    const u=Math.cos(theta)*r*length,v=Math.sin(theta)*r*width;
    const g=footing(c.x+ax*u-az*v,c.z+az*u+ax*v);
    if(!g||Math.abs(g.s-c.s)>22||Math.abs(g.y-c.y)>2.5||g.d>habitat.max+13)continue;
    const kind=rd(),shrub=kind>(hillside?.30:.50);
    const tea=shrub&&(dry||c.lobe>.35?kind>.67:kind>.85);
    const species=tea?'tea':shrub?'scrub':'grass';
    if(shrub&&g.grade>.67)continue;
    const height=shrub?
      mix(tea?.58:hillside?.51:.35,dry&&c.lobe<.35?1.19:wetPocket?1.53:1.44,rd()**1.55):
      mix(.156,dry?.48:.68,rd()**1.23);
    if(!reserve(g,tea?1.03:shrub?.88:.33))continue;
    const row={...g,species,height,y:g.y-.036-g.grade*.061,variant:(3*rd())|0,
     aspect:mix(.74,1.21,rd()),yaw:rd()*tau,color:colors[species][(rd()*colors[species].length)|0]};
    if(!low||n%2===0&&(shrub||wetPocket))rows.push(row);
    placed++;
   }
   if(placed<3)continue;
   clusters.push({...c,spacing:(dry?8.6:13.1)+2.8*rd()});
   families++;
  }
 }
 return {rows,clusters};
}
