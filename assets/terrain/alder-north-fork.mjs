import {alderNorthForkFields} from './woodland-v98/alder-north-fork-fields.mjs';
import {alderReliefTiles,sampleAlderReliefTile} from './alder-watershed.mjs';
import {alderLandingFrame,alderLandingIsClear,alderOnLandingSpur,alderUpperLandingBlend} from './alder-working-landing.mjs';
import {forestStemIndex} from './forest-habitat.mjs';

const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const landing=alderLandingFrame();
const contains=(x,z)=>x> -344&&x<487&&z>212&&z<1002;

function offWorks(x,z){
 const dx=x-landing.x,dz=z-landing.z;
 const seat=smooth(39,87,Math.hypot(dx,dz));
 if(seat===0||alderLandingIsClear(x,z)||alderOnLandingSpur(x,z,4.6))return 0;
 return seat;
}

export function northForkAt(x,z,out={},sample={}){
 out.relief=out.water=out.shelf=0;
 if(!contains(x,z))return out;
 for(const tile of alderReliefTiles(alderNorthForkFields)){
  if(x<tile.x||z<tile.z||x>=tile.maxX||z>=tile.maxZ)continue;
  sampleAlderReliefTile(tile,x,z,sample);
  out.relief+=sample.relief;
  out.water=Math.max(out.water,sample.wash);
  out.shelf=Math.max(out.shelf,sample.cover);
 }
 return out;
}

export function alderNorthForkHeight(x,z,clearance,field,sample){
 if(clearance<19)return 0;
 const {relief}=northForkAt(x,z,field,sample);
 if(!relief)return 0;
 return Math.max(-12.5,Math.min(13.0,relief))*offWorks(x,z)*alderUpperLandingBlend(x,z)*smooth(19,40,clearance);
}

export function stampAlderNorthFork(data,n,minX,minZ,kx,kz){
 const field={},sample={};
 const x0=Math.max(0,Math.floor((-344-minX)*kx)),x1=Math.min(n,Math.ceil((487-minX)*kx));
 const z0=Math.max(0,Math.floor((212-minZ)*kz)),z1=Math.min(n,Math.ceil((1002-minZ)*kz));
 for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++){
  const x=minX+(i+.5)/kx,z=minZ+(j+.5)/kz;
  const {water,shelf}=northForkAt(x,z,field,sample);
  if(!water&&!shelf)continue;
  const keep=offWorks(x,z)*alderUpperLandingBlend(x,z),p=4*(j*n+i);
  data[p+2]=Math.max(data[p+2],Math.round(245*water*keep));
  data[p+3]=Math.max(data[p+3],Math.round(186*shelf*keep));
 }
}

// Uneven retention, early succession, and water-tolerant fringe in survey
// metres. The groups follow benches and leave the lower part of each draw
// open. Heights within a group overlap the older adjacent stand.
const stands=[
 [-206,635,61,35,.33,21,29,'retention'],[-164,618,53,23,.55,12,20,'shelter'],
 [-142,531,61,26,.58,16,25,'retention'],[-91,535,59,21,.42,4.0,11,'alder'],
 [-49,571,59,26,.76,21,30,'retention'],[-30,620,54,24,.70,4.2,11,'alder'],
 [-12,707,70,33,.27,6.2,14,'shelter'],[34,763,57,30,.22,19,28,'retention'],
 [82,661,62,33,-.24,16,24,'retention'],[116,706,65,27,-.37,5.4,12.2,'shelter'],
 [149,850,84,43,-.18,21,31,'retention'],[236,773,93,43,-.71,23,34,'retention'],
 [41,926,96,32,.22,18,30,'retention'],[208,906,77,37,-.18,23,33,'retention'],
 [326,844,89,46,-.57,21,33,'retention'],[411,699,85,48,-1.18,21,32,'retention'],
 [275,707,56,33,-.50,6.3,14,'shelter'],[322,650,89,49,-1.08,20,31,'retention'],
 [280,632,63,21,-1.17,5.1,12.5,'shelter'],[283,590,53,21,-1.34,5.9,11.5,'alder'],
 [255,578,60,34,-.94,5.9,15,'shelter'],[260,496,66,29,-.59,18,30,'retention'],
 [183,591,63,26,1.08,5.7,12.6,'alder'],[148,550,58,29,-.27,4.8,10.4,'alder'],
 [115,587,59,37,-.35,20,30,'retention'],[69,548,65,34,.04,7,16,'shelter'],
 [59,579,79,33,.13,21,31,'retention'],[1,549,66,33,.23,14,25,'retention'],
 [-69,542,74,39,.34,20,28,'retention'],[-105,514,55,26,.46,7.2,12.7,'shelter'],
 [-150,474,53,23,.36,5.3,11,'alder'],
 [123,409,63,28,.16,13,21,'shelter'],[69,418,63,31,.18,6.8,13.0,'alder'],
 [67,447,56,21,.18,5.3,9.7,'alder'],[18,427,62,16,.41,5.4,9.3,'alder'],
 [35,367,63,32,-.08,18,29,'retention'],[-48,348,63,27,.06,6.5,13.0,'alder'],
 [-111,299,55,30,.75,17,27,'retention']
].map(([x,z,l,w,angle,lo,hi,kind])=>({x,z,l,w,c:Math.cos(angle),s:Math.sin(angle),lo,hi,kind}));

function hash(i,j){
 const n=Math.imul(i,374761393)+Math.imul(j,668265263);
 return(Math.imul(n^(n>>>13),1274126177)>>>0)/4294967295;
}

function profile(stand,x,z){
 const dx=x-stand.x,dz=z-stand.z,u=(dx*stand.c+dz*stand.s)/stand.l;
 const v=(-dx*stand.s+dz*stand.c)/stand.w;
 return u*u+(v+.19*Math.sin(u*4.7)+.11*Math.cos(u*9.7))**2;
}

export function growAlderNorthFork(track,sites,surface,low){
 const occupied=forestStemIndex(),field={},scratch={};
 for(const [type,rows] of Object.entries(sites)){
  sites[type]=rows.filter(site=>{
   const {x,z}=site;
   if(!contains(x,z))return true;
   const {water,shelf}=northForkAt(x,z,field,scratch);
   const hit=site.s===undefined?track.project(x,z):site,d=Math.abs(hit.lateral);
   if(hit.s>1940&&hit.s<3270&&d>22&&offWorks(x,z)>.72){
    const r=hash(Math.round(x),Math.round(z));
    if(water>.77&&d>34&&r<.57&&type!=='riparian')return false;
    if(type!=='riparian'&&water<.55&&shelf>.25&&r<.59&&stands.some(b=>b.kind==='shelter'&&profile(b,x,z)<.78)){
     const ratio=Math.min(1,(8+8*r)/site.height);
     site.height*=ratio;site.width*=ratio;site.radius*=ratio;
     if(site.height<15&&ratio<.98){
      site.young=true;site.kind=1;
      if(type==='conifers'){site.type=1;site.community=2;}
     }
    }
   }
   occupied.add(x,z,type==='riparian'?3.1:Math.max(3.8,Math.min(8.6,site.height*.29)));
   return true;
  });
 }

 for(const [k,stand] of stands.entries()){
  const {x:cx,z:cz,l,w,c,s,lo,hi,kind}=stand,old=kind==='retention',alder=kind==='alder';
  const pitch=old?(low?18.4:14.7):(low?13.9:10.4);
  for(let j=-Math.floor(w/pitch);j<=w/pitch;j++)for(let i=-Math.floor(l/pitch);i<=l/pitch;i++){
   const a=(i+(hash(i+13*k,j)-.5)*.93)*pitch,b=(j+(hash(i,j-49*k)-.5)*.94)*pitch;
   const x=cx+c*a-s*b,z=cz+s*a+c*b,edge=profile(stand,x,z);
   const rank=hash(j+62*k,i+79),age=hash(i+92,j-39*k);
   if(edge>1||rank<.10+.40*edge||offWorks(x,z)<.68)continue;
   const hit=track.project(x,z),d=Math.abs(hit.lateral);
   if(hit.s<1930||hit.s>3290||d<(old?24:19)||d>305)continue;
   const {water}=northForkAt(x,z,field,scratch);
   const dx=surface(x+1.5,z)-surface(x-1.5,z),dz=surface(x,z+1.5)-surface(x,z-1.5);
   if(Math.hypot(dx,dz)>(old?3.25:2.85)||water>(alder?.93:.81))continue;
   const height=mix(lo,hi,age*.92+.08*rank);
   const gap=old?Math.max(6.9,height*.30):Math.max(3.3,height*.35);
   if(!occupied.add(x,z,gap))continue;
   const y=Math.min(surface(x,z),surface(x-.7,z),surface(x+.7,z),surface(x,z-.7),surface(x,z+.7))-.15;
   const yaw=hash(j+k,i-99)*Math.PI*2,p={x,z,y,s:hit.s,lateral:hit.lateral,yaw,height};
   if(alder){
    const green=age>.54?0xbdcca2:0xa4b48b;
    const vineMaple=d<109&&rank<.56&&water>.19;
    sites.riparian.push({...p,height:vineMaple?Math.max(3.9,height*.69):height,aspect:.94+.30*rank,
     color:green,species:'river',variant:k%3,watershed:true,vineMaple});
   }else{
    const cedar=old&&rank>.47,young=!old&&height<15,type=cedar?0:young?1:2;
    const width=height*(cedar?.87+.16*rank:young?.64+.26*rank:.72+.17*rank);
    const pine=old?(cedar?0:rank>.34?6:2):height<6.4?3:rank>.32?5:4;
    const row={...p,width,distance:d,type,northForkForm:pine,ink:rank,old,young,radius:Math.hypot(.53*height,.48*width),
     color:cedar?0x9aaf8c:young?0xc3cf9e:0xa7bd91,kind:cedar?2:young?1:0,community:young?2:1,
     stand:young?2:1,broken:old&&age<.08};
    (d<165?sites.conifers:sites.ridge).push(row);
   }
  }
 }
}

export function plantAlderNorthForkFloor(track,ground,floor,low){
 const field={},scratch={};
 for(const [k,[cx,cz]] of [[-177,595],[-133,554],[-93,592],[-28,653],[10,678],[56,709],[119,704],
  [-11,748],[119,794],[207,751],[264,688],[280,642],[260,601],[277,611],[191,575],
  [145,518],[113,498],[61,509],[8,508],[-73,507],[-116,529],[-41,483],
  [124,441],[96,435],[70,443],[42,446],[28,440],[1,438],[-28,391],[-55,347],[-91,312]].entries()){
  for(let j=0;j<(low?12:26);j++){
   const a=j*2.399963,r=3.4+30*hash(k+98,j+255);
   const x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r*.74,hit=track.project(x,z),d=Math.abs(hit.lateral);
   if(d<track.width+6.9||d>73||offWorks(x,z)<.48)continue;
   const {water,shelf}=northForkAt(x,z,field,scratch);
   const y=ground(x,z),dx=(ground(x+.48,z)-ground(x-.48,z))/.96,dz=(ground(x,z+.48)-ground(x,z-.48))/.96;
   if(Math.hypot(dx,dz)>.88||water>.86)continue;
   const kind=water>.24||shelf>.38?'fern':j%4===0?'stone':'grass';
   if(low&&kind==='grass'||floor[kind].some(p=>Math.hypot(x-p.x,z-p.z)<1.0))continue;
   const scale=.37+hash(j-42,k+71)*(kind==='fern'?1.12:.76);
   floor[kind].push({x,z,y:y-(kind==='stone'?.17:.052)*scale,s:hit.s,d,dx,dz,scale,
    type:j%3,shade:.62,tint:kind==='fern'?0x9eae75:kind==='stone'?0x908877:0x9baf73,yaw:a,low:true});
  }
 }
}
